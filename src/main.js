/* ============================================================
   果刃 Fruitblade · 应用编排
   ============================================================ */

import {
  WORLDS, FRUITS, ENDLESS, levelId, levelTargets, starsForScore,
  worldStats, totalStats, isWorldUnlocked, isLevelUnlocked, nextPlayable,
} from './data.js';
import { store } from './store.js';
import { Game } from './game.js';
import { Sound } from './audio.js';

const $ = sel => document.querySelector(sel);
const $$ = sel => Array.from(document.querySelectorAll(sel));
const app = $('#app');
const gameScreen = $('#screen-game');
const canvas = $('#stage');

const sfx = new Sound();
let game = null;
let current = { view: 'boot', world: 0, level: 0, mode: 'level' };
let save = null;
let settings = null;
let resultCtx = null;
let pendingInstall = null;
let lastFocus = null;

const THEME_META = { dark: '#0c0a14', light: '#fdf6ec' };
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------------- 小工具 ---------------- */
function toast(msg, ms = 2100) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('on'), ms);
}

function haptic(kind) {
  if (!settings || !settings.haptics) return;
  if (!('vibrate' in navigator)) return;
  try {
    if (kind === 'bomb') navigator.vibrate([40, 30, 80]);
    else if (kind === 'golden') navigator.vibrate([12, 24, 18]);
    else if (kind === 'star') navigator.vibrate(18);
    else if (kind === 'slice') navigator.vibrate(7);
    else if (kind === 'tick') navigator.vibrate(9);
    else if (kind === 'start') navigator.vibrate([14, 40, 22]);
    else navigator.vibrate(10);
  } catch (e) {}
}

function fmtTime(sec) {
  if (sec >= 10) return sec.toFixed(1) + '"';
  return sec.toFixed(1) + '"';
}

function applyTheme(mode) {
  const resolved = mode === 'auto'
    ? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
    : mode;
  document.documentElement.setAttribute('data-theme', resolved);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', THEME_META[resolved] || THEME_META.dark);
  $$('#seg-theme button').forEach(b => b.classList.toggle('on', b.dataset.value === mode));
  return resolved;
}

function setView(view) {
  current.view = view;
  app.dataset.view = view;
  const map = {
    boot: '#screen-boot', home: '#screen-home', world: '#screen-world', game: '#screen-game',
  };
  for (const [key, sel] of Object.entries(map)) {
    const el = $(sel);
    if (!el) continue;
    const show = key === view;
    if (key === 'boot') {
      el.classList.toggle('is-gone', !show);
      el.hidden = false;
    } else {
      el.hidden = !show;
    }
  }
  document.body.classList.toggle('is-locked', view === 'game');
  // 游戏时暂停背景光晕动画（性能）
  document.documentElement.classList.toggle('is-playing', view === 'game');
  if (typeof syncRotateHint === 'function') syncRotateHint();
}

/* ---------------- 音频 ---------------- */
function applyAudioSettings() {
  sfx.setEnabled(settings.sound);
  sfx.setMusicEnabled(settings.music && settings.sound);
  sfx.onResumeHint(need => {
    if (!need) return;
    // 暂停面板已打开时，直接在面板里提示轻触继续
    const pauseSheet = $('#sheet-pause');
    if (pauseSheet && !pauseSheet.hidden) {
      $('#pause-sub').textContent = '轻触「继续」以恢复声音。iOS 可能暂停了音频。';
    } else if (current.view === 'game') {
      showResumeHint(true);
    }
  });
}

function armAudio() {
  // 必须在手势同步栈内
  sfx.unlock();
  if (!sfx._watching) { sfx._watching = true; sfx.watchInterruptions(); }
  if (settings && settings.music) sfx.startMusic(currentTheme());
}

function currentTheme() {
  if (current.view === 'game' || current.view === 'world') {
    if (current.mode === 'endless') return 'menu';
    const w = WORLDS[current.world];
    return w ? w.theme : 'orchard';
  }
  return 'menu';
}

function showResumeHint(on) {
  const el = $('#pause-hint');
  if (!el) return;
  el.hidden = !on;
}

/* ---------------- 存档渲染 ---------------- */
function renderHome() {
  const stats = totalStats(save);
  $('#stat-stars').textContent = stats.stars;
  $('#stat-cleared').textContent = `${stats.cleared}/${stats.total}`;
  $('#stat-sliced').textContent = save.totalSliced || 0;

  const next = nextPlayable(save);
  const isFresh = stats.cleared === 0;
  $('#continue-label').textContent = isFresh ? '开始切果' : '继续切果';
  $('#continue-sub').textContent = `${next.world.name} · ${next.level.name}`;
  $('#btn-continue').dataset.world = next.wi;
  $('#btn-continue').dataset.level = next.li;

  const best = save.endless.best || 0;
  const heroBest = $('#hero-best');
  if (best > 0) {
    heroBest.hidden = false;
    heroBest.innerHTML = `无尽模式纪录 <b>${best}</b> 分 · 累计切开 <b>${save.totalSliced || 0}</b> 颗水果`;
  } else {
    heroBest.hidden = true;
  }

  const wrap = $('#worlds');
  wrap.innerHTML = '';
  WORLDS.forEach((w, wi) => {
    const unlocked = isWorldUnlocked(save, wi);
    const s = worldStats(save, w);
    const pct = Math.round((s.cleared / s.total) * 100);
    const btn = document.createElement('button');
    btn.className = 'world-card' + (unlocked ? '' : ' is-locked') + (s.crowns > 0 ? ' has-crown' : '');
    btn.style.setProperty('--i', wi);
    btn.dataset.world = wi;
    btn.setAttribute('data-world', w.id);
    btn.setAttribute('aria-label', `${w.name}，${unlocked ? `已通关 ${s.cleared}/${s.total}` : '未解锁'}`);
    btn.innerHTML = `
      <span class="world-card__orb"></span>
      <span class="world-card__tag">${w.tag}</span>
      <span class="world-card__head">
        <span class="world-card__name">${w.name}</span>
        <span class="world-card__en">${w.en}</span>
      </span>
      <span class="world-card__foot">
        <span class="world-card__progress">
          <span class="world-card__bar"><i style="width:${unlocked ? pct : 0}%"></i></span>
          <span class="world-card__pct">${unlocked ? `${s.cleared}/${s.total} 关 · ★ ${s.stars}/${s.total * 3}` : '通关上一世界 3 关解锁'}</span>
        </span>
        <span class="world-card__go">${unlocked ? '<svg viewBox="0 0 24 24" style="width:15px;height:15px"><use href="#i-arrow"/></svg>' : ''}</span>
      </span>
      ${s.crowns > 0 ? `<span class="world-card__crown" title="完美通关 ${s.crowns} 次"><b>${s.crowns}</b><svg viewBox="0 0 24 24"><use href="#i-crown"/></svg></span>` : ''}
      ${unlocked ? '' : '<span class="world-card__lock"><svg viewBox="0 0 24 24" style="width:14px;height:14px"><use href="#i-lock"/></svg></span>'}
    `;
    btn.addEventListener('click', () => {
      if (!unlocked) {
        toast(`在「${WORLDS[wi - 1].name}」通关 3 关即可解锁`);
        haptic('ui');
        return;
      }
      haptic('ui');
      enterWorld(wi);
    });
    wrap.appendChild(btn);
  });
}

