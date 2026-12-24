import { DurableObject } from "cloudflare:workers";

/**
 * Peony Mahjong — Blind WebSocket Room Relay (Cloudflare Workers Free Plan)
 *
 * Uses SQLite-backed Durable Objects + WebSocket Hibernation so idle rooms
 * incur zero compute duration charges. Never inspects or stores game hands:
 * host stays authoritative and sends private messages per-recipient (_to).
 */

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const MAX_MSG_BYTES = 65536;

export class RoomRelay extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
  }

  _getHostSocket() {
    for (const ws of this.ctx.getWebSockets()) {
      const meta = ws.deserializeAttachment();
      if (meta && meta.role === "host") return ws;
    }
    return null;
  }

  _getGuestSocket(peerId) {
    for (const ws of this.ctx.getWebSockets()) {
      const meta = ws.deserializeAttachment();
      if (meta && meta.role === "guest" && meta.id === peerId) return ws;
    }
    return null;
  }

  _safeSend(ws, obj) {
    if (!ws) return;
    try {
      ws.send(typeof obj === "string" ? obj : JSON.stringify(obj));
    } catch (_) {}
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Expected WebSocket upgrade", { status: 426, headers: CORS_HEADERS });
    }

    const role = url.searchParams.get("role") === "host" ? "host" : "guest";
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    if (role === "host") {
      const existingHost = this._getHostSocket();
      if (existingHost) {
        server.accept();
        this._safeSend(server, { type: "_relay_error", code: "room-taken", message: "Room code already in use" });
        try { server.close(4009, "room-taken"); } catch (_) {}
        return new Response(null, { status: 101, webSocket: client });
      }
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({ role: "host", id: "HOST", joinedAt: Date.now() });
      this._safeSend(server, { type: "_relay_host_ready" });
      return new Response(null, { status: 101, webSocket: client });
    }

    // Guest joining: fail fast if no host socket is open in this room!
    const hostWs = this._getHostSocket();
    if (!hostWs) {
      server.accept();
      this._safeSend(server, { type: "_relay_error", code: "peer-unavailable", message: "Room not found" });
      try { server.close(4004, "peer-unavailable"); } catch (_) {}
      return new Response(null, { status: 101, webSocket: client });
    }

    const guestCount = this.ctx.getWebSockets().filter((ws) => {
      const m = ws.deserializeAttachment();
      return m && m.role === "guest";
    }).length;
    if (guestCount >= 6) {
      server.accept();
      this._safeSend(server, { type: "_relay_error", code: "room-full", message: "Room connection limit reached" });
      try { server.close(4010, "room-full"); } catch (_) {}
      return new Response(null, { status: 101, webSocket: client });
    }

    const peerId = `g-${crypto.randomUUID().slice(0, 8)}`;
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ role: "guest", id: peerId, joinedAt: Date.now() });
    this._safeSend(server, { type: "_relay_joined", peerId });
    this._safeSend(hostWs, { type: "_relay_peer_open", peerId });

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== "string" || raw.length > MAX_MSG_BYTES) return;
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (_) {
      return;
    }
    if (!parsed || typeof parsed !== "object") return;

    // Edge-handled keepalive (works smoothly with iCloud Private Relay & iOS Safari)
    if (parsed.type === "ping") {
      this._safeSend(ws, { type: "pong" });
      return;
    }

    const meta = ws.deserializeAttachment();
    if (!meta) return;

    if (meta.role === "guest") {
      const hostWs = this._getHostSocket();
      if (!hostWs) {
        try { ws.close(4004, "host-gone"); } catch (_) {}
        return;
      }
      this._safeSend(hostWs, { type: "_relay_data", from: meta.id, msg: parsed });
      return;
    }

    // Host routing: either targeted private message (_to) or room broadcast (_broadcast)
    if (meta.role === "host") {
      if (parsed._to) {
        const target = this._getGuestSocket(parsed._to);
        if (target) this._safeSend(target, parsed.msg);
      } else if (parsed._broadcast) {
        const payload = JSON.stringify(parsed.msg);
        for (const sock of this.ctx.getWebSockets()) {
          const sm = sock.deserializeAttachment();
          if (sm && sm.role === "guest") this._safeSend(sock, payload);
        }
      }
    }
  }

  async webSocketClose(ws) {
    this._handleLeave(ws);
  }

  async webSocketError(ws) {
    this._handleLeave(ws);
  }

  _handleLeave(ws) {
    let meta = null;
    try { meta = ws.deserializeAttachment(); } catch (_) {}
    if (!meta) return;

    if (meta.role === "host") {
      for (const sock of this.ctx.getWebSockets()) {
        if (sock === ws) continue;
        this._safeSend(sock, { type: "host_closed", reason: "Host closed the room." });
        try { sock.close(1000, "host-closed"); } catch (_) {}
      }
    } else if (meta.role === "guest") {
      const hostWs = this._getHostSocket();
      if (hostWs) {
        this._safeSend(hostWs, { type: "_relay_peer_close", peerId: meta.id });
      }
    }
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    if (url.pathname === "/health" || url.pathname === "/") {
      return new Response(JSON.stringify({ ok: true, service: "peony-mahjong-relay" }), {
        status: 200,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      });
    }

    const m = url.pathname.match(/^\/room\/([A-Za-z0-9_-]{3,24})$/);
    if (!m) {
      return new Response("Not found", { status: 404, headers: CORS_HEADERS });
    }

    const roomCode = m[1].toUpperCase();
    const id = env.ROOM_RELAY.idFromName(roomCode);
    const stub = env.ROOM_RELAY.get(id);
    return stub.fetch(request);
  },
};
