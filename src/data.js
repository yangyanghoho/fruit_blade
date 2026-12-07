/* ============================================================
   果刃 Fruitblade · 数据层
   世界 / 关卡 / 水果参数 / 存档键
   ============================================================ */

export const SAVE_KEY = 'fruitblade.save.v1';
export const SETTINGS_KEY = 'fruitblade.settings.v1';

/** 水果外观与分值。r 为半径倍率，points 为基础分。 */
export const FRUITS = {
  watermelon: {
    name: '西瓜', r: 1.14, points: 32,
    skin: '#2f9a58', skinHi: '#79d271', skinLo: '#16663c',
    flesh: '#ff5a6e', fleshLo: '#d92f52', juice: '#ff4560',
    rind: '#f3f8e6', seed: '#2a1722', kind: 'melon', leaf: false,
  },
  orange: {
    name: '橙子', r: 0.92, points: 24,
    skin: '#ff9f1a', skinHi: '#ffc55c', skinLo: '#e0740a',
    flesh: '#ffb43c', fleshLo: '#f18a12', juice: '#ffa51f',
    rind: '#fff1cf', seed: '#f6e2a4', kind: 'citrus', leaf: true,
  },
  apple: {
    name: '苹果', r: 0.9, points: 24,
    skin: '#ef3f4d', skinHi: '#ff7f74', skinLo: '#b81f3c',
    flesh: '#fff1df', fleshLo: '#f4d7b8', juice: '#ff7d6b',
    rind: '#ef3f4d', seed: '#4b2a1c', kind: 'apple', leaf: true,
  },
  kiwi: {
    name: '奇异果', r: 0.82, points: 26,
    skin: '#8a6238', skinHi: '#b88857', skinLo: '#5c3c21',
    flesh: '#a7e05a', fleshLo: '#6fbf3c', juice: '#8fd44a',
    rind: '#8a6238', seed: '#25221b', kind: 'kiwi', leaf: false,
  },
  lemon: {
    name: '柠檬', r: 0.8, points: 20,
    skin: '#ffd53d', skinHi: '#fff08a', skinLo: '#dba413',
    flesh: '#fff2a0', fleshLo: '#f4d452', juice: '#ffe14f',
    rind: '#fff8d6', seed: '#fff4c0', kind: 'citrus', leaf: true,
  },
  dragonfruit: {
    name: '火龙果', r: 0.96, points: 36,
    skin: '#e8448f', skinHi: '#ff7fba', skinLo: '#b21c67',
    flesh: '#fff7f8', fleshLo: '#f3dfe8', juice: '#ff4f9f',
    rind: '#e8448f', seed: '#2a2233', kind: 'dragon', leaf: true,
  },
  peach: {
    name: '蜜桃', r: 0.88, points: 25,
    skin: '#ff9a72', skinHi: '#ffd0a8', skinLo: '#e76a58',
    flesh: '#ffc98f', fleshLo: '#f4a55e', juice: '#ff9a68',
    rind: '#ff8f75', seed: '#6b3a22', kind: 'peach', leaf: true,
  },
  pineapple: {
    name: '菠萝', r: 0.92, points: 30,
    skin: '#e9b32e', skinHi: '#ffdc72', skinLo: '#b87911',
    flesh: '#ffe07a', fleshLo: '#f4c546', juice: '#ffd24a',
    rind: '#d99c1e', seed: '#b87911', kind: 'pineapple', leaf: false,
  },
  lime: {
    name: '青柠', r: 0.68, points: 16,
    skin: '#5fbf4a', skinHi: '#a8e878', skinLo: '#2f8a2c',
    flesh: '#d7f59b', fleshLo: '#aade63', juice: '#8ed94a',
    rind: '#eefbd7', seed: '#e9f8c8', kind: 'citrus', leaf: true,
  },
  golden: {
    name: '金果', r: 0.86, points: 100,
    skin: '#ffcf45', skinHi: '#fff6b8', skinLo: '#e09812',
    flesh: '#ffe37a', fleshLo: '#f5b829', juice: '#ffd43d',
    rind: '#fff3b0', seed: '#8a5b12', kind: 'golden', leaf: true,
  },
};