function renderWorld(wi) {
  const w = WORLDS[wi];
  const s = worldStats(save, w);
  document.documentElement.setAttribute('data-world', w.id);
  document.documentElement.style.setProperty('--world-a', w.colors[0]);
  document.documentElement.style.setProperty('--world-b', w.colors[1]);
  document.documentElement.style.setProperty('--world-c', w.colors[2]);
  $('#world-badge').innerHTML = `<i></i>${w.tag} · ${w.name}`;
  $('#world-tag').textContent = `${w.tag} · ${w.levels.length} 关`;
  $('#world-name').textContent = w.name;
  $('#world-en').textContent = w.en;
  $('#world-desc').textContent = w.desc;
  $('#world-stars').innerHTML = `<svg viewBox="0 0 24 24"><use href="#i-star"/></svg>${s.stars} / ${s.total * 3}`;

  const art = $('#world-art');
  art.innerHTML = '';
  const sizes = [128, 62, 44];
  const positions = [[52, 26], [6, 108], [136, 140]];
  for (let i = 0; i < 3; i++) {
    const sp = document.createElement('span');
    sp.style.width = sp.style.height = sizes[i] + 'px';
    sp.style.left = positions[i][0] + 'px';
    sp.style.top = positions[i][1] + 'px';
    sp.style.animationDelay = (-i * 2.4) + 's';
    sp.style.opacity = i === 0 ? '.95' : '.55';
    art.appendChild(sp);
  }

  const list = $('#levelpath');
  list.innerHTML = '';
  w.levels.forEach((lv, li) => {
    const key = levelId(w.id, li);
    const rec = save.levels[key];
    const unlocked = isLevelUnlocked(save, wi, li);
    const done = rec && rec.stars > 0;
    const isCurrent = unlocked && !done;
    const row = document.createElement('button');
    row.className = 'level-row' + (done ? ' is-done' : '') + (isCurrent ? ' is-current' : '') + (unlocked ? '' : ' is-locked');
    row.style.setProperty('--i', li);
    row.disabled = !unlocked;
    row.setAttribute('aria-label', `${lv.name}${unlocked ? '' : '，未解锁'}`);
    const crowns = rec && rec.perfect ? '<svg class="crown" viewBox="0 0 24 24"><use href="#i-crown"/></svg>' : '';
    const starIcons = [0, 1, 2].map(i =>
      `<svg viewBox="0 0 24 24" class="${rec && (rec.stars || 0) > i ? 'on' : ''}"><use href="#i-star"/></svg>`
    ).join('') + crowns;
    row.innerHTML = `
      <span class="level-row__node">
        <span>${li + 1}</span>
        <svg viewBox="0 0 24 24"><use href="#i-check"/></svg>
      </span>
      <span class="level-row__body">
        <span class="level-row__name">${lv.name}<em>${lv.sub}</em></span>
        <span class="level-row__sub">
          ${unlocked
            ? `<span>目标 <b>${lv.target}</b></span><span>时长 <b>${lv.time}s</b></span>${rec ? `<span>最佳 <b>${rec.best}</b></span>` : ''}`
            : `<span>完成上一关后解锁</span>`}
        </span>
      </span>
      <span class="level-row__stars">${unlocked ? starIcons : '<svg viewBox="0 0 24 24" style="width:15px;height:15px;fill:none;stroke:var(--ink-4)"><use href="#i-lock"/></svg>'}</span>
      <span class="level-row__chev"><svg viewBox="0 0 24 24" style="width:15px;height:15px"><use href="#i-arrow"/></svg></span>
    `;
    row.addEventListener('click', () => {
      if (!unlocked) return;
      haptic('ui');
      startLevel(wi, li);
    });
    list.appendChild(row);
  });

  $('#world-hint').textContent = w.tip;
}

function enterWorld(wi) {
  current.world = wi;
  renderWorld(wi);
  setView('world');
  sfx.ui();
  sfx.setTheme(WORLDS[wi].theme);
  window.scrollTo(0, 0);
}

