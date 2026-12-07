/* ============================================================
   果刃 Fruitblade · 游戏引擎
   Canvas 2D：抛射水果、刀锋轨迹、切半、粒子、果汁飞溅、慢动作
   ============================================================ */

import { FRUITS } from './data.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[(Math.random() * arr.length) | 0];

const MAX_PARTICLES = 380;
const MAX_HALVES = 18;
const COMBO_WINDOW = 1.65;      // 连击窗口（秒，真实时间）
const TRAIL_MS = 170;

function multFor(combo) {
  if (combo >= 30) return 3.6;
  if (combo >= 22) return 3.0;
  if (combo >= 16) return 2.6;
  if (combo >= 11) return 2.2;
  if (combo >= 7) return 1.8;
  if (combo >= 4) return 1.5;
  if (combo >= 2) return 1.2;
  return 1;
}

function tierName(m) {
  if (m >= 3.6) return '疾风';
  if (m >= 3.0) return '烈焰';
  if (m >= 2.6) return '锋利';
  if (m >= 2.2) return '炽热';
  if (m >= 1.8) return '流畅';
  if (m >= 1.5) return '顺手';
  if (m >= 1.2) return '起势';
  return '初刀';
}

/* ---------------- 调色辅助 ---------------- */
function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}
function rgba(hex, a) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

/* ---------------- 画水果 ---------------- */
function bodyGradient(ctx, def, r) {
  const g = ctx.createRadialGradient(-r * 0.36, -r * 0.42, r * 0.08, 0, 0, r * 1.06);
  g.addColorStop(0, def.skinHi);
  g.addColorStop(0.52, def.skin);
  g.addColorStop(1, def.skinLo);
  return g;
}

function gloss(ctx, r, a = 0.4) {
  ctx.beginPath();
  ctx.ellipse(-r * 0.34, -r * 0.42, r * 0.3, r * 0.17, -0.65, 0, TAU);
  ctx.fillStyle = `rgba(255,255,255,${a})`;
  ctx.fill();
}

function stemLeaf(ctx, def, r, time = 0) {
  if (!def.leaf) return;
  ctx.save();
  ctx.translate(r * 0.06, -r * 0.94);
  // 叶柄
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(r * 0.12, -r * 0.22, r * 0.24, -r * 0.34);
  ctx.lineWidth = Math.max(1.6, r * 0.09);
  ctx.strokeStyle = '#5f4326';
  ctx.lineCap = 'round';
  ctx.stroke();
  // 叶片
  ctx.beginPath();
  ctx.moveTo(r * 0.2, -r * 0.3);
  ctx.quadraticCurveTo(r * 0.62, -r * 0.62, r * 0.82, -r * 0.2);
  ctx.quadraticCurveTo(r * 0.52, -r * 0.12, r * 0.2, -r * 0.3);
  const g = ctx.createLinearGradient(r * 0.2, -r * 0.5, r * 0.8, -r * 0.15);
  g.addColorStop(0, '#7ccf5a');
  g.addColorStop(1, '#2f7d3b');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
}

function drawSeed(ctx, x, y, r, color, angle = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.11, r * 0.055, 0, 0, TAU);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function drawFruit(ctx, def, r, time, golden = false) {
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fillStyle = bodyGradient(ctx, def, r);
  ctx.fill();

  const kind = def.kind;
  if (kind === 'melon') {
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.clip();
    ctx.strokeStyle = def.skinLo;
    ctx.lineWidth = r * 0.16;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      const x = i * r * 0.42;
      ctx.moveTo(x * 0.7, -r);
      ctx.quadraticCurveTo(x * 1.35, 0, x * 0.7, r);
      ctx.stroke();
    }
    ctx.restore();
  } else if (kind === 'citrus') {
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.clip();
    ctx.fillStyle = rgba(def.skinLo, 0.35);
    for (let i = 0; i < 26; i++) {
      const a = i * 2.399;
      const rr = Math.sqrt((i + 0.5) / 26) * r * 0.92;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr, r * 0.035, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  } else if (kind === 'kiwi') {
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.clip();
    ctx.fillStyle = rgba(def.skinHi, 0.5);
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * TAU;
      const rr = Math.sqrt(Math.random()) * r;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr, r * 0.035, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  } else if (kind === 'dragon') {
    // 外圈绿色鳞尖
    const n = 11;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + 0.2;
      const len = r * (i % 2 ? 0.34 : 0.24);
      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(r * 0.86, -r * 0.16);
      ctx.lineTo(r + len, 0);
      ctx.lineTo(r * 0.86, r * 0.16);
      ctx.closePath();
      const g = ctx.createLinearGradient(r, 0, r + len, 0);
      g.addColorStop(0, '#7bd45c');
      g.addColorStop(1, '#3c9c48');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.restore();
    }
  } else if (kind === 'pineapple') {
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.clip();
    ctx.strokeStyle = rgba(def.skinLo, 0.55);
    ctx.lineWidth = r * 0.05;
    for (let i = -4; i <= 4; i++) {
      ctx.beginPath();
      ctx.moveTo(-r, i * r * 0.3 - r);
      ctx.lineTo(r, i * r * 0.3 + r);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(r, i * r * 0.3 - r);
      ctx.lineTo(-r, i * r * 0.3 + r);
      ctx.stroke();
    }
    ctx.restore();
    // 冠叶
    ctx.save();
    ctx.translate(0, -r * 0.92);
    for (let i = -3; i <= 3; i++) {
      ctx.save();
      ctx.rotate(i * 0.26);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(r * 0.1, -r * 0.55, 0, -r * (0.75 + Math.abs(i) * -0.06));
      ctx.quadraticCurveTo(-r * 0.1, -r * 0.42, 0, 0);
      const g = ctx.createLinearGradient(0, 0, 0, -r * 0.8);
      g.addColorStop(0, '#3f8a3a');
      g.addColorStop(1, '#94dc63');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  } else if (kind === 'peach') {
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.clip();
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(-r * 0.28, 0, -r * 0.02, r);
    ctx.strokeStyle = rgba(def.skinLo, 0.5);
    ctx.lineWidth = r * 0.1;
    ctx.stroke();
    ctx.restore();
  } else if (kind === 'apple') {
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.clip();
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.35, r * 0.92, r * 0.5, 0, 0, TAU);
    ctx.fillStyle = rgba(def.skinHi, 0.28);
    ctx.fill();
    ctx.restore();
  }

  gloss(ctx, r, 0.36);

  if (golden) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.16, 0, TAU);
    ctx.strokeStyle = `rgba(255,240,168,${0.5 + 0.3 * Math.sin(time * 6)})`;
    ctx.lineWidth = r * 0.1;
    ctx.stroke();
    ctx.restore();
    for (let i = 0; i < 3; i++) {
      const a = time * 2.2 + i * 2.1;
      const rr = r * 1.35;
      ctx.save();
      ctx.translate(Math.cos(a) * rr, Math.sin(a) * rr);
      ctx.rotate(a);
      ctx.fillStyle = 'rgba(255,250,215,.95)';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.2);
      ctx.quadraticCurveTo(r * 0.05, -r * 0.05, r * 0.2, 0);
      ctx.quadraticCurveTo(r * 0.05, r * 0.05, 0, r * 0.2);
      ctx.quadraticCurveTo(-r * 0.05, r * 0.05, -r * 0.2, 0);
      ctx.quadraticCurveTo(-r * 0.05, -r * 0.05, 0, -r * 0.2);
      ctx.fill();
      ctx.restore();
    }
  } else {
    stemLeaf(ctx, def, r);
  }
}

