/* ============================================================
   果刃 Fruitblade · 音频
   - 完全 Web Audio 实时合成，零音频文件（省流量、秒开、离线可用）
   - iOS / iPadOS 兼容：
       1) 必须在用户手势的同步调用栈里 unlock()
       2) navigator.audioSession.type = 'playback'（Safari 16.4+）
          可绕过静音拨片，让 PWA 像游戏一样发声
       3) 每次解锁都播放 1 采样静音 buffer，真正点亮音频通路
   - 切后台再回来：
       暂停调度器 + suspend 上下文；回前台 resume + 重新锚定音乐时钟，
       绝不补发积压音符（避免恢复瞬间的“音符爆炸”）
   ============================================================ */

const AudioCtx = window.AudioContext || window.webkitAudioContext;

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }

export class Sound {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.noise = null;
    this.unlocked = false;
    this.enabled = true;
    this.musicEnabled = true;
    this.volume = 0.85;
    this.musicVolume = 0.5;
    this._schedTimer = 0;
    this._music = null;
    this._nextNote = 0;
    this._step = 0;
    this._wasHidden = false;
    this._resumeHint = null;
    this._lastSliceAt = 0;
    this._ducked = false;
  }

  init() {
    if (this.ctx) return this.ctx;
    if (!AudioCtx) return null;
    let ctx;
    try {
      ctx = new AudioCtx({ latencyHint: 'interactive' });
    } catch (e) {
      try { ctx = new AudioCtx(); } catch (e2) { return null; }
    }
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = this.volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 22;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    comp.release.value = 0.18;

    const music = ctx.createGain();
    music.gain.value = this.musicEnabled ? this.musicVolume : 0;
    const sfx = ctx.createGain();
    sfx.gain.value = this.enabled ? 1 : 0;

    music.connect(master);
    sfx.connect(master);
    master.connect(comp);
    comp.connect(ctx.destination);

    this.master = master;
    this.musicBus = music;
    this.sfxBus = sfx;

    // 1 秒粉红噪声，切片与爆裂音共用
    const len = Math.floor(ctx.sampleRate * 0.9);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      d[i] = (b0 + b1 + b2 + white * 0.1848) * 0.22;
    }
    this.noise = buf;
    return ctx;
  }

  /** 同步解锁：必须在 pointerdown / touchend / click 的同步栈里调用 */
  unlock() {
    const ctx = this.init();
    if (!ctx) return false;
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
    } catch (e) { /* Safari < 16.4 忽略 */ }
    this._silent(ctx);
    if (ctx.state !== 'running') {
      try { ctx.resume(); } catch (e) {}
    }
    this.unlocked = ctx.state === 'running';
    if (this.unlocked && this._resumeHint) {
      this._resumeHint(false);
    }
    return this.unlocked;
  }

  /** 异步版，用于非手势路径（如从后台恢复后的兜底） */
  async ensureRunning() {
    const ctx = this.init();
    if (!ctx) return false;
    this._silent(ctx);
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
    } catch (e) {}
    if (ctx.state !== 'running') {
      try { await ctx.resume(); } catch (e) {}
    }
    if (ctx.state !== 'running') {
      try { ctx.resume(); } catch (e) {}
    }
    this.unlocked = ctx.state === 'running';
    return this.unlocked;
  }

  _silent(ctx) {
    try {
      const b = ctx.createBuffer(1, 1, 22050);
      const s = ctx.createBufferSource();
      s.buffer = b;
      s.connect(ctx.destination);
      s.start(0);
    } catch (e) {}
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (this.sfxBus && this.ctx) {
      const t = this.ctx.currentTime;
      this.sfxBus.gain.cancelScheduledValues(t);
      this.sfxBus.gain.setTargetAtTime(this.enabled ? 1 : 0, t, 0.03);
    }
  }

  setMusicEnabled(on) {
    this.musicEnabled = !!on;
    if (this.musicBus && this.ctx) {
      const t = this.ctx.currentTime;
      this.musicBus.gain.cancelScheduledValues(t);
      this.musicBus.gain.setTargetAtTime(this.musicEnabled ? this.musicVolume : 0, t, 0.06);
    }
    if (this.musicEnabled) this.startMusic();
    else this.stopMusic();
  }

  /** 暂停界面用：停音乐 + 主输出静音，但保持上下文 running（UI 音效仍可播） */
  duck(on) {
    this._ducked = !!on;
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    try {
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setTargetAtTime(on ? 0.0001 : this.volume, t, 0.04);
    } catch (e) {}
  }

  setVolume(v) {
    this.volume = clamp(v, 0, 1);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
    }
  }

  /* ---------------- 音效 ---------------- */

  _noiseSrc(t, dur, { type = 'bandpass', freq = 1200, q = 1, gain = 0.3, pan = 0 } = {}) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.8 + Math.random() * 0.5;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = gain;
    const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (p) {
      p.pan.value = clamp(pan, -1, 1);
      src.connect(filter).connect(g).connect(p).connect(this.sfxBus);
    } else {
      src.connect(filter).connect(g).connect(this.sfxBus);
    }
    src.start(t);
    src.stop(t + dur);
    return { src, filter, g };
  }

  _tone(t, freq, dur, { type = 'sine', gain = 0.2, slide = 0, pan = 0, attack = 0.005 } = {}) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (p) {
      p.pan.value = clamp(pan, -1, 1);
      o.connect(g).connect(p).connect(this.sfxBus);
    } else {
      o.connect(g).connect(this.sfxBus);
    }
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  /** 切开的“沙——”与果汁声。combo 越高音高越亮。 */
  slice(combo = 0, pan = 0, big = false) {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    if (ctx.state !== 'running') { this.unlock(); }
    const t = ctx.currentTime + 0.001;
    const lvl = Math.min(combo, 14);
    const base = 700 + lvl * 110;
    this._noiseSrc(t, big ? 0.34 : 0.22, {
      freq: base * (big ? 0.9 : 1.15), q: 0.7, gain: big ? 0.34 : 0.24, pan,
    });
    this._noiseSrc(t + 0.01, 0.16, { type: 'highpass', freq: 2600, q: 0.6, gain: 0.12, pan: -pan * 0.4 });
    const juiciness = 0.14 + Math.min(combo, 8) * 0.008;
    this._tone(t, 240 + lvl * 26, 0.13, { type: 'triangle', gain: juiciness, slide: 0.45, pan });
    this._tone(t + 0.008, (big ? 520 : 680) + lvl * 34, 0.2, { type: 'sine', gain: 0.1, slide: 1.6, pan: -pan });
    if (combo >= 4 && combo % 4 === 0) {
      this._tone(t + 0.03, midi(72 + Math.min(12, lvl)), 0.26, { type: 'sine', gain: 0.1, pan: 0 });
    }
  }

  golden() {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.01;
    [0, 4, 7, 12, 16].forEach((n, i) => {
      this._tone(t + i * 0.045, midi(79 + n), 0.42, { type: 'triangle', gain: 0.09, pan: (i % 2 ? 0.3 : -0.3) });
    });
    this._noiseSrc(t, 0.4, { type: 'highpass', freq: 5200, q: 0.5, gain: 0.08 });
  }

  bomb() {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.005;
    this._noiseSrc(t, 0.55, { type: 'lowpass', freq: 480, q: 0.4, gain: 0.6 });
    this._tone(t, 110, 0.5, { type: 'sawtooth', gain: 0.28, slide: 0.35 });
    this._tone(t, 56, 0.7, { type: 'sine', gain: 0.4, slide: 0.6 });
    this._noiseSrc(t + 0.02, 0.24, { type: 'highpass', freq: 3200, q: 0.3, gain: 0.16 });
  }

  miss() {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime + 0.005;
    this._tone(t, 300, 0.18, { type: 'sine', gain: 0.09, slide: 0.62 });
    this._noiseSrc(t, 0.1, { type: 'bandpass', freq: 900, q: 2, gain: 0.05 });
  }

  ui(soft = false) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime + 0.002;
    this._tone(t, soft ? 520 : 760, soft ? 0.05 : 0.07, { type: 'triangle', gain: 0.055 });
  }

  comboUp(combo) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime + 0.004;
    const n = [0, 4, 7, 11, 14, 16][Math.min(5, Math.floor(combo / 5))];
    this._tone(t, midi(76 + n), 0.22, { type: 'sine', gain: 0.075 });
    this._tone(t + 0.055, midi(83 + n), 0.16, { type: 'triangle', gain: 0.05 });
  }

  star(i = 0) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime + 0.01 + i * 0.09;
    this._tone(t, midi(81 + i * 3), 0.3, { type: 'sine', gain: 0.08 });
    this._tone(t, midi(88 + i * 3), 0.22, { type: 'triangle', gain: 0.04 });
  }

  win() {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime + 0.04;
    const seq = [0, 4, 7, 12, 16, 19, 24];
    seq.forEach((n, i) => {
      this._tone(t + i * 0.085, midi(72 + n), 0.6, { type: 'triangle', gain: 0.075 });
      this._tone(t + i * 0.085, midi(60 + n), 0.5, { type: 'sine', gain: 0.05 });
    });
  }

  lose() {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime + 0.02;
    [0, -2, -5, -9].forEach((n, i) => {
      this._tone(t + i * 0.16, midi(64 + n), 0.4, { type: 'triangle', gain: 0.07, slide: 0.98 });
    });
  }

  slowmoIn() {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime + 0.004;
    this._tone(t, 900, 0.5, { type: 'sine', gain: 0.05, slide: 0.32 });
    this._noiseSrc(t, 0.45, { type: 'bandpass', freq: 1800, q: 0.7, gain: 0.06 });
  }

  slowmoOut() {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime + 0.004;
    this._tone(t, 210, 0.32, { type: 'sine', gain: 0.05, slide: 3.2 });
  }

  /* ---------------- 生成式背景音乐 ---------------- */

  startMusic(theme = this._theme || 'orchard') {
    if (!this.ctx) return;
    this._theme = theme;
    if (!this.musicEnabled) return;
    if (this._schedTimer) return;
    const ctx = this.ctx;
    this._nextNote = ctx.currentTime + 0.15;
    this._step = 0;
    const tick = () => this._schedule();
    this._schedTimer = setInterval(tick, 200);
    this._schedule();
  }

  stopMusic() {
    if (this._schedTimer) {
      clearInterval(this._schedTimer);
      this._schedTimer = 0;
    }
  }

  setTheme(theme) {
    this._theme = theme;
  }

  _schedule() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const scales = {
      orchard: [0, 2, 4, 7, 9, 12, 14, 16],
      neon: [0, 3, 5, 7, 10, 12, 15, 17],
      frost: [0, 2, 3, 7, 8, 12, 14, 15],
      ember: [0, 1, 4, 7, 8, 12, 13, 16],
      menu: [0, 2, 4, 7, 9, 12, 14, 16],
    };
    const scale = scales[this._theme] || scales.orchard;
    const root = this._theme === 'neon' ? 50 : this._theme === 'frost' ? 55 : this._theme === 'ember' ? 45 : 52;
    const beat = this._theme === 'ember' ? 0.3 : this._theme === 'neon' ? 0.32 : 0.38;
    const now = ctx.currentTime;
    // 上下文曾被挂起（页面加载后尚未手势解锁 / 后台恢复）：重新锚定，
    // 绝不补发积压音符，否则解锁瞬间会有一串音爆。
    if (this._nextNote < now - 0.25) {
      this._nextNote = now + 0.08;
      this._step = 0;
    }
    const ahead = now + 0.4;

    while (this._nextNote < ahead) {
      const t = this._nextNote;
      const s = this._step;
      // 每 8 步一个和弦垫，低音量长音
      if (s % 8 === 0) {
        const chord = [0, 3, 5].map(i => root + scale[(s / 8 + i) % scale.length]);
        chord.forEach((n, i) => {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = 'sine';
          o.frequency.value = midi(n + 12);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.045, t + 0.5);
          g.gain.exponentialRampToValueAtTime(0.0001, t + beat * 8 * 0.95);
          o.connect(g).connect(this.musicBus);
          o.start(t);
          o.stop(t + beat * 8);
          if (i === 0) {
            const o2 = ctx.createOscillator();
            const g2 = ctx.createGain();
            o2.type = 'triangle';
            o2.frequency.value = midi(n - 12);
            g2.gain.setValueAtTime(0.0001, t);
            g2.gain.linearRampToValueAtTime(0.05, t + 0.4);
            g2.gain.exponentialRampToValueAtTime(0.0001, t + beat * 8);
            o2.connect(g2).connect(this.musicBus);
            o2.start(t); o2.stop(t + beat * 8);
          }
        });
      }
      // 稀疏的旋律点缀，避免抢戏
      if (s % 2 === 0 && Math.random() < 0.62) {
        const n = root + 24 + scale[Math.floor(Math.random() * scale.length)];
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = this._theme === 'neon' ? 'square' : 'triangle';
        o.frequency.value = midi(n);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(this._theme === 'neon' ? 0.012 : 0.024, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + beat * 1.6);
        o.connect(g).connect(this.musicBus);
        o.start(t); o.stop(t + beat * 1.7);
      }
      // 轻心跳
      if (s % 4 === 0) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(72, t);
        o.frequency.exponentialRampToValueAtTime(44, t + 0.14);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.09, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
        o.connect(g).connect(this.musicBus);
        o.start(t); o.stop(t + 0.32);
      }
      this._nextNote += beat;
      this._step++;
    }
  }

  /* ---------------- 前后台生命周期 ---------------- */

  /**
   * 页面隐藏：立刻停掉调度器并 suspend，避免后台继续排音符。
   * 返回 Promise 但因 suspend 不依赖用户手势，可安全调用。
   */
  async handleHidden() {
    this._wasHidden = true;
    this.stopMusic();
    if (this.ctx && this.ctx.state === 'running') {
      try { await this.ctx.suspend(); } catch (e) {}
    }
  }

  /**
   * 回到前台：resume + 静音 buffer 兜底 + 重新锚定音乐时钟。
   * iOS 上 resume 可能返回 pending 或仍为 suspended，此时通过 onResumeHint
   * 提示用户轻触屏幕以恢复声音（一次即可）。
   */
  async handleVisible() {
    if (!this.ctx) return false;
    const wasHidden = this._wasHidden;
    this._wasHidden = false;
    const ctx = this.ctx;
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
    } catch (e) {}
    this._silent(ctx);
    if (ctx.state !== 'running') {
      try { await ctx.resume(); } catch (e) {}
    }
    if (ctx.state !== 'running') {
      try { ctx.resume(); } catch (e) {}
    }
    const running = ctx.state === 'running';
    this.unlocked = running;
    if (running) {
      if (wasHidden && this.musicEnabled && !this._ducked) {
        this._nextNote = ctx.currentTime + 0.2;
        this.startMusic(this._theme);
      }
    } else if (this._resumeHint) {
      this._resumeHint(true);
    }
    return running;
  }

  /** 若系统强制中断（来电等），标记为需要用户轻触恢复 */
  onResumeHint(fn) { this._resumeHint = fn; }

  /** 监听 iOS 的 audioSession 与 context 中断（来电、其他 App 抢音频） */
  watchInterruptions() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const onState = () => {
      if (ctx.state === 'interrupted' && this._resumeHint) this._resumeHint(true);
    };
    try { ctx.addEventListener('statechange', onState); } catch (e) {}
    try {
      if (navigator.audioSession && navigator.audioSession.addEventListener) {
        navigator.audioSession.addEventListener('statechange', () => {
          if (navigator.audioSession.state === 'interrupted' && this._resumeHint) this._resumeHint(true);
        });
      }
    } catch (e) {}
  }

  get state() { return this.ctx ? this.ctx.state : 'none'; }
}