/* ---------------- 游戏流程 ---------------- */
function buildLevelConfig(worldIndex, levelIndex) {
  const w = WORLDS[worldIndex];
  const lv = w.levels[levelIndex];
  return {
    mode: 'level',
    worldIndex,
    levelIndex,
    reduceMotion: !!settings.reduceMotion,
    name: lv.name,
    sub: lv.sub,
    time: lv.time,
    target: lv.target,
    interval: lv.interval,
    group: lv.group,
    speed: lv.speed,
    bombRate: lv.bombRate,
    goldenRate: lv.goldenRate,
    fruits: lv.fruits,
    lives: 3,
    theme: w.theme,
  };
}

function buildEndlessConfig() {
  const e = ENDLESS;
  return {
    mode: 'endless',
    worldIndex: 0,
    levelIndex: 0,
    reduceMotion: !!settings.reduceMotion,
    name: '无尽切果',
    sub: 'ENDLESS',
    time: 0,
    target: 0,
    interval: e.base.interval,
    group: e.base.group,
    speed: e.base.speed,
    bombRate: e.base.bombRate,
    goldenRate: e.base.goldenRate,
    fruits: e.fruits,
    lives: e.lives,
    theme: 'endless',
  };
}

function setupGame() {
  if (game) {
    if (!game._bound) game.mount();
    return game;
  }
  game = new Game(canvas, sfx);
  game.mount();
  return game;
}

function disposeGame() {
  if (!game) return;
  game.destroy();
  game = null;
}

function startLevel(wi, li) {
  current.mode = 'level';
  current.world = wi;
  current.level = li;
  const w = WORLDS[wi];
  const lv = w.levels[li];
  const key = levelId(w.id, li);
  document.documentElement.setAttribute('data-world', w.id);
  document.documentElement.style.setProperty('--world-a', w.colors[0]);
  document.documentElement.style.setProperty('--world-b', w.colors[1]);
  document.documentElement.style.setProperty('--world-c', w.colors[2]);
  $('#hud-level-name').textContent = lv.name;
  $('#hud-target-score').textContent = lv.target;
  $('#hud-timer-wrap').hidden = false;
  $('#hud-best-chip').hidden = !(save.levels[key] && save.levels[key].best);
  if (save.levels[key]) $('#hud-best').textContent = save.levels[key].best;
  $('#rotate-hint').hidden = true;
  setView('game');
  requestAnimationFrame(() => runGame(buildLevelConfig(wi, li), { kind: 'level', wi, li, key }));
}

function startEndless() {
  current.mode = 'endless';
  current.world = 0;
  current.level = 0;
  document.documentElement.setAttribute('data-world', 'endless');
  document.documentElement.style.setProperty('--world-a', '#ffd24a');
  document.documentElement.style.setProperty('--world-b', '#ff5f7e');
  document.documentElement.style.setProperty('--world-c', '#6f7bff');
  $('#hud-level-name').textContent = '无尽切果';
  $('#hud-target-score').textContent = '∞';
  $('#hud-timer-wrap').hidden = false;
  $('#hud-best-chip').hidden = !save.endless.best;
  if (save.endless.best) $('#hud-best').textContent = save.endless.best;
  $('#rotate-hint').hidden = true;
  setView('game');
  requestAnimationFrame(() => runGame(buildEndlessConfig(), { kind: 'endless' }));
}

function runGame(config, ctx) {
  const g = setupGame();
  resultCtx = ctx;
  g.resize();
  sfx.setTheme(config.mode === 'endless' ? 'menu' : config.theme);
  sfx.startMusic(config.theme);

  // 重置 HUD
  $('#hud-score').textContent = '0';
  $('#hud-score').classList.remove('bump');
  $('#hud-combo').classList.remove('on');
  $('#combo-count').textContent = '0';
  $('#combo-mult').textContent = '×1.0';
  $('#combo-tier').textContent = '初刀';
  $('#slowmo-badge').classList.remove('on');
  $('#hud-timer-fill').style.transform = 'scaleX(1)';
  $('#hud-time').textContent = config.time ? fmtTime(config.time) : '∞';
  $('#hud-lives').innerHTML = Array.from({ length: config.lives }, () => '<svg viewBox="0 0 24 24"><use href="#i-heart"/></svg>').join('');
  hideToastGame();
  showResumeHint(false);

  const hooks = {
    onCountdown(n) {
      const el = $('#countdown span');
      if (n === null) { el.classList.remove('go'); return; }
      el.textContent = n === 0 ? 'GO' : String(n);
      el.classList.remove('go');
      el.classList.remove('go--final');
      void el.offsetWidth;
      el.classList.add('go');
      if (n === 0) el.classList.add('go--final');
      // 节拍音：3 / 2 / 1 上行，GO 是三音和弦
      sfx.countTick(n);
      haptic(n === 0 ? 'start' : 'tick');
    },
    onStart() {
      // 从暂停里重开本局时，主输出可能仍是压低状态：先复位再起音乐
      sfx.resetOutput();
      sfx.startMusic(config.theme);
      const el = $('#countdown span');
      clearTimeout(hooks._goT);
      hooks._goT = setTimeout(() => {
        el.classList.remove('go', 'go--final');
        el.textContent = '';
      }, 620);
    },
    onStats(s) {
      const scoreEl = $('#hud-score');
      const v = String(s.score);
      if (scoreEl.textContent !== v) {
        scoreEl.textContent = v;
        scoreEl.classList.add('bump');
        clearTimeout(hooks._bumpT);
        hooks._bumpT = setTimeout(() => scoreEl.classList.remove('bump'), 110);
      }
      if (config.time) {
        const ratio = Math.max(0, Math.min(1, s.remaining / config.time));
        $('#hud-timer-fill').style.transform = `scaleX(${ratio})`;
        $('#hud-timer-wrap .timerbar').classList.toggle('is-low', s.remaining <= 10);
        $('#hud-time').textContent = fmtTime(s.remaining);
      } else {
        $('#hud-time').textContent = fmtTime(s.elapsed);
      }
      const comboEl = $('#hud-combo');
      if (s.combo >= 2) {
        comboEl.classList.add('on');
        $('#combo-count').textContent = s.combo;
        $('#combo-mult').textContent = '×' + s.mult.toFixed(1);
        $('#combo-tier').textContent = s.tier;
        $('#combo-timer-fill').style.transform = `scaleX(${Math.max(0, s.comboRatio)})`;
      } else {
        comboEl.classList.remove('on');
      }
      if (s.slowmo !== hooks._slow) {
        hooks._slow = s.slowmo;
        $('#slowmo-badge').classList.toggle('on', s.slowmo);
      }
      if (s.lives !== hooks._lives) {
        hooks._lives = s.lives;
        updateLives(s.lives, s.startLives);
      }
    },
    onLives(lives, start) {
      updateLives(lives, start);
    },
    onCombo(combo) {
      if (combo === 0) $('#hud-combo').classList.remove('on');
    },
    onMiss(missed) {
      if (missed >= 1 && missed % 3 === 0) showToastGame('别让水果掉下去');
    },
    onSlowmo(on) {
      $('#slowmo-badge').classList.toggle('on', on);
    },
    onHaptic(kind) {
      haptic(kind);
    },
    onPause() {
      openSheet('#sheet-pause');
      $('#pause-score').textContent = Math.round(g.score);
      $('#pause-combo').textContent = g.maxCombo;
      $('#pause-sliced').textContent = g.sliced;
      syncPauseToggles();
      $('#pause-sub').textContent = current.mode === 'endless'
        ? '无尽模式可以随时停在这里。'
        : '刀先放下，果子不会跑。';
    },
    onEnd(result) {
      finishRun(result);
    },
  };
  g.start(config, hooks);
}