function drawBombSpark(ctx, r, time) {
  // 红色警示环的呼吸闪烁也放在这里，让 body sprite 完全静态
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.62, 0, TAU);
  ctx.strokeStyle = `rgba(255,90,96,${0.35 + 0.5 * (0.5 + 0.5 * Math.sin(time * 8))})`;
  ctx.lineWidth = Math.max(1.4, r * 0.07);
  ctx.setLineDash([r * 0.28, r * 0.22]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  const sp = 0.6 + Math.sin(time * 22) * 0.35 + Math.random() * 0.15;
  const sx = r * 0.22, sy = -r * 1.55;
  const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 0.55 * sp);
  g.addColorStop(0, 'rgba(255,255,220,1)');
  g.addColorStop(0.35, 'rgba(255,190,60,.9)');
  g.addColorStop(1, 'rgba(255,80,20,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(sx, sy, r * 0.6 * sp, 0, TAU);
  ctx.fill();
}

function drawBomb(ctx, r, time) {
  drawBombBody(ctx, r);
  drawBombSpark(ctx, r, time);
  gloss(ctx, r * 0.9, 0.16);
}

function drawBombBody(ctx, r) {
  // 引信
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(r * 0.22, -r * 0.88);
  ctx.quadraticCurveTo(r * 0.5, -r * 1.3, r * 0.22, -r * 1.55);
  ctx.strokeStyle = '#8b6b4a';
  ctx.lineWidth = Math.max(2, r * 0.1);
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();

  // 球体
  const bg = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.05, 0, 0, r * 1.05);
  bg.addColorStop(0, '#5d5a70');
  bg.addColorStop(0.45, '#2a2734');
  bg.addColorStop(1, '#100e17');
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fillStyle = bg;
  ctx.fill();

  // 红色警示环
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.62, 0, TAU);
  // 静态警示环（呼吸闪烁放到 drawBombSpark 里，body 需要可缓存）
  ctx.strokeStyle = 'rgba(255,70,80,.85)';
  ctx.lineWidth = Math.max(1.6, r * 0.08);
  ctx.setLineDash([r * 0.28, r * 0.22]);
  ctx.stroke();
  ctx.setLineDash([]);

  // 骷髅轮廓（简笔）
  ctx.save();
  ctx.fillStyle = 'rgba(255,240,225,.92)';
  ctx.beginPath();
  ctx.arc(0, r * 0.02, r * 0.3, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(-r * 0.14, r * 0.24, r * 0.28, r * 0.2, r * 0.06) : ctx.rect(-r * 0.14, r * 0.24, r * 0.28, r * 0.2);
  ctx.fill();
  ctx.fillStyle = '#191521';
  ctx.beginPath();
  ctx.arc(-r * 0.11, -r * 0.02, r * 0.075, 0, TAU);
  ctx.arc(r * 0.11, -r * 0.02, r * 0.075, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** 切面：半个水果（切缝沿本地 x 轴） */
function drawHalf(ctx, def, r, side, golden, seedShift = 0) {
  const upper = side > 0;
  const start = upper ? Math.PI : 0;
  const end = upper ? TAU : Math.PI;

  // 果皮
  ctx.beginPath();
  ctx.arc(0, 0, r, start, end);
  ctx.closePath();
  ctx.fillStyle = bodyGradient(ctx, def, r);
  ctx.fill();

  // 切面（限制在半圆内）
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, start, end);
  ctx.closePath();
  ctx.clip();

  const fg = ctx.createRadialGradient(0, 0, r * 0.06, 0, 0, r * 1.02);
  fg.addColorStop(0, def.flesh);
  fg.addColorStop(0.72, def.flesh);
  fg.addColorStop(1, def.fleshLo);
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.985, r * 0.34, 0, 0, TAU);
  ctx.fillStyle = fg;
  ctx.fill();

  // 果肉纹理
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.985, r * 0.34, 0, 0, TAU);
  ctx.clip();
  const kind = def.kind;
  if (kind === 'citrus' || kind === 'melon' || kind === 'kiwi' || kind === 'golden') {
    const n = kind === 'melon' ? 9 : 10;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.95, r * 0.3, 0, 0, TAU);
      const g2 = ctx.createLinearGradient(0, 0, Math.cos(a) * r, Math.sin(a) * r * 0.35);
      g2.addColorStop(0, rgba(def.fleshLo, 0.18));
      g2.addColorStop(1, rgba(def.fleshLo, 0.55));
      ctx.strokeStyle = g2;
      ctx.lineWidth = Math.max(1, r * 0.045);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.32);
      ctx.stroke();
    }
  }
  if (kind === 'melon' || kind === 'dragon' || kind === 'kiwi') {
    const n = kind === 'dragon' ? 20 : 12;
    // 用确定性伪随机，保证同一张 sprite 每次绘制一致
    let seed = (seedShift || 1) >>> 0;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU;
      const rr = Math.sqrt(rnd()) * 0.8;
      drawSeed(ctx, Math.cos(a) * r * rr, Math.sin(a) * r * 0.28 * rr, r, def.seed, a);
    }
  }
  ctx.restore();

  // 果皮内圈
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.985, r * 0.34, 0, 0, TAU);
  ctx.strokeStyle = rgba(def.rind, 0.9);
  ctx.lineWidth = Math.max(1.4, r * 0.07);
  ctx.stroke();
  ctx.restore();

  // 外沿描边
  ctx.beginPath();
  ctx.arc(0, 0, r, start, end);
  ctx.strokeStyle = rgba(def.skinLo, 0.8);
  ctx.lineWidth = Math.max(1, r * 0.05);
  ctx.stroke();

  if (golden) {
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.1, start, end);
    ctx.strokeStyle = 'rgba(255,236,150,.8)';
    ctx.lineWidth = r * 0.08;
    ctx.stroke();
  }
}

/** 整颗水果的离屏绘制（含金色 / 炸弹） */
function paintWhole(g2, kind, def, r, time) {
  if (kind === 'bomb') {
    drawBomb(g2, r, time);
  } else {
    drawFruit(g2, def, r, time, kind === 'golden');
  }
}

/** 半个水果的离屏绘制：left/right 由 side 决定，切缝固定在本地 x 轴 */
function paintHalf(g2, def, r, side, golden, seedShift) {
  drawHalf(g2, def, r, side, golden, seedShift);
}

