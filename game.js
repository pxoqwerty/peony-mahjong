(() => {
  'use strict';

  // =========================================================================
  // 1. CONSTANTS, TILE DEFINITIONS & HELPERS
  // =========================================================================

  const SUIT_WAN = 0;    // Characters 万
  const SUIT_TIAO = 1;   // Bamboo 条
  const SUIT_TONG = 2;   // Dots 筒
  const SUIT_WIND = 3;   // Winds 东南西北 (Bonus in Fuzhou/Fujian!)
  const SUIT_DRAGON = 4; // Dragons 中发白 (Bonus in Fuzhou/Fujian!)
  const SUIT_SEASON = 5; // Seasons 春夏秋冬 (Bonus!)
  const SUIT_FLOWER = 6; // Flowers 梅兰竹菊 (Bonus!)

  const SUIT_NAMES = ['Characters', 'Bamboo', 'Dots', 'Wind', 'Dragon', 'Season', 'Flower'];
  const SUIT_CN = ['万', '条', '筒', '风', '箭', '季', '花'];
  const WAN_CN = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  const WIND_CN = ['', '東', '南', '西', '北'];
  const WIND_EN = ['', 'East', 'South', 'West', 'North'];
  const DRAGON_CN = ['', '中', '發', '白'];
  const DRAGON_EN = ['', 'Red', 'Green', 'White'];
  const SEASON_CN = ['', '春', '夏', '秋', '冬'];
  const SEASON_EN = ['', 'Spring', 'Summer', 'Autumn', 'Winter'];
  const FLOWER_CN = ['', '梅', '兰', '竹', '菊'];
  const FLOWER_EN = ['', 'Plum', 'Orchid', 'Bamboo', 'Mum'];

  const PLAYER_NAMES = ['You', 'Momo', 'Lulu', 'Boba'];
  const DEFAULT_AVATARS = ['🎀', '🍑', '🌸', '🧋'];
  const SEAT_COUNT = 4;
  const WALL_STACKS = 18;
  const TOTAL_TILES = 144;
  const RESERVE_TILES = 8; // Stop slightly before wall completely empties

  function tileCodeFromSuitRank(suit, rank) {
    if (suit === SUIT_WAN) return rank - 1;          // 0..8
    if (suit === SUIT_TIAO) return 9 + rank - 1;     // 9..17
    if (suit === SUIT_TONG) return 18 + rank - 1;    // 18..26
    if (suit === SUIT_WIND) return 27 + rank - 1;    // 27..30
    if (suit === SUIT_DRAGON) return 31 + rank - 1;  // 31..33
    if (suit === SUIT_SEASON) return 34 + rank - 1;  // 34..37
    return 38 + rank - 1;                            // 38..41
  }

  function suitRankFromCode(code) {
    if (code < 9) return { suit: SUIT_WAN, rank: code + 1 };
    if (code < 18) return { suit: SUIT_TIAO, rank: code - 9 + 1 };
    if (code < 27) return { suit: SUIT_TONG, rank: code - 18 + 1 };
    if (code < 31) return { suit: SUIT_WIND, rank: code - 27 + 1 };
    if (code < 34) return { suit: SUIT_DRAGON, rank: code - 31 + 1 };
    if (code < 38) return { suit: SUIT_SEASON, rank: code - 34 + 1 };
    return { suit: SUIT_FLOWER, rank: code - 38 + 1 };
  }

  function tileLabel(code) {
    const { suit, rank } = suitRankFromCode(code);
    if (suit <= 2) return `${rank} ${SUIT_NAMES[suit]} (${rank}${SUIT_CN[suit]})`;
    if (suit === SUIT_WIND) return `${WIND_EN[rank]} Wind (${WIND_CN[rank]})`;
    if (suit === SUIT_DRAGON) return `${DRAGON_EN[rank]} Dragon (${DRAGON_CN[rank]})`;
    if (suit === SUIT_SEASON) return `${SEASON_EN[rank]} (${SEASON_CN[rank]})`;
    return `${FLOWER_EN[rank]} (${FLOWER_CN[rank]})`;
  }

  function tileShortName(code) {
    const { suit, rank } = suitRankFromCode(code);
    if (suit === SUIT_WAN) return `${rank} Char`;
    if (suit === SUIT_TIAO) return `${rank} Bam`;
    if (suit === SUIT_TONG) return `${rank} Dot`;
    if (suit === SUIT_WIND) return WIND_EN[rank];
    if (suit === SUIT_DRAGON) return DRAGON_EN[rank];
    if (suit === SUIT_SEASON) return SEASON_EN[rank];
    return FLOWER_EN[rank];
  }

  function isBonusSuit(suit) {
    return suit >= SUIT_WIND;
  }

  function bonusPointsForTile(suit) {
    // Classic friendly Fujian bonus: Flowers/Seasons = +2, Winds/Dragons = +1
    return (suit === SUIT_SEASON || suit === SUIT_FLOWER) ? 2 : 1;
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (t) => t * t * (3 - 2 * t);
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const easeOutBack = (t) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  };

  // =========================================================================
  // 2. MINIMAL 3D MATH (mat4 / vec3)
  // =========================================================================

  const M4 = {
    create() {
      return new Float32Array(16);
    },
    identity(out) {
      out.fill(0);
      out[0] = out[5] = out[10] = out[15] = 1;
      return out;
    },
    perspective(out, fovy, aspect, near, far) {
      const f = 1.0 / Math.tan(fovy / 2);
      const nf = 1 / (near - far);
      out.fill(0);
      out[0] = f / aspect;
      out[5] = f;
      out[10] = (far + near) * nf;
      out[11] = -1;
      out[14] = 2 * far * near * nf;
      return out;
    },
    ortho(out, left, right, bottom, top, near, far) {
      const lr = 1 / (left - right);
      const bt = 1 / (bottom - top);
      const nf = 1 / (near - far);
      out.fill(0);
      out[0] = -2 * lr;
      out[5] = -2 * bt;
      out[10] = 2 * nf;
      out[12] = (left + right) * lr;
      out[13] = (top + bottom) * bt;
      out[14] = (far + near) * nf;
      out[15] = 1;
      return out;
    },
    lookAt(out, eye, center, up) {
      let zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2];
      let len = Math.hypot(zx, zy, zz) || 1;
      zx /= len; zy /= len; zz /= len;
      let xx = up[1] * zz - up[2] * zy;
      let xy = up[2] * zx - up[0] * zz;
      let xz = up[0] * zy - up[1] * zx;
      len = Math.hypot(xx, xy, xz) || 1;
      xx /= len; xy /= len; xz /= len;
      const yx = zy * xz - zz * xy;
      const yy = zz * xx - zx * xz;
      const yz = zx * xy - zy * xx;
      out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
      out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
      out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
      out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
      out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
      out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
      out[15] = 1;
      return out;
    },
    multiply(out, a, b) {
      const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
      const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
      const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
      const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
      for (let i = 0; i < 4; i++) {
        const b0 = b[i * 4], b1 = b[i * 4 + 1], b2 = b[i * 4 + 2], b3 = b[i * 4 + 3];
        out[i * 4]     = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
        out[i * 4 + 1] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
        out[i * 4 + 2] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
        out[i * 4 + 3] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;
      }
      return out;
    },
    fromTRS(out, pos, rx, ry, rz, sx, sy, sz) {
      // Rotation order: Y * X * Z (natural upright tile rotation!)
      const cy = Math.cos(ry), syr = Math.sin(ry);
      const cx = Math.cos(rx), sxr = Math.sin(rx);
      const cz = Math.cos(rz), szr = Math.sin(rz);

      const r00 = cy * cz + syr * sxr * szr;
      const r01 = cx * szr;
      const r02 = -syr * cz + cy * sxr * szr;

      const r10 = -cy * szr + syr * sxr * cz;
      const r11 = cx * cz;
      const r12 = syr * szr + cy * sxr * cz;

      const r20 = syr * cx;
      const r21 = -sxr;
      const r22 = cy * cx;

      out[0] = r00 * sx; out[1] = r01 * sx; out[2] = r02 * sx; out[3] = 0;
      out[4] = r10 * sy; out[5] = r11 * sy; out[6] = r12 * sy; out[7] = 0;
      out[8] = r20 * sz; out[9] = r21 * sz; out[10] = r22 * sz; out[11] = 0;
      out[12] = pos[0];  out[13] = pos[1];  out[14] = pos[2];  out[15] = 1;
      return out;
    },
    invert(out, m) {
      const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3];
      const a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
      const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11];
      const a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
      const b00 = a00 * a11 - a01 * a10;
      const b01 = a00 * a12 - a02 * a10;
      const b02 = a00 * a13 - a03 * a10;
      const b03 = a01 * a12 - a02 * a11;
      const b04 = a01 * a13 - a03 * a11;
      const b05 = a02 * a13 - a03 * a12;
      const b06 = a20 * a31 - a21 * a30;
      const b07 = a20 * a32 - a22 * a30;
      const b08 = a20 * a33 - a23 * a30;
      const b09 = a21 * a32 - a22 * a31;
      const b10 = a21 * a33 - a23 * a31;
      const b11 = a22 * a33 - a23 * a32;
      let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
      if (!det) return null;
      det = 1 / det;
      out[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
      out[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
      out[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
      out[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
      out[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
      out[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
      out[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
      out[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
      out[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
      out[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
      out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
      out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
      out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
      out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
      out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
      out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
      return out;
    },
    transformVec4(m, x, y, z, w) {
      return [
        m[0] * x + m[4] * y + m[8] * z + m[12] * w,
        m[1] * x + m[5] * y + m[9] * z + m[13] * w,
        m[2] * x + m[6] * y + m[10] * z + m[14] * w,
        m[3] * x + m[7] * y + m[11] * z + m[15] * w,
      ];
    },
  };

  // =========================================================================
  // 3. PROCEDURAL CERAMIC WEB AUDIO SYNTH
  // =========================================================================

  class SoundFX {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.shuffleTimer = null;
      this.motorNode = null;
      this.motorSub = null;
      this.motorLfo = null;
      this.motorGain = null;
      this.noiseBuf = null;
      this.dryBus = null;
      this.wetBus = null;
      this.reverb = null;
      this.masterComp = null;
      this.masterShaper = null;
    }

    _makeSoftClipCurve(samples = 256, drive = 1.35) {
      const curve = new Float32Array(samples);
      const norm = Math.tanh(drive);
      for (let i = 0; i < samples; i++) {
        const x = (i * 2) / (samples - 1) - 1;
        curve[i] = Math.tanh(x * drive) / norm;
      }
      return curve;
    }

    unlock() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.noiseBuf = this._makeNoise(1.2);

        // Pre-allocated master soft-saturation + gentle limiter (prevents clipping on shuffles/slams!)
        this.masterComp = this.ctx.createDynamicsCompressor();
        this.masterComp.threshold.value = -14;
        this.masterComp.knee.value = 12;
        this.masterComp.ratio.value = 4.5;
        this.masterComp.attack.value = 0.003;
        this.masterComp.release.value = 0.14;
        this.masterComp.connect(this.ctx.destination);

        this.masterShaper = this.ctx.createWaveShaper();
        this.masterShaper.curve = this._makeSoftClipCurve(256, 1.35);
        this.masterShaper.oversample = '2x';
        this.masterShaper.connect(this.masterComp);

        this.dryBus = this.ctx.createGain();
        this.dryBus.gain.value = 0.88;
        this.dryBus.connect(this.masterShaper);

        // Warm cozy-room convolution reverb (synthesized, zero audio files!)
        this.wetBus = this.ctx.createGain();
        this.wetBus.gain.value = 0.22;
        this.reverb = this.ctx.createConvolver();
        this.reverb.buffer = this._makeRoomImpulse(0.55);
        this.wetBus.connect(this.reverb);
        this.reverb.connect(this.masterComp);
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    _makeNoise(seconds) {
      const sr = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, Math.floor(sr * seconds), sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      return buf;
    }

    _makeRoomImpulse(seconds) {
      const sr = this.ctx.sampleRate;
      const len = Math.floor(sr * seconds);
      const buf = this.ctx.createBuffer(2, len, sr);
      for (let ch = 0; ch < 2; ch++) {
        const data = buf.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < len; i++) {
          const t = i / sr;
          // Soft early tabletop reflections + warm exponential tail
          let s = (Math.random() * 2 - 1) * Math.exp(-t * 9.2);
          if (i === Math.floor(sr * 0.011)) s += 0.55;
          if (i === Math.floor(sr * (ch === 0 ? 0.023 : 0.029))) s += 0.34;
          if (i === Math.floor(sr * (ch === 0 ? 0.044 : 0.051))) s += 0.20;
          // Warm low-pass damping so the room never sounds tinny
          lp = lp * 0.62 + s * 0.38;
          data[i] = lp * 0.65;
        }
      }
      return buf;
    }

    _route(node, pan = 0, wetAmt = 0.28) {
      let out = node;
      if (this.ctx.createStereoPanner) {
        const p = this.ctx.createStereoPanner();
        p.pan.value = clamp(pan, -0.85, 0.85);
        node.connect(p);
        out = p;
      }
      out.connect(this.dryBus || this.ctx.destination);
      if (this.wetBus && wetAmt > 0.01) {
        const wg = this.ctx.createGain();
        wg.gain.value = wetAmt;
        out.connect(wg);
        wg.connect(this.wetBus);
      }
    }

    panFromX(x) {
      return clamp((x || 0) / 9.2, -0.82, 0.82);
    }

    // Multi-mode weighted Bakelite/ceramic resonator synthesis (low-mid thock + ceramic ring!)
    playClack(pitchScale = 1, gainScale = 1, pan = 0, vel = 1) {
      if (this.muted || !this.ctx || !this.noiseBuf) return;
      const now = this.ctx.currentTime;
      const v = clamp(vel, 0.25, 1.6);
      const vNorm = clamp((v - 0.3) / 1.15, 0, 1);
      // Fast heavy tosses sound noticeably deeper and fuller than gentle taps
      const velPitch = lerp(1.12, 0.84, vNorm);
      const bodyBoost = Math.pow(v, 1.32);
      const j = 0.94 + Math.random() * 0.12;
      const gOut = this.ctx.createGain();
      gOut.gain.value = gainScale * (0.42 + 0.58 * v);
      this._route(gOut, pan, 0.28);

      // Thick Bakelite contact transient
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime((2050 + v * 460) * pitchScale * velPitch * j, now);
      bp.Q.value = 2.1;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.22 * v, now + 0.0018);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.020);
      n.connect(bp); bp.connect(ng); ng.connect(gOut);
      n.start(now, Math.random() * 0.6, 0.032);

      // 6 coupled resin/porcelain modal partials (dense low-mid "thock" + crisp upper ring!)
      const modes = [
        [490,  0.145 * bodyBoost, 0.064, true],  // weighted Bakelite thock
        [670,  0.095 * bodyBoost, 0.048, true],  // dense low-mid resin body
        [980,  0.090 * v,         0.044, false], // core body mode
        [1840, 0.066 * v,         0.033, false], // hollow ceramic ring
        [2880, 0.040 * v,         0.021, false], // glossy face click
        [4200, 0.022 * v,         0.013, false], // subtle porcelain edge
      ];
      for (let i = 0; i < modes.length; i++) {
        const [freq, amp, dec, isBody] = modes[i];
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        const f0 = freq * pitchScale * (isBody ? velPitch : lerp(1.06, 0.94, vNorm)) * j;
        osc.frequency.setValueAtTime(f0, now);
        osc.frequency.exponentialRampToValueAtTime(f0 * (isBody ? 0.86 : 0.94), now + dec);
        const og = this.ctx.createGain();
        og.gain.setValueAtTime(0.0001, now);
        og.gain.linearRampToValueAtTime(amp, now + (isBody ? 0.0018 : 0.0012));
        og.gain.exponentialRampToValueAtTime(0.0001, now + dec);
        osc.connect(og); og.connect(gOut);
        osc.start(now);
        osc.stop(now + dec + 0.008);
      }
    }

    playFeltThump(intensity = 1, pan = 0) {
      if (this.muted || !this.ctx || !this.noiseBuf) return;
      const now = this.ctx.currentTime;
      const v = clamp(intensity, 0.25, 1.6);
      const gOut = this.ctx.createGain();
      gOut.gain.value = v;
      this._route(gOut, pan, 0.18);

      // Deep table-cabinet body thump (135Hz -> 42Hz, fast 3ms attack, warm chesty weight!)
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(132 + Math.random() * 14, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
      const og = this.ctx.createGain();
      og.gain.setValueAtTime(0.0001, now);
      og.gain.linearRampToValueAtTime(0.36, now + 0.003);
      og.gain.exponentialRampToValueAtTime(0.0001, now + 0.125);
      osc.connect(og); og.connect(gOut);
      osc.start(now); osc.stop(now + 0.14);

      // Low-passed felt-impact transient (~340Hz)
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuf;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 340;
      lp.Q.value = 0.85;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.20, now + 0.003);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.062);
      n.connect(lp); lp.connect(ng); ng.connect(gOut);
      n.start(now, Math.random() * 0.5, 0.075);
    }

    // Discards hit with a louder, bassier thump + weighted ceramic thock; micro-bounce adds settle clack!
    playDiscard(pan = 0, intensity = 1) {
      this.playFeltThump(intensity * 1.15, pan);
      this.playClack(0.90, 0.96, pan, intensity);
    }

    playBounce(pan = 0, intensity = 0.45) {
      this.playFeltThump(intensity * 0.36, pan);
      this.playClack(1.12 + Math.random() * 0.08, 0.62, pan, intensity * 0.92);
    }

    playSlideTick(pan = 0) {
      this.playClack(1.22, 0.22, pan, 0.50);
    }

    playPick(pan = 0) {
      this.playFeltThump(0.26, pan);
      this.playClack(0.98 + Math.random() * 0.07, 0.42, pan, 0.78);
    }

    playBoop() {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(295, now);
      osc.frequency.linearRampToValueAtTime(195, now + 0.12);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
      osc.connect(g);
      this._route(g, 0, 0.18);
      osc.start(now); osc.stop(now + 0.16);
    }

    playElevatorWhoosh() {
      if (this.muted || !this.ctx || !this.noiseBuf) return;
      const now = this.ctx.currentTime;
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(180, now);
      bp.frequency.exponentialRampToValueAtTime(680, now + 0.34);
      bp.frequency.exponentialRampToValueAtTime(160, now + 0.68);
      bp.Q.value = 1.4;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.14, now + 0.14);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
      n.connect(bp); bp.connect(g);
      this._route(g, 0, 0.25);
      n.start(now, 0, 0.76);
    }

    startShuffleMachine() {
      if (this.muted || !this.ctx) return;
      this.stopShuffleMachine();
      const now = this.ctx.currentTime;
      // Cushioned automatic-table turntable motor hum with subtle rhythmic LFO
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(64, now);
      const sub = this.ctx.createOscillator();
      sub.type = 'sawtooth';
      sub.frequency.setValueAtTime(128, now);
      const lfo = this.ctx.createOscillator();
      lfo.frequency.value = 3.4;
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.value = 0.012;

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 190;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.06, now + 0.20);
      osc.connect(lp); sub.connect(lp); lp.connect(g);
      lfo.connect(lfoGain); lfoGain.connect(g.gain);
      this._route(g, 0, 0.18);
      osc.start(now); sub.start(now); lfo.start(now);
      this.motorNode = osc;
      this.motorSub = sub;
      this.motorLfo = lfo;
      this.motorGain = g;

      // Cascading stereo-panned porcelain tile rattle inside the pit!
      this.shuffleTimer = setInterval(() => {
        if (this.muted) return;
        const p1 = (Math.random() - 0.5) * 0.9;
        this.playClack(0.76 + Math.random() * 0.62, 0.26 + Math.random() * 0.22, p1, 0.6 + Math.random() * 0.5);
        if (Math.random() < 0.72) {
          const p2 = (Math.random() - 0.5) * 0.9;
          setTimeout(() => this.playClack(0.84 + Math.random() * 0.7, 0.20, p2, 0.55), 22 + Math.random() * 34);
        }
      }, 72);
    }

    stopShuffleMachine() {
      if (this.shuffleTimer) {
        clearInterval(this.shuffleTimer);
        this.shuffleTimer = null;
      }
      if (this.motorNode && this.ctx) {
        try {
          const now = this.ctx.currentTime;
          this.motorGain.gain.cancelScheduledValues(now);
          this.motorGain.gain.setTargetAtTime(0.0001, now, 0.08);
          this.motorNode.stop(now + 0.25);
          if (this.motorSub) this.motorSub.stop(now + 0.25);
          if (this.motorLfo) this.motorLfo.stop(now + 0.25);
        } catch (_) {}
      }
      this.motorNode = null;
      this.motorSub = null;
      this.motorLfo = null;
      this.motorGain = null;
    }

    playDice() {
      for (let i = 0; i < 6; i++) {
        const pan = (Math.random() - 0.5) * 0.35;
        const v = 0.95 - i * 0.11;
        setTimeout(() => this.playClack(1.52 + Math.random() * 0.32, 0.44, pan, v), i * 80 + Math.random() * 24);
      }
    }

    playChime(notes = [523.25, 659.25, 783.99], gap = 0.075, vol = 0.09) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      notes.forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * gap);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, now + i * gap);
        g.gain.linearRampToValueAtTime(vol, now + i * gap + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, now + i * gap + 0.42);
        osc.connect(g);
        this._route(g, (i - (notes.length - 1) * 0.5) * 0.12, 0.42);
        osc.start(now + i * gap);
        osc.stop(now + i * gap + 0.46);
      });
    }

    playFlower() { this.playChime([587.33, 880], 0.06, 0.07); }
    playJinReveal() { this.playChime([523.25, 659.25, 783.99, 1046.5, 1318.5], 0.08, 0.11); }
    playMeld() { this.playChime([440, 554.37, 659.25], 0.045, 0.09); }
    playWin() { this.playChime([523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.5], 0.09, 0.12); }
  }

  const sfx = new SoundFX();

  // =========================================================================
  // 4. PROCEDURAL CANVAS2D TEXTURE ATLASES (Tiles, Felt, Console, Dice)
  // =========================================================================

  const ATLAS_COLS = 8;
  const ATLAS_ROWS = 6;
  const CELL_W = 256;
  const CELL_H = 340;

  let tileAtlasCanvas = document.createElement('canvas');
  tileAtlasCanvas.width = ATLAS_COLS * CELL_W;
  tileAtlasCanvas.height = ATLAS_ROWS * CELL_H;
  let showCornerLabels = true;

  function drawCircle(ctx, x, y, r, fill, stroke = null, lw = 0) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  }

  function drawDotPip(ctx, x, y, r, color) {
    drawCircle(ctx, x, y, r, color);
    drawCircle(ctx, x, y, r * 0.72, '#fff9f5');
    drawCircle(ctx, x, y, r * 0.48, color);
    drawCircle(ctx, x, y, r * 0.22, '#fff5f7');
  }

  function drawBambooStick(ctx, x, y, w, h, color, accent = '#e0638c') {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    const hw = w * 0.5, hh = h * 0.5;
    // Upper & lower segments with pinched bamboo waist
    ctx.beginPath();
    ctx.moveTo(-hw * 0.9, -hh);
    ctx.quadraticCurveTo(0, -hh - 5, hw * 0.9, -hh);
    ctx.lineTo(hw * 0.72, -3);
    ctx.lineTo(hw * 0.9, hh);
    ctx.quadraticCurveTo(0, hh + 5, -hw * 0.9, hh);
    ctx.lineTo(-hw * 0.72, 3);
    ctx.closePath();
    ctx.fill();
    // Center glossy highlight
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    ctx.fillRect(-hw * 0.25, -hh + 6, hw * 0.34, h - 12);
    // Bamboo node rings
    ctx.fillStyle = accent;
    ctx.fillRect(-hw * 0.98, -hh + 2, w * 0.98, 4.5);
    ctx.fillRect(-hw * 0.98, -2.2, w * 0.98, 4.5);
    ctx.fillRect(-hw * 0.98, hh - 6.5, w * 0.98, 4.5);
    ctx.restore();
  }

  function drawTileFace(ctx, code, ox, oy, w, h, withLabels = true) {
    ctx.save();
    ctx.translate(ox, oy);

    // Subtle ivory recessed porcelain face
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#fffefd');
    grad.addColorStop(0.55, '#fff8f3');
    grad.addColorStop(1, '#fbeee8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Gentle carved inner bevel border
    ctx.strokeStyle = 'rgba(218, 174, 186, 0.45)';
    ctx.lineWidth = 4;
    roundRectPath(ctx, 14, 14, w - 28, h - 28, 22);
    ctx.stroke();

    if (code === 42) {
      // Tile BACK: Blush Sakura Pearl with delicate gold peony emblem
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#f7adc4');
      bg.addColorStop(0.5, '#f08cad');
      bg.addColorStop(1, '#e16f95');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(255, 240, 245, 0.55)';
      ctx.lineWidth = 5;
      roundRectPath(ctx, 20, 20, w - 40, h - 40, 26);
      ctx.stroke();

      // Delicate sakura flower watermark
      ctx.save();
      ctx.translate(w / 2, h / 2);
      for (let i = 0; i < 5; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI * 2) / 5 - Math.PI / 2);
        ctx.fillStyle = 'rgba(255, 245, 249, 0.36)';
        ctx.beginPath();
        ctx.ellipse(0, -34, 22, 34, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      drawCircle(ctx, 0, 0, 14, 'rgba(255, 232, 180, 0.65)');
      ctx.restore();
      ctx.restore();
      return;
    }

    const { suit, rank } = suitRankFromCode(code);
    const cx = w / 2, cy = h / 2;

    if (suit === SUIT_WAN) {
      // Characters (万) — bold ink-crimson numerals + ruby 万
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#4f2035';
      ctx.font = '800 124px "Microsoft YaHei", "PingFang SC", "Noto Serif SC", serif';
      ctx.fillText(WAN_CN[rank], cx, cy - 58);

      ctx.fillStyle = '#d12c5c';
      ctx.font = '800 116px "Microsoft YaHei", "PingFang SC", "Noto Serif SC", serif';
      ctx.fillText('萬', cx, cy + 72);

      // Little ornamental flourish
      ctx.strokeStyle = 'rgba(209, 44, 92, 0.25)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx - 58, cy + 8);
      ctx.lineTo(cx + 58, cy + 8);
      ctx.stroke();
    } else if (suit === SUIT_TIAO) {
      // Bamboo (条)
      const jade = '#268a65';
      const rose = '#d94d7d';
      const navy = '#2d4b73';
      if (rank === 1) {
        // Stylized Cute Peony Sparrow / Bird
        ctx.save();
        ctx.translate(cx, cy + 8);
        // Decorative medallion ring
        drawCircle(ctx, 0, 0, 96, 'rgba(255, 224, 234, 0.55)', '#268a65', 6);
        // Tail feathers
        ctx.fillStyle = jade;
        ctx.beginPath(); ctx.ellipse(-42, 42, 18, 48, 0.45, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = rose;
        ctx.beginPath(); ctx.ellipse(-16, 48, 16, 52, 0.16, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f0b844';
        ctx.beginPath(); ctx.ellipse(12, 46, 15, 44, -0.18, 0, Math.PI * 2); ctx.fill();
        // Body
        ctx.fillStyle = jade;
        ctx.beginPath(); ctx.ellipse(6, 4, 38, 52, -0.15, 0, Math.PI * 2); ctx.fill();
        // Soft belly
        ctx.fillStyle = '#ffe5ee';
        ctx.beginPath(); ctx.ellipse(12, 12, 22, 34, -0.12, 0, Math.PI * 2); ctx.fill();
        // Wing
        ctx.fillStyle = '#1f6f51';
        ctx.beginPath(); ctx.ellipse(-12, 2, 22, 36, 0.35, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f39ab7';
        ctx.beginPath(); ctx.ellipse(-14, 0, 10, 22, 0.35, 0, Math.PI * 2); ctx.fill();
        // Head
        drawCircle(ctx, 20, -48, 28, jade);
        // Crest
        ctx.fillStyle = rose;
        ctx.beginPath(); ctx.ellipse(12, -80, 9, 20, -0.4, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(26, -80, 8, 18, 0.1, 0, Math.PI * 2); ctx.fill();
        // Beak
        ctx.fillStyle = '#f2b632';
        ctx.beginPath(); ctx.moveTo(44, -52); ctx.lineTo(66, -44); ctx.lineTo(44, -36); ctx.closePath(); ctx.fill();
        // Eye
        drawCircle(ctx, 28, -50, 7, '#fff');
        drawCircle(ctx, 30, -50, 3.8, '#2c1520');
        ctx.restore();
      } else {
        const layouts = {
          2: [[0, -68, jade], [0, 68, jade]],
          3: [[0, -68, jade], [-44, 68, jade], [44, 68, jade]],
          4: [[-48, -68, jade], [48, -68, jade], [-48, 68, jade], [48, 68, jade]],
          5: [[-58, -68, jade], [58, -68, jade], [0, 0, rose], [-58, 68, jade], [58, 68, jade]],
          6: [[-56, -68, jade], [0, -68, jade], [56, -68, jade], [-56, 68, jade], [0, 68, jade], [56, 68, jade]],
          7: [[0, -90, rose], [-56, 0, jade], [0, 0, jade], [56, 0, jade], [-56, 88, jade], [0, 88, jade], [56, 88, jade]],
          8: [[-62, -68, jade], [62, -68, jade], [-62, 68, jade], [62, 68, jade],
              [-24, -68, navy, 0.35], [24, -68, navy, -0.35], [-24, 68, navy, -0.35], [24, 68, navy, 0.35]],
          9: [[-58, -88, rose], [0, -88, jade], [58, -88, navy],
              [-58, 0, rose],   [0, 0, jade],   [58, 0, navy],
              [-58, 88, rose],  [0, 88, jade],  [58, 88, navy]],
        };
        const items = layouts[rank];
        const sw = rank >= 8 ? 22 : 26;
        const sh = rank >= 7 ? 74 : 96;
        for (const it of items) {
          ctx.save();
          ctx.translate(cx + it[0], cy + it[1]);
          if (it[3]) ctx.rotate(it[3]);
          drawBambooStick(ctx, 0, 0, sw, sh, it[2], it[2] === rose ? '#f7c56b' : '#ee7da2');
          ctx.restore();
        }
      }
    } else if (suit === SUIT_TONG) {
      // Dots (筒) — porcelain peony rings
      const berry = '#cf3266';
      const jade = '#268a65';
      const plum = '#4b3b75';
      if (rank === 1) {
        // Ornate Peony Medallion 1-Dot
        drawCircle(ctx, cx, cy, 98, '#ffdce8', berry, 8);
        for (let i = 0; i < 8; i++) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate((i * Math.PI * 2) / 8);
          ctx.fillStyle = i % 2 === 0 ? berry : '#f278a2';
          ctx.beginPath();
          ctx.ellipse(0, -54, 19, 32, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        drawCircle(ctx, cx, cy, 42, '#fff9f5', jade, 7);
        drawCircle(ctx, cx, cy, 24, '#f0b844', berry, 4);
        drawCircle(ctx, cx, cy, 9, '#fff9f5');
      } else {
        const layouts = {
          2: [[0, -68, 38, jade], [0, 68, 38, berry]],
          3: [[-56, -78, 33, plum], [0, 0, 33, berry], [56, 78, 33, jade]],
          4: [[-48, -64, 34, plum], [48, -64, 34, jade], [-48, 64, 34, jade], [48, 64, 34, plum]],
          5: [[-54, -76, 30, plum], [54, -76, 30, jade], [0, 0, 32, berry], [-54, 76, 30, jade], [54, 76, 30, plum]],
          6: [[-46, -86, 28, jade], [46, -86, 28, jade], [-46, -2, 28, berry], [46, -2, 28, berry], [-46, 82, 28, berry], [46, 82, 28, berry]],
          7: [[-54, -92, 24, jade], [0, -68, 24, jade], [54, -44, 24, jade],
              [-44, 28, 26, berry], [44, 28, 26, berry], [-44, 92, 26, berry], [44, 92, 26, berry]],
          8: [[-44, -92, 24, plum], [44, -92, 24, plum], [-44, -31, 24, plum], [44, -31, 24, plum],
              [-44, 31, 24, plum], [44, 31, 24, plum], [-44, 92, 24, plum], [44, 92, 24, plum]],
          9: [[-56, -82, 26, plum], [0, -82, 26, plum], [56, -82, 26, plum],
              [-56, 0, 26, berry], [0, 0, 26, berry], [56, 0, 26, berry],
              [-56, 82, 26, jade], [0, 82, 26, jade], [56, 82, 26, jade]],
        };
        for (const [dx, dy, r, c] of layouts[rank]) {
          drawDotPip(ctx, cx + dx, cy + dy, r, c);
        }
      }
    } else {
      // Bonus tiles (Winds, Dragons, Seasons, Flowers) — warm gold-accented card so players recognize them instantly!
      ctx.strokeStyle = 'rgba(235, 178, 56, 0.75)';
      ctx.lineWidth = 6;
      roundRectPath(ctx, 20, 20, w - 40, h - 40, 22);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 242, 198, 0.42)';
      roundRectPath(ctx, 22, 22, w - 44, h - 44, 20);
      ctx.fill();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (suit === SUIT_WIND) {
        ctx.fillStyle = '#4c2640';
        ctx.font = '800 144px "Microsoft YaHei", "PingFang SC", serif';
        ctx.fillText(WIND_CN[rank], cx, cy + 4);
      } else if (suit === SUIT_DRAGON) {
        if (rank === 1) {
          ctx.fillStyle = '#cf244d';
          ctx.font = '800 152px "Microsoft YaHei", "PingFang SC", serif';
          ctx.fillText('中', cx, cy + 4);
        } else if (rank === 2) {
          ctx.fillStyle = '#1f875e';
          ctx.font = '800 148px "Microsoft YaHei", "PingFang SC", serif';
          ctx.fillText('發', cx, cy + 4);
        } else {
          // White Dragon framed pearl box
          ctx.strokeStyle = '#3b6ea5';
          ctx.lineWidth = 10;
          roundRectPath(ctx, cx - 58, cy - 82, 116, 164, 18);
          ctx.stroke();
          ctx.strokeStyle = '#ee92b1';
          ctx.lineWidth = 4;
          roundRectPath(ctx, cx - 44, cy - 68, 88, 136, 12);
          ctx.stroke();
        }
      } else {
        const isSeason = suit === SUIT_SEASON;
        const colors = isSeason
          ? ['', '#e65a8e', '#e58e2a', '#c96f16', '#3d79a8']
          : ['', '#d43a6c', '#9252b0', '#238c63', '#d69718'];
        const c = colors[rank];
        ctx.fillStyle = c;
        ctx.font = '800 128px "Microsoft YaHei", "PingFang SC", serif';
        ctx.fillText(isSeason ? SEASON_CN[rank] : FLOWER_CN[rank], cx, cy - 22);

        // Little botanical blossom stamp
        drawCircle(ctx, cx, cy + 78, 22, isSeason ? '#ffe0eb' : '#e6faee', c, 4);
        for (let i = 0; i < 5; i++) {
          ctx.save();
          ctx.translate(cx, cy + 78);
          ctx.rotate((i * Math.PI * 2) / 5);
          drawCircle(ctx, 0, -10, 6, c);
          ctx.restore();
        }
        drawCircle(ctx, cx, cy + 78, 5, '#fff8d6');
      }

      // Bonus star pill at bottom
      ctx.fillStyle = '#d98f16';
      ctx.font = '800 22px "Segoe UI", sans-serif';
      ctx.fillText(bonusPointsForTile(suit) === 2 ? 'BONUS +2★' : 'BONUS +1★', cx, h - 38);
    }

    // Easy-read corner digit / badge (toggleable with "123" button!)
    if (withLabels) {
      if (suit <= 2) {
        const badgeColor = suit === 0 ? '#c22252' : suit === 1 ? '#1e7a58' : '#4b3b75';
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        roundRectPath(ctx, 22, 22, 54, 42, 10);
        ctx.fill();
        ctx.fillStyle = badgeColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 34px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(String(rank), 49, 44);
      } else {
        ctx.fillStyle = 'rgba(217, 143, 22, 0.92)';
        roundRectPath(ctx, 22, 22, 40, 34, 9);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 22px "Segoe UI", system-ui, sans-serif';
        ctx.fillText('★', 42, 40);
      }
    }

    ctx.restore();
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function rebuildTileAtlas() {
    const ctx = tileAtlasCanvas.getContext('2d');
    ctx.clearRect(0, 0, tileAtlasCanvas.width, tileAtlasCanvas.height);
    for (let code = 0; code <= 42; code++) {
      const col = code % ATLAS_COLS;
      const row = Math.floor(code / ATLAS_COLS);
      drawTileFace(ctx, code, col * CELL_W, row * CELL_H, CELL_W, CELL_H, showCornerLabels);
    }
  }

  function drawMiniTileCanvas(canvas, code) {
    const ctx = canvas.getContext('2d');
    const col = code % ATLAS_COLS;
    const row = Math.floor(code / ATLAS_COLS);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(tileAtlasCanvas, col * CELL_W, row * CELL_H, CELL_W, CELL_H, 0, 0, canvas.width, canvas.height);
  }

  function buildFeltTexture() {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 1024;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(512, 512, 80, 512, 512, 680);
    g.addColorStop(0, '#e390ac');
    g.addColorStop(0.55, '#d57898');
    g.addColorStop(1, '#bd6182');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1024, 1024);

    // Subtle woven velvet felt directional twill + speckles
    ctx.lineWidth = 1;
    for (let y = 0; y < 1024; y += 6) {
      ctx.strokeStyle = (y % 12 === 0) ? 'rgba(255,232,240,0.032)' : 'rgba(98,26,54,0.035)';
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(1024, y);
      ctx.stroke();
    }
    for (let i = 0; i < 18000; i++) {
      const x = Math.random() * 1024;
      const y = Math.random() * 1024;
      const light = Math.random() > 0.5;
      ctx.fillStyle = light ? 'rgba(255,235,242,0.065)' : 'rgba(110,30,60,0.065)';
      ctx.fillRect(x, y, 2, 2);
    }

    // Subtle inlaid rose-gold discard pond square
    ctx.strokeStyle = 'rgba(255, 224, 212, 0.32)';
    ctx.lineWidth = 4;
    roundRectPath(ctx, 215, 215, 594, 594, 28);
    ctx.stroke();

    // 4 automatic wall elevator door seams!
    ctx.strokeStyle = 'rgba(110, 32, 62, 0.28)';
    ctx.lineWidth = 5;
    const doorLen = 630, doorThick = 46;
    const dOff = 192;
    roundRectPath(ctx, 512 - doorLen / 2, dOff - doorThick / 2, doorLen, doorThick, 10); ctx.stroke();
    roundRectPath(ctx, 512 - doorLen / 2, 1024 - dOff - doorThick / 2, doorLen, doorThick, 10); ctx.stroke();
    roundRectPath(ctx, dOff - doorThick / 2, 512 - doorLen / 2, doorThick, doorLen, 10); ctx.stroke();
    roundRectPath(ctx, 1024 - dOff - doorThick / 2, 512 - doorLen / 2, doorThick, doorLen, 10); ctx.stroke();

    // Center elevator pit seam
    ctx.strokeStyle = 'rgba(255, 225, 210, 0.45)';
    ctx.lineWidth = 6;
    roundRectPath(ctx, 418, 418, 188, 188, 24);
    ctx.stroke();

    // Subtle corner sakura emblems
    const corners = [[104, 104], [920, 104], [104, 920], [920, 920]];
    for (const [cx, cy] of corners) {
      ctx.save();
      ctx.translate(cx, cy);
      for (let p = 0; p < 5; p++) {
        ctx.save();
        ctx.rotate((p * Math.PI * 2) / 5);
        ctx.fillStyle = 'rgba(255, 232, 240, 0.16)';
        ctx.beginPath();
        ctx.ellipse(0, -18, 10, 16, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
    return c;
  }

  function buildDiceTexture() {
    const c = document.createElement('canvas');
    c.width = 768; c.height = 512; // 3x2 grid for faces 1..6
    const ctx = c.getContext('2d');
    const pipMap = {
      1: [[0, 0, '#d82e5c', 36]],
      2: [[-56, -56, '#482238', 23], [56, 56, '#482238', 23]],
      3: [[-56, -56, '#482238', 22], [0, 0, '#d82e5c', 22], [56, 56, '#482238', 22]],
      4: [[-54, -54, '#d82e5c', 23], [54, -54, '#d82e5c', 23], [-54, 54, '#d82e5c', 23], [54, 54, '#d82e5c', 23]],
      5: [[-56, -56, '#482238', 21], [56, -56, '#482238', 21], [0, 0, '#d82e5c', 21], [-56, 56, '#482238', 21], [56, 56, '#482238', 21]],
      6: [[-54, -62, '#482238', 21], [54, -62, '#482238', 21], [-54, 0, '#482238', 21], [54, 0, '#482238', 21], [-54, 62, '#482238', 21], [54, 62, '#482238', 21]],
    };
    for (let f = 1; f <= 6; f++) {
      const col = (f - 1) % 3, row = Math.floor((f - 1) / 3);
      const ox = col * 256, oy = row * 256;
      const g = ctx.createLinearGradient(ox, oy, ox + 256, oy + 256);
      g.addColorStop(0, '#fffefd');
      g.addColorStop(1, '#f7e5ec');
      ctx.fillStyle = g;
      ctx.fillRect(ox, oy, 256, 256);
      ctx.strokeStyle = 'rgba(220, 165, 185, 0.5)';
      ctx.lineWidth = 8;
      roundRectPath(ctx, ox + 10, oy + 10, 236, 236, 36);
      ctx.stroke();
      for (const [dx, dy, color, r] of pipMap[f]) {
        drawCircle(ctx, ox + 128 + dx, oy + 128 + dy, r, color);
      }
    }
    return c;
  }

  let consoleCanvas = document.createElement('canvas');
  consoleCanvas.width = 512; consoleCanvas.height = 512;
  let lastConsoleKey = '';

  function updateConsoleTexture(activeSeat, remaining, isShuffling, diceA, diceB) {
    const key = `${activeSeat}|${remaining}|${isShuffling}|${diceA}|${diceB}`;
    if (key === lastConsoleKey) return false;
    lastConsoleKey = key;
    const ctx = consoleCanvas.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);

    // Glossy rose-pearl console plate
    const bg = ctx.createLinearGradient(0, 0, 512, 512);
    bg.addColorStop(0, '#ffeff4');
    bg.addColorStop(0.5, '#f8d2e0');
    bg.addColorStop(1, '#eeadc5');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 512);

    // Outer champagne gold bevel
    ctx.strokeStyle = '#dfae90';
    ctx.lineWidth = 18;
    roundRectPath(ctx, 18, 18, 476, 476, 56);
    ctx.stroke();

    // Inner recessed ring for the acrylic dice dome
    drawCircle(ctx, 256, 256, 132, '#fce8ef', '#d6a0b6', 10);
    drawCircle(ctx, 256, 256, 114, '#5a2339', '#e8b698', 6);

    // Soft glowing ring when shuffling! (Pink theme)
    if (isShuffling) {
      drawCircle(ctx, 256, 256, 148, null, '#ff77ad', 12);
    }

    // 4 Illuminated seat turn LEDs (Pink active turn indicator across all views!)
    const ledPositions = [
      { x: 256, y: 446, w: 154, h: 24 },
      { x: 446, y: 256, w: 24,  h: 154 },
      { x: 256, y: 66,  w: 154, h: 24 },
      { x: 66,  y: 256, w: 24,  h: 154 },
    ];
    ledPositions.forEach((lp, i) => {
      const active = i === activeSeat;
      ctx.save();
      if (active) {
        ctx.shadowColor = '#ff2a85';
        ctx.shadowBlur = 32;
        ctx.fillStyle = '#ff4b98';
      } else {
        ctx.fillStyle = 'rgba(130, 58, 86, 0.22)';
      }
      roundRectPath(ctx, lp.x - lp.w / 2, lp.y - lp.h / 2, lp.w, lp.h, 12);
      ctx.fill();
      ctx.restore();
    });

    // Digital readout of remaining wall tiles (positioned clear of the glowing pink LED bar!)
    ctx.fillStyle = '#471d2f';
    roundRectPath(ctx, 200, 354, 112, 42, 10);
    ctx.fill();
    ctx.fillStyle = '#ffd1e5';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 25px "Consolas", "Courier New", monospace';
    ctx.fillText(isShuffling ? 'MIX' : String(remaining).padStart(3, ' '), 256, 376);

    // Crisp engraved brand text positioned above dice dome lip
    ctx.fillStyle = '#7e3350';
    ctx.font = '800 20px "Segoe UI", sans-serif';
    ctx.fillText('PEONY AUTO', 256, 118);

    return true;
  }

  // =========================================================================
  // 5. WEBGL 3D ENGINE (Rounded-Bevel Tiles, Pink Auto-Table, Dice, Shadows)
  // =========================================================================

  // Static material palettes & geometry constants (zero per-frame allocations!)
  const R_CABINET_COL   = new Float32Array([0.94, 0.60, 0.72, 1.0]);
  const R_BASE_TRIM     = new Float32Array([0.89, 0.69, 0.58, 1.0]);
  const R_RAIL_COL      = new Float32Array([0.96, 0.65, 0.76, 1.0]);
  const R_GOLD_TRIM     = new Float32Array([0.92, 0.73, 0.61, 1.0]);
  const R_COASTER_OUTER = new Float32Array([0.95, 0.81, 0.74, 1.0]);
  const R_COASTER_INNER = new Float32Array([0.85, 0.47, 0.61, 1.0]);
  const R_WHITE         = new Float32Array([1.0, 1.0, 1.0, 1.0]);
  const R_PIT_COL       = new Float32Array([0.16, 0.05, 0.10, 1.0]);
  const R_SLOT_OPEN_COL = new Float32Array([0.28, 0.10, 0.17, 1.0]);
  const R_SLOT_SHUT_COL = new Float32Array([0.81, 0.46, 0.59, 1.0]);
  const R_CONSOLE_BODY  = new Float32Array([0.95, 0.77, 0.84, 1.0]);
  const R_DOME_COL      = new Float32Array([1.0, 0.96, 0.98, 0.24]);
  const R_DROP_OK       = new Float32Array([1.0, 0.88, 0.94, 0.34]);
  const R_DROP_BLOCK    = new Float32Array([0.98, 0.76, 0.22, 0.30]);
  const R_CAB_SHADOW    = new Float32Array([0.40, 0.11, 0.22, 0.28]);
  const R_DISCARD_HALO  = new Float32Array([1.0, 0.42, 0.68, 0.46]);
  const R_LED_HALO      = new Float32Array([1.0, 0.22, 0.56, 0.68]);
  const R_LED_RING_HALO = new Float32Array([1.0, 0.34, 0.66, 0.44]);
  const R_JIN_HALO      = new Float32Array([1.0, 0.76, 0.22, 0.34]);
  const R_COASTERS      = [[10.5, 10.5], [-10.5, 10.5], [10.5, -10.5], [-10.5, -10.5]];
  const R_LED_SLOTS     = [
    [0.0,  1.28, 1.56, 0.60],
    [1.28, 0.0,  0.60, 1.56],
    [0.0, -1.28, 1.56, 0.60],
    [-1.28, 0.0, 0.60, 1.56],
  ];

  // Shared GLSL ES 1.00 PBR helpers (ACES filmic + sRGB + Schlick Fresnel + PCF shadow map)
  const GLSL_PREC = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
    #else
      precision mediump float;
    #endif
  `;
  const GLSL_PBR_COMMON = `
    vec3 toLinear(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }
    vec3 toSRGB(vec3 c) { return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2)); }
    vec3 acesFilm(vec3 x) {
      vec3 e = x * 0.86;
      return clamp((e * (2.51 * e + 0.03)) / (e * (2.43 * e + 0.59) + 0.14), 0.0, 1.0);
    }
    float schlickF(float cosT, float f0) {
      return f0 + (1.0 - f0) * pow(clamp(1.0 - cosT, 0.0, 1.0), 5.0);
    }
    vec3 schlickF3(float cosT, vec3 f0) {
      return f0 + (1.0 - f0) * pow(clamp(1.0 - cosT, 0.0, 1.0), 5.0);
    }
    float sampleShadow(sampler2D sMap, vec4 lightClip, float ndl, float usePcf) {
      vec3 proj = lightClip.xyz / max(lightClip.w, 0.0001);
      proj = proj * 0.5 + 0.5;
      if (proj.x < 0.002 || proj.x > 0.998 || proj.y < 0.002 || proj.y > 0.998 || proj.z > 0.999) return 1.0;
      float bias = max(0.0030 * (1.0 - ndl), 0.0011);
      float cur = proj.z - bias;
      if (usePcf < 0.5) {
        return (cur <= texture2D(sMap, proj.xy).r) ? 1.0 : 0.0;
      }
      float texel = 1.0 / 1024.0;
      float sum = 0.0;
      for (int ox = -1; ox <= 1; ox++) {
        for (int oy = -1; oy <= 1; oy++) {
          float d = texture2D(sMap, proj.xy + vec2(float(ox), float(oy)) * (texel * 1.35)).r;
          sum += (cur <= d) ? 1.0 : 0.0;
        }
      }
      return sum / 9.0;
    }
    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
  `;

  class Renderer3D {
    constructor(canvas) {
      this.canvas = canvas;
      const opts = { antialias: true, alpha: true, powerPreference: 'high-performance' };
      this.gl = canvas.getContext('webgl2', opts)
             || canvas.getContext('webgl', opts)
             || canvas.getContext('experimental-webgl', opts);
      if (!this.gl) {
        document.getElementById('webgl-error').style.display = 'flex';
        throw new Error('WebGL unavailable');
      }
      const gl = this.gl;
      this.isWebGL2 = (typeof WebGL2RenderingContext !== 'undefined') && (gl instanceof WebGL2RenderingContext);
      this.instExt = this.isWebGL2 ? null : gl.getExtension('ANGLE_instanced_arrays');
      this.hasInstancing = this.isWebGL2 || Boolean(this.instExt);
      this.vaoExt = this.isWebGL2 ? null : gl.getExtension('OES_vertex_array_object');
      this.depthTexExt = this.isWebGL2 ? null : gl.getExtension('WEBGL_depth_texture');

      this.shadowSize = 1024;
      this.shadowSupported = false;
      this.graphicsMode = 'high';
      try {
        const saved = localStorage.getItem('peony_gfx_mode');
        if (saved === 'fast' || saved === 'high') this.graphicsMode = saved;
      } catch (_) {}

      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

      // Pre-allocated zero-GC matrices & scratch vectors
      this.projMat = M4.create();
      this.viewMat = M4.create();
      this.vpMat = M4.create();
      this.invVpMat = M4.create();
      this.modelMat = M4.create();
      this._lightProj = M4.create();
      this._lightView = M4.create();
      this._lightVP = M4.create();

      this._eye = new Float32Array(3);
      this._lookTarget = new Float32Array(3);
      this._up = new Float32Array([0, 1, 0]);
      this._tmpPos = new Float32Array(3);
      this._shPos = new Float32Array([0, 0.012, 0]);
      this._colorTmp = new Float32Array(4);
      this._lightTarget = new Float32Array([0, 0, 0]);

      const lx = 0.42, ly = 0.96, lz = 0.50;
      const ll = Math.hypot(lx, ly, lz);
      this._lightDir = new Float32Array([lx / ll, ly / ll, lz / ll]);
      this._lightEye = new Float32Array([this._lightDir[0] * 22.0, this._lightDir[1] * 22.0, this._lightDir[2] * 22.0]);
      M4.ortho(this._lightProj, -12.8, 12.8, -12.8, 12.8, 2.0, 48.0);
      M4.lookAt(this._lightView, this._lightEye, this._lightTarget, this._up);
      M4.multiply(this._lightVP, this._lightProj, this._lightView);

      // Pre-allocated per-instance GPU staging arrays (max 144 tiles, zero per-frame allocations!)
      this._instCols = new Float32Array(144 * 16);
      this._instCell = new Float32Array(144 * 2);
      this._instFlags = new Float32Array(144 * 4);
      this._instAO = new Float32Array(144 * 2);
      this._shCols = new Float32Array(144 * 16);
      this._shAlpha = new Float32Array(144);
      this._visibleTiles = new Array(144);
      this._jinTiles = new Array(16);
      this._lastActionBarBottom = -1;
      this._actionBarEl = null;

      this.renderStats = {
        drawCalls: 0,
        tileCount: 0,
        instanced: this.hasInstancing,
        webgl2: this.isWebGL2,
        shadows: false,
        mode: this.graphicsMode,
      };

      // Camera spherical coords (closer default for bigger, crisper tiles!)
      this.camYaw = 0;
      this.camPitch = 0.78;
      this.camDist = 23.6;
      this.camTarget = [0, 0.0, 1.05];
      this.targetYaw = 0;
      this.targetPitch = 0.78;
      this.targetDist = 23.6;
      this.targetCenter = [0, 0.0, 1.05];

      this._initShaders();
      this._initMeshes();
      this._initInstanceBuffers();
      this._initVAOs();
      this._initTextures();
      this._initShadowMap();
      this.resize();
    }

    _createVAO() {
      if (this.isWebGL2) return this.gl.createVertexArray();
      return this.vaoExt ? this.vaoExt.createVertexArrayOES() : null;
    }

    _bindVAO(vao) {
      if (this.isWebGL2) this.gl.bindVertexArray(vao);
      else if (this.vaoExt) this.vaoExt.bindVertexArrayOES(vao);
    }

    _attribDivisor(loc, div) {
      if (loc < 0) return;
      if (this.isWebGL2) this.gl.vertexAttribDivisor(loc, div);
      else if (this.instExt) this.instExt.vertexAttribDivisorANGLE(loc, div);
    }

    _drawInstanced(count, instances) {
      if (this.isWebGL2) this.gl.drawElementsInstanced(this.gl.TRIANGLES, count, this.gl.UNSIGNED_SHORT, 0, instances);
      else this.instExt.drawElementsInstancedANGLE(this.gl.TRIANGLES, count, this.gl.UNSIGNED_SHORT, 0, instances);
    }

    useShadows() {
      return this.shadowSupported && this.graphicsMode === 'high';
    }

    setGraphicsMode(mode) {
      const m = mode === 'fast' ? 'fast' : 'high';
      this.graphicsMode = m;
      this.renderStats.mode = m;
      try { localStorage.setItem('peony_gfx_mode', m); } catch (_) {}
      this.resize();
    }

    _compile(type, src) {
      const gl = this.gl;
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(sh));
      }
      return sh;
    }

    _makeProgram(vs, fs) {
      const gl = this.gl;
      const prog = gl.createProgram();
      gl.attachShader(prog, this._compile(gl.VERTEX_SHADER, vs));
      gl.attachShader(prog, this._compile(gl.FRAGMENT_SHADER, fs));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(prog));
      }
      return prog;
    }

    _initShaders() {
      const gl = this.gl;

      // Tile vertex shader generator (instanced & non-instanced share identical tileFS!)
      const makeTileVS = (instanced) => instanced ? `
        attribute vec3 aPos;
        attribute vec3 aNorm;
        attribute vec2 aUV;
        attribute float aPart;
        attribute vec4 aInstCol0;
        attribute vec4 aInstCol1;
        attribute vec4 aInstCol2;
        attribute vec4 aInstCol3;
        attribute vec2 aInstCell;
        attribute vec4 aInstFlags;
        attribute vec2 aInstAO;
        uniform mat4 uVP;
        uniform mat4 uLightVP;
        varying vec3 vWorldPos;
        varying vec3 vLocalPos;
        varying vec3 vNorm;
        varying vec2 vUV;
        varying float vPart;
        varying vec2 vCellOffset;
        varying vec4 vFlags;
        varying vec2 vEdgeAO;
        varying vec4 vLightPos;
        void main() {
          mat4 model = mat4(aInstCol0, aInstCol1, aInstCol2, aInstCol3);
          vec4 wp = model * vec4(aPos, 1.0);
          vWorldPos = wp.xyz;
          vLocalPos = aPos;
          vNorm = normalize(mat3(model[0].xyz, model[1].xyz, model[2].xyz) * aNorm);
          vUV = aUV;
          vPart = aPart;
          vCellOffset = aInstCell;
          vFlags = aInstFlags;
          vEdgeAO = aInstAO;
          vLightPos = uLightVP * wp;
          gl_Position = uVP * wp;
        }
      ` : `
        attribute vec3 aPos;
        attribute vec3 aNorm;
        attribute vec2 aUV;
        attribute float aPart;
        uniform mat4 uVP;
        uniform mat4 uLightVP;
        uniform mat4 uModel;
        uniform vec2 uCellOffset;
        uniform vec4 uFlags;
        uniform vec2 uEdgeAO;
        varying vec3 vWorldPos;
        varying vec3 vLocalPos;
        varying vec3 vNorm;
        varying vec2 vUV;
        varying float vPart;
        varying vec2 vCellOffset;
        varying vec4 vFlags;
        varying vec2 vEdgeAO;
        varying vec4 vLightPos;
        void main() {
          vec4 wp = uModel * vec4(aPos, 1.0);
          vWorldPos = wp.xyz;
          vLocalPos = aPos;
          vNorm = normalize(mat3(uModel[0].xyz, uModel[1].xyz, uModel[2].xyz) * aNorm);
          vUV = aUV;
          vPart = aPart;
          vCellOffset = uCellOffset;
          vFlags = uFlags;
          vEdgeAO = uEdgeAO;
          vLightPos = uLightVP * wp;
          gl_Position = uVP * wp;
        }
      `;

      const tileFS = GLSL_PREC + GLSL_PBR_COMMON + `
        varying vec3 vWorldPos;
        varying vec3 vLocalPos;
        varying vec3 vNorm;
        varying vec2 vUV;
        varying float vPart;
        varying vec2 vCellOffset;
        varying vec4 vFlags;   // (isJin, glow, hint, dim)
        varying vec2 vEdgeAO;  // (aoLeft, aoRight)
        varying vec4 vLightPos;

        uniform sampler2D uTex;
        uniform sampler2D uShadowMap;
        uniform vec2 uCellSize;
        uniform vec2 uBackOffset;
        uniform vec3 uEyePos;
        uniform vec3 uLightDir;
        uniform float uTime;
        uniform float uUseShadow;
        uniform float uQuality; // 1.0 = High, 0.0 = Fast

        void main() {
          float isJin = vFlags.x;
          float glow = vFlags.y;
          float hint = vFlags.z;
          float dim = vFlags.w;

          vec3 N = normalize(vNorm);
          vec3 V = normalize(uEyePos - vWorldPos);
          vec3 Lkey = normalize(uLightDir);
          vec3 Lfill = normalize(vec3(-0.68, 0.52, -0.32));
          vec3 Lrim = normalize(vec3(-0.15, 0.62, -0.82));

          vec3 baseSrgb;
          float rough = 0.22;
          float metallic = 0.0;
          float ao = 1.0;
          float sssAmt = 0.22;
          vec3 sssTint = vec3(1.0, 0.72, 0.56);
          vec3 emissive = vec3(0.0);

          if (vPart > 0.5 && vPart < 1.5) {
            // Front porcelain tile face with satin carved engraving micro-bump!
            vec2 padMin = vCellOffset + vec2(0.002);
            vec2 padMax = vCellOffset + uCellSize - vec2(0.002);
            vec2 uv = clamp(vCellOffset + vUV * uCellSize, padMin, padMax);
            baseSrgb = texture2D(uTex, uv).rgb;
            float lum = dot(baseSrgb, vec3(0.299, 0.587, 0.114));

            if (uQuality > 0.5) {
              // 2-tap luminance gradient derives realistic carved Mahjong ink recess!
              vec2 du = vec2(0.0014, 0.0);
              vec2 dv = vec2(0.0, 0.0018);
              float lumX = dot(texture2D(uTex, clamp(uv + du, padMin, padMax)).rgb, vec3(0.299, 0.587, 0.114));
              float lumY = dot(texture2D(uTex, clamp(uv + dv, padMin, padMax)).rgb, vec3(0.299, 0.587, 0.114));
              float gx = (lum - lumX) * 2.2;
              float gy = (lum - lumY) * 2.2;
              // Tangent-aligned perturbation for face plane normal (valid across all tile orientations)
              vec3 T = normalize(cross(abs(N.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0), N));
              vec3 B = cross(N, T);
              N = normalize(N + T * gx * 0.24 + B * gy * 0.24);
              // Darken carved ink grooves softly & give them satin matte roughness vs glossy ivory
              ao *= mix(0.84, 1.0, smoothstep(0.25, 0.88, lum));
              rough = mix(0.40, 0.17, smoothstep(0.25, 0.88, lum));
            } else {
              rough = 0.20;
            }

            if (isJin > 0.5) {
              float edge = max(abs(vUV.x - 0.5), abs(vUV.y - 0.5));
              float sweep = 0.5 + 0.5 * sin(uTime * 3.8 - (vUV.x * 5.0 + vUV.y * 5.0));
              float foil = smoothstep(0.66, 1.0, sweep);
              if (edge > 0.405) {
                baseSrgb = mix(baseSrgb, vec3(0.99, 0.78, 0.22), 0.82 + 0.16 * sweep);
                rough = 0.14;
                metallic = 0.68;
                // Subtle HDR emissive champagne-gold Jin border glow (rolls off softly through ACES)
                emissive += vec3(0.32, 0.20, 0.04) * (0.45 + 0.55 * foil);
              } else {
                baseSrgb = mix(baseSrgb, vec3(1.0, 0.93, 0.66), 0.10 + 0.10 * sweep);
              }
            }
          } else if (vPart > 1.5) {
            // Glossy blush-pink acrylic back layer (Bakelite/acrylic translucency & crisp polish!)
            vec2 uv = uBackOffset + vUV * uCellSize;
            baseSrgb = vPart > 2.5 ? vec3(0.95, 0.57, 0.71) : texture2D(uTex, uv).rgb;
            rough = vPart > 2.5 ? 0.14 : 0.11;
            sssAmt = 0.34;
            sssTint = vec3(1.0, 0.34, 0.56);
            if (isJin > 0.5 && vPart > 2.5) {
              baseSrgb = mix(baseSrgb, vec3(0.96, 0.74, 0.24), 0.50);
              metallic = 0.45;
              emissive += vec3(0.18, 0.11, 0.02);
            }
          } else {
            // Warm creamy porcelain body & sides (toned down so whites never blow out)
            baseSrgb = vec3(0.955, 0.916, 0.888);
            rough = 0.23;
            sssAmt = 0.28;
            sssTint = vec3(1.0, 0.78, 0.62);
            // Subtle seam AO right where ivory meets the pink acrylic back layer (z = -0.07)
            float seam = 1.0 - smoothstep(0.0, 0.08, abs(vLocalPos.z + 0.07));
            ao *= (1.0 - seam * 0.10);
            if (isJin > 0.5) {
              float shim = 0.5 + 0.5 * sin(uTime * 3.8);
              baseSrgb = mix(baseSrgb, vec3(1.0, 0.85, 0.42), 0.48 + 0.18 * shim);
              metallic = 0.35;
              emissive += vec3(0.14, 0.09, 0.015) * (0.4 + 0.6 * shim);
            }
          }

          // Contact / crevice AO between side-by-side tiles in racks, walls, and melds!
          float leftCrevice = smoothstep(-0.18, -0.44, vLocalPos.x) * vEdgeAO.x;
          float rightCrevice = smoothstep(0.18, 0.44, vLocalPos.x) * vEdgeAO.y;
          ao *= (1.0 - max(leftCrevice, rightCrevice) * 0.22);
          // Felt ground contact AO
          ao *= mix(0.84, 1.0, smoothstep(-0.02, 0.36, vWorldPos.y));

          vec3 baseCol = toLinear(baseSrgb);
          float ndl = max(dot(N, Lkey), 0.0);
          float ndv = max(dot(N, V), 0.0);
          float shadow = (uUseShadow > 0.5) ? sampleShadow(uShadowMap, vLightPos, ndl, uQuality) : 1.0;

          // Fake Subsurface Scattering: wrap diffuse + view-dependent back-scatter translucency!
          float wrap = sssAmt;
          float diffWrap = max((dot(N, Lkey) + wrap) / (1.0 + wrap), 0.0);
          float backScatter = pow(clamp(dot(V, -Lkey), 0.0, 1.0), 3.0) * (1.0 - metallic) * sssAmt;
          float dFill = max(dot(N, Lfill), 0.0);
          float hemi = 0.5 + 0.5 * N.y;

          // Dual-lobe lacquer / satin GGX-inspired specular
          vec3 Hkey = normalize(Lkey + V);
          vec3 Hrim = normalize(Lrim + V);
          float specPow = mix(96.0, 14.0, rough * rough);
          float specAmp = mix(0.54, 0.10, rough);
          float spec = pow(max(dot(N, Hkey), 0.0001), specPow) * specAmp;
          float clearcoat = pow(max(dot(N, Hkey), 0.0001), specPow * 2.2) * (1.0 - rough) * 0.26;
          float specRim = pow(max(dot(N, Hrim), 0.0001), 24.0) * (vPart > 1.5 ? 0.18 : 0.09);

          vec3 f0 = mix(vec3(vPart > 1.5 ? 0.048 : 0.040), baseCol, metallic);
          vec3 F = schlickF3(ndv, f0);

          vec3 diffAlb = baseCol * (1.0 - metallic * 0.65);
          vec3 ambColor = mix(vec3(0.56, 0.40, 0.50), vec3(1.0, 0.94, 0.96), hemi);
          // Softer shadow floor keeps porcelain pastel-rose rather than muddy black
          float keyVis = mix(0.46, 1.0, shadow);

          vec3 col = diffAlb * ambColor * 0.45 * ao
            + diffAlb * vec3(0.96, 0.89, 0.83) * diffWrap * 0.62 * keyVis
            + baseCol * sssTint * backScatter * 0.46 * keyVis
            + diffAlb * vec3(0.84, 0.78, 0.94) * dFill * 0.17 * ao
            + mix(vec3(0.98, 0.93, 0.90), baseCol, metallic) * (spec + clearcoat) * 0.84 * keyVis
            + vec3(1.0, 0.88, 0.93) * (F * 0.24 + specRim * ao)
            + emissive;

          if (glow > 0.01) {
            col = mix(col, toLinear(vec3(1.0, 0.66, 0.82)), glow * 0.34);
            col += vec3(1.05, 0.42, 0.68) * (F * 0.85 + 0.08) * glow;
          }
          if (hint > 0.01) {
            float p = 0.55 + 0.45 * sin(uTime * 6.5);
            col = mix(col, toLinear(vec3(0.24, 0.94, 0.72)), hint * 0.26 * p);
            col += vec3(0.14, 0.78, 0.54) * F * hint * 0.42 * p;
          }
          col *= (1.0 - dim * 0.26);

          gl_FragColor = vec4(toSRGB(acesFilm(col)), 1.0);
        }
      `;

      const bindTileLocs = (prog) => ({
        aPos: gl.getAttribLocation(prog, 'aPos'),
        aNorm: gl.getAttribLocation(prog, 'aNorm'),
        aUV: gl.getAttribLocation(prog, 'aUV'),
        aPart: gl.getAttribLocation(prog, 'aPart'),
        aInstCol0: gl.getAttribLocation(prog, 'aInstCol0'),
        aInstCol1: gl.getAttribLocation(prog, 'aInstCol1'),
        aInstCol2: gl.getAttribLocation(prog, 'aInstCol2'),
        aInstCol3: gl.getAttribLocation(prog, 'aInstCol3'),
        aInstCell: gl.getAttribLocation(prog, 'aInstCell'),
        aInstFlags: gl.getAttribLocation(prog, 'aInstFlags'),
        aInstAO: gl.getAttribLocation(prog, 'aInstAO'),
        uVP: gl.getUniformLocation(prog, 'uVP'),
        uLightVP: gl.getUniformLocation(prog, 'uLightVP'),
        uModel: gl.getUniformLocation(prog, 'uModel'),
        uCellOffset: gl.getUniformLocation(prog, 'uCellOffset'),
        uFlags: gl.getUniformLocation(prog, 'uFlags'),
        uEdgeAO: gl.getUniformLocation(prog, 'uEdgeAO'),
        uTex: gl.getUniformLocation(prog, 'uTex'),
        uShadowMap: gl.getUniformLocation(prog, 'uShadowMap'),
        uCellSize: gl.getUniformLocation(prog, 'uCellSize'),
        uBackOffset: gl.getUniformLocation(prog, 'uBackOffset'),
        uEyePos: gl.getUniformLocation(prog, 'uEyePos'),
        uLightDir: gl.getUniformLocation(prog, 'uLightDir'),
        uTime: gl.getUniformLocation(prog, 'uTime'),
        uUseShadow: gl.getUniformLocation(prog, 'uUseShadow'),
        uQuality: gl.getUniformLocation(prog, 'uQuality'),
      });

      this.tileProg = this._makeProgram(makeTileVS(this.hasInstancing), tileFS);
      this.tileLocs = bindTileLocs(this.tileProg);

      const solidVS = `
        attribute vec3 aPos;
        attribute vec3 aNorm;
        attribute vec2 aUV;
        uniform mat4 uVP;
        uniform mat4 uLightVP;
        uniform mat4 uModel;
        varying vec3 vWorldPos;
        varying vec3 vNorm;
        varying vec2 vUV;
        varying vec4 vLightPos;
        void main() {
          vec4 wp = uModel * vec4(aPos, 1.0);
          vWorldPos = wp.xyz;
          vNorm = normalize(mat3(uModel[0].xyz, uModel[1].xyz, uModel[2].xyz) * aNorm);
          vUV = aUV;
          vLightPos = uLightVP * wp;
          gl_Position = uVP * wp;
        }
      `;
      const solidFS = GLSL_PREC + GLSL_PBR_COMMON + `
        varying vec3 vWorldPos;
        varying vec3 vNorm;
        varying vec2 vUV;
        varying vec4 vLightPos;
        uniform sampler2D uTex;
        uniform sampler2D uShadowMap;
        uniform float uUseTex;
        uniform vec4 uColor;
        uniform vec3 uEyePos;
        uniform vec3 uLightDir;
        uniform float uSpecPow;
        uniform float uSpecAmp;
        uniform float uSoftShadow; // 0 = lit PBR, 1 = soft oval decal, 2 = Gaussian emissive glow
        uniform float uMatType;    // 0 = lacquer, 1 = velvet felt, 2 = rose-gold metal, 3 = console plate, 4 = acrylic dome
        uniform float uUseShadow;
        uniform float uQuality;
        uniform float uPitOpen;

        void main() {
          if (uSoftShadow > 1.5) {
            vec2 p = (vUV - 0.5) * 2.0;
            float d2 = dot(p, p);
            float a = exp(-d2 * 3.6) * smoothstep(1.0, 0.25, sqrt(d2)) * uColor.a;
            gl_FragColor = vec4(uColor.rgb, a);
            return;
          }
          if (uSoftShadow > 0.5) {
            vec2 p = (vUV - 0.5) * 2.0;
            float d = length(p);
            float a = smoothstep(1.0, 0.18, d) * uColor.a;
            gl_FragColor = vec4(uColor.rgb, a);
            return;
          }

          vec3 N = normalize(vNorm);
          vec3 V = normalize(uEyePos - vWorldPos);
          vec3 Lkey = normalize(uLightDir);
          vec3 Lfill = normalize(vec3(-0.65, 0.52, -0.35));
          vec3 H = normalize(Lkey + V);

          vec4 tex = uUseTex > 0.5 ? texture2D(uTex, vUV) : vec4(1.0);
          vec3 baseSrgb = tex.rgb * uColor.rgb;
          float ao = 1.0;
          float metallic = 0.0;
          float alpha = tex.a * uColor.a;
          float specPow = uSpecPow;
          float specAmp = uSpecAmp;
          vec3 emissive = vec3(0.0);
          float velvetSheen = 0.0;

          if (uMatType > 0.5 && uMatType < 1.5) {
            // Velvet felt: woven twill micro-bump, matte roughness, richer rose-velvet depth, pit & rail corner AO!
            if (uQuality > 0.5) {
              float distFade = 1.0 - smoothstep(14.0, 32.0, length(uEyePos - vWorldPos));
              vec2 wp = vWorldPos.xz;
              float wx = sin(wp.x * 26.0 + wp.y * 8.0) * 0.5;
              float wz = sin(wp.y * 26.0 - wp.x * 6.0) * 0.5;
              float grain = (hash21(floor(wp * 18.0)) - 0.5) * 0.85;
              N = normalize(N + vec3((wx + grain) * 0.068 * distFade, 0.0, (wz - grain) * 0.068 * distFade));
            }
            float rPool = length(vUV - 0.5);
            baseSrgb *= vec3(0.94, 0.79, 0.86) * mix(1.03, 0.78, smoothstep(0.06, 0.72, rPool));
            // Cabinet rail perimeter & 4-corner AO
            float edgeMax = max(abs(vWorldPos.x), abs(vWorldPos.z));
            float railAO = smoothstep(8.2, 9.68, edgeMax);
            float cornerAO = smoothstep(7.8, 9.65, abs(vWorldPos.x)) * smoothstep(7.8, 9.65, abs(vWorldPos.z));
            ao *= (1.0 - railAO * 0.24 - cornerAO * 0.16);
            // Recessed center elevator pit crevice AO
            float pitEdge = max(abs(vWorldPos.x), abs(vWorldPos.z));
            float pitRing = smoothstep(2.20, 1.72, pitEdge) * smoothstep(1.38, 1.66, pitEdge);
            ao *= (1.0 - pitRing * (0.16 + 0.34 * uPitOpen));
            velvetSheen = 0.13;
          } else if (uMatType > 1.5 && uMatType < 2.5) {
            // Satin brushed rose-gold metallic trim (no high-frequency diagonal aliasing!)
            metallic = 0.72;
            float brush = (sin(vWorldPos.x * 9.0) * cos(vWorldPos.z * 9.0) * 0.5 + 0.5);
            specPow = mix(78.0, 118.0, brush);
            specAmp = mix(0.52, 0.66, brush);
          } else if (uMatType > 2.5 && uMatType < 3.5) {
            // PEONY AUTO console plate: recessed dice-well AO + emissive pink turn LED boost!
            float cd = length((vUV - 0.5) * 2.0);
            ao *= (1.0 - smoothstep(0.40, 0.56, cd) * smoothstep(0.68, 0.52, cd) * 0.18);
            // Boost only the bright illuminated pink turn LED pixels into crisp HDR glow
            float isLedPink = smoothstep(0.84, 0.95, baseSrgb.r) * smoothstep(0.58, 0.34, baseSrgb.g) * smoothstep(0.46, 0.62, baseSrgb.b);
            emissive += vec3(1.35, 0.20, 0.58) * isLedPink * 0.85;
          } else if (uMatType > 3.5) {
            // Crystal-clear curved acrylic dice dome (sharp Fresnel rim + twin glints, clear center!)
            float ndvD = max(dot(N, V), 0.0);
            float fD = schlickF(ndvD, 0.04);
            float sp1 = pow(max(dot(N, H), 0.0001), 190.0);
            vec3 H2 = normalize(normalize(vec3(-0.55, 0.72, -0.42)) + V);
            float sp2 = pow(max(dot(N, H2), 0.0001), 110.0);
            vec3 colD = vec3(1.0, 0.96, 0.98) * (0.10 + 1.55 * sp1 + 0.72 * sp2) + vec3(1.0, 0.86, 0.93) * fD * 1.05;
            float alphaD = clamp(0.02 + fD * 0.44 + sp1 * 0.55 + sp2 * 0.24, 0.0, 0.72);
            gl_FragColor = vec4(toSRGB(acesFilm(colD)), alphaD);
            return;
          } else {
            // Cabinet rails & lacquer pedestal: corner seam AO
            float cx = smoothstep(8.9, 10.6, abs(vWorldPos.x));
            float cz = smoothstep(8.9, 10.6, abs(vWorldPos.z));
            ao *= (1.0 - cx * cz * 0.16);
          }

          vec3 baseCol = toLinear(baseSrgb);
          float ndl = max(dot(N, Lkey), 0.0);
          float ndv = max(dot(N, V), 0.0);
          float dFill = max(dot(N, Lfill), 0.0);
          float hemi = 0.5 + 0.5 * N.y;

          float shadow = (uUseShadow > 0.5) ? sampleShadow(uShadowMap, vLightPos, ndl, uQuality) : 1.0;
          float keyVis = mix(0.45, 1.0, shadow);

          float spec = pow(max(dot(N, H), 0.0001), specPow);
          float clearcoat = pow(max(dot(N, H), 0.0001), specPow * 2.3) * 0.34;
          vec3 f0 = mix(vec3(0.042), baseCol, metallic);
          vec3 F = schlickF3(ndv, f0);
          float sheen = pow(clamp(1.0 - ndv, 0.0, 1.0), 2.8) * velvetSheen;

          vec3 diffAlb = baseCol * (1.0 - metallic * 0.72);
          vec3 amb = mix(vec3(0.55, 0.38, 0.48), vec3(1.0, 0.94, 0.96), hemi);
          vec3 col = diffAlb * amb * 0.45 * ao
            + diffAlb * vec3(0.96, 0.89, 0.83) * ndl * 0.60 * keyVis
            + diffAlb * vec3(0.84, 0.78, 0.94) * dFill * 0.16 * ao
            + mix(vec3(0.98, 0.93, 0.91), baseCol, metallic) * (spec + clearcoat) * (specAmp * 0.86) * keyVis
            + vec3(1.0, 0.85, 0.92) * (F * (specAmp * 0.36) + sheen * ao)
            + emissive;

          gl_FragColor = vec4(toSRGB(acesFilm(col)), alpha);
        }
      `;
      this.solidProg = this._makeProgram(solidVS, solidFS);
      this.solidLocs = {
        aPos: gl.getAttribLocation(this.solidProg, 'aPos'),
        aNorm: gl.getAttribLocation(this.solidProg, 'aNorm'),
        aUV: gl.getAttribLocation(this.solidProg, 'aUV'),
        uVP: gl.getUniformLocation(this.solidProg, 'uVP'),
        uLightVP: gl.getUniformLocation(this.solidProg, 'uLightVP'),
        uModel: gl.getUniformLocation(this.solidProg, 'uModel'),
        uTex: gl.getUniformLocation(this.solidProg, 'uTex'),
        uShadowMap: gl.getUniformLocation(this.solidProg, 'uShadowMap'),
        uUseTex: gl.getUniformLocation(this.solidProg, 'uUseTex'),
        uColor: gl.getUniformLocation(this.solidProg, 'uColor'),
        uEyePos: gl.getUniformLocation(this.solidProg, 'uEyePos'),
        uLightDir: gl.getUniformLocation(this.solidProg, 'uLightDir'),
        uSpecPow: gl.getUniformLocation(this.solidProg, 'uSpecPow'),
        uSpecAmp: gl.getUniformLocation(this.solidProg, 'uSpecAmp'),
        uSoftShadow: gl.getUniformLocation(this.solidProg, 'uSoftShadow'),
        uMatType: gl.getUniformLocation(this.solidProg, 'uMatType'),
        uUseShadow: gl.getUniformLocation(this.solidProg, 'uUseShadow'),
        uQuality: gl.getUniformLocation(this.solidProg, 'uQuality'),
        uPitOpen: gl.getUniformLocation(this.solidProg, 'uPitOpen'),
      };

      // Minimal shadow depth-pass shaders (instanced tiles + solid casters)
      const shadowFS = GLSL_PREC + `void main() { gl_FragColor = vec4(1.0); }`;
      const shadowTileVS = this.hasInstancing ? `
        attribute vec3 aPos;
        attribute vec4 aInstCol0;
        attribute vec4 aInstCol1;
        attribute vec4 aInstCol2;
        attribute vec4 aInstCol3;
        uniform mat4 uLightVP;
        void main() {
          mat4 model = mat4(aInstCol0, aInstCol1, aInstCol2, aInstCol3);
          gl_Position = uLightVP * (model * vec4(aPos, 1.0));
        }
      ` : `
        attribute vec3 aPos;
        uniform mat4 uLightVP;
        uniform mat4 uModel;
        void main() {
          gl_Position = uLightVP * (uModel * vec4(aPos, 1.0));
        }
      `;
      this.shadowTileProg = this._makeProgram(shadowTileVS, shadowFS);
      this.shadowTileLocs = {
        aPos: gl.getAttribLocation(this.shadowTileProg, 'aPos'),
        aInstCol0: gl.getAttribLocation(this.shadowTileProg, 'aInstCol0'),
        aInstCol1: gl.getAttribLocation(this.shadowTileProg, 'aInstCol1'),
        aInstCol2: gl.getAttribLocation(this.shadowTileProg, 'aInstCol2'),
        aInstCol3: gl.getAttribLocation(this.shadowTileProg, 'aInstCol3'),
        uLightVP: gl.getUniformLocation(this.shadowTileProg, 'uLightVP'),
        uModel: gl.getUniformLocation(this.shadowTileProg, 'uModel'),
      };
      const shadowSolidVS = `
        attribute vec3 aPos;
        uniform mat4 uLightVP;
        uniform mat4 uModel;
        void main() {
          gl_Position = uLightVP * (uModel * vec4(aPos, 1.0));
        }
      `;
      this.shadowSolidProg = this._makeProgram(shadowSolidVS, shadowFS);
      this.shadowSolidLocs = {
        aPos: gl.getAttribLocation(this.shadowSolidProg, 'aPos'),
        uLightVP: gl.getUniformLocation(this.shadowSolidProg, 'uLightVP'),
        uModel: gl.getUniformLocation(this.shadowSolidProg, 'uModel'),
      };

      // Instanced soft oval contact shadow shader for Fast mode (1 draw call instead of ~120!)
      if (this.hasInstancing) {
        const ovalVS = `
          attribute vec3 aPos;
          attribute vec2 aUV;
          attribute vec4 aInstCol0;
          attribute vec4 aInstCol1;
          attribute vec4 aInstCol2;
          attribute vec4 aInstCol3;
          attribute float aInstAlpha;
          uniform mat4 uVP;
          varying vec2 vUV;
          varying float vAlpha;
          void main() {
            mat4 model = mat4(aInstCol0, aInstCol1, aInstCol2, aInstCol3);
            vUV = aUV;
            vAlpha = aInstAlpha;
            gl_Position = uVP * (model * vec4(aPos, 1.0));
          }
        `;
        const ovalFS = GLSL_PREC + `
          varying vec2 vUV;
          varying float vAlpha;
          void main() {
            float d = length((vUV - 0.5) * 2.0);
            gl_FragColor = vec4(0.34, 0.09, 0.19, smoothstep(1.0, 0.18, d) * vAlpha);
          }
        `;
        this.ovalInstProg = this._makeProgram(ovalVS, ovalFS);
        this.ovalInstLocs = {
          aPos: gl.getAttribLocation(this.ovalInstProg, 'aPos'),
          aUV: gl.getAttribLocation(this.ovalInstProg, 'aUV'),
          aInstCol0: gl.getAttribLocation(this.ovalInstProg, 'aInstCol0'),
          aInstCol1: gl.getAttribLocation(this.ovalInstProg, 'aInstCol1'),
          aInstCol2: gl.getAttribLocation(this.ovalInstProg, 'aInstCol2'),
          aInstCol3: gl.getAttribLocation(this.ovalInstProg, 'aInstCol3'),
          aInstAlpha: gl.getAttribLocation(this.ovalInstProg, 'aInstAlpha'),
          uVP: gl.getUniformLocation(this.ovalInstProg, 'uVP'),
        };
      }
    }

    _buildRoundedTileMesh() {
      // Real 2-tone rounded-chamfer Mahjong tile: W=0.88, H=1.20, D=0.56
      // Front face (+Z) = ivory artwork (part 1)
      // Ivory sides (part 0)
      // Pink back sides/chamfer (part 3) + Pink back face with peony emblem (-Z, part 2)
      const verts = []; // [x,y,z, nx,ny,nz, u,v, part]
      const idx = [];
      const W = 0.88, H = 1.20, D = 0.56;
      const hw = W * 0.5, hh = H * 0.5, hd = D * 0.5;
      const cr = 0.11; // corner radius

      const pushV = (x, y, z, nx, ny, nz, u, v, part) => {
        verts.push(x, y, z, nx, ny, nz, u, v, part);
        return (verts.length / 9) - 1;
      };

      // Rounded rect outline CCW (24 points)
      const outline = [];
      const segs = 5;
      const corners = [
        [hw - cr, hh - cr, 0, Math.PI * 0.5],
        [-hw + cr, hh - cr, Math.PI * 0.5, Math.PI],
        [-hw + cr, -hh + cr, Math.PI, Math.PI * 1.5],
        [hw - cr, -hh + cr, Math.PI * 1.5, Math.PI * 2],
      ];
      for (const [cx, cy, a0, a1] of corners) {
        for (let s = 0; s <= segs; s++) {
          const a = a0 + ((a1 - a0) * s) / segs;
          outline.push([cx + Math.cos(a) * cr, cy + Math.sin(a) * cr, Math.cos(a), Math.sin(a)]);
        }
      }
      const N = outline.length;

      // Cross-section profile rings from back (-hd) to front (+hd): [scaleXY, z, part]
      const rings = [
        [0.91, -hd,       3], // back flat edge
        [1.00, -hd + 0.055, 3], // back chamfer
        [1.00, -0.07,     3], // pink/ivory seam (back side)
        [1.00, -0.07,     0], // ivory side start
        [1.00,  hd - 0.06, 0], // front chamfer start
        [0.91,  hd,       0], // front flat edge
      ];

      // Build side strips
      for (let ri = 0; ri < rings.length - 1; ri++) {
        if (ri === 2) continue; // sharp color split between pink layer & ivory layer
        const [s0, z0, p0] = rings[ri];
        const [s1, z1] = rings[ri + 1];
        const nz = (ri === 0) ? -0.68 : (ri === 4 ? 0.68 : 0.0);
        const nxy = (ri === 0 || ri === 4) ? 0.73 : 1.0;

        for (let i = 0; i < N; i++) {
          const j = (i + 1) % N;
          const a = outline[i], b = outline[j];
          const v0 = pushV(a[0] * s0, a[1] * s0, z0, a[2] * nxy, a[3] * nxy, nz, 0, 0, p0);
          const v1 = pushV(b[0] * s0, b[1] * s0, z0, b[2] * nxy, b[3] * nxy, nz, 0, 0, p0);
          const v2 = pushV(b[0] * s1, b[1] * s1, z1, b[2] * nxy, b[3] * nxy, nz, 0, 0, p0);
          const v3 = pushV(a[0] * s1, a[1] * s1, z1, a[2] * nxy, a[3] * nxy, nz, 0, 0, p0);
          idx.push(v0, v1, v2, v0, v2, v3);
        }
      }

      // Front face (+Z, part = 1) with clean UV mapping to atlas cell
      const fCenter = pushV(0, 0, hd, 0, 0, 1, 0.5, 0.5, 1);
      const fStart = verts.length / 9;
      for (let i = 0; i < N; i++) {
        const px = outline[i][0] * 0.91;
        const py = outline[i][1] * 0.91;
        const u = clamp(0.5 + px / (W * 0.92), 0.02, 0.98);
        const v = clamp(0.5 - py / (H * 0.92), 0.02, 0.98);
        pushV(px, py, hd, 0, 0, 1, u, v, 1);
      }
      for (let i = 0; i < N; i++) {
        const j = (i + 1) % N;
        idx.push(fCenter, fStart + i, fStart + j);
      }

      // Back face (-Z, part = 2) mapped to cell 42 (blush peony emblem)
      const bCenter = pushV(0, 0, -hd, 0, 0, -1, 0.5, 0.5, 2);
      const bStart = verts.length / 9;
      for (let i = 0; i < N; i++) {
        const px = outline[i][0] * 0.91;
        const py = outline[i][1] * 0.91;
        const u = clamp(0.5 - px / (W * 0.92), 0.02, 0.98);
        const v = clamp(0.5 - py / (H * 0.92), 0.02, 0.98);
        pushV(px, py, -hd, 0, 0, -1, u, v, 2);
      }
      for (let i = 0; i < N; i++) {
        const j = (i + 1) % N;
        idx.push(bCenter, bStart + j, bStart + i);
      }

      return this._uploadMesh(verts, idx, 9);
    }

    _buildBox(w, h, d, diceUV = false) {
      const hw = w * 0.5, hh = h * 0.5, hd = d * 0.5;
      const faces = [
        // normal, 4 corners CCW, faceIndex (1..6)
        [[0, 0, 1],  [[-hw,-hh, hd],[ hw,-hh, hd],[ hw, hh, hd],[-hw, hh, hd]], 1],
        [[0, 0,-1],  [[ hw,-hh,-hd],[-hw,-hh,-hd],[-hw, hh,-hd],[ hw, hh,-hd]], 6],
        [[0, 1, 0],  [[-hw, hh, hd],[ hw, hh, hd],[ hw, hh,-hd],[-hw, hh,-hd]], 2],
        [[0,-1, 0],  [[-hw,-hh,-hd],[ hw,-hh,-hd],[ hw,-hh, hd],[-hw,-hh, hd]], 5],
        [[1, 0, 0],  [[ hw,-hh, hd],[ hw,-hh,-hd],[ hw, hh,-hd],[ hw, hh, hd]], 3],
        [[-1,0, 0],  [[-hw,-hh,-hd],[-hw,-hh, hd],[-hw, hh, hd],[-hw, hh,-hd]], 4],
      ];
      const verts = [], idx = [];
      const uvs = [[0,1],[1,1],[1,0],[0,0]];
      faces.forEach(([n, cs, fi], k) => {
        const base = k * 4;
        for (let i = 0; i < 4; i++) {
          let u = uvs[i][0], v = uvs[i][1];
          if (diceUV) {
            const col = (fi - 1) % 3, row = Math.floor((fi - 1) / 3);
            u = (col + u) / 3;
            v = (row + v) / 2;
          }
          verts.push(cs[i][0], cs[i][1], cs[i][2], n[0], n[1], n[2], u, v);
        }
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      });
      return this._uploadMesh(verts, idx, 8);
    }

    _buildPlane(w, d) {
      const hw = w * 0.5, hd = d * 0.5;
      const verts = [
        -hw, 0, -hd,  0, 1, 0,  0, 0,
         hw, 0, -hd,  0, 1, 0,  1, 0,
         hw, 0,  hd,  0, 1, 0,  1, 1,
        -hw, 0,  hd,  0, 1, 0,  0, 1,
      ];
      return this._uploadMesh(verts, [0, 3, 2, 0, 2, 1], 8);
    }

    _uploadMesh(verts, idx, stride) {
      const gl = this.gl;
      const vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
      const ibo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
      return { vbo, ibo, count: idx.length, stride: stride * 4 };
    }

    _buildQuadXY(w, h) {
      const hw = w * 0.5, hh = h * 0.5;
      const verts = [
        -hw, -hh, 0,  0, 0, 1,  0, 1,
         hw, -hh, 0,  0, 0, 1,  1, 1,
         hw,  hh, 0,  0, 0, 1,  1, 0,
        -hw,  hh, 0,  0, 0, 1,  0, 0,
      ];
      return this._uploadMesh(verts, [0, 1, 2, 0, 2, 3], 8);
    }

    _buildDomeMesh(radius = 0.80, height = 0.56, slices = 16, stacks = 6) {
      // Smooth low-poly curved acrylic dome cap over the 3D dice!
      const verts = [], idx = [];
      for (let st = 0; st <= stacks; st++) {
        const phi = (st / stacks) * (Math.PI * 0.46);
        const y = Math.cos(phi) * height;
        const r = Math.sin(phi) * radius;
        const ny = Math.cos(phi) / Math.max(height, 0.001);
        const nr = Math.sin(phi) / Math.max(radius, 0.001);
        const nl = Math.hypot(nr, ny) || 1;
        for (let sl = 0; sl <= slices; sl++) {
          const theta = (sl / slices) * Math.PI * 2;
          const ct = Math.cos(theta), stt = Math.sin(theta);
          verts.push(r * ct, y, r * stt, (nr * ct) / nl, ny / nl, (nr * stt) / nl, sl / slices, st / stacks);
        }
      }
      const stride = slices + 1;
      for (let st = 0; st < stacks; st++) {
        for (let sl = 0; sl < slices; sl++) {
          const a = st * stride + sl;
          const b = a + 1;
          const c = a + stride;
          const d = c + 1;
          idx.push(a, b, d, a, d, c);
        }
      }
      return this._uploadMesh(verts, idx, 8);
    }

    _initMeshes() {
      this.tileMesh = this._buildRoundedTileMesh();
      this.boxMesh = this._buildBox(1, 1, 1, false);
      this.diceMesh = this._buildBox(0.46, 0.46, 0.46, true);
      this.planeMesh = this._buildPlane(1, 1);
      this.quadXYMesh = this._buildQuadXY(1, 1);
      this.domeMesh = this._buildDomeMesh(0.84, 0.56, 16, 6);
    }

    _initInstanceBuffers() {
      if (!this.hasInstancing) return;
      const gl = this.gl;
      this._instColBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this._instColBuf);
      gl.bufferData(gl.ARRAY_BUFFER, this._instCols.byteLength, gl.DYNAMIC_DRAW);

      this._instCellBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this._instCellBuf);
      gl.bufferData(gl.ARRAY_BUFFER, this._instCell.byteLength, gl.DYNAMIC_DRAW);

      this._instFlagBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this._instFlagBuf);
      gl.bufferData(gl.ARRAY_BUFFER, this._instFlags.byteLength, gl.DYNAMIC_DRAW);

      this._instAOBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this._instAOBuf);
      gl.bufferData(gl.ARRAY_BUFFER, this._instAO.byteLength, gl.DYNAMIC_DRAW);

      this._shColBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this._shColBuf);
      gl.bufferData(gl.ARRAY_BUFFER, this._shCols.byteLength, gl.DYNAMIC_DRAW);

      this._shAlphaBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this._shAlphaBuf);
      gl.bufferData(gl.ARRAY_BUFFER, this._shAlpha.byteLength, gl.DYNAMIC_DRAW);
    }

    _bindSolidAttribs(mesh, locs) {
      const gl = this.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vbo);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.ibo);
      gl.enableVertexAttribArray(locs.aPos);
      gl.vertexAttribPointer(locs.aPos, 3, gl.FLOAT, false, mesh.stride, 0);
      if (locs.aNorm >= 0) {
        gl.enableVertexAttribArray(locs.aNorm);
        gl.vertexAttribPointer(locs.aNorm, 3, gl.FLOAT, false, mesh.stride, 12);
      }
      if (locs.aUV >= 0) {
        gl.enableVertexAttribArray(locs.aUV);
        gl.vertexAttribPointer(locs.aUV, 2, gl.FLOAT, false, mesh.stride, 24);
      }
    }

    _bindTileAttribs(locs, includeInstanced) {
      const gl = this.gl;
      const m = this.tileMesh;
      gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ibo);
      gl.enableVertexAttribArray(locs.aPos);
      gl.vertexAttribPointer(locs.aPos, 3, gl.FLOAT, false, m.stride, 0);
      if (locs.aNorm >= 0) {
        gl.enableVertexAttribArray(locs.aNorm);
        gl.vertexAttribPointer(locs.aNorm, 3, gl.FLOAT, false, m.stride, 12);
      }
      if (locs.aUV >= 0) {
        gl.enableVertexAttribArray(locs.aUV);
        gl.vertexAttribPointer(locs.aUV, 2, gl.FLOAT, false, m.stride, 24);
      }
      if (locs.aPart >= 0) {
        gl.enableVertexAttribArray(locs.aPart);
        gl.vertexAttribPointer(locs.aPart, 1, gl.FLOAT, false, m.stride, 32);
      }
      if (includeInstanced && this.hasInstancing) {
        gl.bindBuffer(gl.ARRAY_BUFFER, this._instColBuf);
        const cols = [locs.aInstCol0, locs.aInstCol1, locs.aInstCol2, locs.aInstCol3];
        for (let c = 0; c < 4; c++) {
          if (cols[c] >= 0) {
            gl.enableVertexAttribArray(cols[c]);
            gl.vertexAttribPointer(cols[c], 4, gl.FLOAT, false, 64, c * 16);
            this._attribDivisor(cols[c], 1);
          }
        }
        if (locs.aInstCell >= 0) {
          gl.bindBuffer(gl.ARRAY_BUFFER, this._instCellBuf);
          gl.enableVertexAttribArray(locs.aInstCell);
          gl.vertexAttribPointer(locs.aInstCell, 2, gl.FLOAT, false, 8, 0);
          this._attribDivisor(locs.aInstCell, 1);
        }
        if (locs.aInstFlags >= 0) {
          gl.bindBuffer(gl.ARRAY_BUFFER, this._instFlagBuf);
          gl.enableVertexAttribArray(locs.aInstFlags);
          gl.vertexAttribPointer(locs.aInstFlags, 4, gl.FLOAT, false, 16, 0);
          this._attribDivisor(locs.aInstFlags, 1);
        }
        if (locs.aInstAO >= 0) {
          gl.bindBuffer(gl.ARRAY_BUFFER, this._instAOBuf);
          gl.enableVertexAttribArray(locs.aInstAO);
          gl.vertexAttribPointer(locs.aInstAO, 2, gl.FLOAT, false, 8, 0);
          this._attribDivisor(locs.aInstAO, 1);
        }
      }
    }

    _initVAOs() {
      this._vaos = {};
      if (!this.isWebGL2 && !this.vaoExt) return;
      const makeSolidVAO = (key, mesh, locs) => {
        const vao = this._createVAO();
        this._bindVAO(vao);
        this._bindSolidAttribs(mesh, locs);
        this._vaos[key] = vao;
      };
      makeSolidVAO('box', this.boxMesh, this.solidLocs);
      makeSolidVAO('dice', this.diceMesh, this.solidLocs);
      makeSolidVAO('plane', this.planeMesh, this.solidLocs);
      makeSolidVAO('quadXY', this.quadXYMesh, this.solidLocs);
      makeSolidVAO('dome', this.domeMesh, this.solidLocs);
      makeSolidVAO('sBox', this.boxMesh, this.shadowSolidLocs);
      makeSolidVAO('sDice', this.diceMesh, this.shadowSolidLocs);

      const tVao = this._createVAO();
      this._bindVAO(tVao);
      this._bindTileAttribs(this.tileLocs, this.hasInstancing);
      this._vaos.tile = tVao;

      const stVao = this._createVAO();
      this._bindVAO(stVao);
      this._bindTileAttribs(this.shadowTileLocs, this.hasInstancing);
      this._vaos.sTile = stVao;

      if (this.hasInstancing && this.ovalInstProg) {
        const oVao = this._createVAO();
        this._bindVAO(oVao);
        const gl = this.gl;
        const pm = this.planeMesh;
        const oL = this.ovalInstLocs;
        gl.bindBuffer(gl.ARRAY_BUFFER, pm.vbo);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, pm.ibo);
        gl.enableVertexAttribArray(oL.aPos);
        gl.vertexAttribPointer(oL.aPos, 3, gl.FLOAT, false, pm.stride, 0);
        gl.enableVertexAttribArray(oL.aUV);
        gl.vertexAttribPointer(oL.aUV, 2, gl.FLOAT, false, pm.stride, 24);
        gl.bindBuffer(gl.ARRAY_BUFFER, this._shColBuf);
        const cols = [oL.aInstCol0, oL.aInstCol1, oL.aInstCol2, oL.aInstCol3];
        for (let c = 0; c < 4; c++) {
          gl.enableVertexAttribArray(cols[c]);
          gl.vertexAttribPointer(cols[c], 4, gl.FLOAT, false, 64, c * 16);
          this._attribDivisor(cols[c], 1);
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, this._shAlphaBuf);
        gl.enableVertexAttribArray(oL.aInstAlpha);
        gl.vertexAttribPointer(oL.aInstAlpha, 1, gl.FLOAT, false, 4, 0);
        this._attribDivisor(oL.aInstAlpha, 1);
        this._vaos.ovalInst = oVao;
      }

      this._bindVAO(null);
      this._activeSolidKey = '';
    }

    _initShadowMap() {
      const gl = this.gl;
      // 1x1 white dummy texture keeps sampler2D valid when shadows are disabled
      this.dummyTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.dummyTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

      if (!this.isWebGL2 && !this.depthTexExt) {
        this.shadowSupported = false;
        return;
      }
      try {
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        if (this.isWebGL2) {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT16, this.shadowSize, this.shadowSize, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_SHORT, null);
        } else {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT, this.shadowSize, this.shadowSize, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_SHORT, null);
        }
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

        const fbo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
        if (this.isWebGL2 && gl.drawBuffers) gl.drawBuffers([gl.NONE]);
        if (this.isWebGL2 && gl.readBuffer) gl.readBuffer(gl.NONE);
        const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        if (status === gl.FRAMEBUFFER_COMPLETE) {
          this.shadowFbo = fbo;
          this.shadowTex = tex;
          this.shadowSupported = true;
        } else {
          gl.deleteFramebuffer(fbo);
          gl.deleteTexture(tex);
        }
      } catch (_) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        this.shadowSupported = false;
      }
    }

    _makeTexture(canvas, clampEdge = true) {
      const gl = this.gl;
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      if (clampEdge) {
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      }
      gl.generateMipmap(gl.TEXTURE_2D);
      return tex;
    }

    _initTextures() {
      rebuildTileAtlas();
      updateConsoleTexture(0, 144, false, 1, 1);
      this.atlasTex = this._makeTexture(tileAtlasCanvas, true);
      this.feltTex = this._makeTexture(buildFeltTexture(), true);
      this.diceTex = this._makeTexture(buildDiceTexture(), true);
      this.consoleTex = this._makeTexture(consoleCanvas, true);
    }

    refreshAtlasTexture() {
      const gl = this.gl;
      rebuildTileAtlas();
      gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tileAtlasCanvas);
      gl.generateMipmap(gl.TEXTURE_2D);
    }

    refreshConsoleTexture(activeSeat, remaining, isShuffling, diceA, diceB) {
      if (!updateConsoleTexture(activeSeat, remaining, isShuffling, diceA, diceB)) return;
      const gl = this.gl;
      gl.bindTexture(gl.TEXTURE_2D, this.consoleTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, consoleCanvas);
      gl.generateMipmap(gl.TEXTURE_2D);
    }

    resize() {
      const cap = this.graphicsMode === 'high' ? 1.75 : 1.25;
      const dpr = Math.min(window.devicePixelRatio || 1, cap);
      const w = Math.floor(window.innerWidth * dpr);
      const h = Math.floor(window.innerHeight * dpr);
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
      this.height = window.innerHeight;
      this.gl.viewport(0, 0, w, h);
      this.aspect = w / Math.max(h, 1);
    }

    getEyePos(out) {
      const cp = Math.cos(this.camPitch);
      const target = out || this._eye;
      target[0] = this.camTarget[0] + Math.sin(this.camYaw) * cp * this.camDist;
      target[1] = this.camTarget[1] + Math.sin(this.camPitch) * this.camDist;
      target[2] = this.camTarget[2] + Math.cos(this.camYaw) * cp * this.camDist;
      return target;
    }

    screenRay(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ny = 1 - ((clientY - rect.top) / rect.height) * 2;
      const near = M4.transformVec4(this.invVpMat, nx, ny, -1, 1);
      const far  = M4.transformVec4(this.invVpMat, nx, ny,  1, 1);
      const o = [near[0] / near[3], near[1] / near[3], near[2] / near[3]];
      const f = [far[0] / far[3], far[1] / far[3], far[2] / far[3]];
      let dx = f[0] - o[0], dy = f[1] - o[1], dz = f[2] - o[2];
      const len = Math.hypot(dx, dy, dz) || 1;
      return { origin: o, dir: [dx / len, dy / len, dz / len] };
    }

    rayPlaneY(ray, yPlane) {
      if (Math.abs(ray.dir[1]) < 1e-5) return null;
      const t = (yPlane - ray.origin[1]) / ray.dir[1];
      if (t <= 0) return null;
      return [
        ray.origin[0] + ray.dir[0] * t,
        yPlane,
        ray.origin[2] + ray.dir[2] * t,
      ];
    }

    _drawSolid(meshKey, px, py, pz, rx, ry, rz, sx, sy, sz, color, tex = null, specPow = 32, specAmp = 0.25, softShadow = 0, matType = 0) {
      const gl = this.gl;
      const L = this.solidLocs;
      if (this._activeSolidKey !== meshKey) {
        this._activeSolidKey = meshKey;
        const vao = this._vaos[meshKey];
        if (vao) {
          this._bindVAO(vao);
        } else {
          const mesh = meshKey === 'box' ? this.boxMesh : meshKey === 'dice' ? this.diceMesh : meshKey === 'dome' ? this.domeMesh : meshKey === 'quadXY' ? this.quadXYMesh : this.planeMesh;
          this._bindSolidAttribs(mesh, L);
        }
      }
      const mesh = meshKey === 'box' ? this.boxMesh : meshKey === 'dice' ? this.diceMesh : meshKey === 'dome' ? this.domeMesh : meshKey === 'quadXY' ? this.quadXYMesh : this.planeMesh;
      this._tmpPos[0] = px; this._tmpPos[1] = py; this._tmpPos[2] = pz;
      M4.fromTRS(this.modelMat, this._tmpPos, rx, ry, rz, sx, sy, sz);
      gl.uniformMatrix4fv(L.uModel, false, this.modelMat);
      gl.uniform4f(L.uColor, color[0], color[1], color[2], color[3]);
      gl.uniform1f(L.uSpecPow, specPow);
      gl.uniform1f(L.uSpecAmp, specAmp);
      gl.uniform1f(L.uSoftShadow, softShadow);
      gl.uniform1f(L.uMatType, matType);
      if (tex) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform1i(L.uTex, 0);
        gl.uniform1f(L.uUseTex, 1.0);
      } else {
        gl.uniform1f(L.uUseTex, 0.0);
      }
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
      this.renderStats.drawCalls++;
    }

    _drawShadowSolid(meshKey, px, py, pz, rx, ry, rz, sx, sy, sz) {
      const gl = this.gl;
      const vaoKey = meshKey === 'dice' ? 'sDice' : 'sBox';
      const mesh = meshKey === 'dice' ? this.diceMesh : this.boxMesh;
      if (this._activeSolidKey !== vaoKey) {
        this._activeSolidKey = vaoKey;
        if (this._vaos[vaoKey]) this._bindVAO(this._vaos[vaoKey]);
        else this._bindSolidAttribs(mesh, this.shadowSolidLocs);
      }
      this._tmpPos[0] = px; this._tmpPos[1] = py; this._tmpPos[2] = pz;
      M4.fromTRS(this.modelMat, this._tmpPos, rx, ry, rz, sx, sy, sz);
      gl.uniformMatrix4fv(this.shadowSolidLocs.uModel, false, this.modelMat);
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
      this.renderStats.drawCalls++;
    }

    getFov() {
      const aspect = this.aspect || 1;
      return aspect < 1.25 ? clamp(0.84 + (1.25 - aspect) * 0.48, 0.84, 1.22) : 0.72;
    }

    getMinZoomDist(handHalfW = 8.0) {
      const aspect = this.aspect || 1;
      const fov = this.getFov();
      const pitch = this.targetPitch;
      const tz = this.targetCenter[2];
      const zHand = 8.95;
      const yHand = 0.72;
      const tanHalfH = Math.tan(fov * 0.5) * aspect;
      const neededDepth = handHalfW / (tanHalfH * 0.93);
      const minD = neededDepth - (tz - zHand) * Math.cos(pitch) + yHand * Math.sin(pitch);
      return clamp(minD, 14.5, 34.0);
    }

    clampZoomDist(dist) {
      const pHand = (typeof state !== 'undefined' && state && state.hands && state.hands[0]) ? state.hands[0] : null;
      const halfW = pHand && pHand.length > 0 ? Math.max(7.2, getPlayerHandMetrics().totalW * 0.5 + 0.35) : 8.0;
      const minD = this.getMinZoomDist(halfW);
      const maxD = Math.max(30.0, minD + 4.0);
      return clamp(dist, minD, maxD);
    }

    _syncActionBarBottom() {
      const bar = this._actionBarEl || (this._actionBarEl = document.getElementById('action-bar'));
      if (!bar || !bar.classList.contains('show')) return;
      const vh = this.height || window.innerHeight || 800;
      // Project top-front center of standing hand [0, 1.32, 8.70] into screen coords
      const vp = this.vpMat;
      const x = 0, y = 1.32, z = 8.70;
      const cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
      const cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
      if (!(cw > 0.01)) return;
      const sy = (1 - ((cy / cw) * 0.5 + 0.5)) * vh;
      const handTopBottomPx = vh - sy;
      const nextBottom = Math.round(clamp(handTopBottomPx + 24, 150, vh * 0.44));
      if (this._lastActionBarBottom !== nextBottom) {
        this._lastActionBarBottom = nextBottom;
        bar.style.bottom = `${nextBottom}px`;
      }
    }

    render(state, timeSec, dt = 0.016) {
      const gl = this.gl;
      const isHigh = this.graphicsMode === 'high';
      const useShadow = this.useShadows();
      this.renderStats.drawCalls = 0;
      this.renderStats.shadows = useShadow;
      this.renderStats.mode = this.graphicsMode;

      // Enforce hand-safe zoom bounds dynamically on resize / narrow panes
      this.targetDist = this.clampZoomDist(this.targetDist);

      // Frame-rate independent smooth camera interpolation (consistent across 60Hz, 120Hz ProMotion, 144Hz!)
      const camEase = 1 - Math.exp(-9.0 * dt);
      let yawGoal = this.targetYaw;
      if (state.phase === 'welcome') {
        yawGoal += Math.sin(timeSec * 0.25) * 0.18;
      }
      this.camYaw = lerp(this.camYaw, yawGoal, camEase);
      this.camPitch = lerp(this.camPitch, this.targetPitch, camEase);
      this.camDist = lerp(this.camDist, this.targetDist, camEase);
      for (let i = 0; i < 3; i++) {
        this.camTarget[i] = lerp(this.camTarget[i], this.targetCenter[i], camEase);
      }

      const eye = this.getEyePos(this._eye);
      // Subtle table rumble while automatic machine shuffles!
      const rumble = state.shuffleRumble;
      const rx = rumble ? (Math.random() - 0.5) * 0.08 * rumble : 0;
      const rz = rumble ? (Math.random() - 0.5) * 0.08 * rumble : 0;
      const bumpY = state.tableBump || 0;
      this._lookTarget[0] = this.camTarget[0] + rx;
      this._lookTarget[1] = this.camTarget[1] + bumpY;
      this._lookTarget[2] = this.camTarget[2] + rz;
      eye[1] += bumpY * 0.85;

      const aspect = this.aspect || 1;
      const fov = this.getFov();
      M4.perspective(this.projMat, fov, aspect, 0.5, 120);
      M4.lookAt(this.viewMat, eye, this._lookTarget, this._up);
      M4.multiply(this.vpMat, this.projMat, this.viewMat);
      M4.invert(this.invVpMat, this.vpMat);

      this._syncActionBarBottom();

      // Pack visible tiles once into pre-allocated staging arrays (zero allocations!)
      const tiles = state.tiles;
      let instCount = 0;
      let jinCount = 0;
      const invCols = 1 / ATLAS_COLS;
      const invRows = 1 / ATLAS_ROWS;
      const instCols = this._instCols;
      const instCell = this._instCell;
      const instFlags = this._instFlags;
      const instAO = this._instAO;
      const lidOpen = state.lidOpen;
      const lidY = 0.05 - lidOpen * 1.45;
      const lidTilt = lidOpen * 0.12;

      for (let i = 0; i < tiles.length; i++) {
        const t = tiles[i];
        if (!t.visible) continue;
        if (t.pos[1] < -1.1 && lidOpen < 0.1) continue;
        this._visibleTiles[instCount] = t;

        if (this.hasInstancing) {
          M4.fromTRS(this.modelMat, t.pos, t.rot[0], t.rot[1], t.rot[2], t.scale, t.scale, t.scale);
          instCols.set(this.modelMat, instCount * 16);
          const drawCode = t.concealed ? 42 : t.code;
          instCell[instCount * 2] = (drawCode % ATLAS_COLS) * invCols;
          instCell[instCount * 2 + 1] = Math.floor(drawCode / ATLAS_COLS) * invRows;
          const isJin = (!t.concealed && t.showJinGlow) ? 1.0 : 0.0;
          instFlags[instCount * 4] = isJin;
          instFlags[instCount * 4 + 1] = t.isSelected ? 1.0 : t.isHovered ? 0.65 : t.isLastDiscard ? 0.55 : 0.0;
          instFlags[instCount * 4 + 2] = t.isHinted ? 1.0 : 0.0;
          instFlags[instCount * 4 + 3] = t.dimAmt || 0.0;
          instAO[instCount * 2] = t._aoL || 0.0;
          instAO[instCount * 2 + 1] = t._aoR || 0.0;
        }
        if (isHigh && !t.concealed && t.showJinGlow && jinCount < 16) {
          this._jinTiles[jinCount++] = t;
        }
        instCount++;
      }
      this.renderStats.tileCount = instCount;

      if (this.hasInstancing && instCount > 0) {
        gl.bindBuffer(gl.ARRAY_BUFFER, this._instColBuf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, instCols.subarray(0, instCount * 16));
        gl.bindBuffer(gl.ARRAY_BUFFER, this._instCellBuf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, instCell.subarray(0, instCount * 2));
        gl.bindBuffer(gl.ARRAY_BUFFER, this._instFlagBuf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, instFlags.subarray(0, instCount * 4));
        gl.bindBuffer(gl.ARRAY_BUFFER, this._instAOBuf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, instAO.subarray(0, instCount * 2));
      }

      // ----- PASS 0: 1024×1024 DIRECTIONAL SHADOW MAP (High mode only!) -----
      if (useShadow) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
        gl.viewport(0, 0, this.shadowSize, this.shadowSize);
        gl.colorMask(false, false, false, false);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.POLYGON_OFFSET_FILL);
        gl.polygonOffset(1.8, 3.0);

        if (instCount > 0) {
          gl.useProgram(this.shadowTileProg);
          gl.uniformMatrix4fv(this.shadowTileLocs.uLightVP, false, this._lightVP);
          if (this.hasInstancing) {
            if (this._vaos.sTile) this._bindVAO(this._vaos.sTile);
            else this._bindTileAttribs(this.shadowTileLocs, true);
            this._drawInstanced(this.tileMesh.count, instCount);
            this.renderStats.drawCalls++;
          } else {
            this._bindTileAttribs(this.shadowTileLocs, false);
            for (let i = 0; i < instCount; i++) {
              const t = this._visibleTiles[i];
              M4.fromTRS(this.modelMat, t.pos, t.rot[0], t.rot[1], t.rot[2], t.scale, t.scale, t.scale);
              gl.uniformMatrix4fv(this.shadowTileLocs.uModel, false, this.modelMat);
              gl.drawElements(gl.TRIANGLES, this.tileMesh.count, gl.UNSIGNED_SHORT, 0);
              this.renderStats.drawCalls++;
            }
          }
        }

        // Dice & 4 cabinet rails cast crisp shadows across the felt
        gl.useProgram(this.shadowSolidProg);
        gl.uniformMatrix4fv(this.shadowSolidLocs.uLightVP, false, this._lightVP);
        this._activeSolidKey = '';
        for (let d = 0; d < 2; d++) {
          const dc = state.dice[d];
          this._drawShadowSolid('dice', dc.x, lidY + 0.325 + dc.y, dc.z, dc.rx, dc.ry, dc.rz, 1, 1, 1);
        }
        this._drawShadowSolid('box', 0, 0.20,  10.52, 0, 0, 0, 22.8, 0.58, 1.65);
        this._drawShadowSolid('box', 0, 0.20, -10.52, 0, 0, 0, 22.8, 0.58, 1.65);
        this._drawShadowSolid('box',  10.52, 0.20, 0, 0, 0, 0, 1.65, 0.58, 19.4);
        this._drawShadowSolid('box', -10.52, 0.20, 0, 0, 0, 0, 1.65, 0.58, 19.4);

        this._bindVAO(null);
        gl.disable(gl.POLYGON_OFFSET_FILL);
        gl.colorMask(true, true, true, true);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      }

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      // ----- PASS 1: TABLE CABINET, VELVET FELT, ELEVATOR PIT & DICE -----
      gl.useProgram(this.solidProg);
      const sL = this.solidLocs;
      gl.uniformMatrix4fv(sL.uVP, false, this.vpMat);
      gl.uniformMatrix4fv(sL.uLightVP, false, this._lightVP);
      gl.uniform3f(sL.uEyePos, eye[0], eye[1], eye[2]);
      gl.uniform3f(sL.uLightDir, this._lightDir[0], this._lightDir[1], this._lightDir[2]);
      gl.uniform1f(sL.uUseShadow, useShadow ? 1.0 : 0.0);
      gl.uniform1f(sL.uQuality, isHigh ? 1.0 : 0.0);
      gl.uniform1f(sL.uPitOpen, lidOpen);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, useShadow ? this.shadowTex : this.dummyTex);
      gl.uniform1i(sL.uShadowMap, 1);
      this._activeSolidKey = '';

      // Ground soft shadow under table cabinet
      gl.depthMask(false);
      this._drawSolid('plane', 0, -2.55, 0.3, 0, 0, 0, 31, 1, 31, R_CAB_SHADOW, null, 1, 0, 1.0, 0);
      gl.depthMask(true);

      // Outer blush lacquer cabinet pedestal / skirt + lower rose-gold trim base
      this._drawSolid('box', 0, -1.25, 0, 0, 0, 0, 22.8, 2.35, 22.8, R_CABINET_COL, null, 48, 0.30, 0, 0);
      this._drawSolid('box', 0, -2.35, 0, 0, 0, 0, 23.3, 0.24, 23.3, R_BASE_TRIM, null, 80, 0.55, 0, 2);

      // 4 Raised glossy strawberry-pink cabinet rails framing the velvet felt
      this._drawSolid('box', 0, 0.20,  10.52, 0, 0, 0, 22.8, 0.58, 1.65, R_RAIL_COL, null, 72, 0.42, 0, 0);
      this._drawSolid('box', 0, 0.20, -10.52, 0, 0, 0, 22.8, 0.58, 1.65, R_RAIL_COL, null, 72, 0.42, 0, 0);
      this._drawSolid('box',  10.52, 0.20, 0, 0, 0, 0, 1.65, 0.58, 19.4, R_RAIL_COL, null, 72, 0.42, 0, 0);
      this._drawSolid('box', -10.52, 0.20, 0, 0, 0, 0, 1.65, 0.58, 19.4, R_RAIL_COL, null, 72, 0.42, 0, 0);

      // Champagne rose-gold metallic inner bevel trim around the felt
      this._drawSolid('box', 0, 0.42,  9.70, 0, 0, 0, 19.65, 0.17, 0.18, R_GOLD_TRIM, null, 110, 0.65, 0, 2);
      this._drawSolid('box', 0, 0.42, -9.70, 0, 0, 0, 19.65, 0.17, 0.18, R_GOLD_TRIM, null, 110, 0.65, 0, 2);
      this._drawSolid('box',  9.70, 0.42, 0, 0, 0, 0, 0.18, 0.17, 19.4, R_GOLD_TRIM, null, 110, 0.65, 0, 2);
      this._drawSolid('box', -9.70, 0.42, 0, 0, 0, 0, 0.18, 0.17, 19.4, R_GOLD_TRIM, null, 110, 0.65, 0, 2);

      // 4 corner pearl-gold accent coasters / drink pads
      for (let i = 0; i < 4; i++) {
        const cx = R_COASTERS[i][0], cz = R_COASTERS[i][1];
        this._drawSolid('box', cx, 0.50, cz, 0, 0, 0, 1.28, 0.06, 1.28, R_COASTER_OUTER, null, 90, 0.58, 0, 2);
        this._drawSolid('box', cx, 0.54, cz, 0, 0, 0, 0.96, 0.04, 0.96, R_COASTER_INNER, null, 40, 0.22, 0, 0);
      }

      // Main pink velvet felt surface (receives directional shadow map + twill micro-bump + pit/rail AO!)
      this._drawSolid('plane', 0, -0.01, 0, 0, 0, 0, 19.35, 1, 19.35, R_WHITE, this.feltTex, 8, 0.04, 0, 1);

      // Dark interior pit mouth (visible when lid drops/opens!)
      if (lidOpen > 0.01) {
        this._drawSolid('box', 0, -0.02, 0, 0, 0, 0, 3.65, 0.08, 3.65, R_PIT_COL, null, 8, 0.02, 0, 0);
      }

      // 4 moving wall elevator door strips
      const slotDip = -0.14 * state.wallSlotOpen;
      if (state.wallSlotOpen > 0.02) {
        const sy = slotDip * 0.25 + 0.002;
        this._drawSolid('box', 0, sy,  6.05, 0, 0, 0, 12.1, 0.04, 0.82, R_SLOT_OPEN_COL, null, 12, 0.04, 0, 0);
        this._drawSolid('box', 0, sy, -6.05, 0, 0, 0, 12.1, 0.04, 0.82, R_SLOT_OPEN_COL, null, 12, 0.04, 0, 0);
        this._drawSolid('box',  6.05, sy, 0, 0, 0, 0, 0.82, 0.04, 12.1, R_SLOT_OPEN_COL, null, 12, 0.04, 0, 0);
        this._drawSolid('box', -6.05, sy, 0, 0, 0, 0, 0.82, 0.04, 12.1, R_SLOT_OPEN_COL, null, 12, 0.04, 0, 0);
      } else {
        this._drawSolid('box', 0, -0.005,  6.05, 0, 0, 0, 11.9, 0.01, 0.72, R_SLOT_SHUT_COL, null, 8, 0.04, 0, 0);
        this._drawSolid('box', 0, -0.005, -6.05, 0, 0, 0, 11.9, 0.01, 0.72, R_SLOT_SHUT_COL, null, 8, 0.04, 0, 0);
        this._drawSolid('box',  6.05, -0.005, 0, 0, 0, 0, 0.72, 0.01, 11.9, R_SLOT_SHUT_COL, null, 8, 0.04, 0, 0);
        this._drawSolid('box', -6.05, -0.005, 0, 0, 0, 0, 0.72, 0.01, 11.9, R_SLOT_SHUT_COL, null, 8, 0.04, 0, 0);
      }

      // Elevating Center Console Plate
      this._drawSolid('box', 0, lidY, 0, lidTilt, 0, 0, 3.45, 0.18, 3.45, R_CONSOLE_BODY, null, 58, 0.34, 0, 0);
      this._drawSolid('plane', 0, lidY + 0.095, 0, lidTilt, 0, 0, 3.42, 1, 3.42, R_WHITE, this.consoleTex, 75, 0.34, 0, 3);

      // 2 Real 3D Tumbling Dice inside the console acrylic dome
      for (let d = 0; d < 2; d++) {
        const dc = state.dice[d];
        this._drawSolid('dice', dc.x, lidY + 0.325 + dc.y, dc.z, dc.rx, dc.ry, dc.rz, 1, 1, 1, R_WHITE, this.diceTex, 96, 0.44, 0, 0);
      }

      // Drop-zone glow while dragging a tile to discard
      if (state.dragDiscardHighlight > 0.01) {
        const pulse = 0.65 + 0.35 * Math.sin(timeSec * 8.0);
        const src = state.dragDiscardBlocked ? R_DROP_BLOCK : R_DROP_OK;
        this._colorTmp[0] = src[0]; this._colorTmp[1] = src[1]; this._colorTmp[2] = src[2];
        this._colorTmp[3] = src[3] * state.dragDiscardHighlight * pulse;
        gl.depthMask(false);
        this._drawSolid('plane', 0, 0.025, 2.8, 0, 0, 0, 7.4, 1, 4.4, this._colorTmp, null, 1, 0, 1.0, 0);
        gl.depthMask(true);
      }

      // Pulsing pink spotlight halo under the newest discarded tile
      if (state.lastDiscardTile && state.lastDiscardTile.visible && state.lastDiscardTile.zone === 'discard') {
        const ld = state.lastDiscardTile;
        const p = 0.65 + 0.35 * Math.sin(timeSec * 5.8);
        const hs = 1.0 + 0.10 * Math.sin(timeSec * 5.8);
        this._colorTmp[0] = R_DISCARD_HALO[0]; this._colorTmp[1] = R_DISCARD_HALO[1]; this._colorTmp[2] = R_DISCARD_HALO[2];
        this._colorTmp[3] = R_DISCARD_HALO[3] * p;
        gl.depthMask(false);
        this._drawSolid('plane', ld.pos[0], 0.022, ld.pos[2], 0, ld.rot[1], 0, 1.22 * hs, 1, 1.48 * hs, this._colorTmp, null, 1, 0, 2.0, 0);
        gl.depthMask(true);
      }

      // Fallback oval contact shadows ONLY when Fast mode or shadow maps are unsupported (1 instanced draw!)
      if (!useShadow) {
        gl.depthMask(false);
        if (this.hasInstancing && this.ovalInstProg && this._vaos.ovalInst) {
          let shCount = 0;
          for (let i = 0; i < instCount; i++) {
            const t = this._visibleTiles[i];
            if (t.pos[1] < -0.55 || (t.zone === 'wall' && t.pos[1] > 0.45)) continue;
            const h = Math.max(0, t.pos[1]);
            const s = t.scale * (1.0 + h * 0.14);
            this._shPos[0] = t.pos[0] + h * 0.09;
            this._shPos[2] = t.pos[2] + h * 0.11;
            M4.fromTRS(this.modelMat, this._shPos, 0, t.rot[1], 0, 1.24 * s, 1, 1.40 * s);
            this._shCols.set(this.modelMat, shCount * 16);
            this._shAlpha[shCount] = clamp(0.30 - h * 0.042, 0.07, 0.30);
            shCount++;
          }
          if (shCount > 0) {
            gl.bindBuffer(gl.ARRAY_BUFFER, this._shColBuf);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, this._shCols.subarray(0, shCount * 16));
            gl.bindBuffer(gl.ARRAY_BUFFER, this._shAlphaBuf);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, this._shAlpha.subarray(0, shCount));
            gl.useProgram(this.ovalInstProg);
            gl.uniformMatrix4fv(this.ovalInstLocs.uVP, false, this.vpMat);
            this._bindVAO(this._vaos.ovalInst);
            this._drawInstanced(this.planeMesh.count, shCount);
            this.renderStats.drawCalls++;
            this._bindVAO(null);
          }
        } else {
          if (this._activeSolidKey !== 'plane') {
            this._activeSolidKey = 'plane';
            if (this._vaos.plane) this._bindVAO(this._vaos.plane);
            else this._bindSolidAttribs(this.planeMesh, sL);
          }
          gl.uniform1f(sL.uUseTex, 0.0);
          gl.uniform1f(sL.uSoftShadow, 1.0);
          gl.uniform1f(sL.uMatType, 0.0);
          const pmCount = this.planeMesh.count;
          for (let i = 0; i < instCount; i++) {
            const t = this._visibleTiles[i];
            if (t.pos[1] < -0.55 || (t.zone === 'wall' && t.pos[1] > 0.45)) continue;
            const h = Math.max(0, t.pos[1]);
            const s = t.scale * (1.0 + h * 0.14);
            const alpha = clamp(0.30 - h * 0.042, 0.07, 0.30);
            this._shPos[0] = t.pos[0] + h * 0.09;
            this._shPos[2] = t.pos[2] + h * 0.11;
            M4.fromTRS(this.modelMat, this._shPos, 0, t.rot[1], 0, 1.24 * s, 1, 1.40 * s);
            gl.uniformMatrix4fv(sL.uModel, false, this.modelMat);
            gl.uniform4f(sL.uColor, 0.34, 0.09, 0.19, alpha);
            gl.drawElements(gl.TRIANGLES, pmCount, gl.UNSIGNED_SHORT, 0);
            this.renderStats.drawCalls++;
          }
        }
        gl.depthMask(true);
      }

      // ----- PASS 2: ALL 144 3D MAHJONG TILES (1 instanced draw call on WebGL2 / ANGLE!) -----
      if (instCount > 0) {
        gl.useProgram(this.tileProg);
        const L = this.tileLocs;
        gl.uniformMatrix4fv(L.uVP, false, this.vpMat);
        gl.uniformMatrix4fv(L.uLightVP, false, this._lightVP);
        gl.uniform3f(L.uEyePos, eye[0], eye[1], eye[2]);
        gl.uniform3f(L.uLightDir, this._lightDir[0], this._lightDir[1], this._lightDir[2]);
        gl.uniform1f(L.uTime, timeSec);
        gl.uniform1f(L.uUseShadow, useShadow ? 1.0 : 0.0);
        gl.uniform1f(L.uQuality, isHigh ? 1.0 : 0.0);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
        gl.uniform1i(L.uTex, 0);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, useShadow ? this.shadowTex : this.dummyTex);
        gl.uniform1i(L.uShadowMap, 1);
        gl.uniform2f(L.uCellSize, invCols, invRows);
        gl.uniform2f(L.uBackOffset, (42 % ATLAS_COLS) * invCols, Math.floor(42 / ATLAS_COLS) * invRows);

        if (this._vaos.tile) this._bindVAO(this._vaos.tile);
        else this._bindTileAttribs(L, this.hasInstancing);

        if (this.hasInstancing) {
          this._drawInstanced(this.tileMesh.count, instCount);
          this.renderStats.drawCalls++;
        } else {
          const mCount = this.tileMesh.count;
          for (let i = 0; i < instCount; i++) {
            const t = this._visibleTiles[i];
            const drawCode = t.concealed ? 42 : t.code;
            gl.uniform2f(L.uCellOffset, (drawCode % ATLAS_COLS) * invCols, Math.floor(drawCode / ATLAS_COLS) * invRows);
            M4.fromTRS(this.modelMat, t.pos, t.rot[0], t.rot[1], t.rot[2], t.scale, t.scale, t.scale);
            gl.uniformMatrix4fv(L.uModel, false, this.modelMat);
            gl.uniform4f(
              L.uFlags,
              (!t.concealed && t.showJinGlow) ? 1.0 : 0.0,
              t.isSelected ? 1.0 : t.isHovered ? 0.65 : t.isLastDiscard ? 0.55 : 0.0,
              t.isHinted ? 1.0 : 0.0,
              t.dimAmt || 0.0
            );
            gl.uniform2f(L.uEdgeAO, t._aoL || 0.0, t._aoR || 0.0);
            gl.drawElements(gl.TRIANGLES, mCount, gl.UNSIGNED_SHORT, 0);
            this.renderStats.drawCalls++;
          }
        }
        this._bindVAO(null);
      }

      // ----- PASS 3: LOW-COST EMISSIVE GLOW (Active LED + Gold Jin Border) & ACRYLIC DOME -----
      gl.useProgram(this.solidProg);
      gl.uniformMatrix4fv(sL.uVP, false, this.vpMat);
      gl.uniform3f(sL.uEyePos, eye[0], eye[1], eye[2]);
      gl.uniform1f(sL.uUseShadow, 0.0);
      gl.uniform1f(sL.uQuality, isHigh ? 1.0 : 0.0);
      this._activeSolidKey = '';
      gl.depthMask(false);

      if (isHigh) {
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        // Active PEONY AUTO pink turn LED soft additive bloom
        if (state.phase === 'shuffling') {
          const pulse = 0.72 + 0.28 * Math.sin(timeSec * 7.0);
          this._colorTmp[0] = R_LED_RING_HALO[0]; this._colorTmp[1] = R_LED_RING_HALO[1]; this._colorTmp[2] = R_LED_RING_HALO[2];
          this._colorTmp[3] = R_LED_RING_HALO[3] * pulse;
          this._drawSolid('plane', 0, lidY + 0.108, 0, lidTilt, 0, 0, 2.75, 1, 2.75, this._colorTmp, null, 1, 0, 2.0, 0);
        } else if (state.activeSeat >= 0 && state.activeSeat < 4) {
          const ls = R_LED_SLOTS[state.activeSeat];
          const pulse = 0.80 + 0.20 * Math.sin(timeSec * 4.5);
          this._colorTmp[0] = R_LED_HALO[0]; this._colorTmp[1] = R_LED_HALO[1]; this._colorTmp[2] = R_LED_HALO[2];
          this._colorTmp[3] = R_LED_HALO[3] * pulse;
          this._drawSolid('plane', ls[0], lidY + 0.112, ls[1], lidTilt, 0, 0, ls[2], 1, ls[3], this._colorTmp, null, 1, 0, 2.0, 0);
        }
        // Subtle additive gold bloom behind visible Gold (Jin) wildcard tiles
        const jp = 0.75 + 0.25 * Math.sin(timeSec * 3.8);
        this._colorTmp[0] = R_JIN_HALO[0]; this._colorTmp[1] = R_JIN_HALO[1]; this._colorTmp[2] = R_JIN_HALO[2];
        this._colorTmp[3] = R_JIN_HALO[3] * jp;
        for (let i = 0; i < jinCount; i++) {
          const jt = this._jinTiles[i];
          const sc = jt.scale;
          this._drawSolid('quadXY', jt.pos[0], jt.pos[1], jt.pos[2], jt.rot[0], jt.rot[1], jt.rot[2], 1.28 * sc, 1.56 * sc, 1, this._colorTmp, null, 1, 0, 2.0, 0);
        }
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      }

      // Curved translucent crystal acrylic dice dome (drawn last with blend & Schlick Fresnel!)
      this._drawSolid('dome', 0, lidY + 0.15, 0, lidTilt, 0, 0, 1, 1, 1, R_DOME_COL, null, 160, 0.90, 0, 4);
      gl.depthMask(true);
      this._bindVAO(null);
    }
  }

  // =========================================================================
  // 6. 2D PARTICLE FX OVERLAY (Sakura Petals, Gold Sparkles on Jin & Win!)
  // =========================================================================

  class FXOverlay {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.particles = [];
      this._dirty = false;
      this.resize();
      window.addEventListener('resize', () => this.resize());
    }

    resize() {
      this.canvas.width = window.innerWidth;
      this.canvas.height = window.innerHeight;
    }

    burst(count, kind = 'petal', x = window.innerWidth * 0.5, y = window.innerHeight * 0.42) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = (kind === 'gold' ? 90 : 120) + Math.random() * 240;
        this.particles.push({
          x, y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - (kind === 'win' ? 180 : 80),
          rot: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 8,
          size: (kind === 'gold' ? 6 : 8) + Math.random() * 8,
          life: 0,
          maxLife: 0.9 + Math.random() * 1.1,
          kind,
          color: kind === 'gold'
            ? (Math.random() > 0.35 ? '#ffd452' : '#fff3b8')
            : ['#ff9cbd', '#ffcadb', '#ffe5ee', '#f5c24a'][Math.floor(Math.random() * 4)],
        });
      }
    }

    updateAndDraw(dt) {
      const ctx = this.ctx;
      if (this.particles.length === 0) {
        if (this._dirty) {
          ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
          this._dirty = false;
        }
        return;
      }
      this._dirty = true;
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          this.particles.splice(i, 1);
          continue;
        }
        p.vy += (p.kind === 'gold' ? 140 : 210) * dt;
        p.vx *= 0.985;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        const a = 1 - p.life / p.maxLife;
        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.kind === 'gold') {
          // 4-point sparkle star
          const s = p.size;
          ctx.beginPath();
          ctx.moveTo(0, -s); ctx.lineTo(s * 0.28, -s * 0.28);
          ctx.lineTo(s, 0);  ctx.lineTo(s * 0.28, s * 0.28);
          ctx.lineTo(0, s);  ctx.lineTo(-s * 0.28, s * 0.28);
          ctx.lineTo(-s, 0); ctx.lineTo(-s * 0.28, -s * 0.28);
          ctx.closePath(); ctx.fill();
        } else {
          // Soft sakura petal
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size * 0.65, p.size, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  // =========================================================================
  // 7. FUJIAN (FUZHOU) MAHJONG WIN / TENPAI / AI ENGINE
  // =========================================================================

  // Exact DP solver: minimum Jin wildcards needed to decompose a single suit array[1..9] into pure melds
  function minJinsForSuit(arr) {
    const memo = new Map();
    function solve() {
      let r = 1;
      while (r <= 9 && arr[r] === 0) r++;
      if (r > 9) return 0;

      let key = 0;
      for (let i = r; i <= 9; i++) key = key * 5 + arr[i];
      const hit = memo.get(key);
      if (hit !== undefined) return hit;

      let best = 99;
      const c = arr[r];

      // Option 1: Triplet using c tiles (up to 3) + (3 - used) jins
      const used = Math.min(3, c);
      arr[r] -= used;
      best = Math.min(best, (3 - used) + solve());
      arr[r] += used;
      if (best === 0) { memo.set(key, 0); return 0; }

      // Option 2: Sequence (r, r+1, r+2) if r <= 7
      if (r <= 7) {
        const has1 = arr[r + 1] > 0 ? 1 : 0;
        const has2 = arr[r + 2] > 0 ? 1 : 0;
        const miss = (1 - has1) + (1 - has2);
        arr[r] -= 1;
        if (has1) arr[r + 1] -= 1;
        if (has2) arr[r + 2] -= 1;
        best = Math.min(best, miss + solve());
        arr[r] += 1;
        if (has1) arr[r + 1] += 1;
        if (has2) arr[r + 2] += 1;
      } else if (r === 8) {
        // Option 3: Sequence (7, 8, 9) where rank 7 is filled by a Jin wildcard (e.g. [jin(7d), 8d, 9d]!)
        const has9 = arr[9] > 0 ? 1 : 0;
        const miss = 1 + (1 - has9);
        arr[8] -= 1;
        if (has9) arr[9] -= 1;
        best = Math.min(best, miss + solve());
        arr[8] += 1;
        if (has9) arr[9] += 1;
      }

      memo.set(key, best);
      return best;
    }
    return solve();
  }

  function buildSuitCounts(tiles, jinCode) {
    const counts = [new Int8Array(10), new Int8Array(10), new Int8Array(10)];
    let jins = 0;
    let nonJinCount = 0;
    for (const t of tiles) {
      if (t.code === jinCode) {
        jins++;
      } else if (t.suit <= 2) {
        counts[t.suit][t.rank]++;
        nonJinCount++;
      }
    }
    return { counts, jins, nonJinCount };
  }

  function sumMinJins(counts) {
    return minJinsForSuit(counts[0]) + minJinsForSuit(counts[1]) + minJinsForSuit(counts[2]);
  }

  // Checks if tiles + jinCode form a valid winning hand (meldsNeeded * 3 + 2).
  // Returns best winning classification object, or null if not winning.
  function checkWinningHand(handTiles, openMelds, jinCode, isSelfDraw, isQiangJin = false, allowSanJinDao = true) {
    const meldsNeeded = 5 - openMelds.length;
    if (handTiles.length !== meldsNeeded * 3 + 2) return null;

    const { counts, jins } = buildSuitCounts(handTiles, jinCode);

    // Determine if pure one-suit (Qing Yi Se) across all non-Jin tiles + open melds
    const suitMask = new Set();
    for (let s = 0; s < 3; s++) {
      for (let r = 1; r <= 9; r++) if (counts[s][r] > 0) suitMask.add(s);
    }
    for (const m of openMelds) {
      suitMask.add(m.tiles[0].suit);
    }
    const isPureSuit = suitMask.size === 1;

    // 1. Jin Long (Golden Dragon): 3 Jins used strictly as a triplet + rest form (meldsNeeded-1) melds + 1 pair with 0 wildcards!
    let isJinLong = false;
    if (jins >= 3 && meldsNeeded >= 1) {
      if (canWinWithExactJins(counts, 0)) isJinLong = true;
    }

    // 2. Jin Que (Golden Sparrow): 2 Jins used as the pair + remaining Jins (0 or 1) complete all melds!
    let isJinQue = false;
    if (jins >= 2 && sumMinJins(counts) <= jins - 2) {
      isJinQue = true;
    }

    // 3. San Jin Dao (Three Golds instant win — natural self-draw/hold only, never by borrowing the Jin indicator!)
    const isSanJinDao = (jins >= 3 && isSelfDraw && allowSanJinDao);

    // 4. Standard win (using natural pair or 1 tile + 1 Jin pair)
    const isStandard = canWinWithExactJins(counts, jins);

    if (!isStandard && !isSanJinDao && !isJinQue && !isJinLong) return null;

    // Choose the highest exciting Fujian win title & multiplier!
    let title = 'Ping Hu (Normal Win)';
    let titleCN = '平胡';
    let mult = 1;
    let isSpecial = false;

    if (isJinLong) {
      title = 'Jin Long (Golden Dragon!)';
      titleCN = '金龙';
      mult = 16;
      isSpecial = true;
    } else if (isJinQue) {
      title = 'Jin Que (Golden Sparrow!)';
      titleCN = '金雀';
      mult = 10;
      isSpecial = true;
    } else if (isSanJinDao) {
      title = 'San Jin Dao (Three Golds!)';
      titleCN = '三金倒';
      mult = 8;
      isSpecial = true;
    } else if (isPureSuit) {
      title = 'Qing Yi Se (Pure One Suit!)';
      titleCN = '清一色';
      mult = 4;
      isSpecial = true;
    } else if (isSelfDraw) {
      title = 'Zi Mo (Self-Draw!)';
      titleCN = '自摸';
      mult = 2;
    }

    const tags = [];
    if (isQiangJin) { mult *= 2; tags.push('Qiang Jin (Opening Gold!) ×2'); }
    if (isSelfDraw && isSpecial) { mult *= 2; tags.push('Self-Draw ×2'); }
    if (isPureSuit && titleCN !== '清一色') { mult *= 2; tags.push('Pure Suit ×2'); }

    return { title, titleCN, mult, jins, isSpecial, tags, isSanJinDao, isJinQue, isJinLong, isPureSuit };
  }

  function canWinWithExactJins(counts, jins) {
    // Case A: pair of 2 Jins
    if (jins >= 2 && sumMinJins(counts) <= jins - 2) return true;
    // Case B: pair of 1 tile + 1 Jin
    if (jins >= 1) {
      for (let s = 0; s < 3; s++) {
        for (let r = 1; r <= 9; r++) {
          if (counts[s][r] >= 1) {
            counts[s][r]--;
            const ok = sumMinJins(counts) <= jins - 1;
            counts[s][r]++;
            if (ok) return true;
          }
        }
      }
    }
    // Case C: natural pair of 2 identical tiles
    for (let s = 0; s < 3; s++) {
      for (let r = 1; r <= 9; r++) {
        if (counts[s][r] >= 2) {
          counts[s][r] -= 2;
          const ok = sumMinJins(counts) <= jins;
          counts[s][r] += 2;
          if (ok) return true;
        }
      }
    }
    return false;
  }

  function computeTenpaiWaits(handTiles, openMelds, jinCode, visibleCounts) {
    const meldsNeeded = 5 - openMelds.length;
    if (handTiles.length !== meldsNeeded * 3 + 1 || jinCode < 0) return [];
    const waits = [];
    for (let code = 0; code < 27; code++) {
      const { suit, rank } = suitRankFromCode(code);
      const fake = handTiles.concat([{ code, suit, rank }]);
      // Check win assuming drawn off discard or self-draw (include San Jin Dao if 2 Jin held and code == jinCode)
      const res = checkWinningHand(fake, openMelds, jinCode, code === jinCode);
      if (res) {
        const left = Math.max(0, 4 - (visibleCounts[code] || 0));
        waits.push({ code, left, title: res.titleCN });
      }
    }
    return waits;
  }

  function scoreDiscardChoice(handTiles, candidateTile, jinCode, visibleCounts) {
    // Lower score = better tile to discard! Never discard Jin.
    if (candidateTile.code === jinCode) return 1e9;
    const counts = [new Int8Array(10), new Int8Array(10), new Int8Array(10)];
    for (const t of handTiles) {
      if (t !== candidateTile && t.code !== jinCode && t.suit <= 2) {
        counts[t.suit][t.rank]++;
      }
    }
    const s = candidateTile.suit, r = candidateTile.rank;
    const c = counts[s][r];
    let val = 0;
    // Pairs & triplets are super valuable
    if (c >= 2) val += 55;
    else if (c === 1) val += 34;

    // Sequence connectivity
    const m1 = r > 1 ? counts[s][r - 1] : 0;
    const p1 = r < 9 ? counts[s][r + 1] : 0;
    const m2 = r > 2 ? counts[s][r - 2] : 0;
    const p2 = r < 8 ? counts[s][r + 2] : 0;
    if (m1 > 0 && p1 > 0) val += 46; // middle of a full run!
    if ((m2 > 0 && m1 > 0) || (p1 > 0 && p2 > 0)) val += 42;
    if (m1 > 0) val += 17;
    if (p1 > 0) val += 17;
    if (m2 > 0) val += 9;
    if (p2 > 0) val += 9;

    // Middle tiles (3..7) are slightly more flexible than terminals (1, 9)
    val += (4 - Math.abs(r - 5)) * 1.4;

    // If almost all copies of this tile are already gone, it's slightly less valuable to keep
    const seen = visibleCounts[candidateTile.code] || 0;
    if (c === 0 && seen >= 3) val -= 8;
    return val;
  }

  // Bot difficulty presets: Noob -> Casual -> Auntie -> Chinese Grandma!
  const BOT_ORDER = ['noob', 'casual', 'auntie', 'grandma'];
  const BOT_LEVELS = {
    noob: {
      label: 'Noob',
      icon: '🌱',
      desc: 'Clueless & cozy',
      thinkMin: 680, thinkMax: 980,
      pongChance: 0.25, chowChance: 0.15, kongChance: 0.40,
      noise: 38,
      quips: ['Uh... this one?', 'Oops?', 'Wait what?!', 'Looks shiny!'],
    },
    casual: {
      label: 'Casual',
      icon: '🧋',
      desc: 'Balanced & friendly',
      thinkMin: 420, thinkMax: 660,
      pongChance: 0.65, chowChance: 0.40, kongChance: 0.80,
      noise: 6,
      quips: ['Hmm~', 'Good luck!', 'Ooh!', 'Let me think~'],
    },
    auntie: {
      label: 'Auntie',
      icon: '🌸',
      desc: 'Fast & sharp shapes',
      thinkMin: 280, thinkMax: 440,
      pongChance: 0.82, chowChance: 0.65, kongChance: 0.92,
      noise: 1.4,
      quips: ['Careful now!', 'Nice try~', 'Hurry up!', 'Ooh juicy!'],
    },
    grandma: {
      label: 'Grandma',
      icon: '👵',
      desc: 'Reads your hand & defends!',
      thinkMin: 190, thinkMax: 300,
      pongChance: 0.95, chowChance: 0.85, kongChance: 0.98,
      noise: 0.15,
      quips: ['I saw that.', 'Safe tile!', 'Too slow~', 'Reading you...'],
    },
  };

  // Exact Jin deficit: minimum extra Jin wildcards needed to win with `counts` + `jins`!
  // 0 = winning hand! 1 = one tile/Jin away (Tenpai-close)! Higher = further away.
  function minExtraJinsToWin(counts, jins) {
    let best = 99;
    // Case A: pair formed by 2 Jins
    const base = sumMinJins(counts);
    best = Math.min(best, Math.max(0, base + 2 - jins));
    if (best === 0) return 0;

    // Case B: pair formed by 1 real tile + 1 Jin, or natural pair of 2 real tiles
    for (let s = 0; s < 3; s++) {
      const a = counts[s];
      const baseS = minJinsForSuit(a);
      for (let r = 1; r <= 9; r++) {
        if (a[r] >= 2) {
          a[r] -= 2;
          const d = base - baseS + minJinsForSuit(a) - jins;
          a[r] += 2;
          if (d < best) best = Math.max(0, d);
        }
        if (a[r] >= 1) {
          a[r] -= 1;
          const d = base - baseS + minJinsForSuit(a) + 1 - jins;
          a[r] += 1;
          if (d < best) best = Math.max(0, d);
        }
      }
    }
    return best;
  }

  // Danger estimate for discarding `code` when opponents look close to winning!
  function tileDangerScore(code, visibleCounts, jinCode, recentDiscardsSet) {
    if (code === jinCode) return 999;
    if (recentDiscardsSet && recentDiscardsSet.has(code)) return 0; // Freshly safe-ish!
    const seen = visibleCounts[code] || 0;
    if (seen >= 4) return 0; // Dead tile!
    const { rank } = suitRankFromCode(code);
    let danger = (4 - seen) * 3.0;
    if (rank >= 3 && rank <= 7) danger += 4.5; // Middle tiles deal into runs most often
    else if (rank === 2 || rank === 8) danger += 2.5;
    else danger += 0.5; // Terminals are safer
    return danger;
  }

  // Counts live unseen tiles that would improve the hand (lower deficit or win immediately)!
  function countImprovingDraws(counts, jins, openMelds, jinCode, visibleCounts, baseDeficit) {
    let ukeire = 0;
    for (let code = 0; code < 27; code++) {
      const copiesLeft = Math.max(0, 4 - (visibleCounts[code] || 0));
      if (copiesLeft <= 0) continue;
      if (code === jinCode) {
        ukeire += copiesLeft * 2;
        continue;
      }
      const { suit, rank } = suitRankFromCode(code);
      if (counts[suit][rank] >= 4) continue;
      counts[suit][rank]++;
      const d = minExtraJinsToWin(counts, jins);
      counts[suit][rank]--;
      if (d < baseDeficit) {
        ukeire += copiesLeft * (d === 0 ? 3 : 1);
      }
    }
    return ukeire;
  }

  function chooseBestDiscard(handTiles, jinCode, visibleCounts, difficulty = 'casual', openMelds = [], ctx = null) {
    const cfg = BOT_LEVELS[difficulty] || BOT_LEVELS.casual;
    const legal = handTiles.filter(t => t.code !== jinCode);
    if (legal.length === 0) return null;

    // Noob sometimes just tosses a random non-gold tile!
    if (difficulty === 'noob' && Math.random() < 0.32) {
      return legal[Math.floor(Math.random() * legal.length)];
    }

    // Fast heuristic for noob & casual
    if (difficulty === 'noob' || difficulty === 'casual') {
      let best = null, bestScore = Infinity;
      for (const t of legal) {
        const sc = scoreDiscardChoice(handTiles, t, jinCode, visibleCounts) + Math.random() * cfg.noise;
        if (sc < bestScore) {
          bestScore = sc;
          best = t;
        }
      }
      return best;
    }

    // Smart Auntie & Chinese Grandma: exact Fujian deficit + Uke-ire + defense!
    const { counts, jins } = buildSuitCounts(handTiles, jinCode);
    const threatHigh = ctx ? (ctx.maxOpponentMelds >= 2 || ctx.wallLeft <= 32) : false;
    const threatWeight = difficulty === 'grandma' ? (threatHigh ? 1.8 : 0.45) : (threatHigh ? 0.8 : 0.15);
    const recentSafe = ctx ? ctx.recentDiscards : null;

    // Suit count for Qing Yi Se (pure suit) awareness
    const suitTotals = [0, 0, 0];
    for (let s = 0; s < 3; s++) for (let r = 1; r <= 9; r++) suitTotals[s] += counts[s][r];
    for (const m of openMelds) if (m.tiles[0].suit <= 2) suitTotals[m.tiles[0].suit] += 3;
    const maxSuit = suitTotals.indexOf(Math.max(...suitTotals));
    const chaseFlush = suitTotals[maxSuit] >= 10 && openMelds.every(m => m.tiles[0].suit === maxSuit);

    // Deduplicate identical tile codes for speed
    const byCode = new Map();
    for (const t of legal) if (!byCode.has(t.code)) byCode.set(t.code, t);

    let candidates = [];
    for (const t of byCode.values()) {
      counts[t.suit][t.rank]--;
      const deficit = minExtraJinsToWin(counts, jins);
      const keepHeur = scoreDiscardChoice(handTiles, t, jinCode, visibleCounts);
      const danger = tileDangerScore(t.code, visibleCounts, jinCode, recentSafe);
      let flushPenalty = 0;
      if (chaseFlush && t.suit === maxSuit) flushPenalty = 14;
      candidates.push({ tile: t, deficit, keepHeur, danger, flushPenalty, ukeire: 0 });
      counts[t.suit][t.rank]++;
    }

    // Chinese Grandma checks full 1-step Uke-ire on the best-deficit candidates!
    candidates.sort((a, b) => a.deficit - b.deficit || a.keepHeur - b.keepHeur);
    const minDef = candidates[0].deficit;
    if (difficulty === 'grandma') {
      const checkPool = candidates.filter(c => c.deficit <= minDef + 1).slice(0, 10);
      for (const c of checkPool) {
        counts[c.tile.suit][c.tile.rank]--;
        c.ukeire = countImprovingDraws(counts, jins, openMelds, jinCode, visibleCounts, c.deficit);
        counts[c.tile.suit][c.tile.rank]++;
      }
    }

    let best = candidates[0];
    let bestVal = Infinity;
    for (const c of candidates) {
      // Lower value = better tile to discard!
      // When Grandma is far from winning (deficit >= 2) under heavy threat, weigh safety heavily!
      const defWeight = (difficulty === 'grandma' && threatHigh && minDef >= 2) ? 26 : 42;
      const val =
        c.deficit * defWeight
        - c.ukeire * (difficulty === 'grandma' ? 1.9 : 0)
        + c.keepHeur * 0.42
        + c.flushPenalty
        + c.danger * threatWeight
        + Math.random() * cfg.noise;
      if (val < bestVal) {
        bestVal = val;
        best = c;
      }
    }
    return best.tile;
  }

  // Decides if an AI should take a Chow / Pong / Kong based on difficulty!
  function shouldAIClaim(handTiles, openMelds, type, targetTile, comboPair, jinCode, difficulty) {
    const cfg = BOT_LEVELS[difficulty] || BOT_LEVELS.casual;
    if (type === 'kong') return Math.random() < cfg.kongChance;
    if (difficulty === 'noob' || difficulty === 'casual') {
      return Math.random() < (type === 'pong' ? cfg.pongChance : cfg.chowChance);
    }
    // Auntie & Grandma only claim if it doesn't hurt their exact deficit (or strictly speeds them up)!
    const before = buildSuitCounts(handTiles, jinCode);
    const defBefore = minExtraJinsToWin(before.counts, before.jins);
    const remove = type === 'pong'
      ? handTiles.filter(t => t.code === targetTile.code && t.code !== jinCode).slice(0, 2)
      : comboPair;
    const afterTiles = handTiles.filter(t => !remove.includes(t));
    const after = buildSuitCounts(afterTiles, jinCode);
    const defAfter = minExtraJinsToWin(after.counts, after.jins);
    if (defAfter < defBefore) return true; // Faster win! Always take!
    if (defAfter === defBefore) {
      return Math.random() < (difficulty === 'grandma' ? 0.52 : cfg.pongChance * 0.65);
    }
    return false; // Grandma refuses traps that slow her hand down!
  }

  function getChowCombos(handTiles, targetTile, jinCode) {
    if (targetTile.code === jinCode || targetTile.suit > 2) return [];
    const s = targetTile.suit, r = targetTile.rank;
    const findOne = (rank, exclude) => handTiles.find(t => t.suit === s && t.rank === rank && t.code !== jinCode && !exclude.includes(t));
    const patterns = [[r - 2, r - 1], [r - 1, r + 1], [r + 1, r + 2]];
    const out = [];
    for (const [a, b] of patterns) {
      if (a < 1 || b > 9) continue;
      const t1 = findOne(a, []);
      if (!t1) continue;
      const t2 = findOne(b, [t1]);
      if (!t2) continue;
      const sorted = [t1, t2, targetTile].sort((x, y) => x.rank - y.rank);
      out.push({ pair: [t1, t2], ranks: sorted.map(x => x.rank), codes: sorted.map(x => x.code) });
    }
    return out;
  }

  // =========================================================================
  // 8. GAME STATE, 3D TABLE LAYOUT & AUTOMATIC SHUFFLE ANIMATIONS
  // =========================================================================

  const glCanvas = document.getElementById('gl-canvas');
  const fxCanvas = document.getElementById('fx-canvas');
  const renderer = new Renderer3D(glCanvas);
  const fx = new FXOverlay(fxCanvas);

  const state = {
    phase: 'welcome', // 'welcome' | 'shuffling' | 'play' | 'awaitAction' | 'result'
    round: 1,
    dealerSeat: 0,
    activeSeat: 0,
    scores: [1000, 1000, 1000, 1000],
    tiles: [],        // 144 persistent TileObj instances
    wall: [],         // shuffled wall order of TileObj
    drawIdx: 0,
    tailIdx: 143,
    jinCode: -1,
    jinIndicator: null,
    hands: [[], [], [], []],
    bonuses: [[], [], [], []],
    melds: [[], [], [], []],   // { type: 'chow'|'pong'|'kong'|'ckong', tiles: [...] }
    discards: [[], [], [], []],
    lastDiscardTile: null,
    lastDiscardSeat: -1,
    turnCount: 0,
    hasDiscardedThisTurn: false,
    dealerFirstTurn: false,

    // Table animation mechanics
    lidOpen: 0,
    wallSlotOpen: 0,
    shuffleRumble: 0,
    dice: [
      { x: -0.34, y: 0, z: 0.06, rx: 0, ry: 0.25, rz: 0, v1: 3 },
      { x:  0.34, y: 0, z: -0.06, rx: 0, ry: -0.4, rz: 0, v2: 4 },
    ],
    diceVals: [3, 4],
    diceSpinning: false,

    // Player interaction state
    hoveredTile: null,
    selectedTile: null,
    hintedTile: null,
    draggingTile: null,
    dragTargetPos: null,
    dragPrevPos: null,
    dragInsertIdx: -1,
    dragDiscardHighlight: 0,
    dragDiscardBlocked: false,
    pendingPlayerAction: null,
    awaitingPlayerDiscard: false,
    justDrawnTile: null,
    busy: false,
    camPreset: 'cozy',
    botDifficulty: 'casual',
    tableBump: 0,
    tableBumpT: 0,
    tableBumpAmp: 0,
  };

  // Create persistent pool of 144 physical TileObj instances
  function createTilePool() {
    const arr = [];
    let id = 0;
    const add = (suit, rank, copies) => {
      const code = tileCodeFromSuitRank(suit, rank);
      for (let i = 0; i < copies; i++) {
        arr.push({
          id: id++, suit, rank, code, isBonus: isBonusSuit(suit),
          pos: [0, 0, 0], rot: [0, 0, 0], scale: 0.72,
          targetPos: [0, 0, 0], targetRot: [0, 0, 0], targetScale: 0.72,
          arc: null, // { start, end, t, dur, height }
          phys: null, // Tier-1 ballistic throw/bounce state
          wobble: 0,
          wobbleVel: 0,
          shakeT: 0,
          pressT: 0,
          visible: true,
          zone: 'wall',
          seat: -1,
          showJinGlow: false,
          concealed: false,
          isSelected: false,
          isHovered: false,
          isHinted: false,
          isLastDiscard: false,
          dimAmt: 0,
        });
      }
    };
    for (let s = 0; s < 3; s++) for (let r = 1; r <= 9; r++) add(s, r, 4);
    for (let r = 1; r <= 4; r++) add(SUIT_WIND, r, 4);
    for (let r = 1; r <= 3; r++) add(SUIT_DRAGON, r, 4);
    for (let r = 1; r <= 4; r++) add(SUIT_SEASON, r, 1);
    for (let r = 1; r <= 4; r++) add(SUIT_FLOWER, r, 1);
    return arr;
  }

  state.tiles = createTilePool();

  function shuffleArray(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function sortHand(hand) {
    hand.sort((a, b) => {
      // Gold/Jin wildcards float cleanly to the left so players ALWAYS see them!
      const aj = a.code === state.jinCode ? 0 : 1;
      const bj = b.code === state.jinCode ? 0 : 1;
      if (aj !== bj) return aj - bj;
      if (a.suit !== b.suit) return a.suit - b.suit;
      return a.rank - b.rank;
    });
  }

  // Exact wall geometry: 4 sides × 18 stacks × 2 tiers = 144 tiles!
  function getWallTransform(idx) {
    const side = Math.floor(idx / 36); // 0=Bottom, 1=Right, 2=Top, 3=Left (CCW)
    const inSide = idx % 36;
    const stack = Math.floor(inSide / 2); // 0..17
    const tier = inSide % 2;              // 0=bottom, 1=top (draw top first visually)
    const tileScale = 0.72;
    const step = 0.655;
    const offset = (stack - 8.5) * step;
    const y = tier === 0 ? 0.21 : 0.62;
    const dist = 6.05;

    if (side === 0) return { pos: [offset, y, dist],  rot: [-Math.PI / 2, 0, 0], scale: tileScale };
    if (side === 1) return { pos: [dist, y, -offset], rot: [-Math.PI / 2, Math.PI / 2, 0], scale: tileScale };
    if (side === 2) return { pos: [-offset, y, -dist], rot: [-Math.PI / 2, Math.PI, 0], scale: tileScale };
    return { pos: [-dist, y, offset], rot: [-Math.PI / 2, -Math.PI / 2, 0], scale: tileScale };
  }

  // Wait: to show tile back facing UP on the wall, rotate X = +Math.PI/2 (flips face -Y down toward felt!).
  function getWallFaceDownTransform(idx) {
    const tf = getWallTransform(idx);
    tf.rot[0] = Math.PI / 2;
    return tf;
  }

  function launchArc(t, endPos, endRot, endScale, dur = 0.30, height = 1.65) {
    t.phys = null;
    t.arc = {
      start: [...t.pos],
      end: [...endPos],
      t: 0,
      dur,
      height,
    };
    t.targetPos = [...endPos];
    t.targetRot = [...endRot];
    t.targetScale = endScale;
  }

  // Weighted ballistic tile throw: heavy gravity, deadened felt restitution & slight pitch-slam!
  function launchThrow(t, endPos, endRot, endScale, intensity = 1.0) {
    t.arc = null;
    t.targetPos = [...endPos];
    t.targetRot = [...endRot];
    t.targetScale = endScale;
    const g = -50.0;
    const dx = endPos[0] - t.pos[0];
    const dz = endPos[2] - t.pos[2];
    const dy = endPos[1] - t.pos[1];
    // Land slightly short so weighted felt skid settles the tile firmly into its slot!
    const dur = clamp(0.19 + Math.hypot(dx, dz) * 0.010, 0.19, 0.30);
    const landingFrac = 0.92;
    const vx = (dx / dur) * landingFrac;
    const vz = (dz / dur) * landingFrac;
    const vy = (dy - 0.5 * g * dur * dur) / dur;
    t.phys = {
      vx, vy, vz,
      vrx: (Math.random() - 0.5) * 3.8 * intensity,
      vrz: (Math.random() - 0.5) * 4.2 * intensity,
      groundY: endPos[1],
      bounces: 0,
      intensity: clamp(intensity, 0.55, 1.55),
      settleT: 0,
    };
  }

  function kickRackWobble(hand, centerIdx, strength = 1.0) {
    for (const off of [-1, 1]) {
      const nb = hand[centerIdx + off];
      if (nb) nb.wobbleVel += off * (2.6 + Math.random() * 1.1) * strength;
    }
  }

  function snapWallPreview() {
    state.wall = shuffleArray([...state.tiles]);
    state.wall.forEach((t, i) => {
      const tf = getWallFaceDownTransform(i);
      t.pos = [...tf.pos];
      t.targetPos = [...tf.pos];
      t.rot = [...tf.rot];
      t.targetRot = [...tf.rot];
      t.scale = tf.scale;
      t.targetScale = tf.scale;
      t.zone = 'wall';
      t.visible = true;
      t.showJinGlow = false;
      t.isLastDiscard = false;
      t.isSelected = false;
      t.isHovered = false;
      t.isHinted = false;
      const sideIdx = Math.floor((i % 36) / 2);
      t._aoL = sideIdx > 0 ? 0.85 : 0;
      t._aoR = sideIdx < 17 ? 0.85 : 0;
    });
    state.wallSlotOpen = 0.7;
  }

    // Single source of truth for player hand spacing (larger tiles for easy readability!)
  function getPlayerHandMetrics() {
    const pHand = state.hands[0];
    const pScale = pHand.length >= 16 ? 0.97 : 1.02;
    const pStep = 0.92 * pScale;
    const hasDrawnGap = Boolean(
      !state.draggingTile
      && state.justDrawnTile
      && pHand.length > 0
      && pHand[pHand.length - 1] === state.justDrawnTile
      && state.awaitingPlayerDiscard
    );
    const totalW = pHand.length * pStep + (hasDrawnGap ? 0.36 : 0);
    const startX = -totalW * 0.5 + pStep * 0.5;
    return { pHand, pScale, pStep, hasDrawnGap, totalW, startX };
  }

  function computeSeatLayouts(revealAll = false) {
    // --- Seat 0: YOU (Front bottom edge, upright & large for easy pick-up!) ---
    const { pHand, pScale, pStep, hasDrawnGap, startX } = getPlayerHandMetrics();

    if (state.draggingTile && pHand.includes(state.draggingTile)) {
      // Bijective slot assignment: mathematically impossible for two tiles to share a slot!
      const others = pHand.filter(t => t !== state.draggingTile);
      const insertAt = clamp(state.dragInsertIdx, 0, others.length);
      const visualCount = state.dragInsertIdx >= 0 ? pHand.length : others.length;
      const vStartX = -(visualCount * pStep) * 0.5 + pStep * 0.5;

      others.forEach((t, i) => {
        const slot = state.dragInsertIdx >= 0
          ? (i < insertAt ? i : i + 1)
          : i;
        const x = vStartX + slot * pStep;
        t.targetPos = [x, 0.72, 8.95];
        t.targetRot = revealAll ? [-Math.PI / 2, 0, 0] : [-0.34, 0, 0];
        t.targetScale = pScale;
        t.concealed = false;
        t.showJinGlow = (t.code === state.jinCode);
        t.dimAmt = (state.awaitingPlayerDiscard && t.code === state.jinCode && state.dragDiscardHighlight > 0.2) ? 0.18 : 0;
        t._aoL = (slot > 0 && !(state.dragInsertIdx >= 0 && slot === insertAt + 1)) ? 1.0 : 0.0;
        t._aoR = (slot < visualCount - 1 && !(state.dragInsertIdx >= 0 && slot === insertAt - 1)) ? 1.0 : 0.0;
      });
    } else {
      pHand.forEach((t, idx) => {
        const isLastDrawn = hasDrawnGap && idx === pHand.length - 1;
        const x = startX + idx * pStep + (isLastDrawn ? 0.36 : 0);
        const lift = t.isSelected ? 0.52 : t.isHovered ? 0.24 : t.isHinted ? 0.22 : 0;
        t.targetPos = [x, 0.72 + lift, 8.95 - (t.isSelected ? 0.14 : 0)];
        t.targetRot = revealAll ? [-Math.PI / 2, 0, 0] : [-0.34, 0, 0];
        t.targetScale = pScale;
        t.concealed = false;
        t.showJinGlow = (t.code === state.jinCode);
        t.dimAmt = (state.awaitingPlayerDiscard && t.code === state.jinCode && state.dragDiscardHighlight > 0.2) ? 0.18 : 0;
        t._aoL = (idx > 0 && !isLastDrawn) ? 1.0 : 0.0;
        t._aoR = (idx < pHand.length - 1 && !(hasDrawnGap && idx === pHand.length - 2)) ? 1.0 : 0.0;
      });
    }

    // --- Opponents: Seats 1 (Right), 2 (Top), 3 (Left) ---
    for (let s = 1; s < SEAT_COUNT; s++) {
      const h = state.hands[s];
      const sc = 0.74;
      const step = 0.67;
      const w = h.length * step;
      h.forEach((t, idx) => {
        const offset = (idx + 0.5) * step - w * 0.5;
        if (s === 1) {
          t.targetPos = [8.55, 0.45, -offset];
          t.targetRot = revealAll ? [-Math.PI / 2, Math.PI / 2, 0] : [0, Math.PI / 2, 0];
        } else if (s === 2) {
          t.targetPos = [-offset, 0.45, -8.55];
          t.targetRot = revealAll ? [-Math.PI / 2, Math.PI, 0] : [0, Math.PI, 0];
        } else {
          t.targetPos = [-8.55, 0.45, offset];
          t.targetRot = revealAll ? [-Math.PI / 2, -Math.PI / 2, 0] : [0, -Math.PI / 2, 0];
        }
        t.targetScale = sc;
        t.concealed = !revealAll; // NO PEEKING on both faces!
        t.showJinGlow = revealAll && (t.code === state.jinCode);
        t._aoL = idx > 0 ? 0.9 : 0.0;
        t._aoR = idx < h.length - 1 ? 0.9 : 0.0;
      });
    }

    // --- Exposed Melds & Bonus/Flower Tiles (dynamic shrink-to-fit, mathematically non-overlapping!) ---
    for (let s = 0; s < SEAT_COUNT; s++) {
      const bCount = state.bonuses[s].length;
      const melds = state.melds[s];
      const totalMeldTiles = melds.reduce((acc, m) => acc + m.tiles.length, 0);
      const meldGaps = Math.max(0, melds.length - 1);

      if (s === 0) {
        // Bonus tray on bottom-left (10/row, z = 6.90 clears wall & hand occlusion)
        const bs = 0.50;
        const bStepX = 0.46;
        const bStartX = -7.58;
        state.bonuses[0].forEach((t, idx) => {
          const col = idx % 10;
          const row = Math.floor(idx / 10);
          t.targetPos = [bStartX + col * bStepX, 0.17, 6.90 + row * 0.64];
          t.targetRot = [-Math.PI / 2, 0, 0];
          t.targetScale = bs;
          t.concealed = false;
          t.showJinGlow = false;
          t._aoL = col > 0 ? 0.65 : 0.0;
          t._aoR = (col < 9 && idx < bCount - 1) ? 0.65 : 0.0;
        });

        if (totalMeldTiles > 0) {
          const bonusCols = Math.min(bCount, 10);
          const bonusRightEdge = bonusCols > 0 ? (bStartX + (bonusCols - 1) * bStepX + 0.44 * bs) : -7.80;
          const minMeldLeft = bonusCols > 0 ? (bonusRightEdge + 0.42) : -7.80;
          const rightAnchor = 7.55;
          const availSpan = Math.max(2.0, rightAnchor - minMeldLeft);
          let ms = 0.64;
          let mStep = 0.90 * ms;
          let mGap = 0.20;
          const rawSpan = (totalMeldTiles - 1) * mStep + meldGaps * mGap + 0.88 * ms;
          if (rawSpan > availSpan) {
            const fit = availSpan / rawSpan;
            ms *= fit;
            mStep *= fit;
            mGap *= fit;
          }
          let cursor = rightAnchor - 0.44 * ms;
          for (const meld of melds) {
            for (let mi = 0; mi < meld.tiles.length; mi++) {
              const t = meld.tiles[mi];
              t.targetPos = [cursor, 0.21, 7.06];
              t.targetRot = [-Math.PI / 2, 0, 0];
              t.targetScale = ms;
              t.concealed = false;
              t.showJinGlow = false;
              t._aoL = mi < meld.tiles.length - 1 ? 0.72 : 0.0;
              t._aoR = mi > 0 ? 0.72 : 0.0;
              cursor -= mStep;
            }
            cursor -= mGap;
          }
        }
      } else {
        // Opponents: bonus tray at one corner, exposed melds at the opposite corner inside [-5.65, +5.65]
        const bs = 0.46;
        const bStep = 0.43;
        const bStart = 5.44; // outer edge at ~5.64
        const perpBonus0 = 7.86;
        const perpBonusStep = 0.58;
        state.bonuses[s].forEach((t, idx) => {
          const col = idx % 8;
          const row = Math.floor(idx / 8);
          const along = bStart - col * bStep;
          const perp = perpBonus0 - row * perpBonusStep;
          if (s === 1) {
            t.targetPos = [perp, 0.16, along];
            t.targetRot = [-Math.PI / 2, Math.PI / 2, 0];
          } else if (s === 2) {
            t.targetPos = [along, 0.16, -perp];
            t.targetRot = [-Math.PI / 2, Math.PI, 0];
          } else {
            t.targetPos = [-perp, 0.16, -along];
            t.targetRot = [-Math.PI / 2, -Math.PI / 2, 0];
          }
          t.targetScale = bs;
          t.concealed = false;
          t.showJinGlow = false;
          t._aoL = (idx % 8) > 0 ? 0.65 : 0.0;
          t._aoR = ((idx % 8) < 7 && idx < bCount - 1) ? 0.65 : 0.0;
        });

        if (totalMeldTiles > 0) {
          const bonusCols = Math.min(bCount, 8);
          const bonusNearEdge = bonusCols > 0 ? (bStart - (bonusCols - 1) * bStep - 0.44 * bs) : 5.65;
          const meldOuter = -5.65;
          const maxMeldEdge = bonusCols > 0 ? (bonusNearEdge - 0.36) : 5.65;
          const availSpan = Math.max(2.0, maxMeldEdge - meldOuter);
          let ms = 0.58;
          let mStep = 0.90 * ms;
          let mGap = 0.16;
          const rawSpan = (totalMeldTiles - 1) * mStep + meldGaps * mGap + 0.88 * ms;
          if (rawSpan > availSpan) {
            const fit = availSpan / rawSpan;
            ms *= fit;
            mStep *= fit;
            mGap *= fit;
          }
          let cursor = meldOuter + 0.44 * ms;
          for (const meld of melds) {
            for (let mi = 0; mi < meld.tiles.length; mi++) {
              const t = meld.tiles[mi];
              const isHidden = meld.type === 'ckong' && !revealAll;
              const rx = isHidden ? Math.PI / 2 : -Math.PI / 2;
              if (s === 1) {
                t.targetPos = [7.52, 0.20, cursor];
                t.targetRot = [rx, Math.PI / 2, 0];
              } else if (s === 2) {
                t.targetPos = [cursor, 0.20, -7.52];
                t.targetRot = [rx, Math.PI, 0];
              } else {
                t.targetPos = [-7.52, 0.20, -cursor];
                t.targetRot = [rx, -Math.PI / 2, 0];
              }
              t.targetScale = ms;
              t.concealed = isHidden; // Concealed kong stays facedown & masked for other players!
              t.showJinGlow = false;
              t._aoL = mi > 0 ? 0.72 : 0.0;
              t._aoR = mi < meld.tiles.length - 1 ? 0.72 : 0.0;
              cursor += mStep;
            }
            cursor += mGap;
          }
        }
      }
    }

    // --- Discard Ponds (6 tiles/row, clean non-clipping grid for up to 24+ discards/player!) ---
    for (let s = 0; s < SEAT_COUNT; s++) {
      const ds = 0.66;
      const colStep = 0.625;
      const rowStep = 0.84;
      state.discards[s].forEach((t, idx) => {
        const col = idx % 6;
        const row = Math.floor(idx / 6);
        const across = (col - 2.5) * colStep;
        const out = 2.42 + (row % 4) * rowStep;
        const stackY = 0.20 + Math.floor(row / 4) * 0.38;
        const jitter = (t._yawJitter || 0) * 0.25;
        if (s === 0) {
          t.targetPos = [across, stackY, out];
          t.targetRot = [-Math.PI / 2, jitter, 0];
        } else if (s === 1) {
          t.targetPos = [out, stackY, -across];
          t.targetRot = [-Math.PI / 2, Math.PI / 2 + jitter, 0];
        } else if (s === 2) {
          t.targetPos = [-across, stackY, -out];
          t.targetRot = [-Math.PI / 2, Math.PI + jitter, 0];
        } else {
          t.targetPos = [-out, stackY, across];
          t.targetRot = [-Math.PI / 2, -Math.PI / 2 + jitter, 0];
        }
        t.targetScale = ds;
        t.concealed = false;
        t.isLastDiscard = (t === state.lastDiscardTile);
        t.showJinGlow = false;
        t._aoL = 0.0;
        t._aoR = 0.0;
      });
    }

    // --- Jin Indicator Tile (proudly flipped up on the tail wall!) ---
    if (state.jinIndicator && state.jinIndicator.zone === 'jinIndicator') {
      const t = state.jinIndicator;
      t.targetPos = [0, 1.24, -6.05];
      t.targetRot = [-0.40, 0, 0];
      t.targetScale = 0.90;
      t.concealed = false;
      t.showJinGlow = true;
    }
  }

  // Seat display helpers (automatically rotated to local perspective in P2P!)
  function toVisualSeat(realSeat) {
    return (realSeat - net.mySeat + 4) % 4;
  }
  function seatDisplayName(visualSeat) {
    const real = (visualSeat + net.mySeat) % 4;
    if (visualSeat === 0) return net.role === 'solo' ? 'You' : `${net.seats[real].name} (You)`;
    return net.seats[real] ? net.seats[real].name : PLAYER_NAMES[visualSeat];
  }
  function seatDisplayAvatar(visualSeat) {
    const real = (visualSeat + net.mySeat) % 4;
    return (net.seats[real] && net.seats[real].avatar) || DEFAULT_AVATARS[visualSeat];
  }

  const lastSeatDomKey = ['', '', '', ''];
  function updateRemainingWallUI() {
    const left = net.role === 'guest'
      ? Math.max(0, net.guestWallLeft)
      : Math.max(0, state.tailIdx - state.drawIdx + 1 - RESERVE_TILES);
    document.getElementById('wall-count').textContent = String(left);
    document.getElementById('round-label').textContent = `Round ${state.round}`;
    document.getElementById('player-score').textContent = String(state.scores[0]);
    for (let s = 0; s < 4; s++) {
      const badge = document.getElementById(`seat-badge-${s}`);
      const dispName = seatDisplayName(s);
      const dispAv = seatDisplayAvatar(s);
      const isDealer = s === state.dealerSeat;
      const domKey = `${dispName}|${dispAv}|${isDealer}`;
      if (lastSeatDomKey[s] !== domKey) {
        lastSeatDomKey[s] = domKey;
        const nameEl = badge.querySelector('.seat-name');
        const avEl = badge.querySelector('.seat-avatar');
        if (avEl) avEl.textContent = dispAv;
        if (nameEl) {
          const tagHtml = `<span class="dealer-tag" id="dealer-${s}" style="display:${isDealer ? 'inline-block' : 'none'};">DEALER</span>`;
          nameEl.innerHTML = `${escapeHtml(dispName)} ${tagHtml}`;
        }
      }
      document.getElementById(`score-${s}`).textContent = String(state.scores[s]);
      const bPts = state.bonuses[s].reduce((acc, t) => acc + bonusPointsForTile(t.suit), 0);
      document.getElementById(`bonus-${s}`).textContent = String(bPts);
      badge.classList.toggle('active', s === state.activeSeat && (state.phase === 'play' || state.phase === 'awaitAction'));
    }
    renderer.refreshConsoleTexture(state.activeSeat, left, state.phase === 'shuffling', state.diceVals[0], state.diceVals[1]);
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function getVisibleTileCounts() {
    const map = {};
    const bump = (c) => { map[c] = (map[c] || 0) + 1; };
    for (let s = 0; s < 4; s++) {
      for (const t of state.discards[s]) bump(t.code);
      for (const m of state.melds[s]) {
        if (m.type !== 'ckong' || s === 0) for (const t of m.tiles) bump(t.code);
      }
    }
    if (state.jinIndicator) bump(state.jinIndicator.code);
    for (const t of state.hands[0]) bump(t.code);
    return map;
  }

  function updateTenpaiUI() {
    const bar = document.getElementById('tenpai-bar');
    const holder = document.getElementById('tenpai-tiles');
    if (state.phase !== 'play' && state.phase !== 'awaitAction') {
      bar.classList.remove('show');
      return;
    }
    const meldsNeeded = 5 - state.melds[0].length;
    if (state.hands[0].length !== meldsNeeded * 3 + 1 || state.jinCode < 0) {
      bar.classList.remove('show');
      return;
    }
    const waits = computeTenpaiWaits(state.hands[0], state.melds[0], state.jinCode, getVisibleTileCounts());
    if (waits.length === 0) {
      bar.classList.remove('show');
      return;
    }
    holder.innerHTML = '';
    waits.slice(0, 9).forEach((w) => {
      const chip = document.createElement('div');
      chip.className = 'tenpai-chip';
      const c = document.createElement('canvas');
      c.width = 60; c.height = 80;
      drawMiniTileCanvas(c, w.code);
      chip.appendChild(c);
      holder.appendChild(chip);
    });
    bar.classList.add('show');
  }

  let toastTimer = null;
  function showToast(msg, ms = 2200) {
    const el = document.getElementById('status-toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    if (ms > 0) toastTimer = setTimeout(() => el.classList.remove('show'), ms);
  }

  const bubbleTimers = [null, null, null, null];
  function showBubble(seat, text, gold = false, ms = 1400) {
    const el = document.getElementById(`bubble-${seat}`);
    el.textContent = text;
    el.classList.toggle('gold', gold);
    el.classList.add('show');
    clearTimeout(bubbleTimers[seat]);
    bubbleTimers[seat] = setTimeout(() => el.classList.remove('show'), ms);
  }

  function showTooltip(tile) {
    const el = document.getElementById('tile-tooltip');
    if (!tile) {
      el.classList.remove('show');
      return;
    }
    const isJin = tile.code === state.jinCode;
    el.innerHTML = `${tileLabel(tile.code)} ${isJin ? '<span class="gold-pill">★ GOLD WILD</span>' : ''}`;
    el.classList.add('show');
  }

  // =========================================================================
  // 9. AUTOMATIC SORTING TABLE FULL ROUND FLOW
  // =========================================================================

  function remainingDrawCount() {
    return (state.tailIdx - state.drawIdx + 1) - RESERVE_TILES;
  }

  // Always pop TOP tier (odd slot) before BOTTOM tier (even slot) — zero floating tiles!
  function drawFromFront() {
    if (state.drawIdx > state.tailIdx || remainingDrawCount() <= 0) return null;
    const idx = state.drawIdx++;
    const stack = Math.floor(idx / 2);
    const slot = (idx % 2 === 0) ? (stack * 2 + 1) : (stack * 2);
    return state.wall[slot];
  }

  function drawFromTail() {
    if (state.tailIdx < state.drawIdx) return null;
    // tailIdx counts 143(top), 142(bottom), 141(top), 140(bottom)... always pops top first!
    return state.wall[state.tailIdx--];
  }

  let roundRunToken = 0;

  async function startAutomaticRound(isFirstStart = false) {
    if (net.role === 'guest') {
      net.sendToHost({ type: 'request_next_round' });
      showToast('Asked host to deal the next round!', 1800);
      return;
    }
    const token = ++roundRunToken;
    sfx.unlock();
    hideActionBar();
    document.getElementById('welcome-overlay').classList.remove('show');
    document.getElementById('mp-overlay').classList.remove('show');
    document.getElementById('result-overlay').classList.remove('show');
    document.getElementById('tenpai-bar').classList.remove('show');
    document.getElementById('jin-card').style.display = 'none';
    if (net.role === 'host') {
      net.broadcast({ type: 'fx_shuffle', round: state.round, dealerSeat: state.dealerSeat, seats: net.getPublicSeats(), botDifficulty: state.botDifficulty });
    }

    state.phase = 'shuffling';
    state.busy = true;
    state.awaitingPlayerDiscard = false;
    state.selectedTile = null;
    state.hoveredTile = null;
    state.hintedTile = null;
    state.draggingTile = null;
    state.justDrawnTile = null;
    state.lastDiscardTile = null;
    state.jinCode = -1;
    state.jinIndicator = null;
    state.hands = [[], [], [], []];
    state.bonuses = [[], [], [], []];
    state.melds = [[], [], [], []];
    state.discards = [[], [], [], []];
    state.turnCount = 0;
    updateRemainingWallUI();

    // STEP 1: Center elevator pit opens & ALL 144 tiles drop/sweep into the automatic table pit!
    showToast('Automatic table clearing & opening center pit...', 0);
    sfx.playElevatorWhoosh();
    await animateVal('lidOpen', 1.0, 0.42);
    if (token !== roundRunToken) return;

    state.tiles.forEach((t, i) => {
      t.isSelected = false; t.isHovered = false; t.isHinted = false;
      t.isLastDiscard = false; t.showJinGlow = false; t.dimAmt = 0;
      t.phys = null; t.wobble = 0; t.wobbleVel = 0; t.shakeT = 0; t.concealed = false;
      const delay = isFirstStart ? 0 : (i % 12) * 0.015;
      setTimeout(() => {
        if (token !== roundRunToken) return;
        launchArc(
          t,
          [(Math.random() - 0.5) * 1.9, -1.65 - Math.random() * 0.4, (Math.random() - 0.5) * 1.9],
          [Math.random() * 5, Math.random() * 5, Math.random() * 5],
          0.65,
          0.42,
          0.8 + Math.random() * 0.7
        );
      }, delay * 1000);
    });
    sfx.startShuffleMachine();
    await sleep(660);
    if (token !== roundRunToken) { sfx.stopShuffleMachine(); return; }

    // STEP 2: Close pit lid while tiles rattle & sort internally!
    showToast('Shuffling & stacking 144 tiles inside table...', 0);
    state.shuffleRumble = 1.0;
    await animateVal('lidOpen', 0.0, 0.34);
    await sleep(820);
    if (token !== roundRunToken) { sfx.stopShuffleMachine(); return; }
    state.shuffleRumble = 0;
    sfx.stopShuffleMachine();

    // Shuffle logical wall deck
    state.wall = shuffleArray([...state.tiles]);
    state.drawIdx = 0;
    state.tailIdx = TOTAL_TILES - 1;
    state.wall.forEach((t, idx) => {
      const tf = getWallFaceDownTransform(idx);
      t.zone = 'wall';
      t.pos = [tf.pos[0], -0.95, tf.pos[2]];
      t.targetPos = [tf.pos[0], -0.95, tf.pos[2]];
      t.rot = [...tf.rot];
      t.targetRot = [...tf.rot];
      t.scale = tf.scale;
      t.targetScale = tf.scale;
      t.visible = true;
      t.arc = null;
      t._yawJitter = (Math.random() - 0.5) * 0.08;
      const sideIdx = Math.floor((idx % 36) / 2);
      t._aoL = sideIdx > 0 ? 0.85 : 0;
      t._aoR = sideIdx < 17 ? 0.85 : 0;
    });

    // STEP 3: Open 4 elevator slits & rise the 4 gleaming double-stacked walls straight up!
    if (net.role === 'host') net.broadcast({ type: 'fx_walls' });
    showToast('Rising 4 freshly stacked walls!', 0);
    sfx.playElevatorWhoosh();
    await animateVal('wallSlotOpen', 1.0, 0.25);
    state.wall.forEach((t, idx) => {
      const tf = getWallFaceDownTransform(idx);
      const side = Math.floor(idx / 36);
      setTimeout(() => {
        if (token !== roundRunToken) return;
        t.targetPos = [...tf.pos];
      }, side * 90 + (idx % 36) * 6);
    });
    await sleep(880);
    if (token !== roundRunToken) return;

    // STEP 4: Roll 2 real 3D dice inside the acrylic dome!
    showToast('Rolling dice...', 0);
    sfx.playDice();
    state.diceVals = [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];
    if (net.role === 'host') net.broadcast({ type: 'fx_dice', vals: [...state.diceVals], dealerSeat: state.dealerSeat });
    state.diceSpinning = true;
    await sleep(820);
    if (token !== roundRunToken) return;
    state.diceSpinning = false;
    state.diceVals.forEach((v, i) => {
      setDiceFacePose(state.dice[i], v);
      state.dice[i].y = 0.42 + i * 0.08;
      state.dice[i].vy = 0.6;
      state.dice[i].settling = true;
    });
    showToast(`Rolled ${state.diceVals[0]} + ${state.diceVals[1]} · ${seatDisplayName(state.dealerSeat)} deals!`, 1100);
    await sleep(500);
    if (token !== roundRunToken) return;

    // STEP 5: Rapid animated dealing (4-tile batches × 4 rounds = 16 each, +1 to Dealer = 17!)
    if (net.role === 'host') net.broadcast({ type: 'fx_deal', dealerSeat: state.dealerSeat });
    showToast('Dealing 16-tile Fujian hands...', 0);
    for (let batch = 0; batch < 4; batch++) {
      for (let off = 0; off < 4; off++) {
        const seat = (state.dealerSeat + off) % 4;
        for (let k = 0; k < 4; k++) {
          const t = drawFromFront();
          if (!t) continue;
          t.zone = 'hand';
          t.seat = seat;
          state.hands[seat].push(t);
        }
        computeSeatLayouts(false);
        state.hands[seat].slice(-4).forEach((t) => {
          launchArc(t, t.targetPos, t.targetRot, t.targetScale, 0.28, 1.85);
        });
        sfx.playClack(1.0 + batch * 0.06, 0.42);
        await sleep(75);
        if (token !== roundRunToken) return;
      }
    }
    // Dealer gets 17th tile!
    const extra = drawFromFront();
    if (extra) {
      extra.zone = 'hand';
      extra.seat = state.dealerSeat;
      state.hands[state.dealerSeat].push(extra);
      if (state.dealerSeat === 0) state.justDrawnTile = extra;
      computeSeatLayouts(false);
      launchArc(extra, extra.targetPos, extra.targetRot, extra.targetScale, 0.28, 2.0);
    }
    sortHand(state.hands[0]);
    computeSeatLayouts(false);
    updateRemainingWallUI();
    await sleep(420);
    if (token !== roundRunToken) return;

    // STEP 6: Automatic Bonus / Flower / Honor Replacement (补花)!
    showToast('Replacing Flowers, Seasons, Winds & Dragons (+★ Bonus)...', 0);
    await replaceAllInitialBonuses(token);
    if (token !== roundRunToken) return;

    // STEP 7: Open the Jin (开金) — Flip a suited tile from the tail wall!
    let indicator = drawFromTail();
    while (indicator && indicator.isBonus) {
      indicator.zone = 'bonus';
      indicator.seat = state.dealerSeat;
      state.bonuses[state.dealerSeat].push(indicator);
      sfx.playFlower();
      computeSeatLayouts(false);
      launchArc(indicator, indicator.targetPos, indicator.targetRot, indicator.targetScale, 0.34, 2.4);
      showBubble(state.dealerSeat, `Bonus +${bonusPointsForTile(indicator.suit)}★`, true);
      await sleep(360);
      if (token !== roundRunToken) return;
      indicator = drawFromTail();
    }
    state.jinIndicator = indicator;
    state.jinCode = indicator.code;
    indicator.zone = 'jinIndicator';
    computeSeatLayouts(false);
    launchArc(indicator, indicator.targetPos, indicator.targetRot, indicator.targetScale, 0.45, 2.8);
    sfx.playJinReveal();
    fx.burst(42, 'gold', window.innerWidth * 0.5, window.innerHeight * 0.30);

    // Show HUD Gold/Jin card!
    drawMiniTileCanvas(document.getElementById('jin-canvas'), state.jinCode);
    document.getElementById('jin-name').textContent = tileLabel(state.jinCode);
    document.getElementById('jin-card').style.display = 'flex';

    // Re-sort player's hand so Gold wildcards shine neatly on the left!
    sortHand(state.hands[0]);
    computeSeatLayouts(false);
    updateRemainingWallUI();
    showToast(`★ GOLD (Jin) is ${tileLabel(state.jinCode)}! Wildcard active!`, 2800);
    await sleep(950);
    if (token !== roundRunToken) return;

    // Begin play! Check Qiang Jin (first-turn Gold win) for dealer AND non-dealers taking in the flipped Jin!
    state.phase = 'play';
    state.busy = false;
    state.activeSeat = state.dealerSeat;
    state.dealerFirstTurn = true;
    addLogEntry(`Round ${state.round} · Gold (Jin) is ${tileLabel(state.jinCode)}`, 'jin', true);
    updateRemainingWallUI();
    net.broadcastSync('jin', null, `★ GOLD (Jin) is ${tileLabel(state.jinCode)}!`);

    // Check non-dealers for Qiang Jin (first-turn win by taking in the flipped Jin tile as their 17th tile!)
    for (let off = 1; off <= 3; off++) {
      const s = (state.dealerSeat + off) % 4;
      // Non-dealer Qiang Jin: allow San Jin Dao ONLY if they genuinely hold 3 natural Jins (not 2 + borrowed indicator)!
      const ownJins = state.hands[s].filter(t => t.code === state.jinCode).length;
      const qjWin = checkWinningHand(state.hands[s].concat([indicator]), state.melds[s], state.jinCode, true, true, ownJins >= 3);
      if (!qjWin) continue;
      state.activeSeat = s;
      updateRemainingWallUI();
      if (s === 0) {
        net.broadcastSync(null, null, `Waiting for ${logActorName(0)}...`);
        const takeIt = await new Promise((resolve) => {
          const bar = document.getElementById('action-bar');
          bar.innerHTML = '';
          state.phase = 'awaitAction';
          const wb = document.createElement('button');
          wb.className = 'act-btn act-win';
          wb.innerHTML = `✨ Qiang Jin! ${qjWin.titleCN}`;
          wb.onclick = () => { hideActionBar(); state.phase = 'play'; resolve(true); };
          const sb = document.createElement('button');
          sb.className = 'act-btn act-skip';
          sb.textContent = 'Skip';
          sb.onclick = () => { hideActionBar(); state.phase = 'play'; resolve(false); };
          bar.appendChild(wb); bar.appendChild(sb); bar.classList.add('show');
          showToast(`★ Qiang Jin! You can win by taking in the Gold (${tileShortName(state.jinCode)})!`, 0);
        });
        if (takeIt) { await declareWin(0, qjWin, indicator, -1); return; }
      } else if (net.isRemoteHuman(s)) {
        const resp = await net.awaitRemoteAction(s, {
          kind: 'claim', discarder: state.dealerSeat, tileCode: indicator.code,
          win: { title: `Qiang Jin! ${qjWin.title}`, titleCN: '抢金' },
          canKong: false, canPong: false, chows: [],
        }, false);
        if (state.phase !== 'play') return;
        if (resp && resp.kind === 'win') { await declareWin(s, qjWin, indicator, -1); return; }
      } else {
        await sleep(500);
        await declareWin(s, qjWin, indicator, -1);
        return;
      }
    }

    state.activeSeat = state.dealerSeat;
    updateRemainingWallUI();
    await handleSeatTurnStart(state.dealerSeat, true);
  }

  async function replaceAllInitialBonuses(token) {
    let anyReplaced = true;
    while (anyReplaced) {
      anyReplaced = false;
      for (let s = 0; s < 4; s++) {
        const bonusIdx = [];
        state.hands[s].forEach((t, i) => { if (t.isBonus) bonusIdx.push(i); });
        if (bonusIdx.length === 0) continue;
        anyReplaced = true;
        // Move all bonus tiles in this wave
        for (let k = bonusIdx.length - 1; k >= 0; k--) {
          const t = state.hands[s].splice(bonusIdx[k], 1)[0];
          t.zone = 'bonus';
          t.seat = s;
          state.bonuses[s].push(t);
          const rep = drawFromTail();
          if (rep) {
            rep.zone = 'hand';
            rep.seat = s;
            state.hands[s].push(rep);
          }
        }
        sfx.playFlower();
        if (s === 0) showBubble(0, `Bonus +${bonusIdx.length}!`, true, 1200);
        else showBubble(s, `Flower!`, true, 1000);
        sortHand(state.hands[0]);
        computeSeatLayouts(false);
        state.bonuses[s].slice(-bonusIdx.length).forEach(t => {
          launchArc(t, t.targetPos, t.targetRot, t.targetScale, 0.30, 1.9);
        });
        updateRemainingWallUI();
        await sleep(300);
        if (token !== roundRunToken) return;
      }
    }
    sortHand(state.hands[0]);
    computeSeatLayouts(false);
    await sleep(220);
  }

  async function replaceBonusesForDraw(seat, tile) {
    let cur = tile;
    // Compute wall/bonus replacement for live draws and log it cleanly!
    while (cur && cur.isBonus) {
      cur.zone = 'bonus';
      cur.seat = seat;
      state.bonuses[seat].push(cur);
      sfx.playFlower();
      showBubble(seat, `${tileShortName(cur.code)} +${bonusPointsForTile(cur.suit)}★`, true, 1300);
      addLogEntry(`${logActorName(seat)} replaced ${tileShortName(cur.code)} (+${bonusPointsForTile(cur.suit)}★)`, 'bonus', true);
      computeSeatLayouts(false);
      launchArc(cur, cur.targetPos, cur.targetRot, cur.targetScale, 0.32, 2.0);
      updateRemainingWallUI();
      net.broadcastSync('flower', null, null);
      await sleep(360);
      cur = drawFromTail();
      if (!cur) return null;
      cur.zone = 'hand';
      cur.seat = seat;
    }
    return cur;
  }

  async function animateVal(prop, target, durSec) {
    const start = state[prop];
    const t0 = performance.now();
    return new Promise((resolve) => {
      function step(now) {
        const p = clamp((now - t0) / (durSec * 1000), 0, 1);
        state[prop] = lerp(start, target, smoothstep(p));
        if (p < 1) requestAnimationFrame(step);
        else resolve();
      }
      requestAnimationFrame(step);
    });
  }

  function setDiceFacePose(d, val) {
    // Orient box face (1..6) straight UP (+Y)
    const poses = {
      1: [Math.PI / 2, 0.2, 0],
      2: [0, 0.3, 0],
      3: [0, -0.2, Math.PI / 2],
      4: [0, 0.15, -Math.PI / 2],
      5: [Math.PI, 0.2, 0],
      6: [-Math.PI / 2, -0.2, 0],
    };
    const p = poses[val] || poses[1];
    d.rx = p[0]; d.ry = p[1]; d.rz = p[2]; d.y = 0;
  }

  // =========================================================================
  // 10. TURN LOOP, ACTIONS (Chow / Pong / Kong / Win), & AI
  // =========================================================================

  let pendingLocalClaimResolve = null;

  function hideActionBar() {
    const bar = document.getElementById('action-bar');
    bar.classList.remove('show');
    bar.innerHTML = '';
    state.pendingPlayerAction = null;
    if (pendingLocalClaimResolve) {
      const fn = pendingLocalClaimResolve;
      pendingLocalClaimResolve = null;
      fn(null);
    }
  }

  async function drawTileAndStartTurn(seat) {
    if (state.phase !== 'play') return;
    if (remainingDrawCount() <= 0) {
      endRoundDraw();
      return;
    }
    state.activeSeat = seat;
    updateRemainingWallUI();

    let drawn = drawFromFront();
    if (!drawn) { endRoundDraw(); return; }
    drawn.zone = 'hand';
    drawn.seat = seat;
    drawn = await replaceBonusesForDraw(seat, drawn);
    if (!drawn) { endRoundDraw(); return; }

    state.hands[seat].push(drawn);
    if (seat === 0) {
      state.justDrawnTile = drawn;
      sfx.playClack(1.18, 0.52);
    }
    computeSeatLayouts(false);
    launchArc(drawn, drawn.targetPos, drawn.targetRot, drawn.targetScale, 0.28, 1.55);
    updateRemainingWallUI();
    await sleep(220);
    await handleSeatTurnStart(seat, false);
  }

  function findSelfKongs(seat) {
    const hand = state.hands[seat];
    const counts = {};
    for (const t of hand) {
      if (t.code === state.jinCode || t.suit > 2) continue;
      (counts[t.code] = counts[t.code] || []).push(t);
    }
    const res = [];
    // Concealed kong (4 in hand)
    for (const codeStr of Object.keys(counts)) {
      if (counts[codeStr].length === 4) {
        res.push({ type: 'ckong', code: Number(codeStr), tiles: counts[codeStr] });
      }
    }
    // Added kong (1 in hand matching an exposed pong!)
    for (const m of state.melds[seat]) {
      if (m.type === 'pong') {
        const match = hand.find(t => t.code === m.tiles[0].code && t.code !== state.jinCode);
        if (match) res.push({ type: 'akong', meld: m, tile: match, code: match.code });
      }
    }
    return res;
  }

  function getDangerContext(seat) {
    let maxOpponentMelds = 0;
    const recentDiscards = new Set();
    for (let s = 0; s < 4; s++) {
      if (s !== seat && state.melds[s].length > maxOpponentMelds) {
        maxOpponentMelds = state.melds[s].length;
      }
      const d = state.discards[s];
      for (let i = Math.max(0, d.length - 3); i < d.length; i++) {
        recentDiscards.add(d[i].code);
      }
    }
    return { maxOpponentMelds, wallLeft: remainingDrawCount(), recentDiscards };
  }

  async function handleSeatTurnStart(seat, isOpening) {
    if (state.phase !== 'play') return;
    state.activeSeat = seat;
    state.hasDiscardedThisTurn = false;
    state.hintedTile = null;
    updateRemainingWallUI();

    const isQiangJin = isOpening && state.dealerFirstTurn && seat === state.dealerSeat;
    const winRes = checkWinningHand(state.hands[seat], state.melds[seat], state.jinCode, true, isQiangJin);
    const selfKongs = findSelfKongs(seat);

    if (seat === 0) {
      updateTenpaiUI();
      if (winRes || selfKongs.length > 0) {
        state.awaitingPlayerDiscard = false;
        net.broadcastSync(null, null, `Waiting for ${logActorName(0)}...`);
        showSelfActionBar(winRes, selfKongs);
      } else {
        state.awaitingPlayerDiscard = true;
        showToast('Your turn — drag to felt or click twice to discard', 0);
        net.broadcastSync(null, null, `${logActorName(0)}'s turn`);
      }
    } else if (net.isRemoteHuman(seat)) {
      // Remote human friend's turn!
      state.awaitingPlayerDiscard = false;
      const rName = net.seats[seat].name;
      if (winRes || selfKongs.length > 0) {
        showToast(`Waiting for ${rName}...`, 0);
        const prompt = {
          kind: 'self',
          win: winRes ? { title: winRes.title, titleCN: winRes.titleCN } : null,
          kongs: selfKongs.map((kg, idx) => ({ idx, code: kg.code, label: tileShortName(kg.code) })),
        };
        const resp = await net.awaitRemoteAction(seat, prompt, false);
        if (state.phase !== 'play') return;
        if (resp && resp.kind === 'win' && winRes) {
          await declareWin(seat, winRes, null, -1);
          return;
        }
        if (resp && resp.kind === 'self_kong' && selfKongs[resp.kongIdx]) {
          await executeSelfKong(seat, selfKongs[resp.kongIdx]);
          return;
        }
        // Remote chose Keep Playing -> now wait for their discard!
      }
      showToast(`Waiting for ${rName} to discard...`, 0);
      const discResp = await net.awaitRemoteAction(seat, null, true);
      if (state.phase !== 'play') return;
      if (discResp && discResp.kind === 'discard') {
        const tile = state.hands[seat].find(t => t.id === discResp.tileId && t.code !== state.jinCode);
        if (tile) {
          await executeDiscard(seat, tile);
          return;
        }
      }
      // Fallback if disconnected mid-turn -> bot plays cleanly so table never freezes!
      const fallback = chooseBestDiscard(state.hands[seat], state.jinCode, getVisibleTileCounts(), state.botDifficulty, state.melds[seat], getDangerContext(seat));
      if (fallback) await executeDiscard(seat, fallback);
    } else {
      // AI turn scaled by bot difficulty!
      net.broadcastSync(null, null, null);
      const cfg = BOT_LEVELS[state.botDifficulty] || BOT_LEVELS.casual;
      await sleep(cfg.thinkMin + Math.random() * (cfg.thinkMax - cfg.thinkMin));
      if (state.phase !== 'play') return;
      if (winRes) {
        await declareWin(seat, winRes, null, -1);
        return;
      }
      if (selfKongs.length > 0 && Math.random() < cfg.kongChance) {
        await executeSelfKong(seat, selfKongs[0]);
        return;
      }
      if (Math.random() < 0.08 && cfg.quips.length) {
        const q = cfg.quips[Math.floor(Math.random() * cfg.quips.length)];
        showBubble(seat, q, false, 1100);
        net.broadcastSync(null, { seat, text: q, gold: false }, null);
      }
      const chosen = chooseBestDiscard(
        state.hands[seat],
        state.jinCode,
        getVisibleTileCounts(),
        state.botDifficulty,
        state.melds[seat],
        getDangerContext(seat)
      );
      if (chosen) {
        await executeDiscard(seat, chosen);
      }
    }
  }

  function showSelfActionBar(winRes, selfKongs) {
    const bar = document.getElementById('action-bar');
    bar.innerHTML = '';
    state.phase = 'awaitAction';

    if (winRes) {
      const btn = document.createElement('button');
      btn.className = 'act-btn act-win';
      btn.innerHTML = `✨ Win! ${winRes.titleCN}`;
      btn.onclick = () => {
        hideActionBar();
        state.phase = 'play';
        declareWin(0, winRes, null, -1);
      };
      bar.appendChild(btn);
    }

    if (selfKongs.length > 0) {
      selfKongs.forEach((kg) => {
        const btn = document.createElement('button');
        btn.className = 'act-btn act-kong';
        btn.innerHTML = `Kong ${tileShortName(kg.code)}`;
        btn.onclick = () => {
          hideActionBar();
          state.phase = 'play';
          executeSelfKong(0, kg);
        };
        bar.appendChild(btn);
      });
    }

    const skip = document.createElement('button');
    skip.className = 'act-btn act-skip';
    skip.textContent = 'Keep Playing';
    skip.onclick = () => {
      hideActionBar();
      state.phase = 'play';
      state.awaitingPlayerDiscard = true;
      showToast('Pick a tile to discard!', 0);
    };
    bar.appendChild(skip);
    bar.classList.add('show');
    showToast(winRes ? `★ You can win with ${winRes.title}!` : 'You can declare a Kong!', 0);
  }

  async function executeSelfKong(seat, kg) {
    const isConcealed = kg.type === 'ckong';
    showBubble(seat, isConcealed ? 'Concealed Kong!' : 'Kong! +★', true, 1200);
    sfx.playMeld();
    if (isConcealed) {
      kg.tiles.forEach((t) => {
        const idx = state.hands[seat].indexOf(t);
        if (idx >= 0) state.hands[seat].splice(idx, 1);
        t.zone = 'meld';
        t.showJinGlow = false;
        t.concealed = seat !== 0;
      });
      state.melds[seat].push({ type: 'ckong', tiles: kg.tiles });
      // NEVER reveal the tile faces of a concealed kong to other players!
      addLogEntry(`${logActorName(seat)} declared a Concealed Kong (facedown)`, 'meld', true);
    } else {
      const idx = state.hands[seat].indexOf(kg.tile);
      if (idx >= 0) state.hands[seat].splice(idx, 1);
      kg.tile.zone = 'meld';
      kg.tile.concealed = false;
      kg.meld.type = 'kong';
      kg.meld.tiles.push(kg.tile);
      addLogEntry(`${logActorName(seat)} upgraded Kong ${tileShortName(kg.code)}`, 'meld', true);
    }
    state.activeSeat = seat;
    computeSeatLayouts(false);
    updateRemainingWallUI();
    net.broadcastSync('meld', { seat, text: isConcealed ? 'Concealed Kong!' : 'Kong!', gold: true }, null);
    await sleep(320);

    // Draw replacement tile from tail wall!
    let rep = drawFromTail();
    if (!rep) { endRoundDraw(); return; }
    rep.zone = 'hand';
    rep.seat = seat;
    rep = await replaceBonusesForDraw(seat, rep);
    if (!rep) { endRoundDraw(); return; }
    state.hands[seat].push(rep);
    if (seat === 0) state.justDrawnTile = rep;
    computeSeatLayouts(false);
    launchArc(rep, rep.targetPos, rep.targetRot, rep.targetScale, 0.30, 1.8);
    updateRemainingWallUI();
    net.broadcastSync(null, null, null);
    await sleep(300);
    await handleSeatTurnStart(seat, false);
  }

  async function executeDiscard(seat, tile, tossIntensity = 1.0) {
    // Guest delegates discards to Host!
    if (net.role === 'guest') {
      if (tile.code === state.jinCode) {
        tile.shakeT = 0.42;
        sfx.playBoop();
        showToast("Gold (Jin) wildcard can't be discarded — keep it!", 2200);
        computeSeatLayouts(false);
        return;
      }
      state.awaitingPlayerDiscard = false;
      state.selectedTile = null;
      state.justDrawnTile = null;
      showTooltip(null);
      sfx.playPick(sfx.panFromX(tile.pos[0]));
      net.sendToHost({ type: 'action', kind: 'discard', tileId: tile.id });
      return;
    }

    if (state.phase !== 'play') return;
    if (seat === 0 && tile.code === state.jinCode) {
      tile.shakeT = 0.42;
      sfx.playBoop();
      showToast("Gold (Jin) wildcard can't be discarded — keep it!", 2200);
      computeSeatLayouts(false);
      return;
    }

    const idx = state.hands[seat].indexOf(tile);
    if (idx < 0) return;
    state.hands[seat].splice(idx, 1);
    tile.zone = 'discard';
    tile.seat = seat;
    tile.isSelected = false;
    tile.isHovered = false;
    tile.isHinted = false;
    tile.showJinGlow = false;
    tile.dimAmt = 0;
    tile._aoL = 0;
    tile._aoR = 0;

    state.lastDiscardTile = tile;
    state.lastDiscardSeat = seat;
    state.dealerFirstTurn = false;
    state.discards[seat].push(tile);
    if (seat === 0) {
      state.awaitingPlayerDiscard = false;
      state.selectedTile = null;
      state.justDrawnTile = null;
      showTooltip(null);
    }
    state.turnCount++;

    const token = roundRunToken;
    computeSeatLayouts(false);
    launchThrow(tile, tile.targetPos, tile.targetRot, tile.targetScale, tossIntensity);
    sfx.playPick(sfx.panFromX(tile.pos[0]));
    addLogEntry(`${logActorName(seat)} discarded ${tileShortName(tile.code)}`, 'discard', true);
    updateRemainingWallUI();
    updateTenpaiUI();
    net.broadcastSync('discard', null, null);

    await sleep(360);
    if (token !== roundRunToken || state.phase !== 'play') return;
    await checkClaimsAfterDiscard(seat, tile);
  }

  async function promptSeatForClaim(seat, tile, discarder, opt, includeWin) {
    const winRes = includeWin ? opt.winRes : null;
    if (seat === 0) {
      return awaitLocalClaimPrompt(tile, discarder, winRes, opt.canKong, opt.canPong, opt.chows);
    }
    const prompt = {
      kind: 'claim',
      discarder,
      tileCode: tile.code,
      win: winRes ? { title: winRes.title, titleCN: winRes.titleCN } : null,
      canKong: opt.canKong,
      canPong: opt.canPong,
      chows: opt.chows.map((c, idx) => ({ idx, ranks: c.ranks, codes: c.codes })),
    };
    state.activeSeat = seat;
    updateRemainingWallUI();
    net.broadcastSync(null, null, `Waiting for ${net.seats[seat].name}...`);
    showToast(`Waiting for ${net.seats[seat].name}...`, 0);
    return net.awaitRemoteAction(seat, prompt, false);
  }

  function awaitLocalClaimPrompt(tile, discarder, winRes, canKong, canPong, chows) {
    return new Promise((resolve) => {
      pendingLocalClaimResolve = resolve;
      showClaimActionBar(tile, discarder, winRes, canKong, canPong, chows, resolve);
    });
  }

  // Authoritative 3-tier Mahjong claim priority: Win (Hu) > Kong/Pong (Gang/Peng) > Chow (Chi).
  async function resolveDiscardClaims(discarder, tile) {
    const token = roundRunToken;
    const nextSeat = (discarder + 1) % 4;
    const opts = [];
    for (let off = 1; off <= 3; off++) {
      const s = (discarder + off) % 4;
      const match = state.hands[s].filter(t => t.code === tile.code && t.code !== state.jinCode);
      opts.push({
        s,
        off,
        winRes: checkWinningHand(state.hands[s].concat([tile]), state.melds[s], state.jinCode, false, false),
        match,
        canKong: match.length === 3,
        canPong: match.length >= 2,
        chows: (s === nextSeat) ? getChowCombos(state.hands[s], tile, state.jinCode) : [],
      });
    }

    const responded = new Set();
    const deferred = {}; // seat -> lower-tier claim chosen while passing a higher-tier offer
    const guardActive = () => token === roundRunToken && state.phase === 'play';

    // Tier 1: Win claims (Hu) in CCW order from discarder
    for (const o of opts) {
      if (!o.winRes) continue;
      if (o.s === 0 || net.isRemoteHuman(o.s)) {
        const resp = await promptSeatForClaim(o.s, tile, discarder, o, true);
        if (!guardActive()) return;
        responded.add(o.s);
        if (resp && resp.kind === 'win') {
          await declareWin(o.s, o.winRes, tile, discarder);
          return;
        }
        if (resp && (resp.kind === 'kong' || resp.kind === 'pong' || resp.kind === 'chow')) {
          deferred[o.s] = resp;
        }
      } else {
        await sleep(380);
        if (!guardActive()) return;
        await declareWin(o.s, o.winRes, tile, discarder);
        return;
      }
    }

    // Tier 2: Kong (Gang) / Pong (Peng) — strictly takes precedence over Chow (Chi)!
    for (const o of opts) {
      if (!o.canKong && !o.canPong) continue;
      const prev = deferred[o.s];
      if (prev && prev.kind === 'kong' && o.canKong) {
        if (deferred[nextSeat] && deferred[nextSeat].kind === 'chow' && nextSeat !== o.s) {
          showToast(`${seatDisplayName(o.s)}'s Kong takes priority over Chow!`, 1800);
        }
        await executeClaim(o.s, 'kong', tile, discarder, o.match.slice(0, 3));
        return;
      }
      if (prev && prev.kind === 'pong' && o.canPong) {
        if (deferred[nextSeat] && deferred[nextSeat].kind === 'chow' && nextSeat !== o.s) {
          showToast(`${seatDisplayName(o.s)}'s Pong takes priority over Chow!`, 1800);
        }
        await executeClaim(o.s, 'pong', tile, discarder, o.match.slice(0, 2));
        return;
      }
      if (responded.has(o.s)) continue;

      if (o.s === 0 || net.isRemoteHuman(o.s)) {
        const resp = await promptSeatForClaim(o.s, tile, discarder, o, false);
        if (!guardActive()) return;
        responded.add(o.s);
        if (resp && resp.kind === 'kong' && o.canKong) {
          if (deferred[nextSeat] && deferred[nextSeat].kind === 'chow' && nextSeat !== o.s) {
            showToast(`${seatDisplayName(o.s)}'s Kong takes priority over Chow!`, 1800);
          }
          await executeClaim(o.s, 'kong', tile, discarder, o.match.slice(0, 3));
          return;
        }
        if (resp && resp.kind === 'pong' && o.canPong) {
          if (deferred[nextSeat] && deferred[nextSeat].kind === 'chow' && nextSeat !== o.s) {
            showToast(`${seatDisplayName(o.s)}'s Pong takes priority over Chow!`, 1800);
          }
          await executeClaim(o.s, 'pong', tile, discarder, o.match.slice(0, 2));
          return;
        }
        if (resp && resp.kind === 'chow' && o.chows[resp.chowIdx]) {
          deferred[o.s] = resp;
        }
      } else {
        if (o.canKong && shouldAIClaim(state.hands[o.s], state.melds[o.s], 'kong', tile, null, state.jinCode, state.botDifficulty)) {
          if (deferred[nextSeat] && deferred[nextSeat].kind === 'chow') {
            showToast(`${seatDisplayName(o.s)}'s Kong takes priority over Chow!`, 1800);
          }
          await sleep(360);
          if (!guardActive()) return;
          await executeClaim(o.s, 'kong', tile, discarder, o.match.slice(0, 3));
          return;
        }
        if (o.canPong && shouldAIClaim(state.hands[o.s], state.melds[o.s], 'pong', tile, null, state.jinCode, state.botDifficulty)) {
          if (deferred[nextSeat] && deferred[nextSeat].kind === 'chow') {
            showToast(`${seatDisplayName(o.s)}'s Pong takes priority over Chow!`, 1800);
          }
          await sleep(360);
          if (!guardActive()) return;
          await executeClaim(o.s, 'pong', tile, discarder, o.match.slice(0, 2));
          return;
        }
      }
    }

    // Tier 3: Chow (Chi) — only allowed for the next seat (CCW) if nobody won, konged, or ponged
    const co = opts[0];
    if (co && co.chows.length > 0) {
      const prev = deferred[co.s];
      if (prev && prev.kind === 'chow' && co.chows[prev.chowIdx]) {
        await executeClaim(co.s, 'chow', tile, discarder, co.chows[prev.chowIdx].pair);
        return;
      }
      if (!responded.has(co.s)) {
        if (co.s === 0 || net.isRemoteHuman(co.s)) {
          const resp = await promptSeatForClaim(co.s, tile, discarder, { ...co, canKong: false, canPong: false }, false);
          if (!guardActive()) return;
          if (resp && resp.kind === 'chow' && co.chows[resp.chowIdx]) {
            await executeClaim(co.s, 'chow', tile, discarder, co.chows[resp.chowIdx].pair);
            return;
          }
        } else if (shouldAIClaim(state.hands[co.s], state.melds[co.s], 'chow', tile, co.chows[0].pair, state.jinCode, state.botDifficulty)) {
          await sleep(360);
          if (!guardActive()) return;
          await executeClaim(co.s, 'chow', tile, discarder, co.chows[0].pair);
          return;
        }
      }
    }

    // No claims -> Next player draws!
    await drawTileAndStartTurn(nextSeat);
  }

  async function checkClaimsAfterDiscard(discarder, tile) {
    if (state.phase !== 'play') return;
    await resolveDiscardClaims(discarder, tile);
  }

  function showClaimActionBar(tile, discarder, winRes, canKong, canPong, chows, onPick) {
    const bar = document.getElementById('action-bar');
    bar.innerHTML = '';
    state.phase = 'awaitAction';

    const finish = (payload) => {
      const fn = onPick || pendingLocalClaimResolve;
      pendingLocalClaimResolve = null;
      hideActionBar();
      state.phase = 'play';
      if (fn) fn(payload);
    };

    if (winRes) {
      const btn = document.createElement('button');
      btn.className = 'act-btn act-win';
      btn.innerHTML = `✨ Win! ${winRes.titleCN}`;
      btn.onclick = () => finish({ kind: 'win' });
      bar.appendChild(btn);
    }

    if (canKong) {
      const btn = document.createElement('button');
      btn.className = 'act-btn act-kong';
      btn.innerHTML = `Kong ${tileShortName(tile.code)}`;
      btn.onclick = () => finish({ kind: 'kong' });
      bar.appendChild(btn);
    }

    if (canPong) {
      const btn = document.createElement('button');
      btn.className = 'act-btn act-pong';
      btn.innerHTML = `Pong ${tileShortName(tile.code)}`;
      btn.onclick = () => finish({ kind: 'pong' });
      bar.appendChild(btn);
    }

    if (chows.length > 0) {
      // ALWAYS show actual tile-preview chips for Chow (even when there is only 1 option!)
      const grp = document.createElement('div');
      grp.className = 'chow-choice-group';
      const lbl = document.createElement('span');
      lbl.style.cssText = 'font-size:11.5px;font-weight:800;color:#1d6952;padding:0 4px;';
      lbl.textContent = 'Chow:';
      grp.appendChild(lbl);
      chows.forEach((c, idx) => {
        const ob = document.createElement('button');
        ob.className = 'chow-option-btn';
        ob.title = `Chow ${c.ranks.join('-')}`;
        let marked = false;
        c.codes.forEach(code => {
          const cv = document.createElement('canvas');
          cv.width = 52; cv.height = 72;
          if (!marked && code === tile.code) { cv.className = 'claimed'; marked = true; }
          drawMiniTileCanvas(cv, code);
          ob.appendChild(cv);
        });
        ob.onclick = () => finish({ kind: 'chow', chowIdx: idx });
        grp.appendChild(ob);
      });
      bar.appendChild(grp);
    }

    const skip = document.createElement('button');
    skip.className = 'act-btn act-skip';
    skip.textContent = 'Skip';
    skip.onclick = () => finish({ kind: 'skip' });
    bar.appendChild(skip);
    bar.classList.add('show');
    // Sync authoritative active turn indicator during claim prompts!
    state.activeSeat = 0;
    updateRemainingWallUI();
    net.broadcastSync(null, null, `Waiting for ${logActorName(0)}...`);
    showToast(`${seatDisplayName(discarder)} discarded ${tileLabel(tile.code)}!`, 0);
  }

  async function executeClaim(seat, type, claimedTile, discarder, handPairs) {
    // Remove tile from discarder's pond
    const di = state.discards[discarder].indexOf(claimedTile);
    if (di >= 0) state.discards[discarder].splice(di, 1);
    state.lastDiscardTile = null;

    // Remove matching tiles from claiming seat's hand
    for (const ht of handPairs) {
      const hi = state.hands[seat].indexOf(ht);
      if (hi >= 0) state.hands[seat].splice(hi, 1);
      ht.zone = 'meld';
      ht.seat = seat;
    }
    claimedTile.zone = 'meld';
    claimedTile.seat = seat;

    const meldTiles = [...handPairs, claimedTile];
    if (type === 'chow') meldTiles.sort((a, b) => a.rank - b.rank);
    state.melds[seat].push({ type, tiles: meldTiles });
    state.activeSeat = seat;
    sfx.playMeld();
    const bText = type === 'chow' ? 'Chow!' : type === 'pong' ? 'Pong!' : 'Kong!';
    showBubble(seat, bText, type === 'kong', 1250);
    const actorName = logActorName(seat);
    if (type === 'chow') addLogEntry(`${actorName} chowed ${meldTiles.map(t => t.rank).join('-')} ${SUIT_NAMES[meldTiles[0].suit]}`, 'meld', true);
    else if (type === 'pong') addLogEntry(`${actorName} ponged ${tileShortName(claimedTile.code)}`, 'meld', true);
    else addLogEntry(`${actorName} konged ${tileShortName(claimedTile.code)}`, 'meld', true);

    const token = roundRunToken;
    computeSeatLayouts(false);
    updateRemainingWallUI();
    net.broadcastSync('meld', { seat, text: bText, gold: type === 'kong' }, null);
    await sleep(320);
    if (token !== roundRunToken || state.phase !== 'play') return;

    if (type === 'kong') {
      // Draw replacement tile from tail wall after exposed Kong!
      let rep = drawFromTail();
      if (!rep) { endRoundDraw(); return; }
      rep.zone = 'hand';
      rep.seat = seat;
      rep = await replaceBonusesForDraw(seat, rep);
      if (token !== roundRunToken || state.phase !== 'play') return;
      if (!rep) { endRoundDraw(); return; }
      state.hands[seat].push(rep);
      if (seat === 0) state.justDrawnTile = rep;
      computeSeatLayouts(false);
      launchArc(rep, rep.targetPos, rep.targetRot, rep.targetScale, 0.30, 1.8);
      await sleep(260);
      if (token !== roundRunToken || state.phase !== 'play') return;
      await handleSeatTurnStart(seat, false);
    } else if (seat === 0) {
      sortHand(state.hands[0]);
      computeSeatLayouts(false);
      state.awaitingPlayerDiscard = true;
      showToast('Pick a tile from your hand to discard!', 0);
      net.broadcastSync(null, null, `${logActorName(0)}'s turn to discard`);
    } else if (net.isRemoteHuman(seat)) {
      showToast(`Waiting for ${net.seats[seat].name} to discard...`, 0);
      const discResp = await net.awaitRemoteAction(seat, null, true);
      if (token !== roundRunToken || state.phase !== 'play') return;
      if (discResp && discResp.kind === 'discard') {
        const tile = state.hands[seat].find(t => t.id === discResp.tileId && t.code !== state.jinCode);
        if (tile) { await executeDiscard(seat, tile); return; }
      }
      const fallback = chooseBestDiscard(state.hands[seat], state.jinCode, getVisibleTileCounts(), state.botDifficulty, state.melds[seat], getDangerContext(seat));
      if (fallback) await executeDiscard(seat, fallback);
    } else {
      const cfg = BOT_LEVELS[state.botDifficulty] || BOT_LEVELS.casual;
      await sleep(cfg.thinkMin + Math.random() * 140);
      const chosen = chooseBestDiscard(
        state.hands[seat],
        state.jinCode,
        getVisibleTileCounts(),
        state.botDifficulty,
        state.melds[seat],
        getDangerContext(seat)
      );
      if (chosen) await executeDiscard(seat, chosen);
    }
  }

  // =========================================================================
  // 11. WIN / DRAW SCORING & CELEBRATION
  // =========================================================================

  async function declareWin(winner, winRes, claimedTile, discarder) {
    state.phase = 'result';
    state.awaitingPlayerDiscard = false;
    state.activeSeat = winner;
    hideActionBar();
    document.getElementById('tenpai-bar').classList.remove('show');
    showToast('', 1);

    const winHand = claimedTile ? state.hands[winner].concat([claimedTile]) : [...state.hands[winner]];
    sortHand(winHand);

    // Flip all hands flat & face up on the 3D table for the grand reveal!
    computeSeatLayouts(true);
    sfx.playWin();
    addLogEntry(`🏆 ${logActorName(winner)} won — ${winRes.title}!`, 'win', true);
    fx.burst(winner === 0 ? 90 : 45, 'win', window.innerWidth * 0.5, window.innerHeight * 0.36);
    fx.burst(36, 'gold', window.innerWidth * 0.5, window.innerHeight * 0.36);
    showBubble(winner, `${winRes.titleCN}! ✨`, true, 3000);

    // Compute authentic Fujian additive base × multiplier scoring
    const bonusPts = state.bonuses[winner].reduce((a, t) => a + bonusPointsForTile(t.suit), 0);
    const jinCount = winHand.filter(t => t.code === state.jinCode).length;
    const exposedKongs = state.melds[winner].filter(m => m.type === 'kong').length;
    const concealedKongs = state.melds[winner].filter(m => m.type === 'ckong').length;
    const dealerBonus = winner === state.dealerSeat ? 5 : 0;

    const baseTotal = 10 + bonusPts + jinCount * 3 + exposedKongs * 4 + concealedKongs * 6 + dealerBonus;
    const finalPer = baseTotal * winRes.mult;

    // Payout transfers
    const deltas = [0, 0, 0, 0];
    if (discarder === -1) {
      // Self-Draw: all 3 opponents pay!
      for (let s = 0; s < 4; s++) {
        if (s === winner) continue;
        deltas[s] -= finalPer;
        deltas[winner] += finalPer;
      }
    } else {
      // Win on Discard: discarder pays 2× baseTotal × mult (friendly Fuzhou table payout!)
      const pay = finalPer * 2;
      deltas[discarder] -= pay;
      deltas[winner] += pay;
    }
    for (let s = 0; s < 4; s++) state.scores[s] += deltas[s];

    // Rotate dealer if dealer didn't win (Fuzhou连庄 keeps dealer on win!)
    if (winner !== state.dealerSeat) {
      state.dealerSeat = (state.dealerSeat + 1) % 4;
    }
    state.round++;
    updateRemainingWallUI();

    const scObj = {
      bonusPts, jinCount, exposedKongs, concealedKongs, dealerBonus, baseTotal, finalPer, deltas, discarder,
    };

    if (net.role === 'host') {
      net.broadcast({
        type: 'result',
        winner,
        winRes,
        winHand: winHand.map(net.packTile),
        meldsWinner: state.melds[winner].map(m => ({ type: m.type, tiles: m.tiles.map(net.packTile) })),
        bonusesCount: state.bonuses[winner].length,
        sc: scObj,
        scores: [...state.scores],
        round: state.round,
        dealerSeat: state.dealerSeat,
        jinCode: state.jinCode,
        revealHands: state.hands.map(h => h.map(net.packTile)),
      });
    }

    await sleep(700);
    showResultModal(winner, winRes, winHand, scObj);
  }

  function endRoundDraw() {
    state.phase = 'result';
    state.awaitingPlayerDiscard = false;
    hideActionBar();
    document.getElementById('tenpai-bar').classList.remove('show');
    computeSeatLayouts(true);
    state.dealerSeat = (state.dealerSeat + 1) % 4;
    state.round++;
    addLogEntry('Wall exhausted — Friendly Draw (流局)', 'draw', true);
    updateRemainingWallUI();

    if (net.role === 'host') {
      net.broadcast({
        type: 'draw_round',
        scores: [...state.scores],
        round: state.round,
        dealerSeat: state.dealerSeat,
        revealHands: state.hands.map(h => h.map(net.packTile)),
      });
    }

    showDrawModal();
  }

  function showDrawModal() {
    document.getElementById('result-badge').textContent = 'Wall Exhausted';
    document.getElementById('result-title').textContent = 'Friendly Draw (流局)';
    document.getElementById('result-subtitle').textContent = 'No winner this round — ready to shuffle the table again!';
    document.getElementById('result-hand').innerHTML = '<div style="font-size:13px;font-weight:700;color:#6e374e;">All hands revealed on the table behind this card!</div>';
    document.getElementById('result-scores').innerHTML = '<div class="score-row"><span>Point changes</span><b>0</b></div>';
    renderStandings([0, 0, 0, 0]);
    document.getElementById('result-overlay').classList.add('show');
  }

  function showResultModal(winner, winRes, winHand, sc, customWinnerMelds = null, customBonusCount = null) {
    const vWinner = toVisualSeat(winner);
    const vDiscarder = sc.discarder === -1 ? -1 : toVisualSeat(sc.discarder);
    document.getElementById('result-badge').textContent = `${winRes.titleCN} · ×${winRes.mult}`;
    document.getElementById('result-title').textContent = vWinner === 0 ? 'You Won! 🎉' : `${seatDisplayName(vWinner)} Won!`;
    document.getElementById('result-subtitle').textContent =
      vDiscarder === -1
        ? `${winRes.title} · Self-Draw (all players pay!)`
        : `${winRes.title} · From ${seatDisplayName(vDiscarder)}'s discard`;

    const handEl = document.getElementById('result-hand');
    handEl.innerHTML = '';
    const appendTile = (t) => {
      const box = document.createElement('div');
      box.className = 'res-tile' + (t.code === state.jinCode ? ' jin' : '');
      const cv = document.createElement('canvas');
      cv.width = 64; cv.height = 88;
      drawMiniTileCanvas(cv, t.code);
      box.appendChild(cv);
      handEl.appendChild(box);
    };
    winHand.forEach(appendTile);
    const meldsList = customWinnerMelds || state.melds[vWinner];
    for (const m of meldsList) {
      const gap = document.createElement('div');
      gap.className = 'res-meld-gap';
      handEl.appendChild(gap);
      m.tiles.forEach(appendTile);
    }

    const bonusCnt = customBonusCount !== null ? customBonusCount : state.bonuses[vWinner].length;
    const rows = [
      ['Base Table Points', `+10`],
      [`Bonus Tiles (${bonusCnt} Flowers/Honors)`, `+${sc.bonusPts}`],
      [`Gold Wildcards Held (${sc.jinCount} × 3)`, `+${sc.jinCount * 3}`],
    ];
    if (sc.exposedKongs) rows.push([`Exposed Kongs (${sc.exposedKongs} × 4)`, `+${sc.exposedKongs * 4}`]);
    if (sc.concealedKongs) rows.push([`Concealed Kongs (${sc.concealedKongs} × 6)`, `+${sc.concealedKongs * 6}`]);
    if (sc.dealerBonus) rows.push(['Dealer Bonus', `+${sc.dealerBonus}`]);
    rows.push(['Subtotal', `${sc.baseTotal}`]);
    rows.push([`Multiplier: ${winRes.titleCN} ${winRes.tags.length ? '(' + winRes.tags.join(', ') + ')' : ''}`, `×${winRes.mult}`]);

    const scoresEl = document.getElementById('result-scores');
    scoresEl.innerHTML = rows.map(([k, v]) => `<div class="score-row"><span>${k}</span><b>${v}</b></div>`).join('')
      + `<div class="score-row total"><span>Total Won</span><span>+${sc.deltas[winner]} pts</span></div>`;

    renderStandings(sc.deltas.map((_, v) => sc.deltas[(v + net.mySeat) % 4]));
    document.getElementById('result-overlay').classList.add('show');
  }

  function renderStandings(deltas) {
    const el = document.getElementById('result-standings');
    el.innerHTML = [0, 1, 2, 3].map((v) => {
      const d = deltas[v];
      const cls = d > 0 ? 'delta-pos' : d < 0 ? 'delta-neg' : '';
      const txt = d > 0 ? `+${d}` : String(d);
      return `<div class="standing-pill"><div>${escapeHtml(seatDisplayName(v))}</div><div style="font-size:13px;font-weight:900;">${state.scores[v]}</div><div class="${cls}">${txt}</div></div>`;
    }).join('');
  }

  // =========================================================================
  // 12. 3D RAYCAST PICKING, DRAGGING, REORDERING, TOSSING & CAMERA ORBIT
  // =========================================================================

  function pickPlayerTile(clientX, clientY) {
    const ray = renderer.screenRay(clientX, clientY);
    let best = null, bestT = Infinity;

    for (const t of state.hands[0]) {
      if (!t.visible) continue;
      // Fast local-space OBB test (only player tiles rotate slightly around X!)
      const rx = -t.rot[0]; // inverse X rotation
      const cr = Math.cos(rx), sr = Math.sin(rx);
      const ox = ray.origin[0] - t.pos[0];
      const oy = ray.origin[1] - t.pos[1];
      const oz = ray.origin[2] - t.pos[2];
      const lo = [ox, oy * cr - oz * sr, oy * sr + oz * cr];
      const ld = [ray.dir[0], ray.dir[1] * cr - ray.dir[2] * sr, ray.dir[1] * sr + ray.dir[2] * cr];

      const hx = 0.45 * t.scale;
      const hy = 0.62 * t.scale;
      const hz = 0.34 * t.scale;
      let tmin = -Infinity, tmax = Infinity;
      const axes = [[lo[0], ld[0], hx], [lo[1], ld[1], hy], [lo[2], ld[2], hz]];
      let hit = true;
      for (const [o, d, h] of axes) {
        if (Math.abs(d) < 1e-6) {
          if (o < -h || o > h) { hit = false; break; }
        } else {
          let t1 = (-h - o) / d, t2 = (h - o) / d;
          if (t1 > t2) [t1, t2] = [t2, t1];
          tmin = Math.max(tmin, t1);
          tmax = Math.min(tmax, t2);
          if (tmin > tmax) { hit = false; break; }
        }
      }
      if (hit && tmin > 0 && tmin < bestT) {
        bestT = tmin;
        best = t;
      }
    }
    return best;
  }

  let pointerDown = false;
  let pointerMode = 'none'; // 'tile' | 'orbit'
  let startX = 0, startY = 0, prevX = 0, prevY = 0;
  let downTile = null;
  let lastClickTime = 0, lastClickTile = null;

  glCanvas.addEventListener('contextmenu', (e) => e.preventDefault());

  glCanvas.addEventListener('pointerdown', (e) => {
    sfx.unlock();
    pointerDown = true;
    startX = prevX = e.clientX;
    startY = prevY = e.clientY;
    glCanvas.setPointerCapture(e.pointerId);

    if (e.button === 2) {
      pointerMode = 'orbit';
      glCanvas.classList.add('orbiting');
      return;
    }

    const hit = (state.phase === 'play' || state.phase === 'awaitAction')
      ? pickPlayerTile(e.clientX, e.clientY) : null;

    if (hit) {
      pointerMode = 'tile';
      downTile = hit;
      hit.pressT = 0.085; // Brief tactile downward press-in before pop-up!
      sfx.playPick(sfx.panFromX(hit.pos[0]));
    } else {
      pointerMode = 'orbit';
      downTile = null;
      glCanvas.classList.add('orbiting');
    }
  });

  glCanvas.addEventListener('pointermove', (e) => {
    const dx = e.clientX - prevX;
    const dy = e.clientY - prevY;
    prevX = e.clientX;
    prevY = e.clientY;

    if (pointerDown && pointerMode === 'orbit') {
      // NO PEEKING: limit camera angle so you cannot orbit behind opponents' racks!
      renderer.targetYaw = clamp(renderer.targetYaw - dx * 0.0045, -0.26, 0.26);
      renderer.targetPitch = clamp(renderer.targetPitch + dy * 0.0055, 0.56, 1.32);
      return;
    }

    if (pointerDown && pointerMode === 'tile' && downTile) {
      const moved = Math.hypot(e.clientX - startX, e.clientY - startY);
      if (moved > 8 && !state.draggingTile) {
        state.draggingTile = downTile;
        state.dragPrevPos = [...downTile.pos];
        state.selectedTile = downTile;
        downTile.isSelected = true;
        downTile.arc = null;
        glCanvas.classList.add('dragging-tile');
        showTooltip(downTile);
      }
      if (state.draggingTile) {
        const ray = renderer.screenRay(e.clientX, e.clientY);
        const pt = renderer.rayPlaneY(ray, 2.25);
        if (pt) {
          const nx = clamp(pt[0], -9.2, 9.2);
          const nz = clamp(pt[2], 0.2, 10.6);
          if (state.dragTargetPos) {
            state.dragSpeed = Math.hypot(nx - state.dragTargetPos[0], nz - state.dragTargetPos[2]);
          }
          state.dragTargetPos = [nx, pt[1], nz];
          const isDiscardZone = pt[2] < 6.95;
          if (isDiscardZone && state.awaitingPlayerDiscard) {
            state.dragDiscardHighlight = 1.0;
            state.dragDiscardBlocked = (state.draggingTile.code === state.jinCode);
            state.dragInsertIdx = -1;
          } else {
            state.dragDiscardHighlight = 0;
            state.dragDiscardBlocked = false;
            // Exact shared hand metrics -> matches computeSeatLayouts() 1:1 with zero flicker!
            const { pHand, pStep } = getPlayerHandMetrics();
            const leftEdge = -(pHand.length * pStep) * 0.5;
            const newIdx = clamp(Math.floor((pt[0] - leftEdge) / pStep), 0, pHand.length - 1);
            if (newIdx !== state.dragInsertIdx && state.dragInsertIdx >= 0) {
              sfx.playSlideTick(sfx.panFromX(nx));
            }
            state.dragInsertIdx = newIdx;
          }
          computeSeatLayouts(false);
        }
      }
      return;
    }

    // Idle hover raycast over player tiles
    const hov = (state.phase === 'play' || state.phase === 'awaitAction')
      ? pickPlayerTile(e.clientX, e.clientY) : null;
    if (hov !== state.hoveredTile) {
      if (state.hoveredTile) state.hoveredTile.isHovered = false;
      state.hoveredTile = hov;
      if (hov) hov.isHovered = true;
      glCanvas.classList.toggle('hover-tile', !!hov);
      showTooltip(hov || state.selectedTile);
      computeSeatLayouts(false);
    }
  });

  glCanvas.addEventListener('pointerup', (e) => {
    if (!pointerDown) return;
    pointerDown = false;
    glCanvas.classList.remove('orbiting', 'dragging-tile');

    if (pointerMode === 'tile' && downTile) {
      const moved = Math.hypot(e.clientX - startX, e.clientY - startY);
      const t = downTile;
      downTile = null;

      if (state.draggingTile) {
        const dropZ = state.dragTargetPos ? state.dragTargetPos[2] : 9.0;
        const insertIdx = state.dragInsertIdx;
        state.draggingTile = null;
        state.dragTargetPos = null;
        state.dragDiscardHighlight = 0;
        state.dragDiscardBlocked = false;
        state.dragInsertIdx = -1;

        if (dropZ < 6.95 && state.awaitingPlayerDiscard) {
          // Dropped forward onto the pink felt -> velocity-mapped heavy ballistic DISCARD!
          const tossInt = clamp(0.76 + (state.dragSpeed || 0) * 0.56, 0.74, 1.48);
          state.dragSpeed = 0;
          t.isSelected = false;
          state.selectedTile = null;
          executeDiscard(0, t, tossInt);
        } else if (insertIdx >= 0) {
          // Reorder cleanly inside player's hand with neighbor wobble + stereo clack!
          const curIdx = state.hands[0].indexOf(t);
          if (curIdx >= 0 && insertIdx !== curIdx) {
            state.hands[0].splice(curIdx, 1);
            state.hands[0].splice(insertIdx, 0, t);
            state.justDrawnTile = null;
            if (net.role === 'guest') net.guestMyHandIds = state.hands[0].map(x => x.id);
            sfx.playClack(1.22, 0.42, sfx.panFromX(t.pos[0]), 0.78);
            kickRackWobble(state.hands[0], insertIdx, 1.0);
          }
          state.dragSpeed = 0;
          t.isSelected = false;
          state.selectedTile = null;
          computeSeatLayouts(false);
          launchArc(t, t.targetPos, t.targetRot, t.targetScale, 0.16, 0.55);
        } else {
          state.dragSpeed = 0;
          computeSeatLayouts(false);
          launchArc(t, t.targetPos, t.targetRot, t.targetScale, 0.16, 0.45);
        }
      } else if (moved <= 8) {
        // Click / Double-click handling!
        const now = performance.now();
        const isSecondClick = (t === state.selectedTile) || (t === lastClickTile && now - lastClickTime < 380);
        lastClickTime = now;
        lastClickTile = t;

        if (isSecondClick && state.awaitingPlayerDiscard) {
          executeDiscard(0, t, 1.18); // Authoritative double-click slam discard!
        } else {
          if (state.selectedTile && state.selectedTile !== t) state.selectedTile.isSelected = false;
          state.selectedTile = t;
          t.isSelected = true;
          const sIdx = state.hands[0].indexOf(t);
          if (sIdx >= 0) kickRackWobble(state.hands[0], sIdx, 0.65);
          showTooltip(t);
          computeSeatLayouts(false);
        }
      }
    }
    pointerMode = 'none';
  });

  glCanvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    renderer.targetDist = renderer.clampZoomDist(renderer.targetDist + e.deltaY * 0.018);
  }, { passive: false });

  glCanvas.addEventListener('pointercancel', () => {
    pointerDown = false;
    pointerMode = 'none';
    downTile = null;
    state.draggingTile = null;
    state.dragTargetPos = null;
    state.dragDiscardHighlight = 0;
    state.dragDiscardBlocked = false;
    state.dragInsertIdx = -1;
    glCanvas.classList.remove('orbiting', 'dragging-tile');
    computeSeatLayouts(false);
  });

  // =========================================================================
  // 13. HUD BUTTONS & KEYBOARD SHORTCUTS
  // =========================================================================

  document.getElementById('btn-start').addEventListener('click', () => startAutomaticRound(true));
  document.getElementById('btn-shuffle').addEventListener('click', () => startAutomaticRound(false));
  document.getElementById('btn-next-round').addEventListener('click', () => startAutomaticRound(false));

  document.getElementById('btn-rules').addEventListener('click', () => {
    document.getElementById('rules-overlay').classList.add('show');
  });
  document.getElementById('btn-welcome-rules').addEventListener('click', () => {
    document.getElementById('rules-overlay').classList.add('show');
  });
  document.getElementById('btn-close-rules').addEventListener('click', () => {
    document.getElementById('rules-overlay').classList.remove('show');
  });
  document.getElementById('btn-rules-ok').addEventListener('click', () => {
    document.getElementById('rules-overlay').classList.remove('show');
  });

  document.getElementById('btn-sort').addEventListener('click', () => {
    if (state.hands[0].length === 0) return;
    sortHand(state.hands[0]);
    if (net.role === 'guest') net.guestMyHandIds = state.hands[0].map(x => x.id);
    // Charming left-to-right stereo porcelain cascade!
    state.hands[0].forEach((tile, i) => {
      tile.wobbleVel = clamp(tile.wobbleVel + 2.2, -5, 5);
      if (i % 4 === 0) {
        setTimeout(() => sfx.playClack(1.12 + i * 0.025, 0.24, -0.55 + (i / 16) * 1.1, 0.58), i * 18);
      }
    });
    computeSeatLayouts(false);
    showToast('Hand sorted! Gold wildcards on the left.', 1400);
  });

  document.getElementById('btn-cam').addEventListener('click', () => {
    if (state.camPreset === 'cozy') {
      state.camPreset = 'top';
      renderer.targetYaw = 0;
      renderer.targetPitch = 1.24;
      renderer.targetDist = 22.8;
      renderer.targetCenter = [0, 0, 0.55];
      showToast('Overhead table view', 1200);
    } else {
      state.camPreset = 'cozy';
      renderer.targetYaw = 0;
      renderer.targetPitch = 0.78;
      renderer.targetDist = 23.6;
      renderer.targetCenter = [0, 0, 1.05];
      showToast('Cozy 3D table view', 1200);
    }
  });

  document.getElementById('btn-zoom-in').addEventListener('click', () => {
    renderer.targetDist = renderer.clampZoomDist(renderer.targetDist - 2.4);
  });
  document.getElementById('btn-zoom-out').addEventListener('click', () => {
    renderer.targetDist = renderer.clampZoomDist(renderer.targetDist + 2.4);
  });

  document.getElementById('btn-labels').addEventListener('click', (e) => {
    showCornerLabels = !showCornerLabels;
    e.currentTarget.classList.toggle('active', showCornerLabels);
    renderer.refreshAtlasTexture();
    if (state.jinCode >= 0) drawMiniTileCanvas(document.getElementById('jin-canvas'), state.jinCode);
    updateTenpaiUI();
    showToast(showCornerLabels ? 'Corner numbers ON (easy reading)' : 'Classic tile faces', 1300);
  });

  const gfxBtn = document.getElementById('btn-graphics');
  const syncGfxBtn = () => {
    if (!gfxBtn) return;
    const isHigh = renderer.graphicsMode === 'high';
    gfxBtn.textContent = isHigh ? '✨ High' : '⚡ Fast';
    gfxBtn.classList.toggle('active', isHigh);
  };
  syncGfxBtn();
  if (gfxBtn) {
    gfxBtn.addEventListener('click', () => {
      const next = renderer.graphicsMode === 'high' ? 'fast' : 'high';
      renderer.setGraphicsMode(next);
      syncGfxBtn();
      showToast(next === 'high' ? 'Graphics: High (shadows, PBR & glow)' : 'Graphics: Fast (max FPS mode)', 1500);
    });
  }

  document.getElementById('btn-audio').addEventListener('click', (e) => {
    sfx.muted = !sfx.muted;
    e.currentTarget.textContent = sfx.muted ? '🔇 Muted' : '🔊 SFX';
    if (sfx.muted) sfx.stopShuffleMachine();
  });

  function setBotDifficulty(level, silent = false) {
    if (!BOT_LEVELS[level]) return;
    state.botDifficulty = level;
    const cfg = BOT_LEVELS[level];
    const topBtn = document.getElementById('btn-diff');
    if (topBtn) topBtn.textContent = `${cfg.icon} ${cfg.label}`;
    const descEl = document.getElementById('diff-desc');
    if (descEl) descEl.textContent = cfg.desc;
    document.querySelectorAll('#diff-picker .diff-chip').forEach((el) => {
      el.classList.toggle('active', el.dataset.diff === level);
    });
    if (!silent) {
      showToast(`Bots set to ${cfg.icon} ${cfg.label} — ${cfg.desc}`, 2000);
    }
    if (net.role === 'host') {
      net.broadcastLobby();
    }
  }

  document.querySelectorAll('#diff-picker .diff-chip').forEach((el) => {
    el.addEventListener('click', () => setBotDifficulty(el.dataset.diff));
  });

  document.getElementById('btn-diff').addEventListener('click', () => {
    const idx = BOT_ORDER.indexOf(state.botDifficulty);
    setBotDifficulty(BOT_ORDER[(idx + 1) % BOT_ORDER.length]);
  });

  document.getElementById('btn-hint').addEventListener('click', () => {
    if (!state.awaitingPlayerDiscard || state.hands[0].length === 0) {
      showToast('Hints suggest a tile to discard on your turn!', 1800);
      return;
    }
    if (state.hintedTile) state.hintedTile.isHinted = false;
    const suggestion = chooseBestDiscard(
      state.hands[0],
      state.jinCode,
      getVisibleTileCounts(),
      'grandma',
      state.melds[0],
      getDangerContext(0)
    );
    if (suggestion) {
      state.hintedTile = suggestion;
      suggestion.isHinted = true;
      sfx.playChime([659.25, 880], 0.05, 0.06);
      showToast(`👵 Grandma suggests discarding ${tileLabel(suggestion.code)} (green glow)`, 2800);
      computeSeatLayouts(false);
    }
  });

  // =========================================================================
  // 13B. COMPACT CHAT + LIVE ACTION LOG (Synced Across P2P Multiplayer!)
  // =========================================================================

  const feedEntries = [];
  let chatFilter = 'all';
  let chatUnread = 0;

  function renderChatFeed() {
    const el = document.getElementById('chat-feed');
    if (!el) return;
    const items = feedEntries.filter(e => chatFilter === 'all' || e.kind === chatFilter);
    el.innerHTML = items.slice(-80).map((e) => {
      if (e.kind === 'chat') {
        return `<div class="chat-item msg"><b>${escapeHtml(e.avatar || '')} ${escapeHtml(e.sender)}:</b> ${escapeHtml(e.text)}</div>`;
      }
      return `<div class="chat-item log"><span class="tag">${escapeHtml(e.tag || 'play')}</span>${escapeHtml(e.text)}</div>`;
    }).join('');
    el.scrollTop = el.scrollHeight;
  }

  function logActorName(realSeat) {
    if (net.role === 'solo' && realSeat === 0) return 'You';
    return (net.seats[realSeat] && net.seats[realSeat].name) || PLAYER_NAMES[realSeat];
  }

  function addLogEntry(text, tag = 'play', broadcast = false) {
    feedEntries.push({ kind: 'log', tag, text, ts: Date.now() });
    if (feedEntries.length > 160) feedEntries.shift();
    renderChatFeed();
    if (broadcast && net.role === 'host') {
      net.broadcast({ type: 'log_entry', text, tag });
    }
  }

  function addChatMessage(sender, avatar, text) {
    feedEntries.push({ kind: 'chat', sender, avatar, text, ts: Date.now() });
    if (feedEntries.length > 160) feedEntries.shift();
    const panel = document.getElementById('chat-panel');
    if (panel && !panel.classList.contains('show')) {
      chatUnread++;
      document.getElementById('chat-unread').classList.add('show');
    }
    renderChatFeed();
  }

  function toggleChatPanel(forceOpen) {
    const panel = document.getElementById('chat-panel');
    const open = forceOpen !== undefined ? forceOpen : !panel.classList.contains('show');
    panel.classList.toggle('show', open);
    if (open) {
      chatUnread = 0;
      document.getElementById('chat-unread').classList.remove('show');
      renderChatFeed();
    }
  }

  document.getElementById('btn-chat').addEventListener('click', () => toggleChatPanel());
  document.getElementById('btn-close-chat').addEventListener('click', () => toggleChatPanel(false));
  document.querySelectorAll('.chat-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      chatFilter = btn.dataset.ctab;
      document.querySelectorAll('.chat-tab').forEach(b => b.classList.toggle('active', b === btn));
      renderChatFeed();
    });
  });

  document.getElementById('chat-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = document.getElementById('chat-input');
    const txt = (inp.value || '').trim().slice(0, 160);
    if (!txt) return;
    inp.value = '';
    const myInfo = net.seats[net.mySeat] || { name: 'You', avatar: '🎀' };
    if (net.role === 'guest') {
      net.sendToHost({ type: 'chat', text: txt });
    } else {
      addChatMessage(net.role === 'solo' ? 'You' : myInfo.name, myInfo.avatar, txt);
      if (net.role === 'host') {
        net.broadcast({ type: 'chat_msg', sender: myInfo.name, avatar: myInfo.avatar, text: txt });
      }
    }
  });

  window.addEventListener('keydown', (e) => {
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return; // Don't steal keys while typing in chat/name!
    if (e.key === 's' || e.key === 'S') {
      document.getElementById('btn-sort').click();
    } else if (e.key === 'r' || e.key === 'R') {
      state.camPreset = 'cozy';
      renderer.targetYaw = 0; renderer.targetPitch = 0.78; renderer.targetDist = 23.6; renderer.targetCenter = [0, 0, 1.05];
    } else if (e.key === 'h' || e.key === 'H') {
      document.getElementById('btn-hint').click();
    } else if (e.key === '+' || e.key === '=') {
      renderer.targetDist = renderer.clampZoomDist(renderer.targetDist - 2.0);
    } else if (e.key === '-' || e.key === '_') {
      renderer.targetDist = renderer.clampZoomDist(renderer.targetDist + 2.0);
    }
  });

  // =========================================================================
  // 14. P2P MULTIPLAYER (PeerJS WebRTC Host-Authoritative, Zero Server!)
  // =========================================================================

  const net = {
    role: 'solo', // 'solo' | 'host' | 'guest'
    mySeat: 0,
    roomCode: '',
    peer: null,
    hostConn: null,
    peerConns: new Map(), // peerId -> conn
    pendingResolvers: new Map(), // realSeat -> resolveFn
    seats: [
      { isHuman: true, name: 'Host', avatar: '🎀', peerId: 'HOST' },
      { isHuman: false, name: 'Momo', avatar: '🍑', peerId: null },
      { isHuman: false, name: 'Lulu', avatar: '🌸', peerId: null },
      { isHuman: false, name: 'Boba', avatar: '🧋', peerId: null },
    ],
    guestWallLeft: 144,
    guestMyHandIds: [],

    packTile(t) {
      return { id: t.id, suit: t.suit, rank: t.rank, code: t.code };
    },

    isRemoteHuman(realSeat) {
      return this.role === 'host' && realSeat > 0 && this.seats[realSeat] && this.seats[realSeat].isHuman;
    },

    getPublicSeats() {
      return this.seats.map(s => ({ isHuman: s.isHuman, name: s.name, avatar: s.avatar }));
    },

    safeSend(conn, msg) {
      if (!conn) return;
      const doSend = () => {
        try { conn.send(msg); } catch (_) {}
      };
      if (conn.open) doSend();
      else conn.once('open', doSend);
    },

    broadcast(msg) {
      if (this.role !== 'host') return;
      if (this.ws && this.ws.readyState === 1) {
        try { this.ws.send(JSON.stringify({ _broadcast: true, msg })); } catch (_) {}
        return;
      }
      for (const conn of this.peerConns.values()) {
        this.safeSend(conn, msg);
      }
    },

    sendToHost(msg) {
      if (this.hostConn) this.safeSend(this.hostConn, msg);
    },

    broadcastLobby() {
      this.broadcast({
        type: 'lobby',
        code: this.roomCode,
        seats: this.getPublicSeats(),
        botDifficulty: state.botDifficulty,
      });
      renderLobbySeats();
    },

    buildSyncForSeat(forSeat, sfxEvent, bubbleEvent, toastMsg, promptObj, isAwaitingDiscard, revealHands) {
      return {
        type: 'sync',
        phase: state.phase,
        round: state.round,
        dealerSeat: state.dealerSeat,
        activeSeat: state.activeSeat,
        jinCode: state.jinCode,
        jinIndicator: state.jinIndicator ? this.packTile(state.jinIndicator) : null,
        wallRemaining: Math.max(0, state.tailIdx - state.drawIdx + 1 - RESERVE_TILES),
        scores: [...state.scores],
        seats: this.getPublicSeats(),
        mySeat: forSeat,
        // STRICT PRIVACY: only send this seat's real hand tiles unless revealHands is true!
        myHand: state.hands[forSeat].map(this.packTile),
        handCounts: state.hands.map(h => h.length),
        revealedHands: revealHands ? state.hands.map(h => h.map(this.packTile)) : null,
        bonuses: state.bonuses.map(b => b.map(this.packTile)),
        melds: state.melds.map((ms, rs) => ms.map(m => ({
          type: m.type,
          tiles: m.tiles.map(t => (m.type === 'ckong' && rs !== forSeat && !revealHands)
            ? { id: t.id, hidden: true }
            : this.packTile(t)),
        }))),
        discards: state.discards.map(d => d.map(this.packTile)),
        lastDiscardId: state.lastDiscardTile ? state.lastDiscardTile.id : -1,
        lastDiscardSeat: state.lastDiscardSeat,
        justDrawnId: (forSeat === state.activeSeat && state.hands[forSeat].length > 0 && isAwaitingDiscard)
          ? state.hands[forSeat][state.hands[forSeat].length - 1].id : -1,
        awaitingDiscard: Boolean(isAwaitingDiscard),
        prompt: promptObj || null,
        revealHands: Boolean(revealHands),
        sfxEvent: sfxEvent || null,
        bubble: bubbleEvent || null,
        toast: toastMsg || null,
      };
    },

    broadcastSync(sfxEvent = null, bubbleEvent = null, toastMsg = null, revealHands = false) {
      if (this.role !== 'host') return;
      for (let rs = 1; rs < 4; rs++) {
        const sObj = this.seats[rs];
        if (!sObj || !sObj.isHuman || !sObj.peerId) continue;
        const conn = this.peerConns.get(sObj.peerId);
        if (!conn || !conn.open) continue;
        this.safeSend(conn, this.buildSyncForSeat(rs, sfxEvent, bubbleEvent, toastMsg, null, false, revealHands));
      }
    },

    awaitRemoteAction(realSeat, promptObj, isAwaitingDiscard) {
      return new Promise((resolve) => {
        const sObj = this.seats[realSeat];
        if (!sObj || !sObj.isHuman || !sObj.peerId) {
          resolve({ kind: 'skip' });
          return;
        }
        const conn = this.peerConns.get(sObj.peerId);
        if (!conn || !conn.open) {
          resolve({ kind: 'skip' });
          return;
        }
        this.pendingResolvers.set(realSeat, resolve);
        this.safeSend(conn, this.buildSyncForSeat(realSeat, null, null, null, promptObj, isAwaitingDiscard, false));
      });
    },

    handleRemoteDisconnected(peerId) {
      this.peerConns.delete(peerId);
      for (let rs = 1; rs < 4; rs++) {
        if (this.seats[rs].peerId === peerId) {
          const oldName = this.seats[rs].name;
          this.seats[rs] = { isHuman: false, name: PLAYER_NAMES[rs], avatar: DEFAULT_AVATARS[rs], peerId: null };
          showToast(`${oldName} disconnected — bot took over!`, 2500);
          const res = this.pendingResolvers.get(rs);
          if (res) {
            this.pendingResolvers.delete(rs);
            res({ kind: 'skip' });
          }
          this.broadcastLobby();
          updateRemainingWallUI();
          break;
        }
      }
    },

    resetToSolo() {
      if (this.ws) {
        try { this.ws.close(1000, 'leave'); } catch (_) {}
      }
      this.ws = null;
      if (this.peer) {
        try { this.peer.destroy(); } catch (_) {}
      }
      this.peer = null;
      this.hostConn = null;
      this.peerConns.clear();
      this.pendingResolvers.clear();
      this.role = 'solo';
      this.mySeat = 0;
      this.roomCode = '';
      this.guestMyHandIds = [];
      prevGuestLastDiscardId = -1;
      this.seats = [
        { isHuman: true, name: 'You', avatar: '🎀', peerId: 'HOST' },
        { isHuman: false, name: 'Momo', avatar: '🍑', peerId: null },
        { isHuman: false, name: 'Lulu', avatar: '🌸', peerId: null },
        { isHuman: false, name: 'Boba', avatar: '🧋', peerId: null },
      ];
      document.getElementById('btn-room').textContent = '🌐 Friends';
      document.getElementById('btn-room').classList.remove('active');
      document.getElementById('btn-diff').style.display = '';
      updateRemainingWallUI();
    },
  };

  const PEER_STUN_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ];

  const mpDiagLines = [];
  function mpLog(msg) {
    const ts = new Date().toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
    mpDiagLines.push(`[${ts}] ${msg}`);
    if (mpDiagLines.length > 24) mpDiagLines.shift();
    const el = document.getElementById('mp-diag-log');
    if (el) {
      el.textContent = mpDiagLines.join('\n');
      el.scrollTop = el.scrollHeight;
    }
  }

  // Default Cloudflare Workers Durable Object wss:// relay (works with iPhone Safari & iCloud Private Relay ON!)
  const DEFAULT_RELAY_URL = 'wss://peony-mahjong-relay.nuggychan.workers.dev';

  function normalizeRelayUrl(raw) {
    let s = String(raw || '').trim().replace(/\/+$/, '');
    if (!s) return '';
    if (/^https:\/\//i.test(s)) s = 'wss://' + s.slice(8);
    else if (/^http:\/\//i.test(s)) s = 'ws://' + s.slice(7);
    else if (!/^wss?:\/\//i.test(s)) s = 'wss://' + s;
    return s;
  }

  function getActiveRelayUrl() {
    const param = new URLSearchParams(location.search).get('relay');
    if (param) return normalizeRelayUrl(param);
    const inp = document.getElementById('mp-relay-url');
    const fromBox = inp && inp.value ? normalizeRelayUrl(inp.value) : '';
    return fromBox || normalizeRelayUrl(DEFAULT_RELAY_URL);
  }

  function makeHostRelayConn(ws, peerId) {
    return {
      peer: peerId,
      open: true,
      send(msg) {
        if (ws.readyState === 1) ws.send(JSON.stringify({ _to: peerId, msg }));
      },
      once(ev, fn) { if (ev === 'open') fn(); },
      close() { this.open = false; },
    };
  }

  function makeGuestRelayConn(ws) {
    return {
      peer: 'HOST',
      open: true,
      send(msg) {
        if (ws.readyState === 1) ws.send(JSON.stringify(msg));
      },
      once(ev, fn) { if (ev === 'open') fn(); },
      close() { this.open = false; try { ws.close(); } catch (_) {} },
    };
  }

  function buildPeerConfig() {
    return { debug: 1, config: { iceServers: [...PEER_STUN_SERVERS] } };
  }

  try {
    const urlRelay = new URLSearchParams(location.search).get('relay');
    const savedRelay = urlRelay || localStorage.getItem('peony_relay_url') || DEFAULT_RELAY_URL;
    const rEl = document.getElementById('mp-relay-url');
    if (rEl && savedRelay) rEl.value = savedRelay;
    if (rEl) {
      rEl.addEventListener('change', () => {
        try { localStorage.setItem('peony_relay_url', normalizeRelayUrl(rEl.value)); } catch (_) {}
      });
    }
  } catch (_) {}

  function attachIceDiagnostics(conn, label) {
    const counts = { host: 0, srflx: 0, relay: 0, other: 0 };
    const bindPc = () => {
      const pc = conn && conn.peerConnection;
      if (!pc || pc._peonyDiagBound) return;
      pc._peonyDiagBound = true;
      pc.addEventListener('icecandidate', (ev) => {
        if (ev.candidate && ev.candidate.candidate) {
          const m = ev.candidate.candidate.match(/\btyp\s+(host|srflx|relay)\b/);
          const kind = m ? m[1] : 'other';
          counts[kind]++;
          if (counts[kind] === 1) mpLog(`${label} ICE cand: ${kind}`);
        } else {
          mpLog(`${label} ICE done (h=${counts.host} s=${counts.srflx} r=${counts.relay})`);
        }
      });
      pc.addEventListener('iceconnectionstatechange', () => {
        mpLog(`${label} ICE state: ${pc.iceConnectionState}`);
      });
    };
    bindPc();
    setTimeout(bindPc, 120);
  }

  function normalizeRoomCode(raw) {
    let s = String(raw || '').trim();
    // Allow pasting a full invite URL straight into the code box!
    const roomParam = s.match(/[?&]room=([A-Za-z0-9-]+)/i);
    if (roomParam) s = roomParam[1];
    const digits = s.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const m = digits.match(/(\d{4,6})$/);
    if (m) return { display: `PEONY-${m[1]}`, peerId: `peony-mj-${m[1]}` };
    const clean = digits.replace(/^PEONY/, '').slice(0, 6);
    if (!clean) return null;
    return { display: `PEONY-${clean}`, peerId: `peony-mj-${clean}` };
  }

  let peerJsLoadPromise = null;
  function loadScriptOnce(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      const timer = setTimeout(() => { s.remove(); reject(new Error('timeout')); }, 8000);
      s.onload = () => { clearTimeout(timer); window.Peer ? resolve(window.Peer) : reject(new Error('init')); };
      s.onerror = () => { clearTimeout(timer); s.remove(); reject(new Error('load')); };
      document.head.appendChild(s);
    });
  }

  function loadPeerJS() {
    if (window.Peer) return Promise.resolve(window.Peer);
    if (peerJsLoadPromise) return peerJsLoadPromise;
    peerJsLoadPromise = loadScriptOnce('https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js')
      .then((P) => { mpLog('PeerJS loaded (unpkg)'); return P; })
      .catch(() => loadScriptOnce('https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js')
        .then((P) => { mpLog('PeerJS loaded (jsdelivr)'); return P; }))
      .catch(() => {
        peerJsLoadPromise = null;
        mpLog('PeerJS CDN load failed');
        throw new Error('Could not load PeerJS from CDN (check internet or ad-blocker). Solo vs Bots still works offline!');
      });
    return peerJsLoadPromise;
  }

  // Keep iOS Safari lobby WebSocket/WebRTC alive across brief app switches
  setInterval(() => {
    if (net.ws && net.ws.readyState === 1) {
      try { net.ws.send(JSON.stringify({ type: 'ping' })); } catch (_) {}
    } else if (net.role === 'guest' && net.hostConn && net.hostConn.open) {
      net.safeSend(net.hostConn, { type: 'ping' });
    } else if (net.role === 'host') {
      net.broadcast({ type: 'ping' });
    }
  }, 15000);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && net.peer && net.peer.disconnected && !net.peer.destroyed) {
      mpLog('Tab woke — reconnecting signaling...');
      try { net.peer.reconnect(); } catch (_) {}
    }
  });

  window.addEventListener('beforeunload', () => {
    if (net.ws) { try { net.ws.close(1000, 'unload'); } catch (_) {} }
    if (net.peer) { try { net.peer.destroy(); } catch (_) {} }
  });

  function setMpStatus(msg, isErr = false) {
    const el = document.getElementById('mp-status');
    el.textContent = msg || '';
    el.classList.toggle('err', isErr);
  }

  function renderLobbySeats() {
    const box = document.getElementById('mp-seat-list');
    box.innerHTML = net.seats.map((s, idx) => {
      const tag = s.isHuman
        ? (idx === 0 ? 'HOST' : 'PLAYER')
        : `BOT · ${(BOT_LEVELS[state.botDifficulty] || BOT_LEVELS.casual).label}`;
      return `<div class="seat-slot ${s.isHuman ? 'human' : ''}">
        <div class="seat-slot-icon">${escapeHtml(s.avatar || DEFAULT_AVATARS[idx])}</div>
        <div>
          <div class="seat-slot-name">${escapeHtml(s.name)}</div>
          <div class="seat-slot-tag">${tag}</div>
        </div>
      </div>`;
    }).join('');
  }

  async function hostCreateRoomRelay(relayBase, retryCount = 0) {
    const goBtn = document.getElementById('btn-mp-go');
    const name = (document.getElementById('mp-name').value || 'Host').trim().slice(0, 14) || 'Host';
    const av = document.querySelector('#mp-avatars .av-chip.active')?.dataset.av || '🎀';
    if (goBtn) goBtn.disabled = true;
    net.resetToSolo();
    const pin = String(1000 + Math.floor(Math.random() * 9000));
    const codeInfo = normalizeRoomCode(pin);
    mpDiagLines.length = 0;
    mpLog(`Relay host: ${relayBase}/room/${codeInfo.display}`);
    setMpStatus(`Opening relay room ${codeInfo.display}...`);

    try { localStorage.setItem('peony_relay_url', relayBase); } catch (_) {}

    let ws;
    try {
      ws = new WebSocket(`${relayBase}/room/${encodeURIComponent(codeInfo.display)}?role=host`);
    } catch (e) {
      if (goBtn) goBtn.disabled = false;
      setMpStatus(`Invalid relay URL: ${e.message}`, true);
      return;
    }
    net.ws = ws;
    let opened = false;
    const timer = setTimeout(() => {
      if (opened || net.ws !== ws) return;
      try { ws.close(); } catch (_) {}
      if (goBtn) goBtn.disabled = false;
      setMpStatus('Relay server timed out — verify Worker URL.', true);
    }, 10000);

    ws.onmessage = (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch (_) { return; }
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'pong') return;
      if (msg.type === '_relay_host_ready') {
        opened = true;
        clearTimeout(timer);
        if (goBtn) goBtn.disabled = false;
        net.role = 'host';
        net.mySeat = 0;
        net.roomCode = codeInfo.display;
        net.seats[0] = { isHuman: true, name, avatar: av, peerId: 'HOST' };
        document.getElementById('mp-room-code').textContent = codeInfo.display;
        document.getElementById('mp-setup-view').style.display = 'none';
        document.getElementById('mp-room-view').style.display = '';
        document.getElementById('mp-host-controls').style.display = '';
        document.getElementById('mp-guest-controls').style.display = 'none';
        document.getElementById('btn-room').textContent = `🌐 ${codeInfo.display}`;
        document.getElementById('btn-room').classList.add('active');
        renderLobbySeats();
        updateRemainingWallUI();
        mpLog(`Host ready via wss:// (${codeInfo.display})`);
        setMpStatus('Room open (Cloudflare Relay — works on iPhone & Private Relay!).');
        return;
      }
      if (msg.type === '_relay_error') {
        clearTimeout(timer);
        if (msg.code === 'room-taken' && retryCount < 4) {
          try { ws.close(); } catch (_) {}
          hostCreateRoomRelay(relayBase, retryCount + 1);
          return;
        }
        if (goBtn) goBtn.disabled = false;
        setMpStatus(msg.message || msg.code, true);
        return;
      }
      if (msg.type === '_relay_peer_open') {
        const c = makeHostRelayConn(ws, msg.peerId);
        net.peerConns.set(msg.peerId, c);
        mpLog(`Guest connected: ${msg.peerId}`);
        return;
      }
      if (msg.type === '_relay_peer_close') {
        mpLog(`Guest left: ${msg.peerId}`);
        net.handleRemoteDisconnected(msg.peerId);
        return;
      }
      if (msg.type === '_relay_data') {
        let c = net.peerConns.get(msg.from);
        if (!c) { c = makeHostRelayConn(ws, msg.from); net.peerConns.set(msg.from, c); }
        onHostReceive(c, msg.msg);
      }
    };

    ws.onerror = () => {
      clearTimeout(timer);
      if (goBtn) goBtn.disabled = false;
      mpLog('Relay WebSocket error');
      setMpStatus('Could not reach Cloudflare Relay URL.', true);
    };

    ws.onclose = () => {
      clearTimeout(timer);
      if (net.ws === ws && net.role === 'host') {
        mpLog('Host relay closed');
        setMpStatus('Relay connection closed.', true);
      }
    };
  }

  async function guestJoinRoomRelay(relayBase, codeInfo) {
    const goBtn = document.getElementById('btn-mp-go');
    const name = (document.getElementById('mp-name').value || 'Guest').trim().slice(0, 14) || 'Guest';
    const av = document.querySelector('#mp-avatars .av-chip.active')?.dataset.av || '🌸';
    if (goBtn) goBtn.disabled = true;
    net.resetToSolo();
    mpDiagLines.length = 0;
    mpLog(`Relay join: ${relayBase}/room/${codeInfo.display}`);
    setMpStatus(`Joining ${codeInfo.display} via relay...`);

    let ws;
    try {
      ws = new WebSocket(`${relayBase}/room/${encodeURIComponent(codeInfo.display)}?role=guest`);
    } catch (e) {
      if (goBtn) goBtn.disabled = false;
      setMpStatus(`Invalid relay URL: ${e.message}`, true);
      return;
    }
    net.ws = ws;
    let joined = false;
    const timer = setTimeout(() => {
      if (joined || net.ws !== ws) return;
      try { ws.close(); } catch (_) {}
      if (goBtn) goBtn.disabled = false;
      setMpStatus('Relay join timed out — verify host tab is open.', true);
    }, 10000);

    ws.onmessage = (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch (_) { return; }
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'pong') return;
      if (msg.type === '_relay_error') {
        clearTimeout(timer);
        if (goBtn) goBtn.disabled = false;
        const txt = msg.code === 'peer-unavailable'
          ? `Room ${codeInfo.display} not found — make sure the host has their tab open!`
          : (msg.message || msg.code);
        mpLog(`Relay error: ${msg.code}`);
        setMpStatus(txt, true);
        return;
      }
      if (msg.type === '_relay_joined') {
        joined = true;
        clearTimeout(timer);
        if (goBtn) goBtn.disabled = false;
        const c = makeGuestRelayConn(ws);
        net.hostConn = c;
        mpLog(`Relay joined as ${msg.peerId}`);
        c.send({ type: 'hello', name, avatar: av });
        return;
      }
      onGuestReceive(msg);
    };

    ws.onerror = () => {
      clearTimeout(timer);
      if (goBtn) goBtn.disabled = false;
      mpLog('Guest relay WebSocket error');
      setMpStatus('Could not reach Cloudflare Relay URL.', true);
    };

    ws.onclose = () => {
      clearTimeout(timer);
      if (goBtn) goBtn.disabled = false;
      if (net.ws === ws && net.role === 'guest') {
        showToast('Disconnected from room — back to Solo.', 2500);
        net.resetToSolo();
      }
    };
  }

  async function hostCreateRoom(retryCount = 0) {
    const relay = getActiveRelayUrl();
    if (relay) { hostCreateRoomRelay(relay, retryCount); return; }
    const goBtn = document.getElementById('btn-mp-go');
    const name = (document.getElementById('mp-name').value || 'Host').trim().slice(0, 14) || 'Host';
    const av = document.querySelector('#mp-avatars .av-chip.active')?.dataset.av || '🎀';
    if (goBtn) goBtn.disabled = true;
    setMpStatus('Loading PeerJS...');
    try {
      const PeerCtor = await loadPeerJS();
      net.resetToSolo();
      const pin = String(1000 + Math.floor(Math.random() * 9000));
      const codeInfo = normalizeRoomCode(pin);
      setMpStatus(`Opening room ${codeInfo.display}...`);
      mpDiagLines.length = 0;
      const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
      mpLog(`Host start (${isIOS ? 'iOS' : 'other'})`);
      const peer = new PeerCtor(codeInfo.peerId, buildPeerConfig());
      net.peer = peer;

      let opened = false;
      const openTimer = setTimeout(() => {
        if (opened || net.peer !== peer) return;
        try { peer.destroy(); } catch (_) {}
        if (goBtn) goBtn.disabled = false;
        setMpStatus('Signaling server (0.peerjs.com) timed out. Check ad-blocker/firewall or try again.', true);
      }, 12000);

      peer.on('open', () => {
        opened = true;
        clearTimeout(openTimer);
        mpLog(`Host signaling open: ${codeInfo.peerId}`);
        if (goBtn) goBtn.disabled = false;
        net.role = 'host';
        net.mySeat = 0;
        net.roomCode = codeInfo.display;
        net.seats[0] = { isHuman: true, name, avatar: av, peerId: 'HOST' };
        document.getElementById('mp-room-code').textContent = codeInfo.display;
        document.getElementById('mp-setup-view').style.display = 'none';
        document.getElementById('mp-room-view').style.display = '';
        document.getElementById('mp-host-controls').style.display = '';
        document.getElementById('mp-guest-controls').style.display = 'none';
        document.getElementById('btn-room').textContent = `🌐 ${codeInfo.display}`;
        document.getElementById('btn-room').classList.add('active');
        renderLobbySeats();
        updateRemainingWallUI();
        setMpStatus('Room open! Share the code or link — empty seats fill with bots.');
      });

      peer.on('disconnected', () => {
        if (net.role === 'host' && net.peer === peer) {
          setMpStatus('Signaling dropped — reconnecting...', true);
          try { peer.reconnect(); } catch (_) {}
        }
      });

      peer.on('connection', (conn) => {
        net.peerConns.set(conn.peer, conn);
        mpLog(`Incoming peer: ${conn.peer.slice(0, 8)}`);
        attachIceDiagnostics(conn, 'Host');
        conn.on('open', () => {
          mpLog(`Host DC open: ${conn.peer.slice(0, 8)}`);
          setMpStatus('Friend connected — assigning seat...');
        });
        conn.on('data', (msg) => onHostReceive(conn, msg));
        conn.on('iceStateChanged', (st) => {
          if (st === 'failed') {
            mpLog('Host ICE failed');
            setMpStatus('Direct WebRTC blocked by a friend\'s NAT/firewall (try TURN or hotspot).', true);
          }
        });
        conn.on('close', () => net.handleRemoteDisconnected(conn.peer));
        conn.on('error', () => net.handleRemoteDisconnected(conn.peer));
      });

      peer.on('error', (err) => {
        clearTimeout(openTimer);
        if (err && err.type === 'unavailable-id' && retryCount < 4) {
          try { peer.destroy(); } catch (_) {}
          hostCreateRoom(retryCount + 1);
          return;
        }
        if (goBtn) goBtn.disabled = false;
        const msg = err.type === 'network' || err.type === 'server-error'
          ? 'Could not reach PeerJS signaling server (firewall/ad-blocker/outage).'
          : `Room error: ${err.type || err.message}`;
        setMpStatus(msg, true);
      });
    } catch (err) {
      if (goBtn) goBtn.disabled = false;
      setMpStatus(err.message, true);
    }
  }

  function onHostReceive(conn, msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'ping') { net.safeSend(conn, { type: 'pong' }); return; }
    if (msg.type === 'pong') return;
    if (msg.type === 'hello') {
      // Idempotent if guest retries hello before seat_assigned arrived!
      const existing = [1, 2, 3].find(rs => net.seats[rs].peerId === conn.peer);
      if (existing !== undefined) {
        net.safeSend(conn, {
          type: 'seat_assigned',
          seat: existing,
          code: net.roomCode,
          seats: net.getPublicSeats(),
          botDifficulty: state.botDifficulty,
        });
        return;
      }
      // Assign first open non-human seat (1..3)
      const openSeat = [1, 2, 3].find(rs => !net.seats[rs].isHuman);
      if (!openSeat) {
        net.safeSend(conn, { type: 'host_closed', reason: 'Room is full (4/4 players)!' });
        setTimeout(() => { try { conn.close(); } catch (_) {} }, 250);
        return;
      }
      net.peerConns.set(conn.peer, conn);
      net.seats[openSeat] = {
        isHuman: true,
        name: String(msg.name || PLAYER_NAMES[openSeat]).trim().slice(0, 14) || PLAYER_NAMES[openSeat],
        avatar: String(msg.avatar || DEFAULT_AVATARS[openSeat]).slice(0, 4),
        peerId: conn.peer,
      };
      net.safeSend(conn, {
        type: 'seat_assigned',
        seat: openSeat,
        code: net.roomCode,
        seats: net.getPublicSeats(),
        botDifficulty: state.botDifficulty,
      });
      net.broadcastLobby();
      updateRemainingWallUI();
      setMpStatus(`${net.seats[openSeat].name} joined Seat ${openSeat + 1}!`);
      showToast(`${net.seats[openSeat].avatar} ${net.seats[openSeat].name} joined the table!`, 2200);
      return;
    }

    if (msg.type === 'action') {
      const seat = [1, 2, 3].find(rs => net.seats[rs].peerId === conn.peer);
      if (seat === undefined) return;
      const res = net.pendingResolvers.get(seat);
      if (res) {
        net.pendingResolvers.delete(seat);
        res(msg);
      }
      return;
    }

    if (msg.type === 'request_next_round') {
      if (state.phase === 'result') startAutomaticRound(false);
      return;
    }

    if (msg.type === 'chat') {
      const seat = [1, 2, 3].find(rs => net.seats[rs].peerId === conn.peer);
      if (seat === undefined) return;
      const txt = String(msg.text || '').trim().slice(0, 160);
      if (!txt) return;
      const sender = net.seats[seat].name;
      const avatar = net.seats[seat].avatar;
      addChatMessage(sender, avatar, txt);
      net.broadcast({ type: 'chat_msg', sender, avatar, text: txt });
      return;
    }
  }

  async function guestJoinRoom() {
    const rawCode = document.getElementById('mp-join-code').value;
    const codeInfo = normalizeRoomCode(rawCode);
    if (!codeInfo) {
      setMpStatus('Enter a valid room code (e.g. PEONY-4821 or 4821).', true);
      return;
    }
    const relay = getActiveRelayUrl();
    if (relay) { guestJoinRoomRelay(relay, codeInfo); return; }
    const goBtn = document.getElementById('btn-mp-go');
    const name = (document.getElementById('mp-name').value || 'Guest').trim().slice(0, 14) || 'Guest';
    const av = document.querySelector('#mp-avatars .av-chip.active')?.dataset.av || '🌸';
    if (goBtn) goBtn.disabled = true;
    setMpStatus(`Loading PeerJS...`);

    try {
      const PeerCtor = await loadPeerJS();
      net.resetToSolo();
      setMpStatus(`Connecting to signaling server...`);
      mpDiagLines.length = 0;
      const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
      mpLog(`Guest join ${codeInfo.display} (${isIOS ? 'iOS' : 'other'})`);
      const peer = new PeerCtor(undefined, buildPeerConfig());
      net.peer = peer;

      let assigned = false;
      let retryHello = null;
      const sigTimer = setTimeout(() => {
        if (peer.open || net.peer !== peer) return;
        if (goBtn) goBtn.disabled = false;
        try { peer.destroy(); } catch (_) {}
        setMpStatus('Signaling server (0.peerjs.com) timed out. Check ad-blocker/firewall.', true);
      }, 12000);
      let iceTimer = null;

      peer.on('open', () => {
        clearTimeout(sigTimer);
        mpLog(`Guest signaling open: ${peer.id.slice(0, 8)}`);
        setMpStatus(`Finding room ${codeInfo.display}...`);
        // Use standard ordered JSON over WebRTC DataChannel (avoids PeerJS 1.5 legacy Reliable/BinaryPack stalls!)
        const conn = peer.connect(codeInfo.peerId, { serialization: 'json' });
        net.hostConn = conn;
        attachIceDiagnostics(conn, 'Guest');

        iceTimer = setTimeout(() => {
          if (net.role === 'guest' || net.peer !== peer) return;
          if (goBtn) goBtn.disabled = false;
          mpLog('Guest join timed out (14s)');
          setMpStatus('Stalled connecting to host — check Connection details below (likely NAT/Private Relay needs TURN).', true);
          const d = document.getElementById('mp-diag-wrap');
          if (d) d.open = true;
        }, 14000);

        const sendHello = () => {
          if (net.role === 'guest') return;
          mpLog('Sending hello');
          net.safeSend(conn, { type: 'hello', name, avatar: av });
        };

        conn.on('open', () => {
          mpLog('Guest DC open');
          setMpStatus('Connected! Entering lobby...');
          sendHello();
          retryHello = setTimeout(sendHello, 1600);
        });
        conn.on('iceStateChanged', (st) => {
          if (net.role !== 'guest') {
            if (st === 'checking') setMpStatus(`Negotiating P2P with ${codeInfo.display}...`);
            else if (st === 'disconnected') {
              mpLog('Transient ICE disconnected (waiting...)');
            } else if (st === 'failed') {
              mpLog('Guest ICE failed (NAT/Private Relay blocked direct P2P)');
              if (goBtn) goBtn.disabled = false;
              setMpStatus('Direct WebRTC blocked — turn off iCloud Private Relay/VPN, try Wi-Fi ↔ 5G, or add TURN below.', true);
              const d = document.getElementById('mp-diag-wrap');
              if (d) d.open = true;
            }
          }
        });
        conn.on('data', (msg) => {
          if (msg && msg.type === 'seat_assigned') {
            assigned = true;
            clearTimeout(iceTimer);
            clearTimeout(retryHello);
            if (goBtn) goBtn.disabled = false;
          }
          onGuestReceive(msg);
        });
        conn.on('close', () => {
          clearTimeout(iceTimer);
          clearTimeout(retryHello);
          if (goBtn) goBtn.disabled = false;
          if (assigned) {
            showToast('Disconnected from host — back to Solo.', 2500);
            net.resetToSolo();
          }
        });
        conn.on('error', () => {
          clearTimeout(iceTimer);
          clearTimeout(retryHello);
          if (goBtn) goBtn.disabled = false;
          setMpStatus('Could not reach host room (check code or host firewall).', true);
        });
      });

      peer.on('disconnected', () => {
        if (net.role === 'guest' && net.peer === peer) {
          try { peer.reconnect(); } catch (_) {}
        }
      });

      peer.on('error', (err) => {
        clearTimeout(sigTimer);
        clearTimeout(iceTimer);
        clearTimeout(retryHello);
        if (goBtn) goBtn.disabled = false;
        const msg = err.type === 'peer-unavailable'
          ? `Room ${codeInfo.display} not found — make sure the host has their tab open!`
          : (err.type === 'network' || err.type === 'server-error'
            ? 'Could not reach PeerJS signaling server (firewall/ad-blocker/outage).'
            : `Connection error: ${err.type || err.message}`);
        setMpStatus(msg, true);
      });
    } catch (err) {
      if (goBtn) goBtn.disabled = false;
      setMpStatus(err.message, true);
    }
  }

  async function onGuestReceive(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'ping' || msg.type === 'pong') return;
    if (msg.type === 'host_closed') {
      setMpStatus(msg.reason || 'Room closed.', true);
      net.resetToSolo();
      return;
    }
    if (msg.type === 'seat_assigned') {
      net.role = 'guest';
      net.mySeat = msg.seat;
      net.roomCode = msg.code;
      net.seats = msg.seats;
      setBotDifficulty(msg.botDifficulty, true);
      document.getElementById('mp-room-code').textContent = msg.code;
      document.getElementById('mp-setup-view').style.display = 'none';
      document.getElementById('mp-room-view').style.display = '';
      document.getElementById('mp-host-controls').style.display = 'none';
      document.getElementById('mp-guest-controls').style.display = '';
      document.getElementById('btn-room').textContent = `🌐 ${msg.code}`;
      document.getElementById('btn-room').classList.add('active');
      document.getElementById('btn-diff').style.display = 'none';
      renderLobbySeats();
      updateRemainingWallUI();
      setMpStatus(`Joined Seat ${msg.seat + 1}! Waiting for host...`);
      return;
    }
    if (msg.type === 'lobby') {
      net.seats = msg.seats;
      if (msg.botDifficulty) setBotDifficulty(msg.botDifficulty, true);
      renderLobbySeats();
      updateRemainingWallUI();
      return;
    }
    if (msg.type === 'fx_shuffle') {
      const gTok = ++guestRoundToken;
      sfx.unlock();
      hideActionBar();
      document.getElementById('welcome-overlay').classList.remove('show');
      document.getElementById('mp-overlay').classList.remove('show');
      document.getElementById('result-overlay').classList.remove('show');
      document.getElementById('tenpai-bar').classList.remove('show');
      document.getElementById('jin-card').style.display = 'none';
      state.phase = 'shuffling';
      state.round = msg.round;
      state.dealerSeat = toVisualSeat(msg.dealerSeat);
      net.seats = msg.seats;
      net.guestMyHandIds = [];
      net.guestWallLeft = TOTAL_TILES - RESERVE_TILES;
      prevGuestLastDiscardId = -1;
      state.hands = [[], [], [], []];
      state.bonuses = [[], [], [], []];
      state.melds = [[], [], [], []];
      state.discards = [[], [], [], []];
      state.lastDiscardTile = null;
      state.justDrawnTile = null;
      state.jinCode = -1;
      state.jinIndicator = null;
      updateRemainingWallUI();
      showToast('Automatic table clearing & opening center pit...', 0);
      sfx.playElevatorWhoosh();
      await animateVal('lidOpen', 1.0, 0.40);
      if (gTok !== guestRoundToken) return;
      state.tiles.forEach((t, i) => {
        t.visible = true; t.showJinGlow = false; t.isSelected = false; t.isHovered = false; t.isHinted = false; t.isLastDiscard = false; t.dimAmt = 0;
        t.phys = null; t.wobble = 0; t.wobbleVel = 0; t.shakeT = 0; t.concealed = false;
        const delay = (i % 12) * 0.015;
        setTimeout(() => {
          if (gTok !== guestRoundToken) return;
          launchArc(t, [(Math.random() - 0.5) * 1.9, -1.65 - Math.random() * 0.4, (Math.random() - 0.5) * 1.9], [Math.random() * 5, Math.random() * 5, Math.random() * 5], 0.65, 0.42, 0.8 + Math.random() * 0.7);
        }, delay * 1000);
      });
      sfx.startShuffleMachine();
      await sleep(660);
      if (gTok !== guestRoundToken) { sfx.stopShuffleMachine(); return; }
      showToast('Shuffling & stacking 144 tiles inside table...', 0);
      state.shuffleRumble = 1.0;
      await animateVal('lidOpen', 0.0, 0.34);
      await sleep(760);
      if (gTok !== guestRoundToken) { sfx.stopShuffleMachine(); return; }
      state.shuffleRumble = 0;
      sfx.stopShuffleMachine();
      return;
    }
    if (msg.type === 'fx_walls') {
      const gTok = ++guestRoundToken;
      state.shuffleRumble = 0;
      sfx.stopShuffleMachine();
      initGuestWall();
      showToast('Rising 4 freshly stacked walls!', 0);
      sfx.playElevatorWhoosh();
      await animateVal('wallSlotOpen', 1.0, 0.25);
      if (gTok !== guestRoundToken) return;
      state.wall.forEach((t, idx) => {
        const tf = getWallFaceDownTransform(idx);
        const side = Math.floor(idx / 36);
        setTimeout(() => {
          if (gTok !== guestRoundToken) return;
          t.targetPos = [...tf.pos];
        }, side * 90 + (idx % 36) * 6);
      });
      return;
    }
    if (msg.type === 'fx_dice') {
      const gTok = ++guestRoundToken;
      showToast('Rolling dice...', 0);
      sfx.playDice();
      const vals = Array.isArray(msg.vals) && msg.vals.length === 2 ? msg.vals : [1, 1];
      state.diceVals = [...vals];
      if (typeof msg.dealerSeat === 'number') state.dealerSeat = toVisualSeat(msg.dealerSeat);
      state.diceSpinning = true;
      await sleep(820);
      if (gTok !== guestRoundToken) return;
      state.diceSpinning = false;
      state.diceVals.forEach((v, i) => {
        setDiceFacePose(state.dice[i], v);
        state.dice[i].y = 0.42 + i * 0.08;
        state.dice[i].vy = 0.6;
        state.dice[i].settling = true;
      });
      showToast(`Rolled ${state.diceVals[0]} + ${state.diceVals[1]} · ${seatDisplayName(state.dealerSeat)} deals!`, 1100);
      return;
    }
    if (msg.type === 'fx_deal') {
      const gTok = ++guestRoundToken;
      if (!state.wall || state.wall.length !== TOTAL_TILES || state.drawIdx > 0) {
        initGuestWall();
        state.wallSlotOpen = 1.0;
        state.wall.forEach((t, idx) => {
          const tf = getWallFaceDownTransform(idx);
          t.pos = [...tf.pos];
          t.targetPos = [...tf.pos];
        });
      }
      const vDealer = toVisualSeat(typeof msg.dealerSeat === 'number' ? msg.dealerSeat : 0);
      state.dealerSeat = vDealer;
      state.hands = [[], [], [], []];
      showToast('Dealing 16-tile Fujian hands...', 0);
      for (let batch = 0; batch < 4; batch++) {
        for (let off = 0; off < 4; off++) {
          const vSeat = (vDealer + off) % 4;
          for (let k = 0; k < 4; k++) {
            const t = drawFromFront();
            if (!t) continue;
            t.zone = 'hand';
            t.seat = vSeat;
            t.concealed = true; // Stay face-down until host sends real private tiles (no peeking/glitch!)
            t.showJinGlow = false;
            state.hands[vSeat].push(t);
          }
          computeSeatLayouts(false);
          state.hands[vSeat].slice(-4).forEach((t) => {
            t.concealed = true;
            t.targetRot = [0, vSeat === 1 ? Math.PI / 2 : vSeat === 2 ? Math.PI : vSeat === 3 ? -Math.PI / 2 : 0, 0];
            launchArc(t, t.targetPos, t.targetRot, t.targetScale, 0.28, 1.85);
          });
          net.guestWallLeft = Math.max(0, state.tailIdx - state.drawIdx + 1 - RESERVE_TILES);
          updateRemainingWallUI();
          sfx.playClack(1.0 + batch * 0.06, 0.42);
          await sleep(75);
          if (gTok !== guestRoundToken) return;
        }
      }
      const extra = drawFromFront();
      if (extra) {
        extra.zone = 'hand';
        extra.seat = vDealer;
        extra.concealed = true;
        extra.showJinGlow = false;
        state.hands[vDealer].push(extra);
        computeSeatLayouts(false);
        extra.concealed = true;
        extra.targetRot = [0, vDealer === 1 ? Math.PI / 2 : vDealer === 2 ? Math.PI : vDealer === 3 ? -Math.PI / 2 : 0, 0];
        launchArc(extra, extra.targetPos, extra.targetRot, extra.targetScale, 0.28, 2.0);
        net.guestWallLeft = Math.max(0, state.tailIdx - state.drawIdx + 1 - RESERVE_TILES);
        updateRemainingWallUI();
      }
      return;
    }
    if (msg.type === 'chat_msg') {
      addChatMessage(String(msg.sender || 'Player'), String(msg.avatar || '🎀'), String(msg.text || ''));
      return;
    }
    if (msg.type === 'log_entry') {
      addLogEntry(String(msg.text || ''), String(msg.tag || 'play'), false);
      return;
    }
    if (msg.type === 'sync') {
      applyGuestSync(msg);
      return;
    }
    if (msg.type === 'result') {
      state.phase = 'result';
      state.awaitingPlayerDiscard = false;
      state.scores = [0, 1, 2, 3].map(v => msg.scores[(v + net.mySeat) % 4]);
      state.round = msg.round;
      state.dealerSeat = toVisualSeat(msg.dealerSeat);
      state.jinCode = msg.jinCode;
      hideActionBar();
      document.getElementById('tenpai-bar').classList.remove('show');
      // Reveal all 4 hands visually on Guest's table!
      applyGuestRevealedHands(msg.revealHands);
      sfx.playWin();
      fx.burst(toVisualSeat(msg.winner) === 0 ? 90 : 45, 'win', window.innerWidth * 0.5, window.innerHeight * 0.36);
      updateRemainingWallUI();
      await sleep(600);
      showResultModal(msg.winner, msg.winRes, msg.winHand, msg.sc, msg.meldsWinner, msg.bonusesCount);
      return;
    }
    if (msg.type === 'draw_round') {
      state.phase = 'result';
      state.awaitingPlayerDiscard = false;
      state.scores = [0, 1, 2, 3].map(v => msg.scores[(v + net.mySeat) % 4]);
      state.round = msg.round;
      state.dealerSeat = toVisualSeat(msg.dealerSeat);
      hideActionBar();
      applyGuestRevealedHands(msg.revealHands);
      updateRemainingWallUI();
      showDrawModal();
    }
  }

  function guestAssignTile(pack, usedSet) {
    const byId = state.tiles[pack.id];
    const t = byId && !usedSet.has(byId) ? byId : state.tiles.find(x => !usedSet.has(x));
    usedSet.add(t);
    if (!pack.hidden && pack.code !== undefined) {
      t.code = pack.code;
      t.suit = pack.suit;
      t.rank = pack.rank;
      t.isBonus = isBonusSuit(pack.suit);
      t.concealed = false;
    } else if (pack.hidden) {
      t.code = 42;
      t.showJinGlow = false;
      t.concealed = true;
    }
    t.visible = true;
    return t;
  }

  function applyGuestRevealedHands(realHands) {
    const used = new Set();
    state.hands = [[], [], [], []];
    for (let rs = 0; rs < 4; rs++) {
      const vs = toVisualSeat(rs);
      state.hands[vs] = (realHands[rs] || []).map(p => guestAssignTile(p, used));
    }
    computeSeatLayouts(true);
  }

  let guestRoundToken = 0;
  let prevGuestLastDiscardId = -1;

  function initGuestWall() {
    state.wall = shuffleArray([...state.tiles]);
    state.drawIdx = 0;
    state.tailIdx = TOTAL_TILES - 1;
    state.wall.forEach((t, idx) => {
      const tf = getWallFaceDownTransform(idx);
      t.zone = 'wall';
      t.pos = [tf.pos[0], -0.95, tf.pos[2]];
      t.targetPos = [tf.pos[0], -0.95, tf.pos[2]];
      t.rot = [...tf.rot];
      t.targetRot = [...tf.rot];
      t.scale = tf.scale;
      t.targetScale = tf.scale;
      t.visible = true;
      t.arc = null;
      t.phys = null;
      t.concealed = false;
      t.showJinGlow = false;
      t.isLastDiscard = false;
      t.isSelected = false;
      t.isHovered = false;
      t.isHinted = false;
      t.dimAmt = 0;
      t._yawJitter = (Math.random() - 0.5) * 0.08;
    });
  }

  function applyGuestSync(snap) {
    // Cancel any lingering pre-play deal animation timeouts when authoritative state arrives
    if (state.phase === 'shuffling' && snap.phase !== 'shuffling') {
      guestRoundToken++;
      state.shuffleRumble = 0;
      state.diceSpinning = false;
      sfx.stopShuffleMachine();
    }

    net.seats = snap.seats;
    net.guestWallLeft = snap.wallRemaining;
    state.round = snap.round;
    state.dealerSeat = toVisualSeat(snap.dealerSeat);
    state.activeSeat = toVisualSeat(snap.activeSeat);
    state.scores = [0, 1, 2, 3].map(v => snap.scores[(v + net.mySeat) % 4]);
    state.phase = snap.phase === 'result' ? 'result' : (snap.prompt ? 'awaitAction' : 'play');
    state.awaitingPlayerDiscard = Boolean(snap.awaitingDiscard);

    // Update Gold/Jin card
    const jinJustRevealed = snap.jinCode >= 0 && snap.jinCode !== state.jinCode;
    if (jinJustRevealed) {
      state.jinCode = snap.jinCode;
      drawMiniTileCanvas(document.getElementById('jin-canvas'), state.jinCode);
      document.getElementById('jin-name').textContent = tileLabel(state.jinCode);
      document.getElementById('jin-card').style.display = 'flex';
      fx.burst(38, 'gold', window.innerWidth * 0.5, window.innerHeight * 0.30);
    }

    const used = new Set();
    // Auto-sort Guest's initial dealt hand (Gold wildcards on the left!), then preserve manual order!
    const isInitialGuestHand = net.guestMyHandIds.length === 0 && snap.myHand.length > 0;
    const incomingMap = new Map(snap.myHand.map(p => [p.id, p]));
    const orderedIds = net.guestMyHandIds.filter(id => incomingMap.has(id));
    snap.myHand.forEach(p => { if (!orderedIds.includes(p.id)) orderedIds.push(p.id); });

    state.hands = [[], [], [], []];
    state.hands[0] = orderedIds.map(id => guestAssignTile(incomingMap.get(id), used));
    if (isInitialGuestHand) {
      sortHand(state.hands[0]);
      net.guestMyHandIds = state.hands[0].map(t => t.id);
      state.justDrawnTile = null;
    } else {
      net.guestMyHandIds = orderedIds;
      state.justDrawnTile = snap.justDrawnId >= 0 ? state.hands[0].find(t => t.id === snap.justDrawnId) || null : null;
    }

    state.bonuses = [[], [], [], []];
    state.melds = [[], [], [], []];
    state.discards = [[], [], [], []];
    state.lastDiscardTile = null;

    for (let rs = 0; rs < 4; rs++) {
      const vs = toVisualSeat(rs);
      state.bonuses[vs] = (snap.bonuses[rs] || []).map(p => { const t = guestAssignTile(p, used); t.zone = 'bonus'; t.seat = vs; return t; });
      state.melds[vs] = (snap.melds[rs] || []).map(m => ({
        type: m.type,
        tiles: m.tiles.map(p => { const t = guestAssignTile(p, used); t.zone = 'meld'; t.seat = vs; return t; }),
      }));
      state.discards[vs] = (snap.discards[rs] || []).map(p => {
        const t = guestAssignTile(p, used);
        t.zone = 'discard'; t.seat = vs;
        if (t.id === snap.lastDiscardId) state.lastDiscardTile = t;
        return t;
      });
    }

    if (snap.jinIndicator) {
      state.jinIndicator = guestAssignTile(snap.jinIndicator, used);
      state.jinIndicator.zone = 'jinIndicator';
    } else {
      state.jinIndicator = null;
    }

    // O(N) cursor for remaining unused pool (opponents' hidden hands + wall stacks)
    let tileCursor = 0;
    const nextUnused = () => {
      while (tileCursor < state.tiles.length && used.has(state.tiles[tileCursor])) tileCursor++;
      const dt = tileCursor < state.tiles.length ? state.tiles[tileCursor++] : null;
      if (dt) used.add(dt);
      return dt;
    };

    // Assign dummy face-down tiles for opponents' hidden hands
    for (let rs = 0; rs < 4; rs++) {
      const vs = toVisualSeat(rs);
      if (vs === 0) continue;
      if (snap.revealedHands && snap.revealedHands[rs]) {
        state.hands[vs] = snap.revealedHands[rs].map(p => guestAssignTile(p, used));
      } else {
        const cnt = snap.handCounts[rs] || 0;
        for (let k = 0; k < cnt; k++) {
          const dt = nextUnused();
          if (!dt) break;
          dt.visible = true;
          dt.zone = 'hand';
          dt.seat = vs;
          dt.showJinGlow = false;
          dt.isLastDiscard = false;
          dt.dimAmt = 0;
          dt.phys = null;
          state.hands[vs].push(dt);
        }
      }
    }

    // Remaining wall stacks (face down blush-pink backs, fully reset!)
    const wallCount = Math.min(TOTAL_TILES, snap.wallRemaining + RESERVE_TILES);
    let placedWall = 0;
    while (tileCursor < state.tiles.length) {
      const t = nextUnused();
      if (!t) break;
      if (placedWall < wallCount) {
        const tf = getWallFaceDownTransform(placedWall++);
        t.visible = true;
        t.arc = null;
        t.phys = null;
        t.zone = 'wall';
        t.targetPos = [...tf.pos];
        t.targetRot = [...tf.rot];
        t.targetScale = tf.scale;
        t.concealed = false;
        t.showJinGlow = false;
        t.isLastDiscard = false;
        t.isSelected = false;
        t.isHovered = false;
        t.isHinted = false;
        t.dimAmt = 0;
      } else {
        t.visible = false;
        t.phys = null;
        t.isLastDiscard = false;
      }
    }
    state.wallSlotOpen = 0.85;

    // Single layout pass!
    computeSeatLayouts(snap.revealHands);

    if (jinJustRevealed && state.jinIndicator) {
      const ind = state.jinIndicator;
      const tailTf = getWallFaceDownTransform(Math.min(TOTAL_TILES - 1, Math.max(0, wallCount - 1)));
      ind.pos = [...tailTf.pos];
      launchArc(ind, ind.targetPos, ind.targetRot, ind.targetScale, 0.45, 2.8);
    }

    if (snap.sfxEvent === 'discard' && state.lastDiscardTile) {
      const dt = state.lastDiscardTile;
      if (dt.id !== prevGuestLastDiscardId) {
        prevGuestLastDiscardId = dt.id;
        // Launch animated ballistic throw from discarder's side rack on Guest too!
        const vsDisc = toVisualSeat(snap.lastDiscardSeat);
        const startPts = [[0, 0.72, 8.8], [8.4, 0.45, 0], [0, 0.45, -8.4], [-8.4, 0.45, 0]];
        const sp = startPts[vsDisc] || startPts[0];
        if (vsDisc !== 0) dt.pos = [...sp];
        launchThrow(dt, dt.targetPos, dt.targetRot, dt.targetScale, 0.95);
        sfx.playPick(sfx.panFromX(sp[0]));
      }
    } else if (snap.sfxEvent === 'discard') {
      sfx.playDiscard(0, 0.9);
    }
    if (snap.sfxEvent === 'flower') sfx.playFlower();
    if (snap.sfxEvent === 'meld') sfx.playMeld();
    if (snap.sfxEvent === 'jin') sfx.playJinReveal();
    if (snap.bubble) showBubble(toVisualSeat(snap.bubble.seat), snap.bubble.text, snap.bubble.gold, 1300);
    if (snap.toast) showToast(snap.toast, 2200);
    else if (snap.awaitingDiscard) showToast('Your turn — drag to felt or click twice to discard', 0);

    updateRemainingWallUI();
    updateTenpaiUI();

    if (snap.prompt) showGuestPrompt(snap.prompt);
    else hideActionBar();
  }

  function showGuestPrompt(p) {
    const bar = document.getElementById('action-bar');
    bar.innerHTML = '';
    const send = (payload) => {
      hideActionBar();
      state.phase = 'play';
      net.sendToHost({ type: 'action', ...payload });
    };

    if (p.win) {
      const btn = document.createElement('button');
      btn.className = 'act-btn act-win';
      btn.innerHTML = `✨ Win! ${p.win.titleCN}`;
      btn.onclick = () => send({ kind: 'win' });
      bar.appendChild(btn);
    }

    if (p.kind === 'self' && p.kongs) {
      p.kongs.forEach(kg => {
        const btn = document.createElement('button');
        btn.className = 'act-btn act-kong';
        btn.textContent = `Kong ${kg.label}`;
        btn.onclick = () => send({ kind: 'self_kong', kongIdx: kg.idx });
        bar.appendChild(btn);
      });
    }

    if (p.kind === 'claim') {
      if (p.canKong) {
        const btn = document.createElement('button');
        btn.className = 'act-btn act-kong';
        btn.textContent = `Kong ${tileShortName(p.tileCode)}`;
        btn.onclick = () => send({ kind: 'kong' });
        bar.appendChild(btn);
      }
      if (p.canPong) {
        const btn = document.createElement('button');
        btn.className = 'act-btn act-pong';
        btn.textContent = `Pong ${tileShortName(p.tileCode)}`;
        btn.onclick = () => send({ kind: 'pong' });
        bar.appendChild(btn);
      }
      if (p.chows && p.chows.length > 0) {
        // Consistent tile-preview Chow UI even for a single option!
        const grp = document.createElement('div');
        grp.className = 'chow-choice-group';
        const lbl = document.createElement('span');
        lbl.style.cssText = 'font-size:11.5px;font-weight:800;color:#1d6952;padding:0 4px;';
        lbl.textContent = 'Chow:';
        grp.appendChild(lbl);
        p.chows.forEach(c => {
          const ob = document.createElement('button');
          ob.className = 'chow-option-btn';
          ob.title = `Chow ${c.ranks.join('-')}`;
          let marked = false;
          c.codes.forEach(code => {
            const cv = document.createElement('canvas');
            cv.width = 52; cv.height = 72;
            if (!marked && code === p.tileCode) { cv.className = 'claimed'; marked = true; }
            drawMiniTileCanvas(cv, code);
            ob.appendChild(cv);
          });
          ob.onclick = () => send({ kind: 'chow', chowIdx: c.idx });
          grp.appendChild(ob);
        });
        bar.appendChild(grp);
      }
    }

    const skip = document.createElement('button');
    skip.className = 'act-btn act-skip';
    skip.textContent = p.kind === 'self' ? 'Keep Playing' : 'Skip';
    skip.onclick = () => send({ kind: 'skip' });
    bar.appendChild(skip);
    bar.classList.add('show');
  }

  // Lobby modal UI wiring
  let mpMode = 'host';
  function openMpModal(preferJoin = false) {
    mpMode = preferJoin ? 'join' : 'host';
    document.getElementById('mp-tab-host').classList.toggle('active', mpMode === 'host');
    document.getElementById('mp-tab-join').classList.toggle('active', mpMode === 'join');
    document.getElementById('mp-code-field').style.display = mpMode === 'join' ? '' : 'none';
    document.getElementById('btn-mp-go').textContent = mpMode === 'join' ? 'Join Room' : 'Create Room';
    if (net.role === 'solo') {
      document.getElementById('mp-setup-view').style.display = '';
      document.getElementById('mp-room-view').style.display = 'none';
      const nm = document.getElementById('mp-name');
      if (nm.value === 'Host' && mpMode === 'join') nm.value = 'Guest';
      if (nm.value === 'Guest' && mpMode === 'host') nm.value = 'Host';
    } else {
      document.getElementById('mp-setup-view').style.display = 'none';
      document.getElementById('mp-room-view').style.display = '';
      renderLobbySeats();
    }
    document.getElementById('mp-overlay').classList.add('show');
  }

  document.getElementById('btn-room').addEventListener('click', () => openMpModal(false));
  document.getElementById('btn-welcome-mp').addEventListener('click', () => openMpModal(false));
  document.getElementById('btn-close-mp').addEventListener('click', () => document.getElementById('mp-overlay').classList.remove('show'));

  document.getElementById('mp-tab-host').addEventListener('click', () => openMpModal(false));
  document.getElementById('mp-tab-join').addEventListener('click', () => openMpModal(true));

  document.querySelectorAll('#mp-avatars .av-chip').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#mp-avatars .av-chip').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  document.getElementById('btn-mp-go').addEventListener('click', () => {
    if (mpMode === 'host') hostCreateRoom();
    else guestJoinRoom();
  });

  document.getElementById('btn-mp-start').addEventListener('click', () => startAutomaticRound(true));
  document.getElementById('btn-mp-leave').addEventListener('click', () => {
    net.resetToSolo();
    document.getElementById('mp-setup-view').style.display = '';
    document.getElementById('mp-room-view').style.display = 'none';
    setMpStatus('Back to Solo mode.');
  });

  document.getElementById('btn-mp-copy').addEventListener('click', () => {
    const activeRelay = getActiveRelayUrl();
    const relayQ = activeRelay && activeRelay !== normalizeRelayUrl(DEFAULT_RELAY_URL)
      ? `&relay=${encodeURIComponent(activeRelay)}` : '';
    const url = `${location.origin}${location.pathname}?room=${encodeURIComponent(net.roomCode)}${relayQ}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(
        () => setMpStatus(`Copied invite link for ${net.roomCode}!`),
        () => setMpStatus(`Share code: ${net.roomCode}`)
      );
    } else {
      setMpStatus(`Share code: ${net.roomCode}`);
    }
  });

  // Auto-open Join modal if opened via ?room=PEONY-XXXX invite link!
  const urlRoom = new URLSearchParams(location.search).get('room');
  if (urlRoom) {
    document.getElementById('mp-join-code').value = urlRoom.toUpperCase();
    openMpModal(true);
  }

  // =========================================================================
  // 15. MAIN ANIMATION LOOP
  // =========================================================================

  snapWallPreview();
  updateRemainingWallUI();

  let prevTime = performance.now();
  let fpsFrames = 0;
  let fpsStart = prevTime;
  function frame(now) {
    const dt = Math.min((now - prevTime) / 1000, 0.05);
    prevTime = now;
    const tSec = now * 0.001;
    fpsFrames++;
    if (now - fpsStart >= 1000) {
      const fps = Math.round((fpsFrames * 1000) / (now - fpsStart));
      fpsFrames = 0;
      fpsStart = now;
      const st = renderer.renderStats;
      glCanvas.dataset.renderStats = JSON.stringify({
        fps,
        mode: st.mode,
        drawCalls: st.drawCalls,
        tiles: st.tileCount,
        webgl2: st.webgl2,
        instanced: st.instanced,
        shadows: st.shadows,
      });
    }

    // Spin 3D dice while rolling & bounce cleanly to rest! (Zero-alloc indexed loop)
    for (let i = 0; i < 2; i++) {
      const d = state.dice[i];
      if (state.diceSpinning) {
        d.rx += dt * (15 + i * 3);
        d.ry += dt * (11 - i * 2);
        d.rz += dt * (13 + i * 4);
        d.y = Math.abs(Math.sin(tSec * 14 + i * 1.4)) * 0.26;
      } else if (d.settling) {
        d.vy -= 22 * dt;
        d.y += d.vy * dt;
        if (d.y <= 0) {
          d.y = 0;
          if (Math.abs(d.vy) > 1.2) {
            d.vy = -d.vy * 0.42;
            sfx.playClack(1.6 + i * 0.1, 0.26, i === 0 ? -0.14 : 0.14, 0.55);
          } else {
            d.vy = 0;
            d.settling = false;
          }
        }
      }
    }

    // Unconditionally-stable analytical micro-impact table thump impulse (~130ms settle, zero alloc!)
    if (state.tableBumpT > 0) {
      state.tableBumpT = Math.max(0, state.tableBumpT - dt);
      const el = 0.13 - state.tableBumpT;
      state.tableBump = state.tableBumpT > 0
        ? -state.tableBumpAmp * Math.exp(-el * 34.0) * Math.sin(el * 52.0 + 0.35)
        : 0;
    } else {
      state.tableBump = 0;
    }

    // Update all 144 tile springs, weighted ballistic throws, wobble, press-in & Gold shake!
    // Exponential damping makes motion identical across 60Hz, 120Hz ProMotion & 144Hz displays!
    const follow = 1 - Math.exp(-17.5 * dt);
    for (let i = 0; i < state.tiles.length; i++) {
      const t = state.tiles[i];

      if (t === state.draggingTile && state.dragTargetPos) {
        const vx = state.dragTargetPos[0] - t.pos[0];
        const vz = state.dragTargetPos[2] - t.pos[2];
        t.pos[0] = lerp(t.pos[0], state.dragTargetPos[0], clamp(dt * 22, 0, 1));
        t.pos[1] = lerp(t.pos[1], state.dragTargetPos[1], clamp(dt * 22, 0, 1));
        t.pos[2] = lerp(t.pos[2], state.dragTargetPos[2], clamp(dt * 22, 0, 1));
        t.rot[0] = lerp(t.rot[0], clamp(-0.55 + vz * 0.4, -1.2, 0.2), clamp(dt * 16, 0, 1));
        t.rot[1] = lerp(t.rot[1], clamp(vx * 0.2, -0.3, 0.3), clamp(dt * 16, 0, 1));
        t.rot[2] = lerp(t.rot[2], clamp(-vx * 0.32, -0.45, 0.45), clamp(dt * 16, 0, 1));
        t.scale = lerp(t.scale, 1.05, clamp(dt * 16, 0, 1));
        continue;
      }

      if (t.phys) {
        const ph = t.phys;
        ph.vy -= 50.0 * dt;
        t.pos[0] += ph.vx * dt;
        t.pos[1] += ph.vy * dt;
        t.pos[2] += ph.vz * dt;
        t.rot[0] = lerp(t.rot[0], t.targetRot[0], clamp(dt * 13, 0, 1)) + ph.vrx * dt * 0.32;
        t.rot[1] = lerp(t.rot[1], t.targetRot[1], clamp(dt * 13, 0, 1));
        t.rot[2] = lerp(t.rot[2], t.targetRot[2], clamp(dt * 13, 0, 1)) + ph.vrz * dt * 0.32;
        t.scale = lerp(t.scale, t.targetScale, clamp(dt * 16, 0, 1));

        if (t.pos[1] <= ph.groundY) {
          t.pos[1] = ph.groundY;
          const pan = sfx.panFromX(t.pos[0]);
          if (ph.bounces === 0) {
            sfx.playDiscard(pan, ph.intensity);
            // Subtle tactile table thump impulse + slight forward pitch-slam into velvet felt!
            state.tableBumpAmp = clamp(0.042 + ph.intensity * 0.036, 0.04, 0.092);
            state.tableBumpT = 0.13;
            t.rot[0] += 0.16 * ph.intensity;
          } else if (ph.bounces === 1) {
            sfx.playBounce(pan, ph.intensity * 0.46);
          }
          ph.bounces++;
          ph.vy = -ph.vy * 0.19;
          ph.vx *= 0.20;
          ph.vz *= 0.20;
          ph.vrx *= 0.18;
          ph.vrz *= 0.18;
          if (ph.bounces >= 2 || Math.abs(ph.vy) < 1.15) {
            t.phys = null; // Settle cleanly with weighted spring below!
          }
        }
        continue;
      }

      if (t.arc) {
        t.arc.t += dt;
        const p = clamp(t.arc.t / t.arc.dur, 0, 1);
        const ep = easeOutCubic(p);
        t.pos[0] = lerp(t.arc.start[0], t.arc.end[0], ep);
        t.pos[2] = lerp(t.arc.start[2], t.arc.end[2], ep);
        t.pos[1] = lerp(t.arc.start[1], t.arc.end[1], ep) + Math.sin(p * Math.PI) * t.arc.height;
        if (p >= 1) t.arc = null;
      } else {
        t.pos[0] = lerp(t.pos[0], t.targetPos[0], follow);
        t.pos[1] = lerp(t.pos[1], t.targetPos[1], follow);
        t.pos[2] = lerp(t.pos[2], t.targetPos[2], follow);
      }

      // Damped harmonic wobble when neighboring rack tiles get bumped!
      if (Math.abs(t.wobble) > 0.001 || Math.abs(t.wobbleVel) > 0.001) {
        const springF = -185 * t.wobble - 16 * t.wobbleVel;
        t.wobbleVel += springF * dt;
        t.wobble += t.wobbleVel * dt;
      } else {
        t.wobble = 0; t.wobbleVel = 0;
      }

      t.rot[0] = lerp(t.rot[0], t.targetRot[0], follow);
      t.rot[1] = lerp(t.rot[1], t.targetRot[1], follow);
      t.rot[2] = lerp(t.rot[2], t.targetRot[2], follow) + t.wobble * 0.09;
      t.scale = lerp(t.scale, t.targetScale, follow);

      // Brief tactile downward/inward press-in on click before tile pops up!
      if (t.pressT > 0) {
        t.pressT = Math.max(0, t.pressT - dt);
        const pAmt = Math.sin((t.pressT / 0.085) * Math.PI);
        t.pos[1] -= pAmt * 0.16;
        t.pos[2] += pAmt * 0.06;
        t.rot[0] += pAmt * 0.09;
      }

      // Springy reject shake when trying to discard a Gold (Jin) wildcard!
      if (t.shakeT > 0) {
        t.shakeT = Math.max(0, t.shakeT - dt);
        const s = Math.sin(t.shakeT * 52) * (t.shakeT / 0.42);
        t.rot[2] += s * 0.24;
        t.pos[0] += s * 0.09;
      }
    }

    // Playful bounce on hinted tile
    if (state.hintedTile && state.hintedTile !== state.draggingTile) {
      state.hintedTile.pos[1] += Math.sin(tSec * 7.5) * 0.012;
    }

    // Playful shimmer float on Jin indicator tile
    if (state.jinIndicator && !state.jinIndicator.arc) {
      state.jinIndicator.pos[1] = state.jinIndicator.targetPos[1] + Math.sin(tSec * 3.0) * 0.05;
    }

    renderer.render(state, tSec, dt);
    fx.updateAndDraw(dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // Subtle ambient welcome check
  window.addEventListener('resize', () => renderer.resize());
})();