function updateLives(lives, start) {
  const wrap = $('#hud-lives');
  if (wrap.children.length !== start) {
    wrap.innerHTML = Array.from({ length: start }, () => '<svg viewBox="0 0 24 24"><use href="#i-heart"/></svg>').join('');
  }
  Array.from(wrap.children).forEach((svg, i) => {
    const lost = i >= lives;
    if (lost && !svg.classList.contains('lost')) {
      svg.classList.add('lost', 'pop');
      setTimeout(() => svg.classList.remove('pop'), 460);
    } else if (!lost) {
      svg.classList.remove('lost');
    }
  });
}

function showToastGame(msg) {
  const el = $('#game-toast');
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(showToastGame._t);
  showToastGame._t = setTimeout(hideToastGame, 2200);
}
function hideToastGame() {
  $('#game-toast').classList.remove('on');
}

function finishRun(result) {
  if (resultCtx && resultCtx.kind === 'level') {
    const w = WORLDS[resultCtx.wi];
    const lv = w.levels[resultCtx.li];
    const stars = starsForScore(lv, result.score);
    const perfect = result.bombs === 0 && result.missed === 0 && stars >= 1;
    const rec = store.recordLevel(resultCtx.key, {
      stars, score: result.score, maxCombo: result.maxCombo, perfect, target: lv.target, sliced: result.sliced,
    });
    showResult({ kind: 'level', wi: resultCtx.wi, li: resultCtx.li, level: lv, world: w, stars, result, newBest: rec.newBest, perfect });
  } else {
    const rec = store.recordEndless({ score: result.score, sliced: result.sliced });
    showResult({ kind: 'endless', result, newBest: rec.newBest });
  }
  save = store.save;
  renderHome();
  sfx.stopMusic();
  const gainedStars = resultCtx && resultCtx.kind === 'level' ? starsForScore(WORLDS[resultCtx.wi].levels[resultCtx.li], result.score) : 0;
  setTimeout(() => {
    if (result.won || gainedStars > 0) sfx.win();
    else if (result.lives <= 0) sfx.lose();
  }, 160);
}

function showResult(info) {
  closeAllSheets(true);
  const layer = $('#sheet-result');
  const starsEl = $('#result-stars');
  const isLevel = info.kind === 'level';
  const won = info.result.won;
  const stars = isLevel ? info.stars : 0;

  const outOfLives = info.result.lives <= 0;
  $('#result-kicker').textContent = isLevel
    ? (won ? 'STAGE CLEAR' : outOfLives ? 'OUT OF HEARTS' : 'TIME UP')
    : (outOfLives ? 'RUN OVER' : 'ENDLESS RUN');
  let title;
  if (isLevel) {
    if (outOfLives && !won) title = '三颗心都用完了。';
    else if (stars === 3) title = '完美的一刀。';
    else if (stars === 2) title = '刀锋渐稳，果汁正甜。';
    else if (stars === 1) title = '过关了，还能更快。';
    else title = won ? '过关了，但目标还差一点。' : '时间到了，再来一次吧。';
  } else {
    title = info.newBest ? '新的纪录，刀还没热。' : '刀刃需要休息一会儿。';
  }
  if (info.perfect) title = '零失误，果园向你致敬。';
  $('#result-title').textContent = title;

  starsEl.innerHTML = [0, 1, 2].map(i =>
    `<span class="star ${stars > i ? 'on' : ''}"><svg viewBox="0 0 24 24"><use href="#i-star"/></svg></span>`
  ).join('');

  $('#result-score').textContent = info.result.score;
  $('#result-best').hidden = !info.newBest;
  $('#result-sliced').textContent = info.result.sliced;
  $('#result-combo').textContent = info.result.maxCombo;
  $('#result-slowmo').textContent = info.result.slowmo;
  $('#result-acc').textContent = Math.round(info.result.accuracy * 100) + '%';

  let note = '';
  if (isLevel) {
    const t = levelTargets(info.level);
    if (outOfLives) note = '别切炸弹：每次误切都会失去一颗心';
    else if (stars < 3 && won) note = `距离三星还差 ${Math.max(0, t[2] - info.result.score)} 分`;
    else if (!won) note = `过关目标 ${t[0]} 分，本局差 ${Math.max(0, t[0] - info.result.score)} 分`;
    else if (info.perfect) note = '完美通关：没有炸弹、没有漏果';
    else note = '下一关已解锁';
  } else {
    note = `累计切开 ${info.result.sliced} 颗 · 最高连击 ${info.result.maxCombo}`;
  }
  $('#result-note').textContent = note;

  const nextBtn = $('#btn-next');
  const nextLabel = $('#btn-next-label');
  if (!isLevel) {
    nextLabel.textContent = '再来一局';
    nextBtn.dataset.action = 'endless-retry';
  } else {
    const nextLi = info.li + 1;
    const hasNext = nextLi < info.world.levels.length;
    const nextWorldUnlocked = isWorldUnlocked(save, info.wi + 1);
    if (hasNext && won) {
      nextLabel.textContent = '下一关';
      nextBtn.dataset.action = 'next';
    } else if (!hasNext && won && nextWorldUnlocked && info.wi + 1 < WORLDS.length) {
      nextLabel.textContent = '进入下一世界';
      nextBtn.dataset.action = 'next-world';
    } else if (!won) {
      nextLabel.textContent = '再试一次';
      nextBtn.dataset.action = 'retry';
    } else {
      nextLabel.textContent = '回到世界地图';
      nextBtn.dataset.action = 'world';
    }
  }
  resultCtx = { ...info, nextAction: nextBtn.dataset.action };

  layer.hidden = false;
  document.body.classList.add('is-locked');
  setTimeout(() => sfx.star(0), 260);
  if (stars >= 2) setTimeout(() => sfx.star(1), 380);
  if (stars >= 3) setTimeout(() => sfx.star(2), 500);
  haptic('star');
}