const L = (name, sub, time, target, interval, group, speed, bombRate, goldenRate, fruits, tip = '') => ({
  name, sub, time, target, interval, group, speed, bombRate, goldenRate, fruits, tip,
});

export const WORLDS = [
  {
    id: 'orchard',
    name: '晨光果园',
    en: 'ORCHARD DAWN',
    tag: '第一章',
    desc: '露水还没干，果香先醒了。从第一刀开始，把清晨切开。',
    tip: '沿着水果滑过就能切开。一次划过多个水果，连击分会更高。',
    theme: 'orchard',
    colors: ['#ff9a52', '#ff6277', '#78cf86'],
    fruits: ['apple', 'orange', 'lemon', 'watermelon', 'kiwi'],
    levels: [
      L('初见刀光', 'FIRST CUT', 60, 300, 1.5, [1, 1], 0.92, 0, 0.04, ['apple', 'orange'], '按住并滑动，让刀痕穿过水果。'),
      L('柑橘微雨', 'CITRUS RAIN', 60, 520, 1.35, [1, 2], 0.96, 0, 0.05, ['orange', 'lemon', 'apple'], '水果会从屏幕底端抛起，看准弧线再出刀。'),
      L('西瓜当道', 'MELON SEASON', 60, 760, 1.25, [1, 2], 1.0, 0.18, 0.05, ['watermelon', 'orange', 'apple'], '炸弹混进来了：切开炸弹会失去一颗心。'),
      L('双果连击', 'DOUBLE SLICE', 60, 980, 1.3, [2, 2], 1.04, 0.2, 0.06, ['apple', 'kiwi', 'lemon'], '一刀切中 3 个以上水果，会触发慢动作。'),
      L('猕猴桃谷', 'KIWI HOLLOW', 62, 1180, 1.15, [1, 3], 1.08, 0.24, 0.06, ['kiwi', 'lemon', 'watermelon', 'orange'], '金果价值 100 分，还会送上一段慢动作。'),
      L('果园授勋', 'ORCHARD TRIAL', 65, 1450, 1.05, [2, 3], 1.12, 0.3, 0.08, ['apple', 'orange', 'kiwi', 'watermelon'], '零失误通关，会得到一枚完美皇冠。'),
    ],
  },
  {
    id: 'neon',
    name: '霓虹夜市',
    en: 'NEON NIGHT MARKET',
    tag: '第二章',
    desc: '灯牌滚烫，果汁冰凉。夜市的节奏，比刀更快。',
    tip: '果实更密、更快。别追着水果跑，提前把刀放在它的落点上。',
    theme: 'neon',
    colors: ['#ff3ea5', '#6a7bff', '#24e0c8'],
    fruits: ['orange', 'dragonfruit', 'lime', 'apple', 'kiwi', 'watermelon'],
    levels: [
      L('夜市开张', 'OPENING NIGHT', 60, 950, 1.2, [1, 2], 1.05, 0.25, 0.07, ['orange', 'dragonfruit', 'lime', 'apple'], '火龙果虽然贵，但下落也更快。'),
      L('霓虹龙珠', 'NEON DRAGON', 60, 1200, 1.15, [2, 2], 1.08, 0.3, 0.08, ['dragonfruit', 'lime', 'orange'], '连击间隔约半秒。保持连续出刀，倍率会叠加。'),
      L('快刀挑战', 'QUICK BLADE', 60, 1450, 1.05, [2, 3], 1.12, 0.32, 0.08, ['kiwi', 'dragonfruit', 'lemon'], '别在一颗水果上停留太久，刀要一直在动。'),
      L('电流连击', 'CURRENT COMBO', 60, 1700, 1.0, [2, 3], 1.16, 0.35, 0.09, ['orange', 'dragonfruit', 'watermelon', 'lime'], '一刀切开 5 个，最高倍率会给你惊喜。'),
      L('午夜加场', 'MIDNIGHT SET', 62, 2000, 0.95, [2, 3], 1.2, 0.38, 0.1, ['dragonfruit', 'watermelon', 'kiwi', 'orange'], '炸弹会连续出现，先看清再切。'),
      L('夜市之王', 'KING OF NIGHT', 65, 2350, 0.9, [2, 4], 1.24, 0.42, 0.12, ['orange', 'dragonfruit', 'watermelon', 'lime', 'kiwi'], '目标分很高，尽量让每一刀都穿过两颗以上。'),
    ],
  },
  {
    id: 'frost',
    name: '霜冻群岛',
    en: 'FROST ISLES',
    tag: '第三章',
    desc: '冷光落在刀刃上。这里的每一颗水果，都带着冰的脆响。',
    tip: '这一章的果实更快、更碎。慢动作不再是奖励，而是活下去的节奏。',
    theme: 'frost',
    colors: ['#66c9ff', '#9b8cff', '#c9f7ff'],
    fruits: ['kiwi', 'peach', 'apple', 'lime', 'dragonfruit', 'lemon'],
    levels: [
      L('初雪', 'FIRST SNOW', 58, 1300, 1.1, [2, 2], 1.14, 0.3, 0.08, ['kiwi', 'peach', 'apple', 'lime'], '蜜桃的切口很软，汁水会更多。'),
      L('冰晶回声', 'ICE ECHO', 58, 1550, 1.05, [2, 3], 1.18, 0.34, 0.09, ['kiwi', 'peach', 'lime', 'dragonfruit'], '三连切触发慢动作，善用这段时间补刀。'),
      L('寒光一闪', 'COLD FLASH', 58, 1800, 1.0, [2, 3], 1.22, 0.38, 0.1, ['dragonfruit', 'kiwi', 'peach'], '金色果实是安全分，也是喘息的机会。'),
      L('零度连击', 'ZERO COMBO', 60, 2100, 0.95, [2, 3], 1.26, 0.42, 0.1, ['kiwi', 'dragonfruit', 'apple', 'lime'], '连击越高，单果得分越高。别让节奏断掉。'),
      L('极夜风暴', 'POLAR STORM', 60, 2450, 0.9, [3, 4], 1.3, 0.46, 0.12, ['peach', 'kiwi', 'dragonfruit', 'watermelon'], '一次来四颗时，画一条弧线把它们串起来。'),
      L('霜冠试炼', 'FROST CROWN', 62, 2850, 0.85, [2, 4], 1.34, 0.5, 0.14, ['kiwi', 'peach', 'dragonfruit', 'lime', 'watermelon'], '这是霜冻群岛的最后一夜，出刀吧。'),
    ],
  },
  {
    id: 'ember',
    name: '熔岩核心',
    en: 'EMBER CORE',
    tag: '第四章',
    desc: '火在下面烧，刀在上面走。最后一章，只留下最锋利的痕迹。',
    tip: '熔岩核心的果实极快，炸弹极多。稳住刀，让慢动作替你争取时间。',
    theme: 'ember',
    colors: ['#ff6b35', '#ffc53d', '#b0331f'],
    fruits: ['watermelon', 'orange', 'peach', 'dragonfruit', 'pineapple', 'apple'],
    levels: [
      L('熔岩入口', 'EMBER GATE', 58, 1750, 1.0, [2, 3], 1.22, 0.3, 0.1, ['watermelon', 'orange', 'peach', 'dragonfruit'], '菠萝很重，切开时的汁水也最多。'),
      L('火雨', 'FIRE RAIN', 58, 2100, 0.95, [2, 3], 1.26, 0.33, 0.1, ['watermelon', 'dragonfruit', 'peach', 'orange'], '火雨落下时，横着划一刀往往比竖着更稳。'),
      L('炽热刀锋', 'HOT EDGE', 58, 2450, 0.92, [2, 3], 1.3, 0.36, 0.12, ['watermelon', 'dragonfruit', 'pineapple', 'orange'], '一组三颗，尽量一刀全收。'),
      L('熔心连斩', 'CORE COMBO', 60, 2800, 0.9, [3, 4], 1.32, 0.38, 0.12, ['watermelon', 'orange', 'pineapple', 'peach'], '慢动作触发时，时间会变慢，但连击不会。'),
      L('火山口', 'THE CRATER', 62, 3200, 0.86, [3, 4], 1.36, 0.4, 0.14, ['watermelon', 'dragonfruit', 'pineapple', 'orange', 'peach'], '到了这里，任何一次失误都很昂贵。'),
      L('终焉一刀', 'FINAL CUT', 68, 3800, 0.84, [3, 4], 1.4, 0.43, 0.15, ['watermelon', 'dragonfruit', 'pineapple', 'orange'], '最后一刀。把整个夏天切开。'),
    ],
  },
];