/* ---------------- 引擎 ---------------- */
export class Game {
  constructor(canvas, sfx) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true });
    this.sfx = sfx;
    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this.state = 'idle';           // idle | countdown | playing | paused | over
    this.config = null;
    this.fruits = [];
    this.halves = [];
    this.particles = [];
    this.popups = [];
    this.splats = [];
    this.trails = new Map();
    this.stars = [];
    this.shake = 0;
    this.flash = 0;
    this.slowmo = 0;
    this.timeScale = 1;
    this.time = 0;                 // 真实时间（秒）
    this.gameTime = 0;             // 游戏内时间（含慢动作缩放）
    this.lastTs = 0;
    this.raf = 0;
    this.countdown = 0;
    this.nextId = 1;
    this.spawnTimer = 0;
    this.comboTimer = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.score = 0;
    this.sliced = 0;
    this.missed = 0;
    this.bombs = 0;
    this.lives = 3;
    this.elapsed = 0;
    this.remaining = 0;
    this.slowmoCount = 0;
    this.golden = 0;
    this.lastStatsAt = 0;
    this.hooks = {};
    this._ro = null;
    this._mistCache = new Map();
    this._spriteCache = new Map();
    this._spriteK = 1;
    this._quality = 1;              // 1 = 全分辨率；低性能设备会自动下调
    this._fpsAccum = 0;
    this._fpsFrames = 0;
    this._fpsWindow = 0;
    this._slowWindows = 0;
    this.reduceMotion = false;
    this._bound = false;
    this._resizeQueued = false;
    this._rafLoop = this._loop.bind(this);
    this._onResize = () => this.resize();
    this._onPointerDown = this._pointerDown.bind(this);
    this._onPointerMove = this._pointerMove.bind(this);
    this._onPointerUp = this._pointerUp.bind(this);
  }

  /* ---------------- 生命周期 ---------------- */
  mount() {
    this.resize();
    window.addEventListener('resize', this._onResize, { passive: true });
    window.addEventListener('orientationchange', this._onResize, { passive: true });
    if (window.ResizeObserver) {
      this._ro = new ResizeObserver(() => this.resize());
      this._ro.observe(this.canvas.parentElement || this.canvas);
    }
    const el = this.canvas;
    el.addEventListener('pointerdown', this._onPointerDown, { passive: false });
    el.addEventListener('pointermove', this._onPointerMove, { passive: false });
    el.addEventListener('pointerup', this._onPointerUp, { passive: true });
    el.addEventListener('pointercancel', this._onPointerUp, { passive: true });
    el.addEventListener('pointerleave', this._onPointerUp, { passive: true });
    el.addEventListener('contextmenu', e => e.preventDefault());
    this._bound = true;
    if (!this.raf) this.raf = requestAnimationFrame(this._rafLoop);
  }

  unmount() {
    this.state = 'idle';
    this._bound = false;
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('orientationchange', this._onResize);
    if (this._ro) { this._ro.disconnect(); this._ro = null; }
    const el = this.canvas;
    el.removeEventListener('pointerdown', this._onPointerDown);
    el.removeEventListener('pointermove', this._onPointerMove);
    el.removeEventListener('pointerup', this._onPointerUp);
    el.removeEventListener('pointercancel', this._onPointerUp);
    el.removeEventListener('pointerleave', this._onPointerUp);
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.canvas.style.cursor = '';
  }

  resize() {
    const rect = (this.canvas.parentElement || this.canvas).getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width || window.innerWidth));
    const h = Math.max(1, Math.round(rect.height || window.innerHeight));
    this.width = w;
    this.height = h;
    // 设备像素预算：iPad 上 CSS 1024×1366 × DPR 2 = 5.6M 像素，
    // Canvas 2D 的填充率会直接拖垮帧率。限制在约 3M 设备像素，
    // 再用 quality 系数做动态降级，视觉上几乎无损但帧率稳定得多。
    const budgetDpr = Math.sqrt(2_600_000 / Math.max(1, w * h));
    const deviceDpr = clamp(window.devicePixelRatio || 1, 1, 2);
    this.dpr = clamp(Math.min(deviceDpr, budgetDpr) * this._quality, 0.9, 2);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this._spriteK = clamp(this.dpr, 1, 2);
    this._spriteCache.clear();
    this._lastDrawDpr = this.dpr;
    if (this.state === 'idle') this.drawIdleScene();
  }

  /**
   * 帧率监测：只降不升，避免在临界点来回抖动。
   * 连续两个 ~0.75s 窗口平均低于 ~42fps，才降一档渲染分辨率（共 3 档）。
   * 单帧卡顿（切页面、GC）通过 rawDt > 0.2 过滤掉，不会误触发。
   */
  _trackFrame(rawDt) {
    if (this._quality <= 0.76 || this._qualityLocked) return;
    if (rawDt <= 0 || rawDt > 0.2) return;
    this._fpsAccum += rawDt;
    this._fpsFrames++;
    if (this._fpsFrames < 45) return;
    const avg = this._fpsAccum / this._fpsFrames;
    this._fpsAccum = 0;
    this._fpsFrames = 0;
    if (avg > 0.0235) {
      this._slowWindows++;
      if (this._slowWindows >= 2) {
        this._slowWindows = 0;
        this._quality = Math.max(0.76, this._quality - 0.12);
        this.resize();
        if (this.hooks.onQuality) this.hooks.onQuality(this._quality);
      }
    } else {
      this._slowWindows = 0;
    }
  }

  /**
   * 缓存离屏 sprite，避免每帧重画几十条路径与渐变。
   * 以「种类 + 设备像素比」为键、固定基准半径渲染，绘制时按实际半径缩放：
   * 缓存条目恒定（≤ 20 个），不会因为每颗水果半径略有随机而反复重画。
   */
  _sprite(key, draw, canonical = 60) {
    const id = key + '|' + this._spriteK.toFixed(2);
    let c = this._spriteCache.get(id);
    if (c) return c;
    const k = this._spriteK;
    const R = Math.round(canonical * k);
    const pad = Math.ceil(R * 1.62);          // 叶子、果蒂、金色光环会超出果身
    const size = (R + pad) * 2;
    c = document.createElement('canvas');
    c.width = c.height = size;
    const g2 = c.getContext('2d');
    g2.translate(size / 2, size / 2);
    g2.scale(k, k);
    draw(g2, canonical);
    const entry = { canvas: c, half: size / 2 / k, canonical };
    if (this._spriteCache.size > 48) this._spriteCache.clear();
    this._spriteCache.set(id, entry);
    return entry;
  }

  /** 开始一局。config 见 data.js 关卡或 ENDLESS */
  start(config, hooks = {}) {
    this.config = { ...config };
    this.reduceMotion = !!(config.reduceMotion || document.documentElement.classList.contains('reduce-motion'));
    this.hooks = hooks;
    const skip = config.skipCountdown === true || hooks.countdown === 0;
    this.state = skip ? 'playing' : 'countdown';
    this.countdown = skip ? 0 : 3;
    this.fruits.length = 0;
    this.halves.length = 0;
    this.particles.length = 0;
    this.popups.length = 0;
    this.splats.length = 0;
    this.trails.clear();
    this.score = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.sliced = 0;
    this.missed = 0;
    this.bombs = 0;
    this.golden = 0;
    this.lives = config.lives || 3;
    this.startLives = this.lives;
    this.elapsed = 0;
    this.remaining = config.time || 0;
    this.gameTime = 0;
    this.time = 0;
    this.timeScale = 1;
    this.slowmo = 0;
    this.slowmoCount = 0;
    this.spawnTimer = 0.35;
    this.shake = 0;
    this.flash = 0;
    this.stars = this._makeStars();
    this.lastTs = 0;
    this.lastStatsAt = 0;
    this._lastCount = -1;
    this._fpsAccum = 0;
    this._fpsFrames = 0;
    this._slowWindows = 0;
    this.canvas.style.cursor = 'crosshair';
    this.prewarmFruits((config.fruits || []).concat('golden'));
    this._sprite('bombbody', (g2, rr) => drawBombBody(g2, rr));
    (config.fruits || []).forEach(mk => {
      const def = FRUITS[mk];
      if (def) [1, -1].forEach(side => this._sprite('half:' + def.name + side, (g2, rr) => drawHalf(g2, def, rr, side, false, 1)));
    });
    if (this.countdown <= 0) {
      this.state = 'playing';
      this.hooks.onCountdown && this.hooks.onCountdown(null, 0);
    } else {
      this._lastCount = 0;
      this.hooks.onCountdown && this.hooks.onCountdown(3, 0);
    }
    this._emitStats(true);
    if (!this.raf) this.raf = requestAnimationFrame(this._rafLoop);
    if (this.state === 'playing') this.hooks.onStart && this.hooks.onStart();
  }

  pause() {
    if (this.state !== 'playing' && this.state !== 'countdown') return;
    this._prevState = this.state;
    this.state = 'paused';
    this.trails.clear();
    this.hooks.onPause && this.hooks.onPause();
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = this._prevState || 'playing';
    this.lastTs = 0;
    this.hooks.onResume && this.hooks.onResume();
  }

  stop() {
    this.state = 'over';
    this.trails.clear();
    this.canvas.style.cursor = '';
    this.hooks.onEnd && this.hooks.onEnd(this.result());
  }

  destroy() {
    this.unmount();
    this.state = 'idle';
    this.fruits.length = 0;
    this.halves.length = 0;
    this.particles.length = 0;
    this.splats.length = 0;
    this.popups.length = 0;
    this.ctx.clearRect(0, 0, this.width, this.height);
  }

  result() {
    const score = Math.round(this.score);
    return {
      score,
      sliced: this.sliced,
      missed: this.missed,
      bombs: this.bombs,
      golden: this.golden,
      maxCombo: this.maxCombo,
      lives: this.lives,
      startLives: this.startLives,
      elapsed: this.elapsed,
      slowmo: this.slowmoCount,
      accuracy: this.sliced + this.missed > 0 ? this.sliced / (this.sliced + this.missed) : 0,
      won: this.resultWon === true,
    };
  }

  /* ---------------- 输入 ---------------- */
  _pointerDown(e) {
    if (this.state !== 'playing' && this.state !== 'countdown' && this.state !== 'paused') return;
    e.preventDefault();
    try { this.canvas.setPointerCapture && this.canvas.setPointerCapture(e.pointerId); } catch (err) {}
    const p = this._pos(e);
    const trail = {
      id: e.pointerId,
      pts: [{ x: p.x, y: p.y, t: this.time }],
      life: 1,
      seed: Math.random() * 10,
    };
    this.trails.set(e.pointerId, trail);
    if (this.state === 'playing') this._sliceBetween(trail.pts[0], trail.pts[0], trail);
    this.sfx.ui(true);
  }

  _pointerMove(e) {
    if (this.state !== 'playing') return;
    const trail = this.trails.get(e.pointerId);
    if (!trail) return;
    e.preventDefault();
    const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    if (events.length) {
      for (const ev of events) this._pushPoint(trail, this._pos(ev));
    } else {
      this._pushPoint(trail, this._pos(e));
    }
  }

  _pointerUp(e) {
    const trail = this.trails.get(e.pointerId);
    if (trail) {
      trail.pts.push({ x: trail.pts[trail.pts.length - 1].x, y: trail.pts[trail.pts.length - 1].y, t: this.time });
      trail.doneAt = this.time;
    }
    if (this.canvas.hasPointerCapture && this.canvas.hasPointerCapture(e.pointerId)) {
      try { this.canvas.releasePointerCapture(e.pointerId); } catch (err) {}
    }
  }

  _pos(e) {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  _pushPoint(trail, p) {
    const last = trail.pts[trail.pts.length - 1];
    const dx = p.x - last.x, dy = p.y - last.y;
    if (dx * dx + dy * dy < 6) return;
    trail.pts.push({ x: p.x, y: p.y, t: this.time });
    if (trail.pts.length > 24) trail.pts.shift();
    this._sliceBetween(last, p, trail);
  }

  _sliceBetween(a, b, trail) {
    if (this.state !== 'playing') return;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1) return;
    const hits = [];
    for (const f of this.fruits) {
      if (f.dead) continue;
      if (segCircle(a.x, a.y, b.x, b.y, f.x, f.y, f.r * 0.96)) hits.push(f);
    }
    if (!hits.length) return;
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const now = this.time;
    // 同一次划动内累计命中（而不是按单段线段）
    if (!trail.strokeHits || now - (trail.lastHit || 0) > 0.42) {
      trail.strokeHits = [];
      trail.multiAwarded = false;
    }
    trail.lastHit = now;
    for (const f of hits) {
      if (f.dead) continue;
      const wasFruit = f.type === 'fruit';
      this._hitFruit(f, angle, a, b, trail);
      if (wasFruit) trail.strokeHits.push(f);
    }
    const fruitHits = trail.strokeHits.length;
    if (fruitHits >= 2 && !trail.multiAwarded) {
      trail.multiAwarded = true;
      this._multiBonus(fruitHits, a, b);
    }
    if (fruitHits >= 3) this._enterSlowmo(1.15);
  }

  _hitFruit(f, angle, a, b, trail) {
    if (f.dead) return;
    f.dead = true;
    const cx = f.x, cy = f.y;
    if (f.type === 'bomb') {
      this._bomb(f);
      return;
    }
    const def = FRUITS[f.fruit];
    this.sliced++;
    this.combo++;
    this.comboTimer = COMBO_WINDOW;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    const mult = multFor(this.combo);
    let gain = Math.round(def.points * mult);
    if (f.golden) {
      gain += 100;
      this.golden++;
      this._enterSlowmo(1.45);
      this.sfx.golden();
      this._popup(cx, cy - f.r - 10, '+' + gain, '#ffd94a', 27);
      this._sparkBurst(cx, cy, f.r, '#ffe27a', 22);
      this.flash = Math.max(this.flash, 0.2);
    } else {
      this.sfx.slice(this.combo, clamp((cx / this.width) * 2 - 1, -1, 1), f.r > 32);
      this._popup(cx, cy - f.r * 0.8, '+' + gain, mult >= 2 ? '#ffd980' : (document.documentElement.getAttribute('data-theme') === 'light' ? '#3c2018' : '#ffffff'), mult >= 2.4 ? 23 : 19);
    }
    this.score += gain;
    if (this.combo > 0 && this.combo % 5 === 0) {
      this.sfx.comboUp(this.combo);
      const light = document.documentElement.getAttribute('data-theme') === 'light';
      this._popup(this.width / 2, this.height * 0.28, `${tierName(mult)} ×${this.combo}`, light ? '#8a3a10' : '#ffe9c2', 24);
    }
    if (this.hooks.onCombo) this.hooks.onCombo(this.combo, mult, tierName(mult));
    if (this.hooks.onHaptic) this.hooks.onHaptic(f.golden ? 'golden' : 'slice');

    this._split(f, angle);
    this._juiceBurst(cx, cy, def, f.r, angle);
    this._splat(cx, cy, def.juice, f.r);
    this._cutStreak(cx, cy, f.r, angle);
    this._emitStats();
  }

  _multiBonus(n, a, b) {
    const gain = Math.round(12 * (n - 1) * multFor(this.combo));
    this.score += gain;
    this.combo++;
    this.comboTimer = COMBO_WINDOW;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this._popup(this.width / 2, this.height * 0.32, `连切 ×${n}`, '#5fe8b0', 22);
    if (this.hooks.onCombo) this.hooks.onCombo(this.combo, multFor(this.combo), tierName(multFor(this.combo)));
  }

  _bomb(f) {
    this.bombs++;
    this.lives--;
    this.combo = 0;
    this.comboTimer = 0;
    this.shake = this.reduceMotion ? 0.35 : 1;
    this.flash = this.reduceMotion ? 0.22 : 0.55;
    this.sfx.bomb();
    if (this.hooks.onHaptic) this.hooks.onHaptic('bomb');
    if (this.hooks.onLives) this.hooks.onLives(this.lives, this.startLives, 'bomb');
    this._popup(f.x, f.y - f.r, this.lives > 0 ? '炸弹！' : '最后一击', '#ff8a7a', 24);
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * TAU, sp = rand(80, 460);
      this._particle({
        type: Math.random() < 0.55 ? 'spark' : 'smoke',
        x: f.x, y: f.y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80,
        life: rand(0.35, 0.95), max: 0.95,
        size: rand(3, 9), color: pick(['#ff7a2f', '#ffd166', '#ffe9c2', '#ff9a4a']),
        drag: 0.92, gravity: 520,
      });
    }
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * TAU, sp = rand(40, 210);
      this._particle({
        type: 'smoke', x: f.x, y: f.y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30,
        life: rand(0.5, 1.15), max: 1.15,
        size: rand(14, 30), color: '#ffcf9a',
        drag: 0.93, gravity: -60,
      });
    }
    this.particles.push({ type: 'ring', x: f.x, y: f.y, r: f.r, vx: 0, vy: 0, life: 0.55, max: 0.55, size: 640, color: '#ffb15a' });
    this._emitStats();
    if (this.lives <= 0) {
      this.resultWon = false;
      setTimeout(() => { if (this.state === 'playing') this.stop(); }, 480);
    }
  }

  _enterSlowmo(duration = 1.2) {
    if (this.state !== 'playing') return;
    const was = this.slowmo;
    this.slowmo = Math.max(this.slowmo, duration);
    if (was <= 0.05) {
      this.slowmoCount++;
      this.sfx.slowmoIn();
      this.flash = Math.max(this.flash, 0.12);
      this.hooks.onSlowmo && this.hooks.onSlowmo(true);
    }
  }

  _split(f, angle) {
    const def = FRUITS[f.fruit];
    const sideAngle = angle + Math.PI / 2;
    const push = rand(70, 150);
    const baseVel = Math.hypot(f.vx, f.vy);
    for (const side of [1, -1]) {
      if (this.halves.length > MAX_HALVES) this.halves.shift();
      this.halves.push({
        def, r: f.r, x: f.x, y: f.y,
        vx: f.vx * 0.55 + Math.cos(sideAngle) * push * side + Math.cos(angle) * 26,
        vy: f.vy * 0.55 + Math.sin(sideAngle) * push * side + Math.sin(angle) * 26 - 30,
        rot: f.rot + angle * 0.25,
        cut: angle - f.rot,
        vr: rand(-3.4, 3.4) + side * 0.8,
        side,
        seedShift: (this.nextId * 2654435761 + side * 97) >>> 0,
        life: 1.45,
        max: 1.45,
        golden: f.golden,
        spin: rand(0.5, 1),
      });
    }
  }

  _juiceBurst(x, y, def, r, angle) {
    const n = Math.round(clamp(r * 0.8, 14, 30) * (this.reduceMotion ? 0.55 : 1));
    for (let i = 0; i < n; i++) {
      const a = angle + (Math.random() < 0.5 ? Math.PI : 0) + rand(-0.7, 0.7);
      const sp = rand(60, 420) * (r / 32);
      this._particle({
        type: 'juice',
        x: x + rand(-r * 0.3, r * 0.3),
        y: y + rand(-r * 0.3, r * 0.3),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - rand(20, 140),
        life: rand(0.35, 0.95), max: 1,
        size: rand(r * 0.08, r * 0.24), color: def.juice,
        drag: 0.985, gravity: 1500,
      });
    }
    for (let i = 0; i < (this.reduceMotion ? 3 : 7); i++) {
      const a = rand(0, TAU), sp = rand(40, 190);
      this._particle({
        type: 'mist', x, y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: rand(0.25, 0.6), max: 0.6,
        size: rand(r * 0.35, r * 0.9), color: def.flesh,
        drag: 0.9, gravity: -40,
      });
    }
  }

  _sparkBurst(x, y, r, color, n) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), sp = rand(120, 400);
      this._particle({
        type: 'spark', x, y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: rand(0.4, 0.9), max: 0.9,
        size: rand(1.5, 3.6), color, drag: 0.94, gravity: 260,
      });
    }
  }

  _cutStreak(x, y, r, angle) {
    for (const side of [-1, 1]) {
      this._particle({
        type: 'streak', x, y,
        vx: Math.cos(angle + Math.PI / 2) * 460 * side,
        vy: Math.sin(angle + Math.PI / 2) * 460 * side,
        life: 0.22, max: 0.22, size: r * 1.5, color: '#ffffff', angle,
        drag: 1, gravity: 0,
      });
    }
  }

  /** 果汁印：一组随机圆斑，缓慢淡出 */
  _splat(x, y, color, r) {
    if (this.splats.length > 26) this.splats.shift();
    const blobs = [];
    const n = 5 + ((Math.random() * 4) | 0);
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), d = rand(0, r * 1.5);
      blobs.push({ x: Math.cos(a) * d, y: Math.sin(a) * d * 0.85, r: rand(r * 0.14, r * 0.42), a: rand(0.1, 0.3) });
    }
    for (let i = 0; i < 4; i++) {
      const a = rand(0, TAU), d = rand(r * 1.6, r * 2.8);
      blobs.push({ x: Math.cos(a) * d, y: Math.sin(a) * d * 0.8, r: rand(r * 0.05, r * 0.13), a: rand(0.1, 0.24) });
    }
    this.splats.push({ x, y, color, blobs, life: 5.2, max: 5.2 });
  }

  _particle(p) {
    const cap = this.reduceMotion ? Math.round(MAX_PARTICLES * 0.45) : MAX_PARTICLES;
    if (this.particles.length >= cap) {
      // 优先淘汰旧的雾/烟
      const idx = this.particles.findIndex(q => q.type === 'mist' || q.type === 'smoke');
      this.particles.splice(idx >= 0 ? idx : 0, 1);
    }
    this.particles.push(p);
  }

  _popup(x, y, text, color, size, icon = '') {
    this.popups.push({ x, y, text, color, size, icon, life: 0.95, max: 0.95, vy: -46, vx: rand(-10, 10) });
    if (this.popups.length > 16) this.popups.shift();
  }

  _emitStats(force = false) {
    if (!this.hooks.onStats) return;
    const now = this.time;
    if (!force && now - this.lastStatsAt < 0.07) return;
    this.lastStatsAt = now;
    this.hooks.onStats({
      score: Math.round(this.score),
      combo: this.combo,
      maxCombo: this.maxCombo,
      mult: multFor(this.combo),
      tier: tierName(multFor(this.combo)),
      comboRatio: this.comboTimer / COMBO_WINDOW,
      lives: this.lives,
      startLives: this.startLives,
      remaining: Math.max(0, this.remaining),
      elapsed: this.elapsed,
      slowmo: this.slowmo > 0,
      sliced: this.sliced,
      missed: this.missed,
      golden: this.golden,
      bombs: this.bombs,
    });
  }

  _makeStars() {
    const n = this.width < 560 ? 26 : 44;
    const arr = [];
    for (let i = 0; i < n; i++) {
      arr.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        r: rand(0.6, 2.2),
        a: rand(0.08, 0.3),
        tw: rand(0.4, 1.6),
        ph: rand(0, TAU),
      });
    }
    return arr;
  }

  /* ---------------- 生成 ---------------- */
  _difficultyRamp() {
    if (this.config.mode === 'endless') {
      return Math.min(1, this.elapsed / 110);
    }
    const total = this.config.time || 60;
    return clamp((this.elapsed / total - 0.35) * 0.6, 0, 0.22);
  }

  _spawnGroup() {
    const cfg = this.config;
    const [gmin, gmax] = cfg.group || [1, 2];
    const n = gmin + ((Math.random() * (gmax - gmin + 1)) | 0);
    const ramp = this._difficultyRamp();
    const speed = (cfg.speed || 1) * (1 + ramp * 0.12);
    const bombRate = clamp((cfg.bombRate || 0) + ramp * 0.06, 0, 0.5);
    const goldenRate = clamp((cfg.goldenRate || 0) - ramp * 0.02, 0.03, 0.24);
    // 同一组落点分散，避免完全重叠
    const slots = [];
    for (let i = 0; i < n; i++) slots.push(i);

    for (let i = 0; i < n; i++) {
      let type = 'fruit';
      let fruitKey = pick(cfg.fruits || ['apple']);
      let golden = false;
      const r = Math.random();
      if (r < bombRate) {
        type = 'bomb';
      } else if (r < bombRate + goldenRate && this.golden < 3 + Math.floor(this.elapsed / 25)) {
        golden = true;
        fruitKey = 'golden';
      }
      const def = FRUITS[fruitKey];
      const baseR = clamp(Math.min(this.width, this.height) * 0.072, 26, 50);
      const rad = baseR * (def.r || 1) * rand(0.94, 1.06);
      const lane = (i + 0.5) / n;
      const spread = 0.68;
      const x = this.width * (0.5 + (lane - 0.5) * spread + rand(-0.1, 0.1));
      const clampedX = clamp(x, this.width * 0.13, this.width * 0.87);
      const g = this.height * 2.05;
      const apexRatio = rand(0.42, 0.74) * (0.92 + speed * 0.1);
      const apex = this.height * clamp(apexRatio, 0.34, 0.82);
      const vy = -Math.sqrt(2 * g * apex);
      const tApex = -vy / g;
      const targetX = this.width * rand(0.26, 0.74);
      const vx = (targetX - clampedX) / Math.max(0.3, tApex) * rand(0.55, 1.05);
      const y = this.height + rad * 1.4 + rand(0, 40);
      this.fruits.push({
        id: this.nextId++,
        type,
        bomb: type === 'bomb',
        fruit: golden ? 'golden' : fruitKey,
        golden,
        x: clampedX,
        y,
        vx,
        vy: vy * clamp(speed, 0.85, 1.6),
        rot: rand(0, TAU),
        vr: rand(-1.5, 1.5),
        r: rad,
        dead: false,
        born: this.time,
        apex: y + vy * tApex,
      });
    }
  }

  /* ---------------- 主循环 ---------------- */
  _loop(ts) {
    this.raf = requestAnimationFrame(this._rafLoop);
    if (!this.lastTs) this.lastTs = ts;
    let rawDt = (ts - this.lastTs) / 1000;
    this.lastTs = ts;
    if (!rawDt || rawDt < 0) rawDt = 0;
    // 计时用「墙钟」，物理用限幅后的 dt：低帧率设备上倒计时不会变慢
    rawDt = Math.min(rawDt, 0.25);
    const dt = Math.min(rawDt, 0.06);
    if (!this._bound && this.state === 'idle') return;

    if (this.state === 'paused') {
      // 暂停时降频重绘，省电
      if (!this._pauseDrawnAt || ts - this._pauseDrawnAt > 240) {
        this._pauseDrawnAt = ts;
        this.draw();
      }
      return;
    }
    this._pauseDrawnAt = 0;
    this._trackFrame(rawDt);

    this.time += dt;

    if (this.state === 'countdown') {
      // 倒计时用「整秒边界」驱动：3 → 2 → 1 → GO 每一下都落在 1.0s 上，
      // 不再依赖帧率导致的 Math.ceil 漂移，也不会出现某一下闪过就没了。
      this.countdown -= rawDt;
      const elapsedCd = 3 - this.countdown;
      const step = Math.max(0, Math.min(3, Math.floor(elapsedCd)));

      if (this.countdown <= 0) {
        this.state = 'playing';
        if (this._lastCount !== 3) {
          this._lastCount = 3;
          this.hooks.onCountdown && this.hooks.onCountdown(0, 0);
        }
        this.hooks.onStart && this.hooks.onStart();
        this.lastTs = ts;
      } else if (step !== this._lastCount) {
        this._lastCount = step;
        const n = 3 - step;
        if (n > 0) this.hooks.onCountdown && this.hooks.onCountdown(n, elapsedCd - step);
      }
      this._updateEffects(dt);
      this.draw();
      this._emitStats();
      return;
    }

    if (this.state !== 'playing') {
      this._updateEffects(dt);
      this.draw();
      if (this.state === 'over') {
        this._overFor = (this._overFor || 0) + dt;
        if (this._overFor > 1.1 && this.raf) {
          cancelAnimationFrame(this.raf);
          this.raf = 0;
          this._overFor = 0;
        }
      }
      return;
    }

    // 慢动作时间缩放
    const target = this.slowmo > 0 ? 0.32 : 1;
    this.timeScale += (target - this.timeScale) * Math.min(1, dt * 9);
    if (this.slowmo > 0) {
      this.slowmo -= rawDt;
      if (this.slowmo <= 0) {
        this.slowmo = 0;
        this.sfx.slowmoOut();
        this.hooks.onSlowmo && this.hooks.onSlowmo(false);
      }
    }
    const sdt = dt * this.timeScale;
    const wallSdt = rawDt * this.timeScale;
    this.gameTime += wallSdt;
    this.elapsed += wallSdt;
    if (this.config.time) this.remaining = Math.max(0, this.config.time - this.elapsed);

    // 连击窗口（真实时间）
    if (this.combo > 0) {
      this.comboTimer -= rawDt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.comboTimer = 0;
        if (this.hooks.onCombo) this.hooks.onCombo(0, 1, tierName(1));
      }
    }

    // 生成
    this.spawnTimer -= wallSdt;
    if (this.spawnTimer <= 0) {
      this._spawnGroup();
      const ramp = this._difficultyRamp();
      const base = Math.max(0.62, (this.config.interval || 1.3) * (1 - ramp * 0.25));
      this.spawnTimer = base * rand(0.86, 1.16);
    }

    // 水果物理
    const g = this.height * 2.05;
    for (const f of this.fruits) {
      if (f.dead || f.gone) continue;
      f.vy += g * sdt;
      f.x += f.vx * sdt;
      f.y += f.vy * sdt;
      f.rot += f.vr * sdt;
      // 侧壁轻弹
      if (f.x < f.r * 0.6 && f.vx < 0) { f.x = f.r * 0.6; f.vx *= -0.6; }
      if (f.x > this.width - f.r * 0.6 && f.vx > 0) { f.x = this.width - f.r * 0.6; f.vx *= -0.6; }
      if (f.y - f.r > this.height + 20) {
        f.gone = true;
        if (f.type === 'fruit' && !f.golden) {
          this.missed++;
          this.combo = 0;
          this.comboTimer = 0;
          if (this.hooks.onMiss) this.hooks.onMiss(this.missed);
        }
      }
    }
    // 切半
    for (const h of this.halves) {
      h.vy += g * 0.9 * sdt;
      h.x += h.vx * sdt;
      h.y += h.vy * sdt;
      h.rot += h.vr * sdt;
      h.life -= sdt;
    }
    this.halves = this.halves.filter(h => h.life > 0 && h.y < this.height + h.r * 2);

    this.fruits = this.fruits.filter(f => !f.gone && !f.dead);
    this._updateEffects(wallSdt, rawDt);
    this._updateTrails(rawDt);
    this.draw();
    this._emitStats();

    if (this.config.time && this.remaining <= 0 && this.state === 'playing') {
      this.resultWon = this.score >= this.config.target;
      this.state = 'over';
      this.timeScale = 1;
      this.slowmo = 0;
      this.sfx.stopMusic();
      this.sfx.slowmoOut();
      if (this.hooks.onSlowmo) this.hooks.onSlowmo(false);
      this.hooks.onEnd && this.hooks.onEnd(this.result());
    }
  }

  _updateEffects(dt, realDt = dt) {
    for (const s of this.stars) {
      s.ph += dt * s.tw;
    }
    for (const p of this.particles) {
      p.life -= realDt;
      p.x += p.vx * realDt;
      p.y += p.vy * realDt;
      if (p.type === 'juice') {
        p.vy += (p.gravity || 1500) * realDt;
        p.vx *= p.drag || 0.99;
        p.vy *= 0.995;
      } else if (p.type === 'smoke' || p.type === 'mist') {
        p.vx *= p.drag || 0.94;
        p.vy *= p.drag || 0.94;
        p.vy += (p.gravity || 0) * realDt;
        p.size += 26 * realDt;
      } else if (p.type === 'spark') {
        p.vy += (p.gravity || 300) * realDt;
        p.vx *= p.drag || 0.96;
      } else if (p.type === 'streak') {
        p.size *= 0.9;
      } else if (p.type === 'ring') {
        p.r += p.size * realDt;
      }
    }
    this.particles = this.particles.filter(p => p.life > 0);

    for (const p of this.popups) {
      p.life -= realDt;
      p.y += p.vy * realDt;
      p.x += p.vx * realDt;
      p.vy *= 0.94;
    }
    this.popups = this.popups.filter(p => p.life > 0);

    for (const s of this.splats) s.life -= realDt;
    this.splats = this.splats.filter(s => s.life > 0);

    if (this.shake > 0) this.shake = Math.max(0, this.shake - realDt * 2.6);
    if (this.flash > 0) this.flash = Math.max(0, this.flash - realDt * 2.2);
  }

  _updateTrails(dt) {
    const now = this.time;
    for (const [id, trail] of this.trails) {
      if (trail.doneAt && now - trail.doneAt > TRAIL_MS / 1000) {
        this.trails.delete(id);
        continue;
      }
      trail.pts = trail.pts.filter(p => now - p.t <= TRAIL_MS / 1000);
      if (!trail.pts.length) this.trails.delete(id);
    }
  }

  /* ---------------- 渲染 ---------------- */
  draw() {
    const ctx = this.ctx;
    const W = this.width, H = this.height;
    ctx.save();
    ctx.clearRect(0, 0, W, H);

    // 星星氛围
    if (this.state !== 'idle') {
      for (const s of this.stars) {
        const a = s.a * (0.55 + 0.45 * Math.sin(s.ph));
        ctx.fillStyle = `rgba(255,255,255,${a})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, TAU);
        ctx.fill();
      }
    }

    // 震动
    let sx = 0, sy = 0;
    if (this.shake > 0 && !this.reduceMotion) {
      const m = this.shake * this.shake * 12;
      sx = rand(-m, m); sy = rand(-m, m);
    }
    ctx.translate(sx, sy);

    // 果汁印（最底层）
    for (const s of this.splats) {
      const a = clamp(s.life / s.max, 0, 1);
      const alpha = a * a * 0.62;
      for (const b of s.blobs) {
        ctx.beginPath();
        ctx.fillStyle = rgba(s.color, alpha * b.a * 2.1);
        ctx.arc(s.x + b.x, s.y + b.y, b.r * (0.8 + a * 0.25), 0, TAU);
        ctx.fill();
      }
    }

    // 粒子（中景）
    for (const p of this.particles) {
      const a = clamp(p.life / p.max, 0, 1);
      if (p.type === 'juice') {
        const sprite = this._mistSprite(p.color);
        const sz = Math.max(2, p.size * 2.6 * (0.7 + a * 0.3));
        ctx.globalAlpha = Math.min(1, a * 1.15);
        ctx.drawImage(sprite, p.x - sz / 2, p.y - sz / 2, sz, sz);
        ctx.globalAlpha = Math.min(1, a);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1, p.size * 0.5), 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
      } else if (p.type === 'mist' || p.type === 'smoke') {
        const sprite = this._mistSprite(p.color);
        const sz = Math.max(2, p.size * 2);
        ctx.globalAlpha = Math.min(1, a) * 0.55;
        ctx.drawImage(sprite, p.x - sz / 2, p.y - sz / 2, sz, sz);
        ctx.globalAlpha = 1;
      } else if (p.type === 'spark' || p.type === 'ember') {
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = a * 0.35;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 2.4, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
      } else if (p.type === 'ring') {
        ctx.globalAlpha = a * 0.7;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3 + a * 8;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else if (p.type === 'streak') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.globalAlpha = a;
        ctx.strokeStyle = 'rgba(255,255,255,.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-p.size, 0);
        ctx.lineTo(p.size, 0);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.restore();
      }
    }

    // 切半（离屏 sprite，避免每帧重画 20 个籽和 10 条瓣线）
    for (const h of this.halves) {
      const a = clamp(h.life / (h.max * 0.5), 0, 1);
      const sprite = this._sprite('half:' + h.def.name + h.side + (h.golden ? 'g' : ''), (g2, rr) => {
        paintHalf(g2, h.def, rr, h.side, h.golden, h.seedShift);
      });
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(h.x, h.y);
      ctx.rotate(h.rot + h.cut);
      const s2 = sprite.half * (h.r / sprite.canonical);
      ctx.drawImage(sprite.canvas, -s2, -s2, s2 * 2, s2 * 2);
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    // 水果本体（离屏 sprite；炸弹 / 金果保留每帧特效）
    const showGlow = this._quality > 0.85;
    for (const f of this.fruits) {
      if (f.dead) continue;
      const age = this.time - f.born;
      const sc = age < 0.2 ? 0.72 + Math.min(1, age / 0.2) * 0.28 : 1;
      ctx.save();
      ctx.translate(f.x, f.y);
      if (sc !== 1) ctx.scale(sc, sc);
      ctx.rotate(f.rot);

      if (f.type === 'bomb') {
        // 引信火花依赖时间，逐帧画；球形本体仍走缓存
        const body = this._sprite('bombbody', (g2, rr) => drawBombBody(g2, rr));
        const s2 = body.half * (f.r / body.canonical);
        ctx.drawImage(body.canvas, -s2, -s2, s2 * 2, s2 * 2);
        drawBombSpark(ctx, f.r, this.time);
        if (showGlow) {
          ctx.shadowColor = 'rgba(255,70,60,.35)';
          ctx.shadowBlur = 12;
        }
      } else if (f.golden) {
        // 金果带旋转星光，逐帧画（数量很少）
        drawFruit(ctx, FRUITS[f.fruit], f.r, this.time + f.id, true);
      } else {
        const sprite = this._sprite('fruit:' + f.fruit, (g2, rr) => {
          drawFruit(g2, FRUITS[f.fruit], rr, 0, false);
        });
        const s2 = sprite.half * (f.r / sprite.canonical);
        ctx.drawImage(sprite.canvas, -s2, -s2, s2 * 2, s2 * 2);
      }
      ctx.restore();
    }

    // 飘分
    const light = document.documentElement.getAttribute('data-theme') === 'light';
    const popStroke = light ? 'rgba(255,255,255,.8)' : 'rgba(24,16,28,.42)';
    for (const p of this.popups) {
      const a = clamp(p.life / p.max, 0, 1);
      const t = 1 - a;
      const scale = 1 + 0.12 * Math.sin(Math.min(1, t * 3) * Math.PI);
      ctx.save();
      ctx.globalAlpha = Math.min(1, a * 1.8);
      ctx.translate(p.x, p.y);
      ctx.scale(scale, scale);
      ctx.font = `800 ${p.size}px "SF Pro Display", system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = light ? 4.5 : 4;
      ctx.strokeStyle = popStroke;
      const text = p.icon ? `${p.icon} ${p.text}` : p.text;
      ctx.strokeText(text, 0, 0);
      ctx.fillStyle = p.color;
      ctx.fillText(text, 0, 0);
      ctx.restore();
    }

    // 刀刃轨迹（最上层，additive）
    for (const trail of this.trails.values()) {
      if (trail.pts.length < 2) continue;
      this._drawTrail(trail);
    }

    // 慢动作氛围
    if (this.timeScale < 0.92 && !this.reduceMotion) {
      const k = 1 - this.timeScale;
      const grad = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.18, W / 2, H / 2, Math.max(W, H) * 0.72);
      grad.addColorStop(0, 'rgba(20,10,40,0)');
      grad.addColorStop(1, `rgba(38,16,58,${0.42 * k})`);
      ctx.fillStyle = grad;
      ctx.fillRect(-40, -40, W + 80, H + 80);
      // 速度线
      ctx.save();
      ctx.globalAlpha = 0.16 * k;
      ctx.strokeStyle = '#fff';
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + this.time * 0.25;
        const x1 = W / 2 + Math.cos(a) * W * 0.5;
        const y1 = H / 2 + Math.sin(a) * H * 0.5;
        const x2 = W / 2 + Math.cos(a) * W * 0.66;
        const y2 = H / 2 + Math.sin(a) * H * 0.66;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 爆炸闪光
    if (this.flash > 0 && !this.reduceMotion) {
      ctx.fillStyle = `rgba(255,236,210,${this.flash * 0.5})`;
      ctx.fillRect(-40, -40, W + 80, H + 80);
    }
    ctx.restore();
  }

  _mistSprite(color) {
    let sprite = this._mistCache.get(color);
    if (sprite) return sprite;
    const size = 64;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g2 = c.getContext('2d');
    const grad = g2.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, rgba(color, 0.5));
    grad.addColorStop(0.55, rgba(color, 0.18));
    grad.addColorStop(1, rgba(color, 0));
    g2.fillStyle = grad;
    g2.fillRect(0, 0, size, size);
    if (this._mistCache.size > 40) this._mistCache.clear();
    this._mistCache.set(color, c);
    return c;
  }

  _drawTrail(trail) {
    const ctx = this.ctx;
    const now = this.time;
    const pts = trail.pts;
    if (pts.length < 2) return;
    const light = document.documentElement.getAttribute('data-theme') === 'light';
    const life = TRAIL_MS / 1000;

    // 重采样：按时间过滤并按年龄计算宽度
    const seg = [];
    for (let i = 0; i < pts.length; i++) {
      const age = clamp(1 - (now - pts[i].t) / life, 0, 1);
      if (age <= 0.01) continue;
      seg.push({ x: pts[i].x, y: pts[i].y, a: age });
    }
    if (seg.length < 2) return;

    // 平滑（Chaikin 一次）让手绘轨迹不那么折线
    const smooth = [seg[0]];
    for (let i = 1; i < seg.length; i++) {
      const p0 = seg[i - 1], p1 = seg[i];
      smooth.push({ x: p0.x * 0.72 + p1.x * 0.28, y: p0.y * 0.72 + p1.y * 0.28, a: (p0.a + p1.a) / 2 });
      smooth.push({ x: p0.x * 0.28 + p1.x * 0.72, y: p0.y * 0.28 + p1.y * 0.72, a: (p0.a + p1.a) / 2 });
    }
    smooth.push(seg[seg.length - 1]);

    // 计算每个点的法线与宽度（尾部收窄）
    const left = [], right = [];
    const maxW = 9;
    for (let i = 0; i < smooth.length; i++) {
      const p = smooth[i];
      const prev = smooth[Math.max(0, i - 1)];
      const next = smooth[Math.min(smooth.length - 1, i + 1)];
      let dx = next.x - prev.x, dy = next.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      dx /= len; dy /= len;
      const w = maxW * Math.pow(p.a, 0.7) * (i === smooth.length - 1 ? 1.0 : 1);
      left.push({ x: p.x - dy * w, y: p.y + dx * w });
      right.push({ x: p.x + dy * w, y: p.y - dx * w });
    }

    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    // 外层柔光：一条大宽度半透明带
    ctx.beginPath();
    for (let i = 0; i < left.length; i++) {
      const p = smooth[i];
      const prev = smooth[Math.max(0, i - 1)];
      const next = smooth[Math.min(smooth.length - 1, i + 1)];
      let dx = next.x - prev.x, dy = next.y - prev.y;
      const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
      const w = maxW * 2.9 * Math.pow(p.a, 0.6);
      const lx = p.x - dy * w, ly = p.y + dx * w;
      i === 0 ? ctx.moveTo(lx, ly) : ctx.lineTo(lx, ly);
    }
    for (let i = right.length - 1; i >= 0; i--) {
      const p = smooth[i];
      const prev = smooth[Math.max(0, i - 1)];
      const next = smooth[Math.min(smooth.length - 1, i + 1)];
      let dx = next.x - prev.x, dy = next.y - prev.y;
      const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
      const w = maxW * 2.9 * Math.pow(p.a, 0.6);
      const rx = p.x + dy * w, ry = p.y - dx * w;
      ctx.lineTo(rx, ry);
    }
    ctx.closePath();
    const glow = ctx.createLinearGradient(seg[0].x, seg[0].y, seg[seg.length - 1].x, seg[seg.length - 1].y);
    glow.addColorStop(0, light ? 'rgba(255,120,40,0)' : 'rgba(255,200,120,0)');
    glow.addColorStop(0.55, light ? 'rgba(255,122,44,.22)' : 'rgba(255,190,110,.2)');
    glow.addColorStop(1, light ? 'rgba(255,112,40,.42)' : 'rgba(255,220,150,.4)');
    ctx.fillStyle = glow;
    ctx.fill();

    // 主体：白色渐变刀光
    ctx.beginPath();
    for (let i = 0; i < left.length; i++) i === 0 ? ctx.moveTo(left[i].x, left[i].y) : ctx.lineTo(left[i].x, left[i].y);
    for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y);
    ctx.closePath();
    const body = ctx.createLinearGradient(seg[0].x, seg[0].y, seg[seg.length - 1].x, seg[seg.length - 1].y);
    if (light) {
      body.addColorStop(0, 'rgba(255,136,54,0)');
      body.addColorStop(0.42, 'rgba(255,138,56,.55)');
      body.addColorStop(1, 'rgba(255,126,44,.92)');
    } else {
      body.addColorStop(0, 'rgba(255,255,255,0)');
      body.addColorStop(0.45, 'rgba(255,248,236,.55)');
      body.addColorStop(1, 'rgba(255,255,255,.98)');
    }
    ctx.fillStyle = body;
    ctx.fill();

    // 中心高光细线
    ctx.beginPath();
    smooth.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = light ? 'rgba(255,255,255,.98)' : 'rgba(255,255,255,.9)';
    ctx.lineWidth = light ? 2.4 : 1.6;
    ctx.stroke();
    if (!light) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(255,214,140,.55)';
      ctx.lineWidth = 5;
      ctx.stroke();
    }

    // 刀尖光点
    const tip = smooth[smooth.length - 1];
    const tipR = 16 + Math.sin(this.time * 22) * 2;
    const g = ctx.createRadialGradient(tip.x, tip.y, 0, tip.x, tip.y, tipR);
    g.addColorStop(0, light ? 'rgba(255,124,40,.9)' : 'rgba(255,255,255,.95)');
    g.addColorStop(0.4, light ? 'rgba(255,140,60,.35)' : 'rgba(255,228,170,.5)');
    g.addColorStop(1, 'rgba(255,220,140,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, tipR, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  /** 预热 sprite 缓存（首帧不卡顿），并可被 QA 用来导出全部水果贴图 */
  prewarmFruits(keys) {
    (keys || Object.keys(FRUITS)).forEach(k => {
      if (!FRUITS[k]) return;
      this._sprite('fruit:' + k, (g2, rr) => drawFruit(g2, FRUITS[k], rr, 0, false));
    });
  }

  /** QA：把某颗水果的缓存贴图画到一台独立 canvas 上并返回 dataURL */
  dumpFruitSprite(key) {
    if (!FRUITS[key]) return null;
    const sp = this._sprite('fruit:' + key, (g2, rr) => drawFruit(g2, FRUITS[key], rr, 0, false));
    const out = document.createElement('canvas');
    out.width = out.height = 256;
    const c = out.getContext('2d');
    c.drawImage(sp.canvas, 0, 0, 256, 256);
    return out.toDataURL('image/png');
  }

  /** 首屏待机：几颗缓慢漂浮的水果剪影，UI 加载时可看 */
  drawIdleScene(time = 0) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);
    if (!this.width) return;
    const defs = [FRUITS.watermelon, FRUITS.orange, FRUITS.kiwi, FRUITS.dragonfruit];
    const base = clamp(Math.min(this.width, this.height) * 0.16, 46, 104);
    for (let i = 0; i < 4; i++) {
      const x = this.width * (0.16 + i * 0.23) + Math.sin(time * 0.4 + i) * 12;
      const y = this.height * (0.72 + (i % 2) * 0.1) + Math.cos(time * 0.5 + i * 1.3) * 10;
      ctx.save();
      ctx.globalAlpha = 0.16;
      ctx.translate(x, y);
      ctx.rotate(time * 0.12 + i);
      drawFruit(ctx, defs[i % defs.length], base * (0.8 + (i % 3) * 0.12), time, false);
      ctx.restore();
    }
  }
}

/* 点到线段距离判定 */
function segCircle(x1, y1, x2, y2, cx, cy, r) {
  const dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  let t = 0;
  if (len2 > 0) t = clamp(((cx - x1) * dx + (cy - y1) * dy) / len2, 0, 1);
  const px = x1 + dx * t, py = y1 + dy * t;
  const ddx = cx - px, ddy = cy - py;
  return ddx * ddx + ddy * ddy <= r * r;
}

export { multFor, tierName };