function exitGame() {
  disposeGame();
  hideResumeHintSafe();
  closeAllSheets(true);
  $('#screen-game').hidden = true;
  document.body.classList.remove('is-locked');
  if (current.mode === 'level') {
    current.world = Number(current.world);
    renderWorld(current.world);
    setView('world');
  } else {
    renderHome();
    setView('home');
  }
  sfx.setTheme(current.view === 'world' ? WORLDS[current.world].theme : 'menu');
}

function hideResumeHintSafe() {
  const el = $('#pause-hint');
  if (el) el.hidden = true;
}

/* ---------------- 浮层控制 ---------------- */
const sheetIds = ['#sheet-pause', '#sheet-result', '#sheet-settings', '#sheet-howto', '#sheet-install'];

function openSheet(sel) {
  const el = $(sel);
  if (!el) return;
  lastFocus = document.activeElement;
  el.hidden = false;
  document.body.classList.add('is-locked');
  document.documentElement.classList.add('sheet-open');
  const panel = el.querySelector('.sheet');
  if (panel) {
    panel.setAttribute('tabindex', '-1');
    setTimeout(() => panel.focus({ preventScroll: true }), 60);
  }
}

function closeSheet(sel, instant = false) {
  const el = $(sel);
  if (!el || el.hidden) return;
  if (instant) {
    el.hidden = true;
  } else {
    el.classList.add('is-closing');
    setTimeout(() => {
      el.hidden = true;
      el.classList.remove('is-closing');
    }, 220);
  }
  if (sheetIds.every(s => $(s).hidden || s === sel)) {
    if (!document.querySelector('#screen-game:not([hidden])') || sel === '#sheet-result' || sel === '#sheet-pause') {
      document.body.classList.remove('is-locked');
    }
    document.documentElement.classList.remove('sheet-open');
  }
  if (lastFocus && lastFocus.focus) {
    try { lastFocus.focus({ preventScroll: true }); } catch (e) {}
  }
}

function closeAllSheets(instant = false) {
  sheetIds.forEach(s => {
    const el = $(s);
    if (el && !el.hidden) {
      if (instant) { el.hidden = true; el.classList.remove('is-closing'); }
      else closeSheet(s);
    }
  });
  document.documentElement.classList.remove('sheet-open');
}

function syncSettingsUI() {
  applyTheme(settings.theme);
  $$('#seg-theme button').forEach(b => b.classList.toggle('on', b.dataset.value === settings.theme));
  $('#sw-sound').setAttribute('aria-checked', String(settings.sound));
  $('#sw-music').setAttribute('aria-checked', String(settings.music));
  $('#sw-haptics').setAttribute('aria-checked', String(settings.haptics));
  $('#sw-motion').setAttribute('aria-checked', String(settings.reduceMotion));
  document.documentElement.classList.toggle('reduce-motion', !!settings.reduceMotion);
  const stats = totalStats(save);
  $('#save-summary').textContent = `星星 ${stats.stars} · 已通关 ${stats.cleared}/${stats.total} · 无尽头 ${save.endless.best || 0}`;
  syncInstallUI();
}

function syncPauseToggles() {
  $('#btn-pause-sound').classList.toggle('off', !settings.sound);
  $('#btn-pause-music').classList.toggle('off', !settings.music || !settings.sound);
}

function syncInstallUI() {
  const inline = $('#btn-install-inline');
  if (!inline) return;
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  inline.hidden = standalone;
}

/* ---------------- PWA 安装 ---------------- */
function detectInstallPlatform() {
  const ua = navigator.userAgent || '';
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isSafari = /^((?!chrome|android|crios|fxios|edgios).)*safari/i.test(ua);
  const isFirefox = /firefox|fxios/i.test(ua);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  return { isIOS, isSafari, isFirefox, standalone };
}

