/* ============================================================
   果刃 Fruitblade · 本地存档
   - 安全读写 localStorage（隐私模式 / 配额异常时不崩）
   - 节流写盘，设置与进度分离
   ============================================================ */

import { SAVE_KEY, SETTINGS_KEY, DEFAULT_SETTINGS, emptySave } from './data.js';

let memory = { save: null, settings: null };
let saveTimer = 0;

function readJSON(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (e) {
    return false;
  }
}

function normalizeSave(input) {
  const base = emptySave();
  if (!input || typeof input !== 'object') return base;
  return {
    ...base,
    ...input,
    levels: input.levels && typeof input.levels === 'object' ? input.levels : {},
    endless: { ...base.endless, ...(input.endless || {}) },
  };
}

function normalizeSettings(input) {
  const out = { ...DEFAULT_SETTINGS };
  if (!input || typeof input !== 'object') return out;
  for (const k of Object.keys(DEFAULT_SETTINGS)) {
    if (k in input) out[k] = input[k];
  }
  if (!['auto', 'light', 'dark'].includes(out.theme)) out.theme = 'auto';
  for (const k of ['sound', 'music', 'haptics', 'reduceMotion', 'seenIntro', 'soundHint']) {
    out[k] = !!out[k];
  }
  return out;
}

export const store = {
  save: null,
  settings: null,

  load() {
    this.save = normalizeSave(readJSON(SAVE_KEY));
    this.settings = normalizeSettings(readJSON(SETTINGS_KEY));
    memory = { save: this.save, settings: this.settings };
    return { save: this.save, settings: this.settings };
  },

  /** 立即写入（重要节点：结算、设置变更） */
  flush() {
    memory.save = this.save;
    memory.settings = this.settings;
    writeJSON(SAVE_KEY, this.save);
    writeJSON(SETTINGS_KEY, this.settings);
  },

  /** 节流写入，避免高频 localStorage 操作 */
  persist(immediate = false) {
    memory.save = this.save;
    memory.settings = this.settings;
    if (immediate) return this.flush();
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
      saveTimer = 0;
      writeJSON(SAVE_KEY, this.save);
      writeJSON(SETTINGS_KEY, this.settings);
    }, 400);
  },

  applySettings(next) {
    this.settings = normalizeSettings({ ...this.settings, ...next });
    this.persist(true);
    return this.settings;
  },

  resetProgress() {
    this.save = emptySave();
    this.persist(true);
    return this.save;
  },

  /** 记录一次关卡结算，返回是否刷新纪录 */
  recordLevel(levelKey, { stars, score, maxCombo, perfect, target, sliced = 0 }) {
    const prev = this.save.levels[levelKey] || null;
    const best = prev ? Math.max(score, prev.best || 0) : score;
    const newBest = !prev || score > (prev.best || 0);
    const rec = {
      stars: Math.max(stars, prev ? prev.stars || 0 : 0),
      best,
      maxCombo: Math.max(maxCombo, prev ? prev.maxCombo || 0 : 0),
      perfect: stars > 0 ? !!(perfect || (prev && prev.perfect)) : false,
      plays: (prev ? prev.plays || 0 : 0) + 1,
      clearedAt: (prev && prev.clearedAt) || (stars > 0 ? Date.now() : 0),
      lastTarget: target,
    };
    this.save.levels[levelKey] = rec;
    this.save.totalSliced = (this.save.totalSliced || 0) + sliced;
    this.persist(true);
    return { newBest, rec };
  },

  recordEndless({ score, sliced }) {
    const e = this.save.endless;
    const newBest = score > (e.best || 0);
    e.best = Math.max(e.best || 0, score);
    e.bestSliced = Math.max(e.bestSliced || 0, sliced);
    e.plays = (e.plays || 0) + 1;
    this.save.totalSliced = (this.save.totalSliced || 0) + sliced;
    this.persist(true);
    return { newBest };
  },

  noteSliced(n) {
    this._sessionSliced = (this._sessionSliced || 0) + n;
  },
};