export const LEVELS_PER_WORLD = 6;
export const WORLD_UNLOCK_CLEARED = 3;

export const ENDLESS = {
  lives: 3,
  rampEvery: 20,
  base: { interval: 1.28, group: [1, 2], speed: 1.0, bombRate: 0.2, goldenRate: 0.08 },
  fruits: ['apple', 'orange', 'lemon', 'watermelon', 'kiwi', 'dragonfruit', 'peach', 'lime', 'pineapple'],
};

export const DEFAULT_SETTINGS = {
  v: 1,
  theme: 'auto',          // auto | light | dark
  sound: true,
  music: true,
  haptics: true,
  reduceMotion: false,
  seenIntro: false,
  soundHint: true,
};

export function emptySave() {
  return {
    v: 1,
    levels: {},           // id -> { stars, best, maxCombo, perfect, plays, clearedAt }
    endless: { best: 0, bestSliced: 0, plays: 0 },
    totalSliced: 0,
    createdAt: Date.now(),
  };
}

export const levelId = (worldId, index) => `${worldId}-${index}`;

export function getWorld(worldId) {
  return WORLDS.find(w => w.id === worldId) || WORLDS[0];
}

export function levelTargets(level) {
  return [level.target, Math.round(level.target * 1.2), Math.round(level.target * 1.45)];
}