function showInstallGuide() {
  const p = detectInstallPlatform();
  const guide = $('#install-guide');
  if (pendingInstall && p.isIOS) {
    // iOS 上即使有 BIP 也常常不可用，直接给手动指引更稳
  }
  let steps;
  if (p.isIOS) {
    steps = [
      ['用 Safari 打开', 'iOS 的桌面安装需要在 Safari 中完成，其他浏览器请先复制链接到 Safari。'],
      ['点击分享按钮', '在底部工具栏找到「分享」图标（方框向上箭头）。'],
      ['选择「添加到主屏幕」', '向下滚动菜单，点击「添加到主屏幕」，再点「添加」。'],
    ];
  } else if (p.isFirefox) {
    steps = [
      ['打开浏览器菜单', '点击右上角的三个点菜单按钮。'],
      ['选择「安装」或「添加到主屏幕」', '部分版本位于「更多工具」下。'],
      ['确认安装', '安装后从桌面图标启动，即可以独立窗口离线游玩。'],
    ];
  } else {
    steps = [
      ['打开浏览器菜单', '在 Chrome / Edge 中点击右上角的三个点菜单按钮。'],
      ['选择「安装应用」', '菜单中会出现「安装果刃」或「添加到主屏幕」。'],
      ['确认安装', '从桌面图标启动，即可以独立窗口离线游玩。'],
    ];
  }
  guide.innerHTML = steps.map((s, i) => `
    <div class="install-guide__step">
      <span class="install-guide__num">${i + 1}</span>
      <div><b>${s[0]}</b><span>${s[1]}</span></div>
    </div>
  `).join('') + `<p class="install-guide__note">安装后可全屏运行、离线开玩。iPhone 上首次启动请轻触一下屏幕，音频会自动就绪。</p>`;
  openSheet('#sheet-install');
}

async function tryInstall() {
  if (pendingInstall) {
    try {
      pendingInstall.prompt();
      const choice = await pendingInstall.userChoice;
      pendingInstall = null;
      if (choice.outcome === 'accepted') {
        toast('正在安装…');
        haptic('ui');
      }
      return;
    } catch (e) { /* fall through */ }
  }
  showInstallGuide();
}

/* ---------------- 屏幕方向提示 ---------------- */
function syncRotateHint() {
  const hint = $('#rotate-hint');
  if (!hint) return;
  const landscape = window.innerWidth > window.innerHeight && window.innerHeight < 480;
  hint.hidden = !(landscape && current.view === 'game');
}

/* ---------------- 事件绑定 ---------------- */
function bindEvents() {
  // 全局手势解锁音频（所有交互的捕获阶段）
  const unlockOnce = () => {
    armAudio();
    window.removeEventListener('pointerdown', unlockOnce, true);
    window.removeEventListener('touchend', unlockOnce, true);
    window.removeEventListener('click', unlockOnce, true);
    window.removeEventListener('keydown', unlockOnce, true);
  };
  window.addEventListener('pointerdown', unlockOnce, true);
  window.addEventListener('touchend', unlockOnce, true);
  window.addEventListener('click', unlockOnce, true);
  window.addEventListener('keydown', unlockOnce, true);

  // 主题
  const toggleTheme = () => {
    const resolved = document.documentElement.getAttribute('data-theme');
    const next = resolved === 'light' ? 'dark' : 'light';
    settings = store.applySettings({ theme: next });
    applyTheme(next);
    sfx.ui();
    haptic('ui');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', THEME_META[next]);
  };
  $('#btn-theme').addEventListener('click', toggleTheme);
  $('#btn-world-theme').addEventListener('click', toggleTheme);

  // 首页
  $('#btn-continue').addEventListener('click', e => {
    armAudio();
    const wi = Number(e.currentTarget.dataset.world || 0);
    const li = Number(e.currentTarget.dataset.level || 0);
    sfx.ui();
    haptic('ui');
    startLevel(wi, li);
  });
  $('#btn-endless').addEventListener('click', () => {
    armAudio();
    sfx.ui(); haptic('ui');
    startEndless();
  });
  $('#btn-howto').addEventListener('click', () => { sfx.ui(); openSheet('#sheet-howto'); });
  $('#btn-howto-close').addEventListener('click', () => { sfx.ui(true); closeSheet('#sheet-howto'); });
  $('#btn-install-inline').addEventListener('click', () => { sfx.ui(); tryInstall(); });
  $('#btn-settings').addEventListener('click', () => { sfx.ui(); syncSettingsUI(); openSheet('#sheet-settings'); });
  $('#btn-settings-close').addEventListener('click', () => { sfx.ui(true); closeSheet('#sheet-settings'); });
  $('#btn-world-back').addEventListener('click', () => {
    sfx.ui(true);
    document.documentElement.removeAttribute('data-world');
    renderHome();
    setView('home');
    sfx.setTheme('menu');
    window.scrollTo(0, 0);
  });

  // 设置
  $$('#seg-theme button').forEach(b => {
    b.addEventListener('click', () => {
      settings = store.applySettings({ theme: b.dataset.value });
      syncSettingsUI();
      applyAudioSettings();
      sfx.ui();
    });
  });
  const toggleSwitch = (id, key) => {
    $(id).addEventListener('click', () => {
      settings = store.applySettings({ [key]: !settings[key] });
      applyAudioSettings();
      syncSettingsUI();
      syncPauseToggles();
      if (key === 'music' && settings.music) sfx.startMusic(currentTheme());
      sfx.ui();
    });
  };
  toggleSwitch('#sw-sound', 'sound');
  toggleSwitch('#sw-music', 'music');
  toggleSwitch('#sw-haptics', 'haptics');
  toggleSwitch('#sw-motion', 'reduceMotion');

  $('#btn-install').addEventListener('click', () => { sfx.ui(); tryInstall(); });
  $('#btn-install-close').addEventListener('click', () => { sfx.ui(true); closeSheet('#sheet-install'); });
  $('#btn-install-done').addEventListener('click', () => { sfx.ui(true); closeSheet('#sheet-install'); });

  $('#btn-reset').addEventListener('click', () => {
    if (confirm('确定要清除所有进度与纪录吗？此操作不可撤销。')) {
      save = store.resetProgress();
      renderHome();
      syncSettingsUI();
      toast('进度已清除');
      sfx.ui();
    }
  });

  // 暂停
  $('#btn-pause').addEventListener('click', () => {
    if (!game) return;
    game.pause();
    sfx.stopMusic();
    sfx.duck(true);
    haptic('ui');
  });
  $('#btn-resume').addEventListener('click', async () => {
    // 同步手势栈：ensureRunning 内部的 resume 在这一帧就发出
    sfx.unlock();
    sfx.resetOutput();
    sfx.startMusic(currentTheme());
    closeSheet('#sheet-pause');
    if (game) game.resume();
    const ok = await sfx.ensureRunning();
    if (!ok) {
      $('#pause-sub').textContent = '轻触屏幕任意位置即可恢复声音。';
    }
  });
  $('#btn-restart').addEventListener('click', () => {
    // 关键：暂停时 duck 过音乐，重开本局前必须解锁并复位输出，
    // 否则会整局没有声音（旧版 bug）。
    sfx.unlock();
    sfx.resetOutput();
    sfx.ui();
    closeSheet('#sheet-pause', true);
    disposeGame();
    if (current.mode === 'endless') startEndless();
    else startLevel(current.world, current.level);
  });
  $('#btn-quit').addEventListener('click', () => {
    sfx.ui(true);
    sfx.resetOutput();
    closeSheet('#sheet-pause', true);
    exitGame();
  });
  $('#btn-pause-sound').addEventListener('click', () => {
    settings = store.applySettings({ sound: !settings.sound });
    applyAudioSettings();
    syncSettingsUI();
    syncPauseToggles();
    sfx.ui();
  });
  $('#btn-pause-music').addEventListener('click', () => {
    settings = store.applySettings({ music: !settings.music });
    applyAudioSettings();
    syncSettingsUI();
    syncPauseToggles();
    if (settings.music) sfx.startMusic(currentTheme());
    sfx.ui();
  });

  // 结算
  $('#btn-next').addEventListener('click', () => {
    sfx.resetOutput();
    sfx.ui();
    const act = resultCtx && resultCtx.nextAction;
    closeSheet('#sheet-result', true);
    document.body.classList.remove('is-locked');
    if (!resultCtx) { exitGame(); return; }
    if (act === 'next' && resultCtx.kind === 'level') {
      const { wi, li } = resultCtx;
      disposeGame();
      startLevel(wi, li + 1);
    } else if (act === 'retry' && resultCtx.kind === 'level') {
      disposeGame();
      startLevel(resultCtx.wi, resultCtx.li);
    } else if (act === 'next-world' && resultCtx.kind === 'level') {
      disposeGame();
      enterWorld(resultCtx.wi + 1);
    } else if (act === 'endless-retry') {
      disposeGame();
      startEndless();
    } else if (act === 'world') {
      exitGame();
    } else {
      exitGame();
    }
  });
  $('#btn-result-retry').addEventListener('click', () => {
    sfx.resetOutput();
    sfx.ui();
    closeSheet('#sheet-result', true);
    document.body.classList.remove('is-locked');
    disposeGame();
    if (current.mode === 'endless' || (resultCtx && resultCtx.kind === 'endless')) startEndless();
    else if (resultCtx && resultCtx.kind === 'level') startLevel(resultCtx.wi, resultCtx.li);
    else exitGame();
  });
  $('#btn-result-home').addEventListener('click', () => {
    sfx.resetOutput();
    sfx.ui(true);
    closeSheet('#sheet-result', true);
    document.body.classList.remove('is-locked');
    disposeGame();
    renderHome();
    setView('home');
    document.documentElement.removeAttribute('data-world');
    sfx.setTheme('menu');
    sfx.startMusic('menu');
  });

  // 点击遮罩关闭
  sheetIds.forEach(sel => {
    const layer = $(sel);
    layer.addEventListener('click', e => {
      if (e.target !== layer) return;
      if (sel === '#sheet-settings' || sel === '#sheet-howto' || sel === '#sheet-install') {
        closeSheet(sel);
      } else if (sel === '#sheet-pause') {
        $('#btn-resume').click();
      }
    });
  });

  // 键盘：空格暂停 / Esc 关闭
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      const open = sheetIds.find(s => !$(s).hidden);
      if (open) {
        if (open === '#sheet-pause') $('#btn-resume').click();
        else if (open !== '#sheet-result') closeSheet(open);
      }
      return;
    }
    if ((e.key === ' ' || e.code === 'Space') && current.view === 'game') {
      const pauseOpen = !$('#sheet-pause').hidden;
      if (pauseOpen) { e.preventDefault(); $('#btn-resume').click(); }
      else if (game && game.state === 'playing') { e.preventDefault(); $('#btn-pause').click(); }
    }
  });

  // 系统主题变化
  const mq = window.matchMedia('(prefers-color-scheme: light)');
  const onChange = () => { if (settings.theme === 'auto') applyTheme('auto'); };
  if (mq.addEventListener) mq.addEventListener('change', onChange);
  else if (mq.addListener) mq.addListener(onChange);

  // 前后台
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) {
      if (game && (game.state === 'playing' || game.state === 'countdown')) {
        game.pause();
        $('#pause-score').textContent = Math.round(game.score);
        $('#pause-combo').textContent = game.maxCombo;
        $('#pause-sliced').textContent = game.sliced;
        syncPauseToggles();
        if ($('#sheet-pause').hidden) openSheet('#sheet-pause');
        $('#pause-sub').textContent = '已经帮你暂停了。轻触继续回到果园。';
      }
      await sfx.handleHidden();
    } else {
      // 回前台：先尝试自动恢复音频（iOS 若不许可，会在暂停面板提示一次轻触）
      const ok = await sfx.handleVisible();
      if (!ok) {
        const pauseSheet = $('#sheet-pause');
        if (pauseSheet && !pauseSheet.hidden) {
          $('#pause-sub').textContent = '轻触「继续」以恢复声音。iOS 会暂停后台音频。';
        } else {
          showResumeHint(true);
        }
      } else if (game && game.state === 'paused') {
        sfx.duck(true);
      } else {
        sfx.resetOutput();
      }
    }
  });

  // 触摸时若提示恢复声音，轻触即恢复
  document.addEventListener('pointerdown', async e => {
    const hint = $('#pause-hint');
    if (hint && !hint.hidden) {
      hint.hidden = true;
      sfx.unlock();
      sfx.duck(!!(game && game.state === 'paused'));
      sfx.startMusic(currentTheme());
      await sfx.ensureRunning();
    }
    // iOS 从后台回来后的任意手势都顺手恢复一次音频
    if (sfx.ctx && sfx.ctx.state !== 'running') {
      sfx.unlock();
      if (!(game && game.state === 'paused')) sfx.startMusic(currentTheme());
    }
  }, true);

  // 首次用户手势后清理安装提示等
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    pendingInstall = e;
    syncInstallUI();
  });
  window.addEventListener('appinstalled', () => {
    pendingInstall = null;
    toast('已安装，欢迎回到果园');
    syncInstallUI();
  });

  // iOS 部分版本不触发 visibilitychange，补充 pagehide/pageshow
  window.addEventListener('pagehide', () => {
    if (game && (game.state === 'playing' || game.state === 'countdown')) {
      game.pause();
      if ($('#sheet-pause').hidden) {
        $('#pause-score').textContent = Math.round(game.score);
        $('#pause-combo').textContent = game.maxCombo;
        $('#pause-sliced').textContent = game.sliced;
        syncPauseToggles();
        openSheet('#sheet-pause');
      }
    }
    sfx.handleHidden();
  });
  window.addEventListener('pageshow', e => {
    if (e.persisted) sfx.handleVisible();
  });

  window.addEventListener('resize', syncRotateHint, { passive: true });
  window.addEventListener('orientationchange', () => setTimeout(syncRotateHint, 220), { passive: true });

  // 网络状态
  window.addEventListener('offline', () => toast('已离线，仍可继续游玩'));
  window.addEventListener('online', () => {});
}