export function starsForScore(level, score) {
  const t = levelTargets(level);
  if (score >= t[2]) return 3;
  if (score >= t[1]) return 2;
  if (score >= t[0]) return 1;
  return 0;
}

/* ---------- 存档查询 ---------- */

export function worldStats(save, world) {
  let cleared = 0, stars = 0, crowns = 0;
  for (let i = 0; i < world.levels.length; i++) {
    const rec = save.levels[levelId(world.id, i)];
    if (!rec) continue;
    if (rec.stars > 0) cleared++;
    stars += rec.stars || 0;
    if (rec.perfect) crowns++;
  }
  return { cleared, stars, crowns, total: world.levels.length };
}

export function totalStats(save) {
  let cleared = 0, stars = 0, crowns = 0, total = 0;
  for (const w of WORLDS) {
    const s = worldStats(save, w);
    cleared += s.cleared; stars += s.stars; crowns += s.crowns; total += s.total;
  }
  return { cleared, stars, crowns, total };
}

export function isWorldUnlocked(save, index) {
  if (index <= 0) return true;
  const prev = WORLDS[index - 1];
  return worldStats(save, prev).cleared >= WORLD_UNLOCK_CLEARED;
}

export function isLevelUnlocked(save, worldIndex, levelIndex) {
  if (!isWorldUnlocked(save, worldIndex)) return false;
  if (levelIndex <= 0) return true;
  const world = WORLDS[worldIndex];
  const prev = save.levels[levelId(world.id, levelIndex - 1)];
  return !!(prev && prev.stars > 0);
}

/** 找出下一个可玩关卡（用于“继续游戏”） */
export function nextPlayable(save) {
  for (let wi = 0; wi < WORLDS.length; wi++) {
    if (!isWorldUnlocked(save, wi)) break;
    const world = WORLDS[wi];
    for (let li = 0; li < world.levels.length; li++) {
      if (!isLevelUnlocked(save, wi, li)) break;
      const rec = save.levels[levelId(world.id, li)];
      if (!rec || rec.stars === 0) return { world, wi, li, level: world.levels[li] };
    }
  }
  return { world: WORLDS[0], wi: 0, li: 0, level: WORLDS[0].levels[0] };
}