/* ---------------- Service Worker ---------------- */
function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && location.hostname !== 'localhost' && !/^127\./.test(location.hostname)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).then(reg => {
      const offer = () => {
        if (reg.waiting && navigator.serviceWorker.controller) {
          toast('新版本已就绪，重新打开后生效', 3200);
          reg.waiting.postMessage('skip-waiting');
        }
      };
      offer();
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        if (!w) return;
        w.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) offer();
        });
      });
    }).catch(() => {});
  });
}

/* ---------------- 启动 ---------------- */
function boot() {
  const loaded = store.load();
  save = loaded.save;
  settings = loaded.settings;
  applyTheme(settings.theme);
  applyAudioSettings();
  syncSettingsUI();
  bindEvents();
  renderHome();

  let progress = 0;
  const hint = $('#boot-hint');
  const fill = $('#boot-bar i');
  const hints = ['正在磨刀…', '正在挑选水果…', '正在铺开果园的晨光…'];
  let hi = 0;
  const tick = setInterval(() => {
    progress = Math.min(1, progress + 0.18 + Math.random() * 0.16);
    if (fill) fill.style.width = Math.round(progress * 100) + '%';
    if (progress > 0.55 && hi < hints.length - 1) {
      hi++;
      if (hint) hint.textContent = hints[hi];
    }
    if (progress >= 1) {
      clearInterval(tick);
      setTimeout(enterApp, 240);
    }
  }, 130);
  // 兜底：1.6 秒内必定进入，避免任何环境卡在启动页
  setTimeout(() => { if (current.view === 'boot') { clearInterval(tick); enterApp(); } }, 1600);
}

function enterApp() {
  if (current.view !== 'boot') return;
  setView('home');
  document.body.classList.remove('is-locked');
  renderHome();
  const g = setupGame();
  try { g.drawIdleScene(0); } catch (e) {}
  // 检测是否需要提示声音
  setTimeout(() => {
    if (!settings.seenIntro) {
      settings = store.applySettings({ seenIntro: true });
    }
  }, 400);
  if (window.matchMedia('(display-mode: standalone)').matches && !settings._welcomeShown) {
    toast('欢迎打开「果刃」', 2600);
  }
  syncInstallUI();
  handleLaunchLink();
}

function handleLaunchLink() {
  if (window.innerWidth > window.innerHeight && window.innerHeight < 480) {
    setTimeout(syncRotateHint, 800);
  }
  let params;
  try { params = new URLSearchParams(location.search); } catch (e) { return; }
  const play = params.get('play');
  if (!play) return;
  try { history.replaceState(null, '', location.pathname); } catch (e) {}
  if (play === 'endless') {
    startEndless();
  } else {
    const next = nextPlayable(save);
    startLevel(next.wi, next.li);
  }
}

// 防止 iOS 双击缩放 / 长按菜单
document.addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });

boot();
registerSW();

// 开发/测试钩子
window.Fruitblade = {
  get game() { return game; },
  get save() { return save; },
  get settings() { return settings; },
  get sfx() { return sfx; },
  startLevel, startEndless, enterWorld, enterApp,
  setTheme: t => { settings = store.applySettings({ theme: t }); applyTheme(t); },
  openSettings: () => { syncSettingsUI(); openSheet('#sheet-settings'); },
  toast,
  state: () => ({ view: current.view, mode: current.mode, world: current.world, level: current.level, gameState: game ? game.state : null }),
};
