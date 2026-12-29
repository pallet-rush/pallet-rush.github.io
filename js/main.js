// Einstieg: verbindet Spielstand, Menüs, Spiellogik und Darstellung.

import { VERSION } from './version.js';
import { LEVELS } from './data/levels.js';
import { Game } from './core/model.js';
import { solve } from './core/solver.js';
import { hasMechanic } from './core/generator.js';
import { makeRng } from './core/rng.js';
import { DIRS } from './core/constants.js';
import { GameView } from './render/view.js';
import { WORLD_SIZE } from './render/themes.js';
import { loadSave, writeSave } from './save.js';
import { t, setLang, detectLang, applyTexts, getLang } from './i18n.js';
import { sfx, vibrate, unlockAudio, configureAudio, suspendAudio } from './audio.js';
import { LiveLink, newCode, validCode } from './net/live.js';
import { startMenuLife } from './menu-life.js';
import { levelSig, packGame, unpackGame, storeRun, clearRun, loadRun } from './run.js';

// Bonus-Items: Freischalt-Level und Münzpreis (siehe DESIGN.md).
export const BOOSTERS = [
  // Preise ab v1.1.3 (vorher 900/400/550/700, die Level sind sehr schwer geworden):
  // Kran < Gabelstapler < Extra-Rampe < Umsortieren (der stärkste Joker)
  { key: 'ramp', unlock: 10, price: 500 },
  { key: 'shuffle', unlock: 20, price: 650 },
  { key: 'crane', unlock: 30, price: 300 },
  { key: 'forklift', unlock: 40, price: 400 },
  // Ab v1.1.5: letzten Zug zurücknehmen (billigster Joker)
  { key: 'undo', unlock: 5, price: 250 },
];
// Erstes Level jeder neuen Mechanik
// Ab v1.1.0 neuer Zeitplan (wie js/data/levelplan.js): bis Level 100 alle 20 Level eine neue
// Mechanik, bis 500 alle 50, danach alle 100. Level-Typen und Abschlusslevel extra.
const MECH_INTRO = {
  21: 'hidden', 41: 'gate', 61: 'barrier', 81: 'rush',
  101: 'trailer', 151: 'chain', 201: 'covered', 251: 'turntable', 301: 'special', 351: 'cool', 401: 'light', 451: 'convoy',
  501: 'chameleon', 601: 'pause', 701: 'sweeper', 801: 'zone', 901: 'tanker',
  1001: 'cold', 1101: 'door', 1201: 'customs', 1301: 'maint', 1401: 'flip', 1501: 'paint', 1601: 'rampcolor', 1701: 'tow', 1801: 'wide', 1901: 'fresh',
  20: 'final', 123: 'timer', 173: 'narrow', 225: 'bulk', 327: 'night', 437: 'precise',
};
// ab v0.7.3 weniger (vorher 50/25/10), dafür +1 Münze pro Kombo
// ab v1.0.0 nochmals weniger (vorher 30/10/5, Kombo-Münzen unbegrenzt)
const REWARD = { win: 20, firstTry: 5, replay: 2 };
const COMBO_COIN = 1;
const COMBO_COIN_MAX = 5; // höchstens so viele Kombo-Münzen pro Level
// Schwierigkeit: folgt dem Levelplan (js/data/levelplan.js): Das 10. Level jeder Welt
// ist ein Boss-Level (am wenigsten Spielraum), das 6. ist knackig. Schwere Level geben mehr Münzen.
const DIFF_MULT = { normal: 1, hard: 1.5, vhard: 2 };
const TICKETS = { normal: 0, hard: 0, vhard: 1 };
export function difficulty(n) {
  if (n >= 20 && n % 10 === 0) return 'vhard';
  if (n === 10 || (n > 10 && n % 10 === 6)) return 'hard';
  return 'normal';
}
const diffBadge = (d) => (d === 'normal' ? '' : `<span class="diff-badge ${d}">${t(d)}</span>`);
const DEV = new URLSearchParams(location.search).has('dev');

const $ = (s) => document.querySelector(s);

// iOS-Homescreen-App: Dort ist der Bereich für feste Elemente (position: fixed,
// 100dvh) teils um die Statusleiste kürzer als der Bildschirm; unten bleibt dann
// ein Streifen. Wir messen die echte Höhe eines festen Elements, vergleichen sie
// mit Fenster- und Bildschirmhöhe und gleichen die Lücke per CSS-Variablen aus.
let vgap = 0;
let appH = window.innerHeight;
const vpProbe = document.createElement('div');
vpProbe.style.cssText = 'position:fixed;left:0;top:0;bottom:0;width:1px;visibility:hidden;pointer-events:none';
document.documentElement.appendChild(vpProbe);
const vpDiag = {};
function fixViewportGap() {
  // Homescreen-App: je nach iOS-Version „standalone“ oder „fullscreen“ (Manifest)
  const mode = ['fullscreen', 'standalone', 'minimal-ui'].find((m) => window.matchMedia?.(`(display-mode: ${m})`).matches) || 'browser';
  const standalone = navigator.standalone === true || mode !== 'browser';
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const portrait = window.innerHeight >= window.innerWidth;
  const fixedH = vpProbe.getBoundingClientRect().height || window.innerHeight;
  let full = Math.max(fixedH, window.innerHeight);
  // Früher: Lücke bis zur Bildschirmhöhe aufgefüllt. Unter iOS 26 ist die Webansicht
  // selbst zu kurz – darunter wird nicht gezeichnet, Boni/Fußzeile rutschten ins Unsichtbare.
  void standalone; void ios; void portrait;
  const gap = full - fixedH;
  vgap = gap > 0 && gap < 120 ? Math.round(gap) : 0;
  appH = fixedH + vgap;
  Object.assign(vpDiag, {
    mode, ns: navigator.standalone, ios, w: window.innerWidth, ih: window.innerHeight, fix: Math.round(fixedH),
    vv: Math.round(window.visualViewport?.height || 0), ch: document.documentElement.clientHeight,
    sh: screen.height, gap: vgap,
  });
  const st = document.documentElement.style;
  st.setProperty('--vgap', vgap + 'px');
  st.setProperty('--app-h', appH + 'px');
}
fixViewportGap();
window.addEventListener('resize', fixViewportGap);

// Hoch- oder Querformat: der Spieler dreht einfach das Gerät.
// Im Querformat liegt der Hof rechts neben der Fabrik, die Boni stehen am rechten Rand.
const isLand = () => window.innerWidth > window.innerHeight * 1.15;
function applyOrient() {
  document.body.classList.toggle('land', isLand());
}
applyOrient();
window.addEventListener('resize', applyOrient);
const safeProbe = document.createElement('div');
safeProbe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;'
  + 'padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
document.documentElement.appendChild(safeProbe);
function safeArea() {
  const cs = getComputedStyle(safeProbe);
  return { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
}
// Nach dem Drehen immer neu messen (nicht nur, wenn sich die Lücke ändert): sonst
// bleiben Leinwand und Ränder auf der alten Ausrichtung und Tipps treffen daneben.
// iOS (v. a. Homescreen-App) behält nach dem Zurückdrehen teils einen unsichtbaren
// Scroll-Versatz oder eine veraltete Trefferfläche: Bild und Tipps passen dann nicht
// mehr zusammen. Deshalb nach jedem Drehen auf 0 scrollen und die Leinwand einmal
// aus- und wieder einblenden, damit WebKit ihre Lage neu berechnet (ab v0.7.4).
function unshift() {
  if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
  const se = document.scrollingElement || document.documentElement;
  if (se.scrollTop || se.scrollLeft) { se.scrollTop = 0; se.scrollLeft = 0; }
  if (document.body.scrollTop) document.body.scrollTop = 0;
}
function reflowCanvas() {
  const c = document.getElementById('game');
  if (!c) return;
  c.style.display = 'none';
  void c.offsetHeight;
  c.style.display = '';
}
const refit = () => { unshift(); fixViewportGap(); applyOrient(); window.__prView?.resize(); if (typeof game !== 'undefined' && game) measureInsets(); };
let lastLand = null;
function afterTurn() {
  const land = isLand();
  const turned = lastLand !== null && land !== lastLand;
  lastLand = land;
  refit();
  if (turned) { reflowCanvas(); [150, 400, 900].forEach((ms) => setTimeout(() => { unshift(); refit(); }, ms)); }
}
window.addEventListener('orientationchange', () => { setTimeout(afterTurn, 300); setTimeout(refit, 800); });
window.addEventListener('resize', afterTurn);
window.addEventListener('scroll', unshift, { passive: true });
window.visualViewport?.addEventListener('resize', () => setTimeout(afterTurn, 50));
window.visualViewport?.addEventListener('scroll', unshift);
window.addEventListener('pageshow', () => setTimeout(refit, 50));
setTimeout(refit, 600);
setTimeout(refit, 2000);

let save = loadSave();
// Ab v1.1.7 tragen die Paletten für Chamäleons ein Zeichen in der Schlange: Erklärung einmal neu zeigen
if (save.seenTips.m_chameleon && !save.seenTips.cham117) { delete save.seenTips.m_chameleon; save.seenTips.cham117 = true; }
setLang(save.settings.lang || detectLang());
configureAudio(save.settings);

const view = new GameView($('#game'), {
  onTap: handleTap,
  onDockTap: handleDockTap,
  onWon: handleWon,
  onLost: handleLost,
  onRampsChanged: updateWarn,
  onDepart: () => { updateProgress(); updateGuide(); },
});
window.__prView = view;

let game = null;
let lvTimer = null; // Zeitlimit des aktuellen Levels (ab v0.8.0)
let levelNo = 1;
let hintShown = false;
let warnOn = false;
let pending = false; // Bonus wartet auf Ende der Animationen
let wonHandled = false; // Sieg schon gemeldet (gegen doppelte Belohnung)
let undoSnap = null;    // Spielstand vor dem letzten Zug (Joker „1 Zug zurück“)
let hist = [];           // Spielstände vor jedem Zug (Analyse nach einer Niederlage)
let selecting = null; // 'crane' | 'forklift'
let attempt = 1;      // Versuch im aktuellen Level (für Sterne)
let usedBoosters = 0; // eingesetzte Boni im aktuellen Versuch (Erfolg „ohne Bonus“)
let dailyRun = null;  // Tageslevel (ab v0.9.0): { day, src, lv }
let playClock = null; // Spielzeit für die Zeit-Sterne: { ms, last, started }
// Duell: { level, opp: { n, t, m, code } | null, t0, time, timer }
let duel = null;
// Live-Duell: { link, code, host, opp: { n, max }, round, ready, myTime, oppTime, oppProg, over, countdown }
let live = null;
// Koop (ab v0.7.0): { me: 0 Gastgeber | 1 Gast, round, owner: Int8Array, over }
let coop = null;

// ---------- Menü ----------
function showMenu() {
  saveRun();
  if (game) fadeScreen();
  stopLevelTimer();
  game = null;
  dailyRun = null;
  endDuel();
  hideBanner();
  view.setInsets(0, 0);
  view.setGame(null);
  $('#menu').classList.remove('hidden');
  $('#hud').classList.add('hidden');
  $('#boosters').classList.add('hidden');
  $('#warn').classList.add('hidden');
  hideToast();
  hideModal();
  refreshMenu();
}

function refreshMenu() {
  applyTexts();
  $('#menu-coins').textContent = save.coins;
  const nextLv = Math.min(save.level, LEVELS.length);
  $('#play-level').textContent = `${t('level')} ${nextLv}`;
  $('.play-label').textContent = t(runFor(nextLv) ? 'goOn' : 'play');
  $('#version').textContent = 'v' + VERSION;
  refreshWheelBadge();
  refreshQuizBadge();
  refreshDailyLvBadge();
  refreshAchBadge();
  menuDaytime();
}

// ---------- Angefangenes Level fortsetzen (ab v1.1.8) ----------
// Nach jedem Zug und jedem Joker gesichert, nach Sieg, Niederlage oder Neustart gelöscht.
// Nicht in Duell und Koop.
function saveRun() {
  if (!game || duel || coop) return;
  const kind = dailyRun ? 'daily' : 'level';
  if (game.status !== 'playing') { clearRun(kind); return; }
  if (!game.moves && !usedBoosters) return;
  tickPlayClock();
  storeRun(kind, {
    n: levelNo, sig: levelSig(game.level), g: packGame(game), undo: undoSnap && packGame(undoSnap),
    attempt, usedBoosters, ms: playClock?.ms || 0, left: lvTimer?.left, miss: lvMiss?.left, combos: view.comboCount || 0,
  });
}
// Passender gesicherter Stand für Level n (oder das Tageslevel), sonst null
function runFor(n, lv = null) {
  const run = loadRun(lv ? 'daily' : 'level');
  const cur = lv || LEVELS[n - 1];
  return run && cur && run.n === n && run.g && run.sig === levelSig(cur) ? run : null;
}
const playLevel = (n) => startLevel(n, null, runFor(n));
document.addEventListener('visibilitychange', () => { if (document.hidden) saveRun(); });
window.addEventListener('pagehide', () => saveRun());

// ---------- Level ----------
function startLevel(n, lvObj = null, run = null) {
  if (!lvObj) dailyRun = null;
  hideModal();
  hideToast();
  if (n > LEVELS.length) {
    showDialog({ title: '🎉', text: t('allDone'), actions: [{ label: t('menu'), cls: 'primary', fn: showMenu }] });
    return;
  }
  if (!game) fadeScreen();
  attempt = n === levelNo && game && game.status !== 'won' ? attempt + 1 : 1;
  usedBoosters = 0;
  levelNo = n;
  game = new Game(lvObj || LEVELS[n - 1]);
  undoSnap = null;
  if (run) {
    try {
      undoSnap = run.undo ? unpackGame(new Game(game.level), run.undo) : null;
      unpackGame(game, run.g);
      attempt = run.attempt || 1;
      usedBoosters = run.usedBoosters || 0;
    } catch { run = null; undoSnap = null; game = new Game(game.level); }
  }
  if (!run) {
    markChamPallets(game);
    if (!duel && !coop && loadRun(dailyRun ? 'daily' : 'level')?.n === n) clearRun(dailyRun ? 'daily' : 'level');
  }
  playClock = { ms: run?.ms || 0, last: 0, started: false };
  pending = false;
  wonHandled = false;
  hist = [];
  setSelecting(null);
  $('#menu').classList.add('hidden');
  $('#hud').classList.remove('hidden');
  $('#boosters').classList.remove('hidden');
  document.body.classList.toggle('duel-mode', !!duel || !!coop);
  document.body.classList.toggle('coop-mode', !!coop);
  $('#hud-duel').classList.toggle('hidden', !duel);
  if (duel && !(duel.live && duel.t0)) resetDuelClock();
  setupLevelTimer();
  setupMiss();
  if (run && lvTimer && run.left > 0) lvTimer.left = run.left;
  if (run && lvMiss && run.miss >= 0) { lvMiss.left = run.miss; $('#hud-time').textContent = String(run.miss); }
  setHudLevel();
  updateHudStars();
  updateCoins();
  refreshBoosters();
  measureInsets();
  if (run) {
    view.symbols = save.settings.symbols;
    view.restore(game);
    view.comboCount = run.combos || 0;
  } else view.setGame(game, { symbols: save.settings.symbols });
  updateGuide();
  warnOn = false;
  $('#warn').classList.add('hidden');
  if (!run) save.stats.played++;
  writeSave(save);
  hintShown = false;
  updateProgress();
  if (coop) { setupCoopLevel(); return; }
  if (duel?.live) return;
  if (run) toast(fill(t('goOnToast'), { n: game.moves }), 2200);
  if (dailyRun) { showBanner(n); return; }
  showIntros(n);
}

function setHudLevel() {
  const d = difficulty(levelNo);
  const el = $('#hud-level');
  el.className = 'hud-level ' + d;
  el.innerHTML = coop
    ? `<span class="duel-tag coop">${t('coopHud')}</span>${t('level')} ${levelNo}`
    : duel
    ? `<span class="duel-tag">${t('duelHud')}</span>${t('level')} ${levelNo}`
    : dailyRun
    ? `<span class="lv-cal"></span>${t('dailyLvTitle')}`
    : `${d === 'normal' ? '' : `<span class="lv-diff ${d}"></span>`}${t('level')} ${levelNo}`;
  el.title = d === 'normal' ? '' : t(d);
}

// Fortschritt: abgefahrene LKWs / alle LKWs (nur lesend aus Spiel und Ansicht)
let progShown = -1;
function updateProgress() {
  if (!game) return;
  const total = game.trucks.length || 1;
  const done = Math.min(total, view.departedShown());
  const pct = Math.round((done / total) * 100);
  const bar = $('#hud-progress');
  bar.setAttribute('aria-valuenow', pct);
  bar.firstElementChild.style.width = pct + '%';
  bar.classList.toggle('full', done >= total);
  if (done > progShown && progShown >= 0) {
    bar.classList.remove('tick');
    void bar.offsetWidth;
    bar.classList.add('tick');
  }
  progShown = done;
  if (duel?.live && live?.link) live.link.send({ type: 'prog', done, total, st: game.status });
}

// Animiertes „Level N“-Banner beim Start
let bannerTimer = null;
function showBanner(n) {
  const d = difficulty(n);
  const el = $('#level-banner');
  el.className = 'level-banner ' + d;
  const ty = dailyRun ? LEVELS[n - 1]?.type : (LEVELS[n - 1]?.type || (n % WORLD_SIZE === 0 ? 'final' : null));
  const tag = ty ? `<span class="lb-type ${ty}">${t('type_' + ty)}</span>` : '';
  el.innerHTML = `<div class="lb-inner"><b>${dailyRun ? t('dailyLvTitle') : `${t('level')} ${n}`}</b>${tag}${d === 'normal' ? '' : `<span class="lb-diff">${t(d)}</span>${dailyRun ? `<small><span class="ticket"></span>+1 ${t('ticketWord')}</small>` : `<small>${t('hardBonus')} <span class="coin small"></span>×${DIFF_MULT[d]}</small>`}`}</div>`;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(hideBanner, d === 'normal' ? 1500 : 2200);
  if (d !== 'normal') sfx.warn();
}
// Ab v0.7.6: Ein zweiter Aufruf während des Ausblendens bricht das Verstecken nicht
// mehr ab (vorher blieb das Banner dann stehen, v. a. bei schweren Leveln).
function hideBanner() {
  const el = $('#level-banner');
  if (el.classList.contains('hidden')) { clearTimeout(bannerTimer); return; }
  if (el.classList.contains('out')) return; // Verstecken läuft schon
  clearTimeout(bannerTimer);
  el.classList.add('out');
  bannerTimer = setTimeout(() => el.classList.add('hidden'), 260);
}

// Kurze Überblendung beim Wechsel Menü <-> Spiel
function fadeScreen() {
  const f = $('#fader');
  f.classList.remove('go');
  void f.offsetWidth;
  f.classList.add('go');
}

// Erklärfenster: neue Mechanik, neuer Bonus (jeweils nur einmal).
function showIntros(n) {
  const queue = [];
  const mech = MECH_INTRO[n];
  if (mech && !save.seenTips['m_' + mech]) queue.push({ key: 'm_' + mech, title: t('newMech'), text: t('mech_' + mech), spot: mechSpot(mech) });
  // Ab v1.1.2: Wer das Einführungslevel übersprungen hat (z. B. weil es vor dem Update schon
  // geschafft war), bekommt die Erklärung beim ersten Level, in dem die Mechanik vorkommt.
  const lv = LEVELS[n - 1];
  if (lv) {
    const found = MECHS.filter((m) => hasMechanic(lv, m));
    if (lv.type) found.push(lv.type);
    for (const m of found) {
      if (m === mech || mechIntroAt(m) > n || save.seenTips['m_' + m]) continue;
      queue.push({ key: 'm_' + m, title: t('newMech'), text: t('mech_' + m), spot: mechSpot(m) });
    }
  }
  for (const b of BOOSTERS) {
    if (b.unlock === n && !save.seenTips['b_' + b.key]) {
      queue.push({ key: 'b_' + b.key, title: t('boosterNew'), text: `${t('bdesc_' + b.key)}`, extra: `<img class="reward-ico" src="assets/boosters/${b.key}.png" alt=""><div class="reward">${t('booster_' + b.key)} <small>${t('boosterFree')}</small></div>` });
    }
  }
  const next = () => {
    const tip = queue.shift();
    view.setSpot(null);
    if (!tip) {
      hideModal();
      if (levelNo !== n || !game) return;
      showBanner(n);
      if (n === 1) setTimeout(() => { if (game && levelNo === 1 && game.moves === 0) { hintShown = true; toast(t('tutorial1'), 4000); } }, 1300);
      return;
    }
    save.seenTips[tip.key] = true;
    writeSave(save);
    let cls = '';
    if (tip.spot) {
      view.setSpot({ ...tip.spot, dim: true });
      const sp = view.spotScreen();
      cls = 'coach ' + (sp && sp.y > window.innerHeight * 0.5 ? 'coach-top' : 'coach-bottom');
    }
    showDialog({ title: tip.title, text: tip.text, html: tip.extra || '', cls, actions: [{ label: t('gotIt'), cls: 'primary', fn: () => { const sp = tip.spot; next(); if (sp && !queue.length) view.setSpot({ ...sp, dim: false, ms: 2600 }); } }] });
  };
  next();
}

function measureInsets() {
  applyOrient();
  const hud = $('#hud').getBoundingClientRect();
  const b = $('#boosters').getBoundingClientRect();
  if (isLand()) {
    const sa = safeArea();
    const right = duel || coop ? sa.r + 6 : Math.max(0, window.innerWidth - b.left);
    view.setInsets(hud.bottom, sa.b + 4, sa.l + 4, right);
  } else {
    view.setInsets(hud.bottom, appH - b.top);
  }
}

function updateCoins() {
  $('#hud-coins').textContent = save.coins;
  $('#menu-coins').textContent = save.coins;
}

function canAct() {
  if (duel?.live && (!live || live.countdown || live.over)) return false;
  if (coop && (!live || coop.over)) return false;
  return game && game.status === 'playing' && !modalOpen() && !pending;
}

function handleTap(id) {
  if (!canAct()) return;
  unlockAudio();
  if (coop) { coopTap(id); return; }
  if (selecting === 'crane') {
    useCrane(id);
    return;
  }
  // Alle Buchten sichtbar belegt: LKW bleibt stehen (wie bei „Keine Rampe frei“)
  const tr0 = game.trucks[id];
  const two = tr0 && game.partner(tr0) ? 2 : 1;
  if (!view.canDispatch(two) && game.canExit(tr0)) {
    view.nudge(id, -1);
    sfx.noRamp();
    toast(t(two > 1 ? 'noRamp2' : 'noRamp'));
    return;
  }
  const snap = !coop && !duel ? game.clone() : null;
  const res = game.tap(id);
  if (res.ok) {
    undoSnap = snap;
    if (snap) hist.push({ g: snap, id });
    if (duel && !duel.t0) startDuelClock();
    if (lvTimer && !lvTimer.started) lvTimer.started = true;
    if (playClock && !playClock.started) { playClock.started = true; playClock.last = performance.now(); }
    if (hintShown) { hideToast(); hintShown = false; }
    updateGuide();
    hideBanner();
    sfx.tap();
    view.play(res.events);
    updateWarn();
    refreshBoosters();
    saveRun();
    return;
  }
  tapFeedback(id, res);
}

// Rückmeldung, wenn ein LKW nicht losfahren kann
function tapFeedback(id, res) {
  if (res.reason === 'blocked') {
    view.nudge(id, res.blocker, true);
    sfx.blocked();
    vibrate(15);
  } else if (res.reason === 'locked') {
    view.nudge(id, res.key);
    sfx.blocked();
    toast(t('locked2'));
  } else if (res.reason === 'noRamp' || res.reason === 'noRamp2') {
    view.nudge(id, -1);
    sfx.noRamp();
    toast(t(res.wide && res.reason === 'noRamp2' ? 'noRampWide' : res.reason));
  } else if (res.reason === 'red') {
    view.nudge(res.id ?? id, -1);
    sfx.blocked();
    toast(t('redLight'));
  } else if (res.reason === 'pause') {
    view.nudge(id, -1);
    sfx.blocked();
    toast(fill(t('pauseLeft'), { n: res.left }));
  } else if (res.reason === 'broken') {
    view.nudge(id, res.tow ?? -1);
    sfx.blocked();
    toast(t('brokenTruck'));
  } else if (res.reason === 'rampColor') {
    view.nudge(id, -1);
    sfx.noRamp();
    toast(t('rampColor'));
  }
  missTap(res.reason);
}

// ---------- Präzision (Level-Typ „precise“, ab v1.0.0) ----------
// Höchstens 3 Fehltipps (LKW kann nicht losfahren); der vierte kostet das Level.
const MISS_MAX = 3;
let lvMiss = null;
function setupMiss() {
  lvMiss = null;
  $('#hud-duel').classList.remove('miss-mode', 'miss-low');
  if (duel || coop || LEVELS[levelNo - 1]?.type !== 'precise' || dailyRun) return;
  lvMiss = { left: MISS_MAX };
  const hd = $('#hud-duel');
  hd.classList.remove('hidden', 'running', 'behind');
  hd.classList.add('miss-mode');
  $('#hud-time').textContent = String(lvMiss.left);
}
function missTap(reason) {
  if (!lvMiss || !game || game.status !== 'playing') return;
  if (reason !== 'blocked' && reason !== 'locked' && reason !== 'red' && reason !== 'pause' && reason !== 'broken') return;
  lvMiss.left--;
  const hd = $('#hud-duel');
  hd.classList.toggle('miss-low', lvMiss.left <= 1);
  hd.classList.remove('bump'); void hd.offsetWidth; hd.classList.add('bump');
  $('#hud-time').textContent = String(Math.max(0, lvMiss.left));
  vibrate(30);
  if (lvMiss.left < 0) {
    game.status = 'lost';
    handleLost('miss');
  } else toast(fill(t('missLeft'), { n: lvMiss.left }));
}

// Tutorial-Hand in den ersten Leveln: zeigt auf den nächsten LKW der Referenzlösung
const GUIDE_LEVELS = 2;
function updateGuide() {
  view.guideId = null;
  if (!game || coop || levelNo > GUIDE_LEVELS || game.status !== 'playing') return;
  if (save.levels[levelNo]?.won) return;
  const sol = LEVELS[levelNo - 1].sol || [];
  for (const id of sol) {
    const tr = game.trucks[id];
    if (!tr || tr.state !== 0) continue; // schon weg (nicht mehr im Hof)
    if (game.canExit(tr)) view.guideId = id;
    return;
  }
}

function handleDockTap(r) {
  if (!canAct() || selecting !== 'forklift') return;
  useForklift(r);
}

// Die frühere Einblendung „Nur noch 1 Rampe frei!“ (samt Warnton) ist abgeschaltet:
// Sie kam ständig und hat gestört. Die belegten Rampen sieht man ohnehin.
function updateWarn() {
  if (!warnOn) return;
  warnOn = false;
  $('#warn').classList.add('hidden');
}

function levelRecord(n) {
  if (!save.levels[n]) save.levels[n] = { won: false, fails: 0 };
  return save.levels[n];
}

function handleWon() {
  if (!game || wonHandled) return;
  wonHandled = true;
  setSelecting(null);
  if (coop) { coopEnd(true); return; }
  if (duel) { duelWon(); return; }
  const ms = stopPlayClock();
  noteWinStats();
  if (dailyRun) { dailyWon(ms); return; }
  const rec = levelRecord(levelNo);
  const firstWin = !rec.won;
  const firstTry = firstWin && rec.fails === 0;
  const diff = difficulty(levelNo);
  const combos = Math.min(COMBO_COIN_MAX, view.comboCount || 0);
  const reward = Math.round((firstWin ? REWARD.win + (firstTry ? REWARD.firstTry : 0) : REWARD.replay) * DIFF_MULT[diff]) + combos * COMBO_COIN;
  const coinsBefore = save.coins;
  rec.won = true;
  if (!rec.best || game.moves < rec.best) rec.best = game.moves;
  if (firstWin && usedBoosters === 0) save.stats.noBonus++;
  // Sterne nach Zeit (ab v0.9.0; vorher nach Bonus-Einsatz und Neustarts)
  const lims = starTimes(LEVELS[levelNo - 1]);
  const stars = starsFor(ms, lims);
  const newBest = rec.time != null && ms < rec.time;
  rec.time = Math.min(rec.time ?? Infinity, ms);
  rec.stars = Math.max(rec.stars || 0, stars);
  save.coins += reward;
  // Ticket fürs Glücksrad: erster Sieg in einem sehr schweren Level (ab v0.7.7 nur dort)
  const tickets = firstWin ? TICKETS[diff] : 0;
  save.wheel.tickets += tickets;
  save.stats.won++;
  if (levelNo >= save.level) save.level = levelNo + 1;
  save.maxLevel = Math.max(save.maxLevel, levelNo + 1);
  unlockBoosters();
  writeSave(save);
  $('#warn').classList.add('hidden');
  sfx.win();
  for (let k = 1; k <= stars; k++) setTimeout(() => sfx.coin(), 350 + k * 280);
  view.celebrate?.();
  updateProgress();
  setTimeout(checkAch, 2600);
  showDialog({
    title: t('won'),
    cls: 'win',
    html: `${winConfetti()}${winStarsHtml(stars)}<img class="result-art" src="assets/win.png" alt="">${timeLine(ms, stars, lims, newBest)}<div class="reward"><span class="coin"></span><span class="reward-num">+0</span>${firstTry ? ` <small>${t('firstTry')}</small>` : ''}${combos ? ` <small class="combo-tag">${fill(t('comboCoins'), { n: combos })}</small>` : ''}${diff !== 'normal' ? ` <small class="diff-tag ${diff}">${t(diff)} ×${DIFF_MULT[diff]}</small>` : ''}</div>${tickets ? `<div class="ticket-gain"><span class="ticket"></span>+${tickets} ${t(tickets > 1 ? 'ticketsWord' : 'ticketWord')}</div>` : ''}`,
    actions: [
      { label: t('next'), cls: 'primary pulse', fn: () => startLevel(levelNo + 1) },
      { label: t('menu'), fn: showMenu },
    ],
  });
  // Münzen zählen nach den Sternen hoch (Dialog und Münzanzeige)
  const num = $('#modal-panel .reward-num');
  setTimeout(() => {
    countUp(num, 0, reward, 900, (v) => '+' + v);
    countUp($('#hud-coins'), coinsBefore, save.coins, 900);
    countUp($('#menu-coins'), coinsBefore, save.coins, 900);
  }, 450 + stars * 280);
}

// Zahl animiert hochzählen (im Dialog mit leisem Münzklang)
function countUp(el, from, to, ms, fmt = (v) => String(v)) {
  if (!el) return;
  const t0 = performance.now();
  const loud = el.classList.contains('reward-num');
  let lastTick = 0;
  const step = (now) => {
    if (!el.isConnected) return;
    const k = Math.min(1, (now - t0) / ms);
    const e = 1 - Math.pow(1 - k, 3);
    el.textContent = fmt(Math.round(from + (to - from) * e));
    if (loud && now - lastTick > 120 && k < 1) { lastTick = now; sfx.coin(); }
    if (k < 1) requestAnimationFrame(step);
    else if (loud) { const r = el.parentElement; r.classList.remove('bump'); void r.offsetWidth; r.classList.add('bump'); }
  };
  requestAnimationFrame(step);
}

function handleLost(reason) {
  if (!game) return;
  setSelecting(null);
  if (coop) { coopEnd(false); return; }
  if (duel) { duelLost(); return; }
  stopPlayClock();
  if (!dailyRun) levelRecord(levelNo).fails++;
  save.stats.lost++;
  writeSave(save);
  $('#warn').classList.add('hidden');
  sfx.lose();
  vibrate(60);
  stopLevelTimer();
  saveRun(); // löscht den gesicherten Stand
  showLost(reason);
}

// Niederlage-Fenster; nach dem Ansehen des entscheidenden Zugs kommt es erneut
function showLost(reason, why = null) {
  const lostGame = game;
  const text = reason === 'rush' ? t('lostRush') : reason === 'stuck' ? t('lostStuck') : reason === 'cool' ? t('lostCool') : reason === 'fresh' ? t('lostFresh') : reason === 'time' ? t('lostTime') : reason === 'miss' ? t('lostMiss') : t('lostText');
  // Weiterspielen mit Extra-Rampe: nur wenn alle Rampen voll waren und die Extra-Rampe noch frei ist
  const actions = [];
  const canContinue = reason !== 'rush' && reason !== 'stuck' && reason !== 'cool' && reason !== 'fresh' && reason !== 'time' && reason !== 'miss' && !game.extraUsed;
  if (canContinue) {
    const def = BOOSTERS[0];
    const st = save.boosters.ramp;
    const free = st.count > 0;
    const price = continuePrice();
    const afford = free || save.coins >= price;
    actions.push({
      html: `<span class="cont-ico"><img src="assets/boosters/ramp.png" alt=""></span><span class="cont-label">${t('continueRamp')}</span><span class="cont-price">${free ? `${t('continueFree')}` : `<span class="coin small"></span>${price}`}</span>`,
      cls: 'primary continue' + (afford ? ' pulse' : ' poor'),
      fn: () => continueWithRamp(def, free),
    });
  }
  // Ab v1.1.5: letzten Zug zurücknehmen statt neu anfangen (nicht bei abgelaufener Zeit)
  const canUndo = !!undoSnap && !coop && !duel && reason !== 'time' && !game.level.time && boosterAvailable(BOOSTERS.find((b) => b.key === 'undo'));
  if (canUndo) {
    const st = save.boosters.undo;
    const def = BOOSTERS.find((b) => b.key === 'undo');
    const free = st.count > 0;
    actions.push({
      html: `<span class="cont-ico"><img src="assets/boosters/undo.png" alt=""></span><span class="cont-label">${t('booster_undo')}</span><span class="cont-price">${free ? t('continueFree') : `<span class="coin small"></span>${def.price}`}</span>`,
      cls: (canContinue ? '' : 'primary ') + 'continue' + (free || save.coins >= def.price ? '' : ' poor'),
      fn: () => undoAfterLoss(def, free),
    });
  }
  actions.push({ label: t('restart'), cls: canContinue || canUndo ? '' : 'primary', fn: replayLevel });
  actions.push({ label: t('menu'), cls: 'quiet', fn: showMenu });
  showDialog({
    title: canContinue ? t('continueTitle') : reason === 'rush' || reason === 'time' ? t('lostRushTitle') : reason === 'cool' ? t('lostCoolTitle') : reason === 'fresh' ? t('lostFreshTitle') : reason === 'miss' ? t('lostMissTitle') : t('lost'),
    cls: 'lose',
    html: `<img class="result-art lose" src="assets/lose.png" alt=""><p>${text}</p>${canContinue ? `<p class="cont-text">${t('continueText')}</p>` : ''}<div class="why" hidden></div>`,
    actions,
  });
  if (reason === 'time' || reason === 'miss') return;
  const fillWhy = (w) => {
    const el = $('#modal-panel .why');
    if (!w || !el || game !== lostGame || game.status !== 'lost') return;
    el.innerHTML = `<span>${fill(t(w.last ? 'whyLast' : 'whyMove'), { n: w.move, m: game.moves })}</span><button class="why-btn">${t('whyShow')}</button>`;
    el.querySelector('button').onclick = () => reviewMove(reason, w);
    el.hidden = false;
  };
  if (why) fillWhy(why); else findMistake(hist.slice()).then(fillWhy);
}

// Welcher Zug hat das Level entschieden (ab v1.1.8)? Rückwärts der letzte Stand, der laut
// Solver noch zu schaffen war. Nur eindeutige Ergebnisse; im Zweifel wird nichts gezeigt.
async function findMistake(h) {
  const t0 = performance.now();
  for (let i = h.length - 1; i >= 0; i--) {
    await new Promise((r) => setTimeout(r, 0));
    if (performance.now() - t0 > 6000) return null;
    const r = solve(h[i].g, { maxNodes: 4000, fromGame: true });
    if (r.limit) return null;
    if (!r.solvable) continue;
    // Lag es an einem Joker nach diesem Zug? Dann keinen Zug beschuldigen.
    if (usedBoosters && i < h.length - 1) {
      const c = h[i].g.clone();
      c.tap(h[i].id);
      const r2 = solve(c, { maxNodes: 4000, fromGame: true });
      if (r2.solvable || r2.limit) return null;
    }
    return { g: h[i].g, id: h[i].id, move: h[i].g.moves + 1, last: i === h.length - 1 };
  }
  return null;
}

// Stand vor dem entscheidenden Zug zeigen, der gefahrene LKW ist markiert
function reviewMove(reason, w) {
  view.restore(w.g.clone());
  view.setSpot({ id: w.id, dim: true });
  const sp = view.spotScreen();
  showDialog({
    title: fill(t('whyTitle'), { n: w.move }),
    text: t('whyText'),
    cls: 'coach ' + (sp && sp.y > window.innerHeight * 0.5 ? 'coach-top' : 'coach-bottom'),
    actions: [{ label: t('back'), cls: 'primary', fn: () => {
      view.setSpot(null);
      const combos = view.comboCount;
      view.restore(game);
      view.comboCount = combos;
      showLost(reason, w);
    } }],
  });
}

// Weiterspielen kostet genau so viel wie die Extra-Rampe im Bonus-Laden (ab v0.6.2;
// vorher günstiger – dann lohnte es sich nie, die Rampe vorher zu kaufen)
function continuePrice() {
  return BOOSTERS[0].price;
}

// Niederlage aufheben: Extra-Rampe einsetzen (Bonus-Vorrat oder Münzen) und weiterspielen
function continueWithRamp(def, free) {
  if (!game || game.extraUsed) return;
  if (!free) {
    const price = continuePrice();
    if (save.coins < price) { toast(`${t('notEnough')} (${price})`); sfx.noRamp(); return; }
    save.coins -= price;
    save.boosters.ramp.count++;
    updateCoins();
    sfx.coin();
  }
  // Fehlversuch zurücknehmen: es geht im selben Versuch weiter
  if (!dailyRun) { const rec = levelRecord(levelNo); rec.fails = Math.max(0, rec.fails - 1); }
  save.stats.lost = Math.max(0, save.stats.lost - 1);
  hideModal();
  game.status = 'playing';
  if (playClock) playClock.last = performance.now();
  const ev = game.useExtraRamp();
  if (ev) consume('ramp', ev);
}

// Niederlage per „1 Zug zurück“ aufheben (Bonus-Vorrat oder Münzen)
function undoAfterLoss(def, free) {
  if (!game || !undoSnap) return;
  if (!free) {
    if (save.coins < def.price) { toast(`${t('notEnough')} (${def.price})`); sfx.noRamp(); return; }
    save.coins -= def.price;
    save.boosters.undo.count++;
    updateCoins();
    sfx.coin();
  }
  if (!dailyRun) { const rec = levelRecord(levelNo); rec.fails = Math.max(0, rec.fails - 1); }
  save.stats.lost = Math.max(0, save.stats.lost - 1);
  hideModal();
  if (playClock) playClock.last = performance.now();
  doUndo();
}

function restartLevel() {
  // Koop: Neustart nur gemeinsam, der Gastgeber startet für beide neu
  if (coop && live) {
    hideModal();
    if (live.host) coopStart(levelNo); else live.link.send({ type: 'resync' });
    return;
  }
  if (game && game.moves > 0 && game.status === 'playing' && !duel && !dailyRun) {
    levelRecord(levelNo).fails++;
    writeSave(save);
  }
  replayLevel();
}
// Gleiches Level nochmal (normales Level oder Tageslevel)
function replayLevel() {
  if (dailyRun) startDaily(); else startLevel(levelNo);
}

// ---------- Boni ----------
function unlockBoosters() {
  for (const b of BOOSTERS) {
    const st = save.boosters[b.key];
    if (!st.unlocked && save.maxLevel >= b.unlock) {
      st.unlocked = true;
      st.count += 3;
    }
  }
}

function boosterAvailable(def) {
  return save.boosters[def.key].unlocked || DEV || levelNo >= def.unlock;
}

function refreshBoosters() {
  document.querySelectorAll('.booster').forEach((el) => {
    const def = BOOSTERS.find((b) => b.key === el.dataset.b);
    const st = save.boosters[def.key];
    const unlocked = boosterAvailable(def);
    const cnt = el.querySelector('.b-count');
    el.classList.toggle('locked', !unlocked);
    el.classList.toggle('active', selecting === def.key);
    el.classList.toggle('used', def.key === 'ramp' && !!game?.extraUsed);
    cnt.classList.toggle('price', unlocked && st.count === 0);
    if (!unlocked) cnt.textContent = `Lv ${def.unlock}`;
    else if (st.count > 0) cnt.textContent = st.count;
    else cnt.innerHTML = `<span class="coin small"></span>${def.price}`;
    el.onclick = () => onBooster(def);
  });
}

function onBooster(def) {
  unlockAudio();
  if (duel) return;
  if (!boosterAvailable(def)) {
    toast(`${t('booster_' + def.key)}: ${t('locked')} ${def.unlock}`);
    return;
  }
  if (!game || game.status !== 'playing' || pending) return;
  // Auswahl abbrechen
  if (selecting === def.key) { setSelecting(null); return; }
  // Vorbedingungen prüfen, bevor etwas bezahlt wird
  if (def.key === 'ramp' && game.extraUsed) { toast(t('onlyOnce')); return; }
  if (def.key === 'crane' && (game.freeRampCount() === 0 || !view.canDispatch())) { toast(t('noRamp')); return; }
  if (def.key === 'forklift' && !game.ramps.some((id) => id >= 0)) { toast(t('noDocked')); return; }
  if (def.key === 'undo' && (coop || !undoSnap)) { toast(t('noUndo')); return; }
  const st = save.boosters[def.key];
  if (st.count > 0) { activate(def); return; }
  if (save.coins < def.price) { toast(`${t('notEnough')} (${def.price})`); sfx.noRamp(); return; }
  showDialog({
    title: t('booster_' + def.key),
    text: t('bdesc_' + def.key),
    html: `<div class="reward"><span class="coin"></span>${def.price}</div>`,
    actions: [
      { label: t('buy'), cls: 'primary', fn: () => { save.coins -= def.price; st.count++; writeSave(save); updateCoins(); sfx.coin(); hideModal(); activate(def); } },
      { label: t('cancel'), fn: hideModal },
    ],
  });
}

function activate(def) {
  if (def.key === 'undo') { runWhenIdle(doUndo); return; }
  if (def.key === 'crane') { setSelecting('crane'); toast(t('pickTruck'), 2500); return; }
  if (def.key === 'forklift') {
    const docked = game.ramps.map((id, r) => (id >= 0 ? r : -1)).filter((r) => r >= 0);
    if (docked.length === 1) { useForklift(docked[0]); return; }
    setSelecting('forklift');
    toast(t('pickDock'), 2500);
    return;
  }
  runWhenIdle(() => {
    const ev = def.key === 'ramp' ? game.useExtraRamp() : game.useShuffle(levelNo);
    if (ev) consume(def.key, ev);
  });
}

function useCrane(id) {
  setSelecting(null);
  runWhenIdle(() => {
    const ev = game.useCrane(id, cranePick(id));
    if (ev) consume('crane', ev);
  });
}

// Welche Paletten bekommt der Kran-LKW (vorderste oder hinterste seiner Farbe)?
// Die erste Variante, nach der das Level laut Solver lösbar bleibt (ab v0.8.1).
function cranePick(id) {
  // ab v1.0.0 zuerst ohne Umsortieren: Der Kran stellt nur den einen LKW an die Rampe.
  // Nur wenn das Level dadurch unlösbar würde, rücken seine Paletten nach vorne.
  for (const pick of ['none', 'front', 'back']) {
    const c = game.clone();
    if (!c.useCrane(id, pick)) return 'front';
    if (c.status === 'won') return pick;
    if (c.status !== 'playing') continue;
    const r = solve(c, { maxNodes: 5000, fromGame: true });
    if (r.solvable || r.limit) return pick;
  }
  return 'none';
}

function useForklift(r) {
  setSelecting(null);
  runWhenIdle(() => {
    const ev = game.useForklift(r);
    if (ev) consume('forklift', ev);
  });
}

// Bonus erst ausführen, wenn alle Animationen fertig sind (Anzeige = Logik).
function runWhenIdle(fn) {
  pending = true;
  view.whenIdle(() => {
    pending = false;
    if (game && game.status === 'playing') fn();
  });
}

function consume(key, ev) {
  // Nach einem anderen Joker lässt sich der Zug davor nicht mehr zurücknehmen
  if (key !== 'undo') undoSnap = null;
  save.boosters[key].count = Math.max(0, save.boosters[key].count - 1);
  save.stats.boostersUsed++;
  usedBoosters++;
  writeSave(save);
  sfx.booster();
  vibrate(20);
  view.play(ev);
  if (key === 'ramp') measureInsets();
  updateWarn();
  refreshBoosters();
  saveRun();
}

// Joker „1 Zug zurück“ (ab v1.1.5): Spielstand vor dem letzten Zug wiederherstellen,
// die Anzeige springt ohne Animation dorthin. Nur ein Schritt, danach wieder ab dem nächsten Zug.
// Ab v1.1.7: Paletten, die laut Lösung in ein Chamäleon geladen werden, bekommen Bit 32.
// Die Schlange zeigt darauf das Chamäleon-Zeichen. Das Bit wandert beim Umsortieren mit,
// colorOf() und die Spiellogik ignorieren es (sie rechnen mit code & 15).
function markChamPallets(g) {
  if (!g.trucks.some((t) => t.cham >= 0) || !g.level.sol) return;
  const sim = new Game(g.level);
  const marks = [];
  for (const id of g.level.sol) {
    const r = sim.tap(id);
    if (!r.ok) return;
    for (const e of r.events) if (e.type === 'load' && sim.trucks[e.id]?.cham >= 0) marks.push(e.q);
  }
  g.supply = g.supply.slice();
  for (const q of marks) g.supply[q] |= 32;
}

function doUndo() {
  if (!game || !undoSnap) return;
  Object.assign(game, undoSnap);
  undoSnap = null;
  hist.pop();
  game.status = 'playing';
  const combos = view.comboCount;
  view.restore(game);
  view.comboCount = combos;
  measureInsets();
  consume('undo', []);
  updateGuide();
  updateHudStars();
}

function setSelecting(mode) {
  selecting = mode;
  view.select = mode === 'crane' ? 'truck' : mode === 'forklift' ? 'dock' : null;
  if (!mode) hideToast();
  refreshBoosters();
}

// ---------- Dialoge ----------
let modalTimer = null;
function showDialog({ title, text, html, actions = [], cls = '' }) {
  const p = $('#modal-panel');
  const m = $('#modal');
  clearTimeout(modalTimer);
  const wasOpen = !m.classList.contains('hidden') && !m.classList.contains('closing');
  p.className = 'panel ' + cls;
  m.classList.toggle('coach', /\bcoach\b/.test(cls));
  p.innerHTML = `<h2>${title}</h2>${text ? `<p>${text}</p>` : ''}${html || ''}<div class="actions"></div>`;
  const box = p.querySelector('.actions');
  for (const a of actions) {
    const b = document.createElement('button');
    b.className = 'btn ' + (a.cls || '');
    if (a.html) b.innerHTML = a.html; else b.textContent = a.label;
    b.onclick = () => a.fn();
    box.appendChild(b);
  }
  m.classList.remove('hidden', 'closing');
  // Dialog-Wechsel ohne Schließen: Panel kurz neu einblenden
  if (wasOpen) { void p.offsetWidth; p.classList.add('swap'); }
  p.scrollTop = 0;
}

function hideModal() {
  const m = $('#modal');
  if (m.classList.contains('hidden')) return;
  m.classList.add('closing');
  clearTimeout(modalTimer);
  modalTimer = setTimeout(() => { m.classList.add('hidden'); m.classList.remove('closing'); }, 170);
}
function modalOpen() {
  const m = $('#modal');
  return !m.classList.contains('hidden') && !m.classList.contains('closing');
}

let toastTimer = null;
function toast(msg, ms = 1400) {
  const el = $('#toast');
  el.textContent = msg;
  const long = msg.length > 40;
  el.style.whiteSpace = long ? 'normal' : 'nowrap';
  el.style.width = long ? 'min(320px, 90vw)' : '';
  el.style.textAlign = 'center';
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, ms);
}
function hideToast() {
  $('#toast').classList.add('hidden');
}

function showPause() {
  setSelecting(null);
  showDialog({
    title: t('pause'),
    actions: [
      { label: t('resume'), cls: 'primary', fn: hideModal },
      { label: t('restart'), fn: restartLevel },
      { label: t('settings'), fn: () => showSettings(showPause) },
      { label: t('menu'), fn: showMenu },
    ],
  });
}

// Diagnose für Tipp-Versatz (ab v0.7.4): Scroll, sichtbarer Ausschnitt, Leinwand, letzter Tipp
function tapDiag() {
  const r = view.canvas.getBoundingClientRect();
  const vv = window.visualViewport;
  const lt = view.lastTap;
  return `sy ${Math.round(window.scrollY)} · vvo ${vv ? Math.round(vv.offsetTop) + '/' + Math.round(vv.offsetLeft) : '-'} · vs ${vv ? vv.scale.toFixed(2) : '-'} · cv ${Math.round(r.top)}/${Math.round(r.width)}×${Math.round(r.height)} · lw ${view.cw}×${view.ch}`
    + (lt ? ` · tap ${lt.cx},${lt.cy}→${lt.x},${lt.y}` : '');
}

function showSettings(back) {
  const s = save.settings;
  const row = (key, label, note = '') => `<div class="setting"><span>${label} ${note ? `<small>${note}</small>` : ''}</span><button class="switch ${s[key] ? 'on' : ''}" data-key="${key}"></button></div>`;
  const lang = getLang();
  showDialog({
    title: t('settings'),
    html: row('sound', t('sound')) + row('music', t('music')) + row('vibration', t('vibration'), t('vibrationNote')) + row('symbols', t('symbols'))
      + `<div class="setting"><span>${t('language')}</span><div class="seg"><button data-lang="de" class="${lang === 'de' ? 'on' : ''}">DE</button><button data-lang="en" class="${lang === 'en' ? 'on' : ''}">EN</button></div></div>`
      + `<div class="vp-diag">v${VERSION} · ${vpDiag.mode}${vpDiag.ns ? '/ns' : ''} · ${vpDiag.w}×${vpDiag.ih} · fix ${vpDiag.fix} · vv ${vpDiag.vv} · ch ${vpDiag.ch} · scr ${vpDiag.sh} · gap ${vpDiag.gap}<br>${tapDiag()}</div>`,
    actions: [
      { label: t('lexTitle'), fn: () => showLex(() => showSettings(back)) },
      { label: t('saveTitle'), fn: () => showSaveIO(() => showSettings(back)) },
      { label: t('back'), cls: 'primary', fn: () => (back ? back() : hideModal()) },
    ],
  });
  const p = $('#modal-panel');
  p.querySelectorAll('.switch').forEach((sw) => {
    sw.onclick = () => {
      unlockAudio();
      const k = sw.dataset.key;
      s[k] = !s[k];
      sw.classList.toggle('on', s[k]);
      writeSave(save);
      configureAudio(s);
      if (k === 'symbols') view.symbols = s.symbols;
    };
  });
  p.querySelectorAll('[data-lang]').forEach((b) => {
    b.onclick = () => {
      s.lang = b.dataset.lang;
      setLang(s.lang);
      writeSave(save);
      applyTexts();
      if (game) setHudLevel();
      refreshMenu();
      showSettings(back);
    };
  });
}

// Levelauswahl als Weltkarte (ab v0.9.0): je Welt ein geschwungener Weg mit 4 Leveln
// pro Reihe (Schlangenlinie), Welt-Bild im Hintergrund, LKW-Markierung am aktuellen Level.
// Die frühere Rasteransicht steht darunter (showLevelsGrid), falls wir zurückwechseln.
const MAP_COLS = 4, MAP_ROW = 84, MAP_TOP = 44;
function mapPos(k) {
  const r = Math.floor(k / MAP_COLS);
  let c = k % MAP_COLS;
  if (r % 2) c = MAP_COLS - 1 - c;
  return { x: 14 + c * 24, y: MAP_TOP + r * MAP_ROW + (c % 2 ? 14 : 0), r, c };
}
function showLevels() {
  let html = '';
  for (let w = 0; w * WORLD_SIZE < LEVELS.length; w++) {
    const first = w * WORLD_SIZE + 1;
    const last = Math.min(LEVELS.length, (w + 1) * WORLD_SIZE);
    const cnt = last - first + 1;
    const got = Array.from({ length: cnt }, (_, k) => save.levels[first + k]?.stars || 0).reduce((a, b) => a + b, 0);
    const rows = Math.ceil(cnt / MAP_COLS);
    const H = MAP_TOP + (rows - 1) * MAP_ROW + 64;
    const pts = Array.from({ length: cnt }, (_, k) => mapPos(k));
    let d = `M${pts[0].x} ${pts[0].y}`;
    for (let k = 1; k < cnt; k++) {
      const a = pts[k - 1], b = pts[k];
      if (a.r === b.r) d += ` L${b.x} ${b.y}`;
      else { const side = a.c === MAP_COLS - 1 ? 1 : -1; d += ` C${a.x + side * 13} ${a.y} ${b.x + side * 13} ${b.y} ${b.x} ${b.y}`; }
    }
    const doneUpTo = pts.findIndex((_, k) => !save.levels[first + k]?.won);
    let dDone = '';
    const nDone = doneUpTo < 0 ? cnt : doneUpTo;
    if (nDone > 0) {
      dDone = `M${pts[0].x} ${pts[0].y}`;
      for (let k = 1; k < Math.min(cnt, nDone + 1); k++) {
        const a = pts[k - 1], b = pts[k];
        if (a.r === b.r) dDone += ` L${b.x} ${b.y}`;
        else { const side = a.c === MAP_COLS - 1 ? 1 : -1; dDone += ` C${a.x + side * 13} ${a.y} ${b.x + side * 13} ${b.y} ${b.x} ${b.y}`; }
      }
    }
    // Gesperrte Welt (ab v1.0.0): erst das Abschlusslevel der vorigen Welt schaffen
    const locked = !DEV && w > 0 && first > save.maxLevel;
    html += `<section class="wmap${locked ? ' locked' : ''}" style="--wb:url('../assets/worlds/w${w + 1}.webp')"><div class="world-banner"><div class="wb-text"><small>${t('world')} ${w + 1}</small><b>${t('wname' + (w + 1))}</b></div><div class="wb-stars"><span class="star on"></span>${got}/${cnt * 3}</div>${locked ? `<div class="wb-lock">${fill(t('worldLock'), { n: w })}</div>` : ''}</div>`
      + `<div class="wmap-path level-grid" style="height:${H}px"><svg class="wmap-road" viewBox="0 0 100 ${H}" preserveAspectRatio="none" aria-hidden="true"><path class="r-edge" d="${d}"/><path class="r-base" d="${d}"/>${dDone ? `<path class="r-done" d="${dDone}"/>` : ''}<path class="r-dash" d="${d}"/></svg>`;
    for (let k = 0; k < cnt; k++) {
      const i = first + k;
      const p = pts[k];
      const rec = save.levels[i];
      const open = DEV || i <= save.maxLevel;
      const dif = difficulty(i);
      const cls = (rec?.won ? 'won' : i === save.level ? 'current' : '') + (dif !== 'normal' ? ' ' + dif : '');
      const st = rec?.won ? `<span class="mini-stars">${[1, 2, 3].map((q) => `<i class="${q <= (rec.stars || 1) ? 'on' : ''}"></i>`).join('')}</span>` : '';
      const fin = i % WORLD_SIZE === 0;
      const badge = fin ? `<span class="lv-final" title="${t('type_final')}"></span>` : dif !== 'normal' ? `<span class="lv-diff" title="${t(dif)}"></span>` : '';
      const here = i === Math.min(save.level, LEVELS.length) ? '<span class="wmap-here" aria-hidden="true"></span>' : '';
      html += `<button data-l="${i}" class="wnode ${cls.trim()}${fin ? ' final' : ''}" style="left:${p.x}%;top:${p.y}px" ${open ? '' : 'disabled'} aria-label="${t('level')} ${i}${dif !== 'normal' ? ' – ' + t(dif) : ''}">${i}${badge}${st}${here}</button>`;
    }
    html += '</div></section>';
  }
  html += `<div class="diff-legend"><span><i class="lv-diff hard"></i>${t('hard')}</span><span><i class="lv-diff vhard"></i>${t('vhard')}</span><span><span class="coin small"></span>${t('hardBonus')}</span></div><p class="quiz-info">${t('starsLegend')}</p>`;
  showDialog({ title: t('levels'), cls: 'levels map', html, actions: [{ label: t('back'), fn: hideModal }] });
  $('#modal-panel').querySelectorAll('[data-l]').forEach((b) => {
    b.onclick = () => { unlockAudio(); goFullscreen(); endDuel(); playLevel(+b.dataset.l); };
  });
  const cur = $('#modal-panel').querySelector('.wnode.current') || $('#modal-panel').querySelector('.wmap-here')?.parentElement;
  if (cur) cur.scrollIntoView({ block: 'center' });
}
function showLevelsGrid() {
  let html = '';
  for (let w = 0; w * WORLD_SIZE < LEVELS.length; w++) {
    const got = Array.from({ length: WORLD_SIZE }, (_, k) => save.levels[w * WORLD_SIZE + k + 1]?.stars || 0).reduce((a, b) => a + b, 0);
    html += `<div class="world-banner" style="--wb:url('../assets/worlds/w${w + 1}.webp')"><div class="wb-text"><small>${t('world')} ${w + 1}</small><b>${t('wname' + (w + 1))}</b></div><div class="wb-stars"><span class="star on"></span>${got}/${WORLD_SIZE * 3}</div></div><div class="level-grid">`;
    for (let i = w * WORLD_SIZE + 1; i <= Math.min(LEVELS.length, (w + 1) * WORLD_SIZE); i++) {
      const rec = save.levels[i];
      const open = DEV || i <= save.maxLevel;
      const d = difficulty(i);
      const cls = (rec?.won ? 'won' : i === save.level ? 'current' : '') + (d !== 'normal' ? ' ' + d : '');
      const st = rec?.won ? `<span class="mini-stars">${[1, 2, 3].map((k) => `<i class="${k <= (rec.stars || 1) ? 'on' : ''}"></i>`).join('')}</span>` : '';
      const badge = d !== 'normal' ? `<span class="lv-diff" title="${t(d)}"></span>` : '';
      html += `<button data-l="${i}" class="${cls.trim()}" ${open ? '' : 'disabled'} aria-label="${t('level')} ${i}${d !== 'normal' ? ' – ' + t(d) : ''}">${i}${badge}${st}</button>`;
    }
    html += '</div>';
  }
  html += `<div class="diff-legend"><span><i class="lv-diff hard"></i>${t('hard')}</span><span><i class="lv-diff vhard"></i>${t('vhard')}</span><span><span class="coin small"></span>${t('hardBonus')}</span></div>`;
  showDialog({ title: t('levels'), cls: 'levels', html, actions: [{ label: t('back'), fn: hideModal }] });
  $('#modal-panel').querySelectorAll('[data-l]').forEach((b) => {
    b.onclick = () => { unlockAudio(); goFullscreen(); endDuel(); playLevel(+b.dataset.l); };
  });
  const cur = $('#modal-panel').querySelector('.current');
  if (cur) cur.scrollIntoView({ block: 'center' });
}

function goFullscreen() {
  const el = document.documentElement;
  if (matchMedia('(pointer: coarse)').matches && el.requestFullscreen && !document.fullscreenElement) {
    el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
  }
}

// ---------- Zeit-Sterne (ab v0.9.0) ----------
// Sterne gibt es für die Spielzeit ab dem ersten Zug; offene Fenster (Pause, Erklärungen)
// und Hintergrund zählen nicht. Richtzeit aus der Palettenzahl: Ein Bot, der die Lösung
// ohne Nachdenken tippt, braucht etwa 0,3 s pro Palette (das Beladen ist der Engpass).
// 3 Sterne: Bot-Zeit × 1,25 + 10 s, 2 Sterne: × 1,8 + 25 s (auf 5 s aufgerundet).
function starTimes(lv) {
  const bot = (lv?.supply?.length || 120) * 0.3;
  const r5 = (x) => Math.ceil(x / 5) * 5 * 1000;
  return [r5(bot * 1.25 + 10), r5(bot * 1.8 + 25)];
}
function starsFor(ms, [t3, t2]) { return ms <= t3 ? 3 : ms <= t2 ? 2 : 1; }
function tickPlayClock() {
  const c = playClock;
  if (!c || !game) return;
  const now = performance.now();
  if (c.started) {
    const run = game.status === 'playing' && !modalOpen() && !document.hidden;
    if (run && c.last) c.ms += Math.min(1000, now - c.last);
    c.last = now;
  }
  updateHudStars();
}
function stopPlayClock() {
  tickPlayClock();
  if (!playClock) return 0;
  playClock.started = false;
  return playClock.ms;
}
setInterval(tickPlayClock, 200);
// HUD: drei kleine Sterne und die Restzeit bis zum nächsten verlorenen Stern
function updateHudStars() {
  const el = $('#hud-stars');
  if (!el) return;
  const show = !!game && !!playClock && !duel && !coop && !lvTimer;
  el.classList.toggle('hidden', !show);
  if (!show) return;
  const lims = starTimes(dailyRun ? dailyRun.lv : LEVELS[levelNo - 1]);
  const ms = playClock.ms;
  const st = starsFor(ms, lims);
  if (el.dataset.s && +el.dataset.s > st) { el.classList.remove('drop'); void el.offsetWidth; el.classList.add('drop'); }
  el.dataset.s = st;
  el.querySelectorAll('.hs-st i').forEach((i, k) => i.classList.toggle('on', k < st));
  const left = st === 3 ? lims[0] - ms : lims[1] - ms;
  $('#hud-stars-t').textContent = st === 1 ? fmtClock(ms) : fmtClock(left + 999);
  el.classList.toggle('urgent', st > 1 && left < 10000 && playClock.started);
}
function winStarsHtml(stars) {
  return `<div class="win-stars">${[1, 2, 3].map((k) => `<span class="star ${k <= stars ? 'on' : ''}" style="animation-delay:${0.25 + k * 0.28}s"></span>`).join('')}</div>`;
}
function timeLine(ms, stars, lims, newBest) {
  const next = stars === 3 ? t('starAll') : fill(t(stars === 2 ? 'starNext3' : 'starNext2'), { t: fmtClock(stars === 2 ? lims[0] : lims[1]) });
  return `<p class="win-time"><span class="wt-clock"></span>${fill(t('starTime'), { t: fmtTime(ms) })}${newBest ? ` <span class="new-best">${t('newBest')}</span>` : ''}</p><p class="win-next">${next}</p>`;
}
// Konfetti im Gewinn-Fenster (nutzt die Konfetti-Teile des Glücksrads)
function winConfetti() {
  const cols = ['#ffd23f', '#ff5a5f', '#3ec46d', '#4aa8ff', '#b06cff', '#ff9f1c'];
  let h = '';
  for (let i = 0; i < 26; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.3;
    const d = 80 + Math.random() * 110;
    h += `<i class="fx-conf${i % 3 === 0 ? ' r' : ''}" style="--x:${(Math.cos(a) * d).toFixed(0)}px;--y:${(Math.sin(a) * d).toFixed(0)}px;--r:${(Math.random() * 720 - 360).toFixed(0)}deg;--c:${cols[i % cols.length]};--d:${(0.3 + Math.random() * 0.5).toFixed(2)}s"></i>`;
  }
  return `<div class="win-conf" aria-hidden="true">${h}</div>`;
}
function noteWinStats() {
  if (!game) return;
  save.stats.trucks = (save.stats.trucks || 0) + game.trucks.length;
  save.stats.maxCombo = Math.max(save.stats.maxCombo || 0, view.maxCombo || 0);
}

// ---------- Tageslevel (ab v0.9.0) ----------
// Jeden Tag ein sehr schweres, eigenes Level (ab v0.9.7 aus js/data/daily.js: neu erzeugt
// nach den Plänen der Boss-Level, gibt es unter den normalen Leveln nicht). Gewählt wird
// passend zum Fortschritt – nur Mechaniken, die der Spieler schon kennt – und beim ersten
// Öffnen am Tag festgehalten. Der erste Sieg am Tag bringt 1 Ticket und Münzen.
const DAILY_LV_FROM = 21;
const DAILY_LV_COINS = 50;
const MECHS = ['hidden', 'gate', 'barrier', 'rush', 'trailer', 'chain', 'covered', 'turntable', 'special', 'light', 'convoy', 'cool',
  'chameleon', 'pause', 'sweeper', 'zone', 'tanker',
  'cold', 'door', 'customs', 'maint', 'flip', 'paint', 'rampcolor', 'tow', 'wide', 'fresh'];
function strHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function mechIntroAt(m) {
  for (const [n, k] of Object.entries(MECH_INTRO)) if (k === m) return +n;
  return 0;
}
let dailyPool = null;
async function loadDailyPool() {
  if (!dailyPool) dailyPool = (await import('./data/daily.js')).DAILY_LEVELS;
  return dailyPool;
}
// Wie viele der passenden Tageslevel (die nächstliegenden zum Fortschritt) in Frage kommen
const DAILY_LV_WINDOW = 40;
async function dailyLevel(day = dayKey()) {
  const all = await loadDailyPool();
  const rng = makeRng(strHash('daily:' + day));
  const r0 = rng.next();
  // Beim ersten Mal am Tag festhalten (ab v0.9.6) – sonst würde es sich ändern, sobald man
  // weitere Level schafft (die Auswahl hängt vom Fortschritt ab).
  const pick = save.dailyLv.pick;
  let src = pick && pick.day === day && pick.base ? all.find((l) => l.base === pick.base && l.v === pick.v) : null;
  if (!src) {
    const max = save.maxLevel;
    const known = (lv) => MECHS.every((m) => mechIntroAt(m) <= max || !hasMechanic(lv, m)) && (!lv.type || mechIntroAt(lv.type) <= max);
    // nicht weit über dem eigenen Fortschritt (sonst wäre es nur schwerer, nicht spannender)
    let pool = all.filter((lv) => lv.base <= max + 10 && known(lv));
    if (!pool.length) pool = all.filter((lv) => lv.base === all[0].base);
    pool = pool.slice(-DAILY_LV_WINDOW);
    src = pool[Math.floor(r0 * pool.length)];
    save.dailyLv.pick = { day, base: src.base, v: src.v };
    writeSave(save);
  }
  const perm = [0, 1, 2, 3, 4, 5, 6, 7];
  for (let i = 7; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  const pc = (c) => (c < 8 ? perm[c] : c);
  const supply = Array.from(src.supply, (ch) => {
    const k = ch.charCodeAt(0);
    return k >= 97 ? String.fromCharCode(97 + pc(k - 97)) : String(pc(k - 48));
  }).join('');
  const recolor = (tr) => ({ ...tr, c: pc(tr.c), ...(tr.c2 != null ? { c2: pc(tr.c2) } : {}) });
  const trucks = src.trucks.map(recolor);
  const gates = src.gates?.map((g) => ({ ...g, q: g.q.map(recolor) }));
  const { base, v, ...lv } = src;
  return { day, src: base, v, lv: { ...lv, trucks, supply, ...(gates ? { gates } : {}) } };
}
function dailyLvOpen() { return DEV || save.maxLevel >= DAILY_LV_FROM; }
function dailyLvDone() { return save.dailyLv.last === dayKey(); }
function refreshDailyLvBadge() {
  const b = $('#daily-badge');
  if (!b) return;
  const on = dailyLvOpen() && !dailyLvDone();
  b.innerHTML = on ? '<span class="cap-mid">!</span>' : '';
  b.classList.toggle('hidden', !on);
  $('#btn-daily').classList.toggle('ready', on);
  $('#btn-daily').classList.toggle('locked', !dailyLvOpen());
}
function calHtml() {
  const d = new Date();
  return `<div class="daily-cal"><small>${d.toLocaleDateString(getLang(), { month: 'short' })}</small><b>${d.getDate()}</b></div>`;
}
function showDailyLv() {
  if (!dailyLvOpen()) {
    showDialog({ title: t('dailyLvTitle'), cls: 'daily-dlg', html: `${calHtml()}<p>${fill(t('dailyLvLocked'), { n: DAILY_LV_FROM })}</p>`, actions: [{ label: t('close'), fn: hideModal }] });
    return;
  }
  const done = dailyLvDone();
  showDialog({
    title: t('dailyLvTitle'),
    cls: 'daily-dlg',
    html: `${calHtml()}<p>${done ? t('dailyLvDone') : t('dailyLvText')}</p>${done ? '' : `<div class="ticket-gain"><span class="ticket"></span>+1 ${t('ticketWord')} <span class="coin small"></span>+${DAILY_LV_COINS}</div>`}<p class="quiz-info">${fill(t('dailyLvStats'), { n: save.dailyLv.won })}</p>`,
    actions: [
      { label: done ? t('dailyLvAgain') : t('dailyLvStart'), cls: done ? '' : 'primary pulse', fn: () => { unlockAudio(); goFullscreen(); endDuel(); startDaily(true); } },
      { label: t('close'), cls: 'quiet', fn: hideModal },
    ],
  });
}
async function startDaily(goOn = false) {
  const d = await dailyLevel();
  dailyRun = d;
  startLevel(d.src, d.lv, goOn === true ? runFor(d.src, d.lv) : null);
}
function dailyWon(ms) {
  const first = !dailyLvDone();
  const lims = starTimes(dailyRun.lv);
  const stars = starsFor(ms, lims);
  const coinsBefore = save.coins;
  if (first) {
    save.dailyLv.last = dayKey();
    save.dailyLv.won++;
    save.wheel.tickets++;
    save.coins += DAILY_LV_COINS;
  }
  save.stats.won++;
  writeSave(save);
  $('#warn').classList.add('hidden');
  sfx.win();
  for (let k = 1; k <= stars; k++) setTimeout(() => sfx.coin(), 350 + k * 280);
  view.celebrate?.();
  updateProgress();
  setTimeout(checkAch, 2600);
  showDialog({
    title: t('dailyLvWon'),
    cls: 'win',
    html: `${winConfetti()}${winStarsHtml(stars)}<img class="result-art" src="assets/win.png" alt="">${timeLine(ms, stars, lims, false)}${first ? `<div class="reward"><span class="coin"></span><span class="reward-num">+0</span></div><div class="ticket-gain"><span class="ticket"></span>+1 ${t('ticketWord')}</div>` : ''}`,
    actions: [
      { label: t('menu'), cls: 'primary', fn: showMenu },
      { label: t('dailyLvAgain'), fn: () => startDaily() },
    ],
  });
  if (first) {
    setTimeout(() => {
      countUp($('#modal-panel .reward-num'), 0, DAILY_LV_COINS, 700, (v) => '+' + v);
      countUp($('#hud-coins'), coinsBefore, save.coins, 700);
      countUp($('#menu-coins'), coinsBefore, save.coins, 700);
    }, 450 + stars * 280);
  }
}

// ---------- Erfolge (ab v0.9.0) ----------
// Jeder Erfolg hat 5 Stufen. Erreichte Stufen holt man in der Erfolge-Liste ab:
// Münzen je Stufe (ACH_REWARD), ab Stufe 3 zusätzlich 1 Glücksrad-Ticket.
const ACH_REWARD = [50, 100, 200, 400, 800];
const wonLevels = () => Object.values(save.levels).filter((r) => r.won);
const ACH = [
  { k: 'levels', ico: '🏁', tiers: [10, 50, 150, 400, 1000], val: () => wonLevels().length },
  { k: 'trucks', ico: '🚚', tiers: [100, 500, 2000, 6000, 15000], val: () => save.stats.trucks },
  { k: 'stars', ico: '⭐', tiers: [30, 150, 450, 1500, 3000], val: () => wonLevels().reduce((a, r) => a + (r.stars || 0), 0) },
  { k: 'perfect', ico: '🌟', tiers: [10, 50, 200, 500, 1000], val: () => wonLevels().filter((r) => r.stars >= 3).length },
  { k: 'combo', ico: '⚡', tiers: [3, 5, 7, 9, 12], val: () => save.stats.maxCombo },
  { k: 'boss', ico: '👑', tiers: [3, 10, 30, 60, 99], val: () => Object.entries(save.levels).filter(([n, r]) => r.won && difficulty(+n) === 'vhard').length },
  { k: 'nobonus', ico: '💪', tiers: [10, 50, 200, 500, 1000], val: () => save.stats.noBonus },
  { k: 'quiz', ico: '🧠', tiers: [3, 10, 30, 100, 365], val: () => save.quiz.right },
  { k: 'wheel', ico: '🎡', tiers: [5, 20, 50, 150, 365], val: () => save.wheel.spins },
  { k: 'daily', ico: '📅', tiers: [1, 7, 30, 100, 365], val: () => save.dailyLv.won },
  { k: 'streak', ico: '🔥', tiers: [3, 7, 14, 30, 100], val: () => save.stats.maxStreak },
];
function achState(a) {
  const v = a.val() || 0;
  const reached = a.tiers.filter((x) => v >= x).length;
  if (!save.ach[a.k]) save.ach[a.k] = { c: 0, n: reached }; // Bestandsspieler: abholbar, aber ohne Meldungsflut
  return { v, reached, st: save.ach[a.k] };
}
function achClaimable() {
  return ACH.reduce((sum, a) => { const s = achState(a); return sum + Math.max(0, s.reached - s.st.c); }, 0);
}
function refreshAchBadge() {
  const b = $('#ach-badge');
  if (!b) return;
  const n = achClaimable();
  b.innerHTML = n ? `<span class="cap-mid">${n}</span>` : '';
  b.classList.toggle('hidden', !n);
}
// Neue Stufen melden (nach Siegen, Quiz, Glücksrad, Tageslevel)
function checkAch() {
  const news = [];
  for (const a of ACH) {
    const s = achState(a);
    if (s.reached > s.st.n) { news.push(`${a.ico} ${t('ach_' + a.k)}: ${a.tiers[s.reached - 1]}`); s.st.n = s.reached; }
  }
  if (!news.length) return;
  writeSave(save);
  refreshAchBadge();
  news.forEach((msg, i) => setTimeout(() => { if (!game || game.status !== 'playing') { toast(`🏆 ${t('achUnlocked')} ${msg}`, 2400); sfx.coin(); } }, i * 2600));
}
function showAch() {
  const rows = ACH.map((a) => {
    const { v, reached, st } = achState(a);
    const done = reached >= a.tiers.length;
    const next = a.tiers[Math.min(reached, a.tiers.length - 1)];
    const pct = done ? 100 : Math.min(100, (v / next) * 100);
    const claim = st.c < reached;
    return `<div class="ach${claim ? ' can' : ''}${done ? ' done' : ''}"><span class="ach-ico">${a.ico}</span><div class="ach-body"><b>${t('ach_' + a.k)}</b><div class="ach-medals">${a.tiers.map((x, i) => `<i class="${i < st.c ? 'got' : i < reached ? 'on' : ''}"></i>`).join('')}</div><div class="ach-bar"><i style="width:${pct.toFixed(1)}%"></i><span>${done ? t('achDone') : `${Math.min(v, next)} / ${next}`}</span></div></div>${claim ? `<button class="btn primary ach-claim" data-k="${a.k}"><span class="coin small"></span>+${ACH_REWARD[st.c]}${st.c >= 2 ? '<span class="ticket"></span>' : ''}</button>` : ''}</div>`;
  }).join('');
  showDialog({ title: t('achTitle'), cls: 'ach-dlg', html: `<div class="ach-list">${rows}</div>`, actions: [{ label: t('close'), cls: 'primary', fn: () => { hideModal(); refreshMenu(); } }] });
  $('#modal-panel').querySelectorAll('.ach-claim').forEach((b) => {
    b.onclick = () => {
      const a = ACH.find((x) => x.k === b.dataset.k);
      const s = achState(a);
      if (s.st.c >= s.reached) return;
      const before = save.coins;
      save.coins += ACH_REWARD[s.st.c];
      if (s.st.c >= 2) save.wheel.tickets++;
      s.st.c++;
      writeSave(save);
      sfx.coin(); vibrate(20);
      const top = $('#modal-panel').scrollTop;
      showAch();
      $('#modal-panel').scrollTop = top;
      $('#modal-panel').classList.remove('swap');
      countUp($('#menu-coins'), before, save.coins, 600);
      refreshAchBadge();
      refreshWheelBadge();
    };
  });
}

// ---------- Lexikon (ab v0.9.0) ----------
// Alle schon gesehenen Erklärungen zum Nachlesen
function showLex(back) {
  const items = Object.entries(MECH_INTRO).sort((a, b) => a[0] - b[0])
    .filter(([, m]) => save.seenTips['m_' + m])
    .map(([n, m]) => `<div class="lex-item"><small>${t('level')} ${n}</small><p>${t('mech_' + m)}</p></div>`).join('');
  showDialog({
    title: t('lexTitle'),
    cls: 'lex-dlg',
    html: `<p>${items ? t('lexText') : t('lexEmpty')}</p><div class="lex-list">${items}</div>`,
    actions: [{ label: t('back'), cls: 'primary', fn: back }],
  });
}

// ---------- Spielstand sichern (ab v0.9.0) ----------
// Code = "PR1Z:" + Base64 des gzip-gepackten Spielstands (ohne CompressionStream: "PR1:" ungepackt).
const toB64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); };
async function gz(bytes, de) {
  const st = new Blob([bytes]).stream().pipeThrough(de ? new DecompressionStream('gzip') : new CompressionStream('gzip'));
  return new Uint8Array(await new Response(st).arrayBuffer());
}
async function exportCode() {
  const raw = new TextEncoder().encode(JSON.stringify(save));
  if (window.CompressionStream) { try { return 'PR1Z:' + toB64(await gz(raw)); } catch {} }
  return 'PR1:' + toB64(raw);
}
async function parseSaveText(txt) {
  txt = String(txt || '').trim();
  let data;
  if (txt.startsWith('{')) data = JSON.parse(txt);
  else {
    const m = txt.replace(/\s+/g, '').match(/^(PR1Z?):([A-Za-z0-9+/=]+)$/);
    if (!m) throw new Error('bad');
    let bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
    if (m[1] === 'PR1Z') bytes = await gz(bytes, true);
    data = JSON.parse(new TextDecoder().decode(bytes));
  }
  if (!data || typeof data !== 'object' || typeof data.level !== 'number' || typeof data.levels !== 'object') throw new Error('bad');
  return data;
}
function askImport(data, back) {
  showDialog({
    title: t('saveImport'),
    text: fill(t('saveConfirm'), { a: save.level, b: data.level }),
    actions: [
      { label: t('saveReplace'), cls: 'primary', fn: () => {
        try { localStorage.setItem('palletrush.save.before-import.' + Date.now(), JSON.stringify(save)); } catch {}
        clearRun('level'); clearRun('daily');
        writeSave(data);
        toast(t('saveDone'));
        setTimeout(() => location.reload(), 600);
      } },
      { label: t('cancel'), cls: 'quiet', fn: back },
    ],
  });
}
async function showSaveIO(back) {
  const code = await exportCode();
  showDialog({
    title: t('saveTitle'),
    cls: 'save-dlg',
    html: `<p>${t('saveText')}</p><textarea id="sv-out" class="save-code" readonly rows="3"></textarea><div class="save-row"><button class="btn" id="sv-copy">${t('saveExport')}</button><button class="btn" id="sv-file">${t('saveFile')}</button></div><h3>${t('saveImport')}</h3><textarea id="sv-in" class="save-code" rows="3" placeholder="${t('savePaste')}"></textarea><div class="save-row"><button class="btn" id="sv-load">${t('saveLoadCode')}</button><button class="btn" id="sv-pick">${t('saveLoadFile')}</button></div><input type="file" id="sv-input" accept=".txt,.json,text/plain,application/json" hidden>`,
    actions: [{ label: t('back'), cls: 'primary', fn: back }],
  });
  const out = $('#sv-out');
  out.value = code;
  $('#sv-copy').onclick = async () => {
    try { await navigator.clipboard.writeText(code); } catch { out.select(); document.execCommand?.('copy'); }
    toast(t('saveCopied'));
  };
  $('#sv-file').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([code], { type: 'text/plain' }));
    a.download = `pallet-rush-${dayKey()}.txt`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };
  const tryLoad = async (txt) => {
    try { askImport(await parseSaveText(txt), () => showSaveIO(back)); } catch { toast(t('saveBad'), 1800); sfx.noRamp(); }
  };
  $('#sv-load').onclick = () => tryLoad($('#sv-in').value);
  $('#sv-pick').onclick = () => $('#sv-input').click();
  $('#sv-input').onchange = async (e) => { const f = e.target.files?.[0]; if (f) tryLoad(await f.text()); };
}

// ---------- Erklär-Spotlight (ab v0.9.0) ----------
// Beim ersten Auftauchen einer Mechanik zeigt ein Lichtkegel im Level auf das neue Objekt.
const MECH_TRUCK = {
  hidden: (x) => x.h, rush: (x) => x.r, trailer: (x) => x.s === 'T', chain: (x) => x.k !== undefined,
  turntable: (x) => x.tt, special: (x) => x.s === 'X', convoy: (x) => x.v !== undefined, cool: (x) => x.f,
  chameleon: (x) => x.m !== undefined, pause: (x) => x.w, tanker: (x) => x.u,
  cold: (x) => x.g, customs: (x) => x.i, flip: (x) => x.pv, tow: (x) => x.bt !== undefined, wide: (x) => x.o,
};
function mechSpot(m) {
  if (!game) return null;
  const lv = LEVELS[levelNo - 1];
  if (MECH_TRUCK[m]) {
    const i = lv.trucks.findIndex(MECH_TRUCK[m]);
    return i >= 0 ? { id: i } : null;
  }
  if (m === 'gate' && game.gates?.length) return { gx: game.gates[0].x + 0.5, gy: game.gates[0].y + 0.5 };
  if (m === 'light' && game.lights?.length) return { gx: game.lights[0].x + 0.5, gy: game.lights[0].y + 0.5 };
  if (m === 'barrier' && game.barriers?.length) { const [x, y] = game.barriers[0].cells[0]; return { gx: x + 0.5, gy: y + 0.5 }; }
  if (m === 'sweeper' && game.sweepers?.length) { const [x, y] = game.sweepers[0].path[game.sweeperAt(0)]; return { gx: x + 0.5, gy: y + 0.5 }; }
  if (m === 'zone' && game.zones?.length) { const [x, y] = game.zones[0].cells[0]; return { gx: x + 0.5, gy: y + 0.5 }; }
  if (m === 'door' && game.doors?.length) return { gx: game.doors[0].x + 0.5, gy: game.doors[0].y + 0.5 };
  if (m === 'paint' && game.paints?.length) return { gx: game.paints[0].x + 0.5, gy: game.paints[0].y + 0.5 };
  return null;
}

// ---------- Menü: Tageszeit (ab v0.9.0) ----------
function menuDaytime() {
  const h = new Date().getHours();
  const dt = h >= 21 || h < 5 ? 'night' : h < 8 ? 'dawn' : h >= 18 ? 'dusk' : 'day';
  const m = $('#menu');
  m.classList.remove('dt-night', 'dt-dawn', 'dt-dusk', 'dt-day');
  m.classList.add('dt-' + dt);
}

// ---------- Verkabelung ----------
$('#btn-play').onclick = () => { unlockAudio(); goFullscreen(); endDuel(); playLevel(Math.min(save.level, LEVELS.length)); };
$('#btn-duel').onclick = () => { unlockAudio(); showDuelMenu(); };
$('#btn-levels').onclick = () => { unlockAudio(); showLevels(); };
$('#btn-settings').onclick = () => { unlockAudio(); showSettings(); };
$('#btn-wheel').onclick = () => { unlockAudio(); showWheel(); };
$('#btn-quiz').onclick = () => { unlockAudio(); showQuiz(); };
$('#btn-daily').onclick = () => { unlockAudio(); showDailyLv(); };
$('#btn-ach').onclick = () => { unlockAudio(); showAch(); };
$('#btn-pause').onclick = () => showPause();
$('#btn-restart').onclick = () => restartLevel();
// Ein zentraler UI-Klickton für alle Buttons (Menü, Dialoge, Pause, Levelauswahl, Boni)
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('button');
  if (!b || b.disabled) return;
  unlockAudio();
  sfx.button();
}, true);
$('#modal').addEventListener('pointerdown', (e) => e.stopPropagation());

document.addEventListener('visibilitychange', () => suspendAudio(document.hidden));
window.addEventListener('resize', () => { applyOrient(); if (game) measureInsets(); });

unlockBoosters();
// ab v0.9.0: Zähler für Erfolge bei bestehenden Spielständen schätzen
if (!save.stats.trucks) save.stats.trucks = Object.entries(save.levels).reduce((a, [n, r]) => a + (r.won ? LEVELS[n - 1]?.trucks.length || 0 : 0), 0);
save.stats.maxStreak = Math.max(save.stats.maxStreak || 0, save.daily.streak || 0);
writeSave(save);
showMenu();
startMenuLife();
const incomingDuel = readDuelLink();
const incomingLive = readLiveLink();
bootSplash().then(() => setTimeout(() => (incomingLive ? liveJoin(incomingLive) : incomingDuel ? showChallenge(incomingDuel) : checkDaily()), incomingDuel || incomingLive ? 250 : 700));
registerSW();

// Neue Version automatisch holen: Homescreen-Apps (v. a. iOS) laufen oft tagelang
// im Hintergrund weiter und laden die Seite beim Öffnen nicht neu. Deshalb beim
// Start und bei jeder Rückkehr in die App die Online-Version prüfen und – nur im
// Menü, nie mitten im Level oder Duell – neu laden.
async function checkUpdate() {
  if (location.protocol !== 'https:' || document.hidden) return;
  try {
    const r = await fetch('js/version.js?u=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return;
    const m = (await r.text()).match(/VERSION\s*=\s*'([^']+)'/);
    if (!m || m[1] === VERSION) return;
    if (game || live || modalOpen()) return; // später erneut
    if (sessionStorage.getItem('pr-upd') === m[1]) return; // schon versucht, keine Schleife
    sessionStorage.setItem('pr-upd', m[1]);
    try { const reg = await navigator.serviceWorker?.getRegistration(); await reg?.update(); } catch {}
    location.reload();
  } catch {}
}
setTimeout(checkUpdate, 1500);
setInterval(checkUpdate, 5 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(checkUpdate, 400); });
window.addEventListener('pageshow', (e) => { if (e.persisted) setTimeout(checkUpdate, 400); });

// ---------- Ladebildschirm ----------
// Wartet, bis die wichtigsten Bilder geladen sind (max. 6 s), dann sanftes Ausblenden.
function bootSplash() {
  const IMGS = ['assets/logo.png', 'assets/menu-bg3.jpg', 'assets/win.png', 'assets/lose.png',
    ...BOOSTERS.map((b) => `assets/boosters/${b.key}.png`)];
  const fill = $('#splash-fill');
  $('#splash-text').textContent = t('loading');
  let done = 0;
  const tick = () => { done++; fill.style.width = Math.round((done / IMGS.length) * 100) + '%'; };
  const load = (src) => new Promise((res) => {
    const im = new Image();
    im.onload = im.onerror = () => { tick(); res(); };
    im.src = src;
    if (im.decode) im.decode().catch(() => {});
  });
  const minTime = new Promise((r) => setTimeout(r, 650));
  const maxTime = new Promise((r) => setTimeout(r, 6000));
  return Promise.race([Promise.all([...IMGS.map(load), minTime]), maxTime]).then(() => new Promise((res) => {
    fill.style.width = '100%';
    const sp = $('#splash');
    setTimeout(() => {
      sp.classList.add('out');
      document.body.classList.remove('booting');
      setTimeout(() => { sp.remove(); res(); }, 450);
    }, 180);
  }));
}

// ---------- Offline (Service Worker) ----------
// Nur über https. Auf localhost bleibt die Entwicklung ohne Cache (außer mit ?sw zum Testen).
function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  if (local && !new URLSearchParams(location.search).has('sw')) {
    navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});
    if (window.caches) caches.keys().then((ks) => ks.filter((k) => k.startsWith('pallet-rush')).forEach((k) => caches.delete(k))).catch(() => {});
    return;
  }
  if (location.protocol !== 'https:' && !local) return;
  const reg = () => navigator.serviceWorker.register('sw.js?v=' + encodeURIComponent(VERSION)).catch(() => {});
  if (document.readyState === 'complete') reg(); else window.addEventListener('load', reg);
}

// ---------- Tägliche Belohnung ----------
const DAILY = [30, 40, 50, 60, 80, 100, 150]; // Tag 1–7 der Serie, danach bleibt es bei Tag 7
function dayKey(d = new Date()) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function checkDaily() {
  if (game || modalOpen()) return;
  const today = dayKey();
  const d = save.daily;
  if (d.last === today) return;
  const y = new Date();
  y.setDate(y.getDate() - 1);
  const streak = d.last === dayKey(y) ? d.streak + 1 : 1;
  const idx = Math.min(streak, DAILY.length) - 1;
  const bonusTicket = streak % 7 === 0;
  const days = DAILY.map((c, i) => `<div class="day ${i < idx ? 'done' : i === idx ? 'today' : ''}"><small>${t('day')} ${i + 1}</small><span class="coin"></span><b>${c}</b>${i === DAILY.length - 1 ? '<span class="ticket day-ticket"></span>' : ''}</div>`).join('');
  showDialog({
    title: t('dailyTitle'),
    html: `${streak > 1 ? `<div class="streak-flame">🔥 ${fill(t('streakTitle'), { n: streak })}</div>` : ''}<p>${t('dailyText')}</p><div class="daily-row">${days}</div><p class="quiz-info">${t('streakTicket')}</p>`,
    actions: [{ html: `${t('collect')} +${DAILY[idx]}${bonusTicket ? ' <span class="ticket"></span>+1' : ''}`, cls: 'primary', fn: () => {
      save.daily = { last: today, streak };
      save.stats.maxStreak = Math.max(save.stats.maxStreak || 0, streak);
      if (bonusTicket) save.wheel.tickets++;
      setTimeout(checkAch, 1200);
      save.coins += DAILY[idx];
      writeSave(save);
      sfx.coin();
      hideModal();
      refreshMenu();
      coinBurst($('#menu-coins'));
    } }],
  });
}

// ---------- Glücksrad ----------
// Einmal am Tag gratis drehen; jedes weitere Mal kostet ein Ticket (gibt es für den
// ersten Sieg in sehr schweren Leveln und für die richtige Antwort im Tagesquiz).
// Ab v0.8.2 hat jedes Feld dieselbe Chance (1/8).
const WHEEL = [
  { k: 'coins', n: 20, c: '#ffd23a' },
  { k: 'ramp', c: '#4fb3ff' },
  { k: 'coins', n: 50, c: '#ff9a1f' },
  { k: 'none', c: '#9aa7b8' },
  { k: 'shuffle', c: '#5ccf5a' },
  { k: 'coins', n: 100, c: '#ff5a8a' },
  { k: 'crane', c: '#a66bff' },
  { k: 'forklift', c: '#2ec4b6' },
];
let wheelRot = 0;
let wheelBusy = false;
function wheelFree() { return save.wheel.last !== dayKey(); }
function refreshWheelBadge() {
  const b = $('#wheel-badge');
  if (!b) return;
  const n = wheelFree() ? '!' : save.wheel.tickets > 0 ? String(save.wheel.tickets) : '';
  b.innerHTML = n ? `<span class="cap-mid">${n}</span>` : '';
  b.classList.toggle('hidden', !n);
  $('#btn-wheel').classList.toggle('ready', !!n);
}
function wheelPick() {
  return Math.floor(Math.random() * WHEEL.length) % WHEEL.length;
}
// Hex-Farbe aufhellen (amt > 0) oder abdunkeln (amt < 0)
function shadeHex(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c) => Math.round(amt > 0 ? c + (255 - c) * amt : c * (1 + amt));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
function wheelLabel(s) {
  if (s.k === 'coins') return `<span class="coin"></span><b>${s.n}</b>`;
  if (s.k === 'none') return '<b class="ws-none">✕</b>';
  return `<img src="assets/boosters/${s.k}.png" alt="" draggable="false">`;
}
function prizeText(s) {
  if (s.k === 'coins') return `+${s.n} ${t('coinsWord')}`;
  if (s.k === 'none') return t('wheelNone');
  return `+1 ${t('booster_' + s.k)}`;
}
function showWheel() {
  if (wheelBusy) return;
  const seg = 360 / WHEEL.length;
  // Jedes Feld mit Verlauf (hell → Farbe → dunkel), dazu goldene Trennlinien und Stifte
  const grad = WHEEL.map((s, i) => `${shadeHex(s.c, 0.28)} ${i * seg}deg, ${s.c} ${i * seg + seg * 0.45}deg, ${shadeHex(s.c, -0.22)} ${(i + 1) * seg}deg`).join(',');
  const lines = WHEEL.map((s, i) => `<i class="wline" style="--a:${i * seg}deg"></i><i class="wpin" style="--a:${i * seg}deg"></i>`).join('');
  const labels = WHEEL.map((s, i) => `<span class="ws" style="--a:${i * seg + seg / 2}deg">${wheelLabel(s)}</span>`).join('');
  const bulbs = Array.from({ length: 16 }, (_, i) => `<i class="wb" style="--a:${i * 22.5}deg"></i>`).join('');
  const ptr = '<svg class="wheel-ptr" viewBox="0 0 40 52" aria-hidden="true"><defs><linearGradient id="wpg" x1="0" x2="1"><stop offset="0" stop-color="#ffe680"/><stop offset=".5" stop-color="#f5b400"/><stop offset="1" stop-color="#b87400"/></linearGradient></defs><path d="M20 50 L4 18 A17 17 0 1 1 36 18 Z" fill="url(#wpg)" stroke="#6b3d00" stroke-width="2.5" stroke-linejoin="round"/><circle cx="20" cy="17" r="8" fill="#ff3b5c" stroke="#8a0f26" stroke-width="2"/><circle cx="17.5" cy="14.5" r="2.6" fill="#fff" opacity=".85"/></svg>';
  showDialog({
    title: t('wheelTitle'),
    cls: 'wheel-dlg',
    html: `<div class="wheel-wrap" id="wheel-wrap"><i class="wheel-glow"></i><i class="wheel-stand"></i><div class="wheel-rim">${bulbs}</div><div class="wheel" id="wheel" style="background:conic-gradient(${grad});transform:rotate(${wheelRot}deg)">${lines}${labels}</div><i class="wheel-shade"></i><i class="wheel-hub"><b>★</b></i>${ptr}</div>
      <p class="wheel-info" id="wheel-info"></p>`,
    actions: [
      { label: t('wheelSpin'), cls: 'primary wheel-spin', fn: spinWheel, keep: true },
      { label: t('close'), fn: () => { if (!wheelBusy) { hideModal(); refreshMenu(); } }, keep: true },
    ],
  });
  updateWheelUi();
}
function updateWheelUi(prize = '') {
  const btn = document.querySelector('#modal-panel .wheel-spin');
  const info = $('#wheel-info');
  const free = wheelFree();
  const tk = save.wheel.tickets;
  if (info) info.innerHTML = `${prize}${free ? t('wheelFree') : t('wheelFreeTomorrow')}<br><span class="ticket"></span> ${tk} ${t(tk === 1 ? 'ticketWord' : 'ticketsWord')}<br><small>${t('wheelTicketHint')}</small>`;
  if (btn) {
    btn.disabled = wheelBusy || (!free && tk <= 0);
    btn.innerHTML = free ? t('wheelSpinFree') : `${t('wheelSpin')} <span class="ticket"></span>1`;
  }
}
function spinWheel() {
  if (wheelBusy) return;
  const free = wheelFree();
  if (!free && save.wheel.tickets <= 0) return;
  // Einsatz und Gewinn sofort speichern (kein doppeltes Drehen durch Neuladen)
  if (free) save.wheel.last = dayKey(); else save.wheel.tickets--;
  save.wheel.spins++;
  const idx = wheelPick();
  const s = WHEEL[idx];
  const coinsBefore = save.coins;
  if (s.k === 'coins') save.coins += s.n;
  else if (s.k !== 'none') save.boosters[s.k].count++;
  writeSave(save);
  wheelBusy = true;
  updateWheelUi();
  const wrap = $('#wheel-wrap');
  wrap?.classList.remove('win', 'lose');
  wrap?.querySelector('.wheel-fx')?.remove();
  wrap?.classList.add('spinning');
  const seg = 360 / WHEEL.length;
  const jitter = (Math.random() - 0.5) * seg * 0.7;
  const base = Math.ceil(wheelRot / 360) * 360;
  wheelRot = base + 360 * 5 + (360 - (idx * seg + seg / 2)) + jitter;
  const el = $('#wheel');
  el.style.transition = 'transform 4.2s cubic-bezier(.12,.8,.22,1)';
  el.style.transform = `rotate(${wheelRot}deg)`;
  // Ticken während des Drehens, immer langsamer
  let tick = 0;
  let gap = 55;
  const tickFn = () => {
    if (!wheelBusy || ++tick > 28) return;
    sfx.tap();
    const p = document.querySelector('#wheel-wrap .wheel-ptr');
    if (p) { p.classList.remove('tick'); void p.getBoundingClientRect(); p.classList.add('tick'); }
    gap *= 1.09;
    setTimeout(tickFn, gap);
  };
  tickFn();
  setTimeout(() => {
    wheelBusy = false;
    wrap?.classList.remove('spinning');
    if (s.k === 'none') { sfx.noRamp(); vibrate([40, 60, 40]); } else { sfx.coin(); vibrate(20); }
    wheelResultFx(wrap, s);
    const def = BOOSTERS.find((b) => b.key === s.k);
    const lockNote = def && !save.boosters[s.k].unlocked ? ` <small>(${t('locked')} ${def.unlock})</small>` : '';
    updateWheelUi(`<b class="wheel-prize ${s.k === 'none' ? 'none' : ''}">${prizeText(s)}${lockNote}</b><br>`);
    refreshWheelBadge();
    if (s.k === 'coins') countUp($('#menu-coins'), coinsBefore, save.coins, 700);
    setTimeout(checkAch, 2800);
  }, 4300);
}
// Ergebnis-Effekt über dem Rad. Gewinn: Strahlenkranz, Preis-Karte springt auf,
// Konfetti, Lämpchen blitzen, Zeiger jubelt. Niete: Rad wackelt und wird grau,
// Lämpchen gehen aus, Zeiger sackt ab, graues ✕ knallt wie ein Stempel auf.
function wheelResultFx(wrap, s) {
  if (!wrap) return;
  const lose = s.k === 'none';
  wrap.classList.add(lose ? 'lose' : 'win');
  const fx = document.createElement('div');
  fx.className = 'wheel-fx ' + (lose ? 'fx-lose' : 'fx-win');
  let bits = '';
  if (lose) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.3;
      bits += `<i class="fx-dust" style="--x:${(Math.cos(a) * 62).toFixed(0)}px;--y:${(Math.sin(a) * 34 + 10).toFixed(0)}px;--d:${(0.32 + (i % 3) * 0.04).toFixed(2)}s"></i>`;
    }
  } else {
    const cols = ['#ffd23f', '#ff5a5f', '#3ec46d', '#4aa8ff', '#b06cff', '#ff9f1c', '#ffffff'];
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = 70 + Math.random() * 90;
      bits += `<i class="fx-conf${i % 3 === 0 ? ' r' : ''}" style="--x:${(Math.cos(a) * d).toFixed(0)}px;--y:${(Math.sin(a) * d - 30).toFixed(0)}px;--r:${(Math.random() * 720 - 360).toFixed(0)}deg;--c:${cols[i % cols.length]};--d:${(Math.random() * 0.15).toFixed(2)}s"></i>`;
    }
  }
  fx.innerHTML = `${lose ? '' : '<div class="fx-burst"></div>'}${bits}<div class="fx-card${lose ? ' none' : ''}"><div class="fx-ico">${wheelLabel(s)}</div><b>${prizeText(s)}</b></div>`;
  wrap.appendChild(fx);
  if (s.k === 'coins') setTimeout(() => coinBurst($('#menu-coins')), 350);
  setTimeout(() => {
    fx.classList.add('out');
    setTimeout(() => { fx.remove(); wrap.classList.remove('lose'); }, 400);
  }, lose ? 1900 : 2500);
}

// ---------- Tagesquiz ----------
// Jeden Tag eine Allgemeinwissen-Frage (für alle Spieler dieselbe). Ein Versuch pro
// Tag; richtig = 1 Ticket fürs Glücksrad. Die Fragen (js/data/quiz.js) werden erst
// beim Öffnen geladen. Format je Frage: [DE-Frage, DE richtig, DE falsch ×3,
// EN-Frage, EN richtig, EN falsch ×3] – die Antworten werden pro Tag gemischt.
const QUIZ_EPOCH = Date.UTC(2026, 11, 1);
let quizData = null;
function quizDay(d = new Date()) {
  return Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - QUIZ_EPOCH) / 864e5);
}
function quizOpen() { return save.quiz.last !== dayKey(); }
function refreshQuizBadge() {
  const b = $('#quiz-badge');
  if (!b) return;
  const open = quizOpen();
  b.innerHTML = open ? '<span class="cap-mid">!</span>' : '';
  b.classList.toggle('hidden', !open);
  $('#btn-quiz').classList.toggle('ready', open);
}
const escHtml = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function quizStats() {
  const q = save.quiz;
  return `<p class="quiz-info"><span class="ticket"></span> ${save.wheel.tickets} ${t(save.wheel.tickets === 1 ? 'ticketWord' : 'ticketsWord')} · ${fill(t('quizScore'), { r: q.right, n: q.total })}${q.streak > 0 ? ` · 🔥 ${q.streak}` : ''}</p>`;
}
async function showQuiz() {
  if (!quizOpen()) {
    showDialog({
      title: t('quizTitle'),
      cls: 'quiz-dlg',
      html: `<p>${t('quizDone')}</p>${quizStats()}`,
      actions: [{ label: t('close'), fn: () => { hideModal(); refreshMenu(); } }],
    });
    return;
  }
  try {
    if (!quizData) quizData = (await import('./data/quiz.js')).QUIZ;
  } catch {
    toast(t('quizLoadErr'), 2200);
    return;
  }
  const n = quizData.length;
  const day = quizDay();
  const q = quizData[((day % n) + n) % n];
  const o = getLang() === 'de' ? 0 : 5;
  const answers = [1, 2, 3, 4].map((i) => ({ txt: q[o + i], ok: i === 1 }));
  const rng = makeRng(day * 7919 + 17);
  for (let i = answers.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [answers[i], answers[j]] = [answers[j], answers[i]];
  }
  showDialog({
    title: t('quizTitle'),
    cls: 'quiz-dlg',
    html: `<p class="quiz-q">${escHtml(q[o])}</p><div class="quiz-ans">${answers.map((a, i) => `<button class="btn quiz-a" data-i="${i}">${escHtml(a.txt)}</button>`).join('')}</div><p class="quiz-info" id="quiz-info">${t('quizHint')}<br><small>${t('quizStreakHint')}</small></p>`,
    actions: [{ label: t('close'), cls: 'quiz-close', fn: () => { hideModal(); refreshMenu(); } }],
  });
  document.querySelectorAll('#modal-panel .quiz-a').forEach((b) => { b.onclick = () => answerQuiz(+b.dataset.i, answers); });
}
function answerQuiz(i, answers) {
  if (!quizOpen()) return;
  const ok = answers[i].ok;
  // Sofort speichern: kein zweiter Versuch durch Neuladen
  save.quiz.last = dayKey();
  save.quiz.total++;
  let streakBonus = false;
  if (ok) {
    save.quiz.right++;
    save.wheel.tickets++;
    const y = new Date();
    y.setDate(y.getDate() - 1);
    save.quiz.streak = save.quiz.lastRight === dayKey(y) ? (save.quiz.streak || 0) + 1 : 1;
    save.quiz.lastRight = dayKey();
    streakBonus = save.quiz.streak % 7 === 0;
    if (streakBonus) save.wheel.tickets++;
  } else save.quiz.streak = 0;
  writeSave(save);
  setTimeout(checkAch, 1500);
  document.querySelectorAll('#modal-panel .quiz-a').forEach((b, k) => {
    b.disabled = true;
    if (answers[k].ok) b.classList.add('right');
    else if (k === i) b.classList.add('wrong');
  });
  const info = $('#quiz-info');
  if (info) {
    info.innerHTML = ok
      ? `<b class="quiz-res ok">${t('quizRight')}</b><span class="ticket-gain"><span class="ticket"></span>+1 ${t('ticketWord')}</span>${save.quiz.streak > 1 ? `<span class="streak-flame small">🔥 ${fill(t('quizStreak'), { n: save.quiz.streak })}</span>` : ''}${streakBonus ? `<span class="ticket-gain bonus"><span class="ticket"></span>${t('quizStreakBonus')}</span>` : ''}`
      : `<b class="quiz-res">${t('quizWrong')}</b>`;
    info.insertAdjacentHTML('afterend', quizStats());
  }
  if (ok) {
    sfx.coin(); vibrate(20);
    const box = document.querySelector('#modal-panel .actions');
    const b = document.createElement('button');
    b.className = 'btn primary';
    b.textContent = t('quizToWheel');
    b.onclick = () => showWheel();
    box.prepend(b);
  } else sfx.noRamp();
  refreshWheelBadge();
  refreshQuizBadge();
}

// Münzen fliegen von der Mitte zur Münzanzeige
function coinBurst(target) {
  const r = target.getBoundingClientRect();
  const cx = window.innerWidth / 2, cy = window.innerHeight / 2;
  for (let i = 0; i < 10; i++) {
    const c = document.createElement('span');
    c.className = 'coin fly-coin';
    c.style.left = cx + 'px';
    c.style.top = cy + 'px';
    c.style.setProperty('--dx', (r.left + r.width / 2 - cx) + 'px');
    c.style.setProperty('--dy', (r.top + r.height / 2 - cy) + 'px');
    c.style.setProperty('--sx', ((Math.random() - 0.5) * 180) + 'px');
    c.style.setProperty('--sy', ((Math.random() - 0.5) * 180) + 'px');
    c.style.animationDelay = i * 0.05 + 's';
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 1500 + i * 50);
  }
  setTimeout(() => { target.parentElement.classList.remove('bump'); void target.offsetWidth; target.parentElement.classList.add('bump'); }, 900);
}

// Für Tests in der Konsole
window.__pr = { dailyLevel, showAch, showDailyLv, get game() { return game; }, get duel() { return duel; }, get live() { return live; }, liveHost, liveJoin, startDuel, duelCode, view, startLevel, get save() { return save; }, onBooster: (k) => onBooster(BOOSTERS.find((b) => b.key === k)) };

// ---------- Duell per Link ----------
// Ein Spieler schafft ein Level auf Zeit und schickt einen Link mit Level, Zeit, Zügen
// und Namen. Wer den Link öffnet, spielt dasselbe Level gegen diese Zeit. Kein Server nötig.
const DUEL_REWARD = 25;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fill = (str, o) => str.replace(/\{(\w)\}/g, (_, k) => (o[k] ?? ''));

function fmtTime(ms) {
  const s = Math.max(0, ms) / 1000;
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return m > 0 ? `${m}:${r.toFixed(1).padStart(4, '0')}` : `${r.toFixed(1)} s`;
}
// ---------- Zeitlimit (Level-Typ „timer“, ab v0.8.0) ----------
// Die Uhr läuft ab dem ersten Zug und steht, solange ein Fenster offen ist.
function setupLevelTimer() {
  stopLevelTimer();
  const tm = !duel && !coop && LEVELS[levelNo - 1]?.time;
  if (!tm) return;
  lvTimer = { left: tm * 1000, last: 0, started: false };
  const hd = $('#hud-duel');
  hd.classList.remove('hidden', 'running', 'behind');
  hd.classList.add('countdown-mode');
  $('#hud-time').textContent = fmtClock(lvTimer.left + 999);
  lvTimer.iv = setInterval(tickLevelTimer, 200);
}
function stopLevelTimer() {
  if (!lvTimer) return;
  clearInterval(lvTimer.iv);
  lvTimer = null;
  $('#hud-duel').classList.remove('countdown-mode', 'running', 'behind');
}
function tickLevelTimer() {
  if (!lvTimer || !game || game.status !== 'playing') return;
  const now = performance.now();
  const run = lvTimer.started && !modalOpen() && !document.hidden;
  if (run && lvTimer.last) lvTimer.left -= now - lvTimer.last;
  lvTimer.last = now;
  const hd = $('#hud-duel');
  hd.classList.toggle('running', run && lvTimer.left > 10000);
  hd.classList.toggle('behind', lvTimer.left <= 10000);
  $('#hud-time').textContent = fmtClock(lvTimer.left + 999);
  if (lvTimer.left <= 0) {
    game.status = 'lost';
    handleLost('time');
  }
}

function fmtClock(ms) {
  const s = Math.floor(Math.max(0, ms) / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function cleanNick(v) {
  return String(v || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 14);
}

function duelCode(l, time, moves, n) {
  const json = JSON.stringify({ v: 1, l, t: Math.round(time), m: moves, n: cleanNick(n) });
  const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(json)));
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function parseDuelCode(code) {
  try {
    const b64 = code.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
    const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
    const l = Number(o.l), tm = Number(o.t), m = Number(o.m);
    if (!Number.isInteger(l) || l < 1 || l > LEVELS.length) return null;
    if (!Number.isFinite(tm) || tm < 500 || tm > 3600000) return null;
    return { l, t: Math.round(tm), m: Number.isInteger(m) && m > 0 && m < 10000 ? m : 0, n: cleanNick(o.n) || '???', code: code.slice(0, 200) };
  } catch { return null; }
}

function readDuelLink() {
  const p = new URLSearchParams(location.search);
  const code = p.get('duel');
  if (code === null) return null;
  // Link aus der Adresszeile entfernen, damit ein Neuladen nicht erneut fragt
  p.delete('duel');
  const q = p.toString();
  try { history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash); } catch {}
  return parseDuelCode(code) || { bad: true };
}

function duelUrl(code) {
  const base = location.protocol === 'https:' || location.hostname === 'localhost' ? location.origin + location.pathname : 'https://pallet-rush.github.io/';
  return `${base}?duel=${code}`;
}

function startDuel(level, opp = null) {
  duel = { level, opp, t0: 0, time: 0, timer: 0 };
  goFullscreen();
  startLevel(level);
}

function endDuel() {
  endLive();
  if (duel) clearInterval(duel.timer);
  duel = null;
  document.body.classList.remove('duel-mode');
  $('#hud-duel').classList.add('hidden');
}

function resetDuelClock() {
  clearInterval(duel.timer);
  duel.t0 = 0;
  duel.time = 0;
  $('#hud-time').textContent = '0:00';
  $('#hud-duel').classList.remove('ahead', 'behind', 'running');
  $('#hud-opp').innerHTML = duel.opp ? `<b>${esc(duel.opp.n)}</b> ${fmtClock(duel.opp.t)}` : '';
  $('#hud-opp').classList.toggle('hidden', !duel.opp);
}

function startDuelClock() {
  duel.t0 = performance.now();
  $('#hud-duel').classList.add('running');
  const tick = () => {
    if (!duel || !duel.t0 || duel.time) return;
    const ms = performance.now() - duel.t0;
    $('#hud-time').textContent = fmtClock(ms);
    if (duel.opp) $('#hud-duel').classList.toggle('behind', ms > duel.opp.t);
  };
  tick();
  duel.timer = setInterval(tick, 200);
}

function stopDuelClock() {
  clearInterval(duel.timer);
  duel.time = duel.t0 ? performance.now() - duel.t0 : 0;
  $('#hud-duel').classList.remove('running');
  $('#hud-time').textContent = fmtTime(duel.time);
  return duel.time;
}

// Name einmalig abfragen, dann weiter
function askNick(then) {
  if (save.nick) { then(); return; }
  showDialog({
    title: t('nickTitle'),
    text: t('nickText'),
    html: `<input id="nick-input" class="nick-input" maxlength="14" autocomplete="nickname" enterkeyhint="done" placeholder="${t('nickPh')}">`,
    actions: [{ label: t('ok'), cls: 'primary', fn: () => {
      const v = cleanNick($('#nick-input').value);
      if (!v) { $('#nick-input').focus(); $('#nick-input').classList.add('shake'); return; }
      save.nick = v;
      writeSave(save);
      then();
    } }],
  });
  const inp = $('#nick-input');
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#modal-panel .btn.primary').click(); });
  setTimeout(() => inp.focus(), 200);
}

// Zufälliges Level aus den zuletzt freigeschalteten (bekannte Mechaniken)
function pickDuelLevel() {
  const hi = Math.max(1, Math.min(save.maxLevel, LEVELS.length));
  const lo = Math.max(1, hi - 14);
  return lo + Math.floor(Math.random() * (hi - lo + 1));
}

function showDuelMenu() {
  askNick(() => {
    showDialog({
      title: t('duel'),
      cls: 'duel',
      html: `<div class="duel-art"><svg viewBox="0 0 48 48"><use href="#i-duel"/></svg></div><p>${t('liveIntro')}</p><p class="duel-rules">${t('coopIntro')}</p>`,
      actions: [
        { label: t('liveHost'), cls: 'primary pulse', fn: () => liveHost('duel') },
        { label: t('coopHost'), cls: 'primary', fn: () => liveHost('coop') },
        { label: t('liveJoin'), fn: () => askLiveCode() },
        { label: t('timeDuel'), fn: showTimeDuel },
        { label: t('back'), cls: 'quiet', fn: hideModal },
      ],
    });
  });
}

function showChallenge(c) {
  if (c.bad) { toast(t('duelBadLink'), 2500); checkDaily(); return; }
  showDialog({
    title: t('challengeTitle'),
    cls: 'duel',
    html: `<div class="duel-art"><svg viewBox="0 0 48 48"><use href="#i-duel"/></svg></div><p>${fill(t('challengeText'), { n: `<b>${esc(c.n)}</b>`, l: c.l, t: `<b>${fmtTime(c.t)}</b>` })}</p><p class="duel-rules">${t('duelRules')}</p>`,
    actions: [
      { label: t('accept'), cls: 'primary pulse', fn: () => askNick(() => startDuel(c.l, c)) },
      { label: t('decline'), cls: 'quiet', fn: () => { hideModal(); setTimeout(checkDaily, 400); } },
    ],
  });
}

function duelWon() {
  if (duel.live) { liveWon(); return; }
  const time = stopDuelClock();
  const opp = duel.opp;
  const moves = game.moves;
  $('#warn').classList.add('hidden');
  sfx.win();
  view.celebrate?.();
  updateProgress();
  save.stats.won++;
  let title = t('duelDone'), text = t('duelDoneText'), reward = 0, cls = 'win duel';
  if (opp) {
    const diff = Math.abs(time - opp.t);
    if (Math.round(time / 100) === Math.round(opp.t / 100)) { title = t('duelTie'); text = ''; }
    else if (time < opp.t) {
      title = t('duelWin');
      text = fill(t('duelWinText'), { d: fmtTime(diff), n: esc(opp.n) });
      if (save.duels[opp.code] === undefined) reward = DUEL_REWARD;
    } else {
      title = t('duelLose');
      text = fill(t('duelLoseText'), { d: fmtTime(diff), n: esc(opp.n) });
      cls = 'duel lose-duel';
    }
    const best = save.duels[opp.code];
    save.duels[opp.code] = best === undefined ? Math.round(time) : Math.min(best, Math.round(time));
    // nur die letzten 50 Duelle merken
    const keys = Object.keys(save.duels);
    if (keys.length > 50) for (const k of keys.slice(0, keys.length - 50)) delete save.duels[k];
  }
  const coinsBefore = save.coins;
  save.coins += reward;
  writeSave(save);
  const row = (name, ms, me) => `<div class="dr ${me ? 'me' : ''}"><span>${name}</span><b>${fmtTime(ms)}</b></div>`;
  const rows = opp && time >= opp.t
    ? row(esc(opp.n), opp.t, false) + row(esc(save.nick), time, true)
    : row(esc(save.nick), time, true) + (opp ? row(esc(opp.n), opp.t, false) : '');
  showDialog({
    title,
    cls,
    html: `<div class="duel-board"><small>${t('level')} ${levelNo}</small>${rows}</div>${text ? `<p>${text}</p>` : ''}${reward ? `<div class="reward"><span class="coin"></span><span class="reward-num">+${reward}</span> <small>${t('duelReward')}</small></div>` : ''}`,
    // Verloren: zuerst „Nochmal“; sonst zuerst Herausfordern
    actions: (cls.includes('lose-duel') ? [
      { label: t('again'), cls: 'primary pulse', fn: () => startLevel(levelNo) },
      { label: t('challenge'), fn: () => shareDuel(levelNo, time, moves) },
    ] : [
      { label: opp ? t('challengeBack') : t('challenge'), cls: 'primary pulse', fn: () => shareDuel(levelNo, time, moves) },
      { label: t('again'), fn: () => startLevel(levelNo) },
    ]).concat([{ label: t('menu'), cls: 'quiet', fn: showMenu }]),
  });
  if (reward) setTimeout(() => { countUp($('#hud-coins'), coinsBefore, save.coins, 900); sfx.coin(); }, 500);
}

function duelLost() {
  if (duel.live) { liveLost(); return; }
  stopDuelClock();
  save.stats.lost++;
  writeSave(save);
  $('#warn').classList.add('hidden');
  sfx.lose();
  vibrate(60);
  showDialog({
    title: t('lost'),
    cls: 'lose',
    html: `<img class="result-art lose" src="assets/lose.png" alt=""><p>${t('duelLostText')}</p>`,
    actions: [
      { label: t('again'), cls: 'primary', fn: () => startLevel(levelNo) },
      { label: t('menu'), cls: 'quiet', fn: showMenu },
    ],
  });
}

async function shareDuel(l, time, moves) {
  const url = duelUrl(duelCode(l, time, moves, save.nick));
  const text = fill(t('shareText'), { l, t: fmtTime(time) });
  if (navigator.share) {
    try { await navigator.share({ title: 'Pallet Rush', text, url }); return; }
    catch (e) { if (e && e.name === 'AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`);
    toast(t('linkCopied'), 2500);
    return;
  } catch {}
  // Letzte Möglichkeit: Link zum Markieren anzeigen
  const keep = $('#modal-panel .actions');
  const box = document.createElement('input');
  box.className = 'nick-input link-box';
  box.readOnly = true;
  box.value = url;
  box.setAttribute('aria-label', t('copyLink'));
  keep.parentElement.insertBefore(box, keep);
  box.focus();
  box.select();
}

function showTimeDuel() {
  showDialog({
    title: t('duelTitle'),
    cls: 'duel',
    html: `<p>${t('duelIntro')}</p><p class="duel-rules">${t('duelRules')}</p>`,
    actions: [
      { label: t('duelStart'), cls: 'primary pulse', fn: () => startDuel(pickDuelLevel()) },
      { label: t('back'), cls: 'quiet', fn: showDuelMenu },
    ],
  });
}

// ---------- Live-Duell (Echtzeit) ----------
// Beide spielen gleichzeitig dasselbe Level; jeder sieht den Fortschritt des anderen.
// Wer zuerst fertig ist, gewinnt. Verlieren (alle Rampen voll) kostet nur Zeit: neu starten.
const LIVE_REWARD = 20;
const oppName = () => esc(live?.opp?.n || '???');

function readLiveLink() {
  const p = new URLSearchParams(location.search);
  const code = (p.get('live') || '').toUpperCase();
  if (!p.has('live')) return null;
  p.delete('live');
  const q = p.toString();
  try { history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash); } catch {}
  return validCode(code) ? code : null;
}

function liveUrl(code) {
  const base = location.protocol === 'https:' || location.hostname === 'localhost' ? location.origin + location.pathname : 'https://pallet-rush.github.io/';
  return `${base}?live=${code}`;
}

function endLive() {
  endCoop();
  if (!live) return;
  const l = live;
  live = null;
  clearTimeout(l.cdTimer);
  $('#countdown').classList.add('hidden');
  try { l.link?.send({ type: 'bye' }); } catch {}
  l.link?.close();
}

function newLive(host, code, mode = 'duel') {
  endLive();
  live = { host, code, mode, link: null, opp: null, round: 0, ready: {}, myTime: null, oppTime: null, oppProg: null, over: false, countdown: false, pick: null, score: { me: 0, opp: 0 } };
  const me = live;
  me.link = new LiveLink({
    onOpen: () => { if (live === me) me.link.send({ type: 'hello', n: save.nick, max: save.maxLevel, v: VERSION }); },
    onMessage: (m) => { if (live === me) onLiveMsg(m); },
    onClose: (reason) => { if (live === me) liveGone(reason); },
  });
  return me;
}

function liveHost(mode = 'duel') {
  askNick(async () => {
    let me = null;
    for (let tries = 0; tries < 3; tries++) {
      me = newLive(true, newCode(), mode);
      showLiveRoom();
      try { await me.link.host(me.code); break; }
      catch (e) {
        if (live !== me) return;
        if (e.message === 'taken' && tries < 2) continue;
        liveGone('net');
        return;
      }
    }
    if (live === me) { me.waiting = true; showLiveRoom(); }
  });
}

function showLiveRoom() {
  if (!live) return;
  const code = live.code;
  showDialog({
    title: live.mode === 'coop' ? t('coopTitle') : t('liveTitle'),
    cls: 'duel live',
    html: `<p>${t('liveCodeText')}</p><div class="live-code">${code.split('').map((c) => `<span>${c}</span>`).join('')}</div>`
      + `<p class="live-status"><i class="live-dot"></i>${live.opp ? fill(t('liveConnected'), { n: oppName() }) : live.waiting ? t('liveWaiting') : t('liveConnecting')}</p>`,
    actions: [
      { label: t('liveShare'), cls: 'primary', fn: () => shareLive(code) },
      { label: t('cancel'), cls: 'quiet', fn: () => { endLive(); hideModal(); } },
    ],
  });
}

async function shareLive(code) {
  const url = liveUrl(code);
  const text = fill(t('liveShareText'), { c: code });
  if (navigator.share) {
    try { await navigator.share({ title: 'Pallet Rush', text, url }); return; }
    catch (e) { if (e && e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(`${text} ${url}`); toast(t('linkCopied'), 2500); } catch { toast(url, 4000); }
}

function askLiveCode(prefill = '') {
  askNick(() => {
    showDialog({
      title: t('liveJoin'),
      html: `<input id="live-input" class="nick-input live-input" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" placeholder="${t('liveEnterCode')}" value="${esc(prefill)}">`,
      actions: [
        { label: t('liveJoinBtn'), cls: 'primary', fn: () => {
          const inp = $('#live-input');
          const c = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
          if (!validCode(c)) { inp.classList.remove('shake'); void inp.offsetWidth; inp.classList.add('shake'); inp.focus(); return; }
          liveJoin(c);
        } },
        { label: t('back'), cls: 'quiet', fn: showDuelMenu },
      ],
    });
    const inp = $('#live-input');
    inp.addEventListener('input', () => { inp.value = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4); });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#modal-panel .btn.primary').click(); });
    setTimeout(() => inp.focus(), 200);
  });
}

function liveJoin(code) {
  askNick(async () => {
    const me = newLive(false, code);
    showDialog({
      title: t('liveTitle'),
      cls: 'duel live',
      html: `<div class="live-code small">${code.split('').map((c) => `<span>${c}</span>`).join('')}</div><p class="live-status"><i class="live-dot"></i>${t('liveConnecting')}</p>`,
      actions: [{ label: t('cancel'), cls: 'quiet', fn: () => { endLive(); hideModal(); } }],
    });
    try { await me.link.join(code); }
    catch { if (live === me) liveGone('net'); }
  });
}

function onLiveMsg(m) {
  switch (m.type) {
    case 'hello': {
      live.opp = { n: cleanNick(m.n) || '???', max: Math.max(1, Math.min(LEVELS.length, m.max | 0 || 1)) };
      if (live.host) live.link.send({ type: 'mode', mode: live.mode });
      showLiveLobby();
      break;
    }
    case 'mode':
      if (!live.host && (m.mode === 'coop' || m.mode === 'duel')) { live.mode = m.mode; if (!live.round) showLiveLobby(); }
      break;
    case 'pick': // Levelwunsch des anderen (0 = Zufall)
      setPick(Number.isInteger(m.level) && m.level >= 1 && m.level <= LEVELS.length ? Math.min(m.level, mpMaxLevel()) : null, true);
      break;
    case 'start':
      if (!live.host && Number.isInteger(m.level) && m.level >= 1 && m.level <= LEVELS.length) {
        if (m.mode === 'coop') beginCoopRound(m.level, m.round | 0);
        else beginLiveRound(m.level, m.round | 0);
      }
      break;
    case 'tap': // Gast möchte einen LKW losschicken (nur der Gastgeber entscheidet)
      if (live.host && coop && m.round === coop.round && Number.isInteger(m.id)) coopApply(m.id, 1);
      break;
    case 'mv': // Gastgeber hat einen Zug ausgeführt
      if (!live.host && coop && m.round === coop.round && Number.isInteger(m.id)) coopRemoteMove(m.id);
      break;
    case 'nack':
      if (!live.host && coop && m.round === coop.round && Number.isInteger(m.id)) tapFeedback(m.id, { reason: String(m.reason), blocker: m.blocker, key: m.key });
      break;
    case 'resync':
      if (live.host && coop) coopStart(levelNo);
      break;
    case 'prog': {
      const was = live.oppProg;
      live.oppProg = { done: m.done | 0, total: m.total | 0, st: String(m.st || '') };
      if (was && m.done === 0 && was.done > 0 && duel?.live && !live.over) toast(fill(t('liveOppRestart'), { n: oppName() }), 1300);
      updateLiveHud();
      break;
    }
    case 'won':
      if (typeof m.t === 'number' && m.round === live.round) { live.oppTime = m.t; resolveLive(); }
      break;
    case 'rematch':
      live.ready.opp = true;
      if (live.host && live.ready.me) liveStartRound();
      else if (live.over) {
        const st = $('#modal-panel .live-status');
        if (st) st.innerHTML = `<i class="live-dot on"></i>${fill(t('liveRematchAsk'), { n: oppName() })}`;
      }
      break;
    case 'bye':
      liveGone('left');
      break;
    default: break;
  }
}

// Level der nächsten Runde (ab v0.7.3): gewähltes Level, sonst Zufall ab Level 11
// (1–10 sind Lernlevel). Die Wahl gilt für eine Runde. Ab v0.9.7 nur Level, die beide
// Spieler schon freigespielt haben (Stand des anderen aus 'hello').
const RANDOM_FROM = 11;
function mpMaxLevel() {
  return Math.max(1, Math.min(LEVELS.length, save.maxLevel, live?.opp?.max || 1));
}
function nextMpLevel() {
  const max = mpMaxLevel();
  const n = live?.pick;
  if (n) return Math.min(n, max);
  const lo = max >= RANDOM_FROM ? RANDOM_FROM : 1;
  return lo + Math.floor(Math.random() * (max - lo + 1));
}

function liveStartRound() {
  if (!live || !live.host) return;
  const level = nextMpLevel();
  const round = live.round + 1;
  live.link.send({ type: 'start', level, round });
  beginLiveRound(level, round);
}

function beginLiveRound(level, round) {
  if (duel) clearInterval(duel.timer);
  Object.assign(live, { round, ready: {}, myTime: null, oppTime: null, oppProg: { done: 0, total: 0, st: 'playing' }, over: false, rewarded: false, pick: null });
  duel = { level, opp: null, live: true, t0: 0, time: 0, timer: 0 };
  hideModal();
  goFullscreen();
  startLevel(level);
  updateLiveHud();
  runCountdown();
}

function runCountdown() {
  const el = $('#countdown');
  live.countdown = true;
  const steps = ['3', '2', '1', t('liveGo')];
  let i = 0;
  const me = live;
  const step = () => {
    if (live !== me) return;
    if (i >= steps.length) { el.classList.add('hidden'); return; }
    el.textContent = steps[i];
    el.classList.remove('hidden', 'pop');
    void el.offsetWidth;
    el.classList.add('pop');
    if (i < 3) sfx.tap(); else { sfx.start?.(); live.countdown = false; startDuelClock(); }
    i++;
    me.cdTimer = setTimeout(step, i === steps.length ? 600 : 800);
  };
  step();
}

function updateLiveHud() {
  if (!live || !duel?.live) return;
  const p = live.oppProg || { done: 0, total: 0 };
  const total = p.total || game?.trucks.length || 1;
  const pct = Math.round((Math.min(p.done, total) / total) * 100);
  const el = $('#hud-opp');
  el.classList.remove('hidden');
  el.innerHTML = `<b>${oppName()}</b><span class="opp-bar"><i style="width:${pct}%"></i></span><span class="opp-num">${Math.min(p.done, total)}/${total}</span>`;
}

function liveWon() {
  const time = stopDuelClock();
  live.myTime = time;
  live.link.send({ type: 'won', t: time, round: live.round });
  $('#warn').classList.add('hidden');
  sfx.win();
  view.celebrate?.();
  updateProgress();
  resolveLive();
}

function liveLost() {
  // Uhr läuft weiter: schnell neu starten
  $('#warn').classList.add('hidden');
  sfx.lose();
  vibrate(60);
  showDialog({
    title: t('lost'),
    cls: 'lose',
    html: `<p>${t('liveLostText')}</p>`,
    actions: [
      { label: t('liveRestart'), cls: 'primary pulse', fn: () => startLevel(levelNo) },
      { label: t('menu'), cls: 'quiet', fn: showMenu },
    ],
  });
}

// Ergebnis: kleinere Zeit gewinnt (beide Seiten rechnen gleich)
function resolveLive() {
  if (!live) return;
  const me = live.myTime, opp = live.oppTime;
  let result = null;
  if (me != null && (opp == null || me <= opp)) result = 'win';
  else if (opp != null && (me == null || opp < me)) result = 'lose';
  if (!result || live.shown === result + live.round) return;
  live.shown = result + live.round;
  live.over = true;
  if (live.counted !== live.round) { live.counted = live.round; live.score[result === 'win' ? 'me' : 'opp']++; }
  if (result === 'lose' && me == null) {
    // Gegner ist schon im Ziel: eigenes Spiel anhalten
    stopDuelClock();
    setSelecting(null);
    sfx.lose();
  }
  let reward = 0;
  if (result === 'win' && !live.rewarded) {
    live.rewarded = true;
    reward = LIVE_REWARD;
    save.coins += reward;
    save.stats.won++;
    writeSave(save);
    updateCoins();
  }
  const row = (name, ms, isMe) => `<div class="dr ${isMe ? 'me' : ''}"><span>${name}</span><b>${ms != null ? fmtTime(ms) : `<small>${t('liveOppPlaying')}</small>`}</b></div>`;
  const rows = result === 'win'
    ? row(esc(save.nick), me, true) + row(oppName(), opp, false)
    : row(oppName(), opp, false) + row(esc(save.nick), me, true);
  showDialog({
    title: result === 'win' ? t('liveWin') : fill(t('liveLose'), { n: oppName() }),
    cls: result === 'win' ? 'win duel' : 'duel lose-duel',
    html: `<div class="duel-board"><small>${t('level')} ${levelNo}</small>${rows}</div>`
      + scoreHtml()
      + (reward ? `<div class="reward"><span class="coin"></span><span class="reward-num">+${reward}</span> <small>${t('duelReward')}</small></div>` : '')
      + pickHtml()
      + `<p class="live-status"><i class="live-dot on"></i>${live.ready.opp ? fill(t('liveRematchAsk'), { n: oppName() }) : '&nbsp;'}</p>`,
    actions: [
      { label: t('liveRematch'), cls: 'primary pulse', fn: liveRematch },
      { label: t('menu'), cls: 'quiet', fn: showMenu },
    ],
  });
  bindPick();
}

// Spielstand über mehrere Runden (ab v0.7.3)
function scoreHtml() {
  if (!live) return '';
  const s = live.score;
  return `<div class="mp-score"><small>${t('mpScore')}</small><div><span class="me">${esc(save.nick)}</span><b>${s.me} : ${s.opp}</b><span>${oppName()}</span></div></div>`;
}

// Levelwahl für die nächste Runde: Zufall oder eine Nummer. Beide dürfen wählen,
// der letzte Wunsch gilt; der Gastgeber startet damit die Runde.
function pickHtml() {
  if (!live) return '';
  const n = live.pick;
  const max = mpMaxLevel();
  return `<div class="mp-pick"><span class="mp-lbl">${t('mpNext')}</span>`
    + `<button type="button" class="mp-rand ${n ? '' : 'on'}">${t('mpRandom')}</button>`
    + `<input class="mp-num ${n ? 'on' : ''}" type="number" inputmode="numeric" min="1" max="${max}" placeholder="${t('mpPick')}" value="${n || ''}"></div>`
    + `<p class="mp-range">${fill(t('mpRange'), { m: max })}</p>`;
}

function bindPick() {
  const box = $('#modal-panel .mp-pick');
  if (!box) return;
  const rand = box.querySelector('.mp-rand');
  const num = box.querySelector('.mp-num');
  rand.onclick = () => { num.value = ''; setPick(null); };
  const commit = () => {
    const v = parseInt(num.value, 10);
    if (!v) { setPick(null); return; }
    const n = Math.max(1, Math.min(mpMaxLevel(), v));
    num.value = n;
    setPick(n);
  };
  num.addEventListener('change', commit);
  num.addEventListener('keydown', (e) => { if (e.key === 'Enter') { commit(); num.blur(); } });
}

function setPick(n, fromOpp = false) {
  if (!live) return;
  live.pick = n || null;
  if (!fromOpp) live.link?.send({ type: 'pick', level: live.pick || 0 });
  const box = $('#modal-panel .mp-pick');
  if (box) {
    box.querySelector('.mp-rand').classList.toggle('on', !live.pick);
    const num = box.querySelector('.mp-num');
    num.classList.toggle('on', !!live.pick);
    if (fromOpp) num.value = live.pick || '';
  }
  if (fromOpp) toast(live.pick ? fill(t('mpOppPicked'), { n: oppName(), l: live.pick }) : fill(t('mpOppRandom'), { n: oppName() }), 1800);
}

// Nach dem Verbinden: Levelwahl, der Gastgeber startet
function showLiveLobby() {
  if (!live || !live.opp) return;
  const coopMode = live.mode === 'coop';
  showDialog({
    title: coopMode ? t('coopTitle') : t('liveTitle'),
    cls: 'duel live',
    html: `<p class="live-status"><i class="live-dot on"></i>${fill(t('mpConnected'), { n: oppName() })}</p>`
      + pickHtml()
      + (live.host ? '' : `<p class="live-status">${fill(t('mpWaitHost'), { n: oppName() })}</p>`),
    actions: live.host
      ? [{ label: t('mpStart'), cls: 'primary pulse', fn: () => (coopMode ? coopStart() : liveStartRound()) },
        { label: t('cancel'), cls: 'quiet', fn: () => { endLive(); showMenu(); } }]
      : [{ label: t('cancel'), cls: 'quiet', fn: () => { endLive(); showMenu(); } }],
  });
  bindPick();
}

function liveRematch() {
  if (!live) return;
  live.ready.me = true;
  live.link.send({ type: 'rematch' });
  if (live.host && live.ready.opp) { liveStartRound(); return; }
  const st = $('#modal-panel .live-status');
  if (st) st.innerHTML = `<i class="live-dot"></i>${fill(t('liveRematchWait'), { n: oppName() })}`;
  const b = $('#modal-panel .btn.primary');
  if (b) { b.disabled = true; b.classList.remove('pulse'); }
}

function liveGone(reason) {
  if (!live) return;
  const name = oppName();
  const code = live.code;
  const inGame = !!((duel?.live || coop) && game);
  if (coop) { coop.over = true; endCoop(); }
  const l = live;
  live = null;
  clearTimeout(l.cdTimer);
  $('#countdown').classList.add('hidden');
  l.link?.close();
  if (duel?.live) { clearInterval(duel.timer); duel.live = false; duel.t0 = 0; }
  const text = reason === 'notfound' ? fill(t('liveNotFound'), { c: code })
    : reason === 'net' ? t('liveNet')
    : reason === 'p2p' ? t('liveP2p')
    : fill(t('liveLeft'), { n: name });
  const actions = reason === 'notfound'
    ? [{ label: t('liveJoin'), cls: 'primary', fn: () => askLiveCode() }, { label: t('menu'), cls: 'quiet', fn: showMenu }]
    : [{ label: t('menu'), cls: 'primary', fn: showMenu }];
  if (inGame || reason !== 'left' || modalOpen()) showDialog({ title: t('liveGone'), cls: 'lose', html: `<p>${text}</p>`, actions });
  else toast(text, 2500);
}

// ---------- Koop (ab v0.7.0) ----------
// Zwei Spieler, ein Hof: Der Hof wird in eine linke (Gastgeber) und eine rechte
// Hälfte (Gast) geteilt, jeder tippt nur seine LKWs an. Paletten, Rampen und
// Buchten teilen sich beide. Der Gastgeber führt alle Züge aus und schickt sie in
// derselben Reihenfolge an den Gast – so bleiben beide Spiele exakt gleich.
const COOP_REWARD = 25;
const COOP_COLORS = ['#1f6fe8', '#ff8a00'];

function endCoop() {
  if (!coop) return;
  coop = null;
  view.coop = null;
  document.body.classList.remove('coop-mode');
  document.body.classList.remove('duel-mode');
  $('#hud-duel').classList.add('hidden');
}

// Mittelpunkt eines LKWs im Raster (wie truckPose in der Ansicht)
function truckCenter(tr) {
  if (tr.dir == null) return [tr.x, tr.y];
  const [dx, dy] = DIRS[tr.dir];
  return [tr.x + 0.5 - (dx * (tr.len - 1)) / 2, tr.y + 0.5 - (dy * (tr.len - 1)) / 2];
}

// Aufteilung: nach x sortiert, linke Hälfte für den Gastgeber (auf beiden Geräten gleich)
function coopSplit(g) {
  const items = g.trucks.map((tr) => {
    const [x, y] = truckCenter(tr);
    return { id: tr.id, x, y };
  });
  items.sort((a, b) => a.x - b.x || a.y - b.y || a.id - b.id);
  const owner = new Int8Array(g.trucks.length);
  const half = Math.ceil(items.length / 2);
  items.forEach((it, i) => { owner[it.id] = i < half ? 0 : 1; });
  const split = items.length > 1 ? (items[half - 1].x + items[Math.min(half, items.length - 1)].x) / 2 : g.w / 2;
  return { owner, split };
}

function coopStart(level) {
  if (!live || !live.host) return;
  // ab v0.9.7 auch im Koop nur Level, die beide freigespielt haben
  const lv = level ? Math.min(level, mpMaxLevel()) : nextMpLevel();
  const round = live.round + 1;
  live.link.send({ type: 'start', mode: 'coop', level: lv, round });
  beginCoopRound(lv, round);
}

function beginCoopRound(level, round) {
  live.round = round;
  live.over = false;
  live.pick = null;
  endDuelOnly();
  coop = { me: live.host ? 0 : 1, round, owner: null, over: false };
  hideModal();
  goFullscreen();
  startLevel(level);
}

// Duell-Zustand löschen, ohne die Verbindung zu schließen
function endDuelOnly() {
  if (duel) clearInterval(duel.timer);
  duel = null;
  $('#hud-duel').classList.add('hidden');
}

function setupCoopLevel() {
  const { owner, split } = coopSplit(game);
  coop.owner = owner;
  coop.over = false;
  const partner = live?.opp?.n || '?';
  view.coop = { owner, split, me: coop.me, color: COOP_COLORS[1 - coop.me], initial: partner.slice(0, 1).toUpperCase() };
  $('#boosters').classList.add('hidden');
  $('#hud-duel').classList.remove('hidden');
  const el = $('#hud-opp');
  el.classList.remove('hidden');
  el.innerHTML = `<b>${t('coopWith')} ${oppName()}</b>`;
  toast(t(coop.me === 0 ? 'coopLeft' : 'coopRight'), 3200);
}

function coopTap(id) {
  if (!coop.owner || coop.owner[id] !== coop.me) {
    view.nudge(id, -1);
    sfx.blocked();
    toast(fill(t('coopNotYours'), { n: oppName() }), 1600);
    return;
  }
  if (live.host) coopApply(id, 0);
  else live.link.send({ type: 'tap', id, round: coop.round });
}

// Gastgeber: Zug prüfen und ausführen (who: 0 = selbst, 1 = Gast)
function coopApply(id, who) {
  if (!game || game.status !== 'playing' || coop.over) return;
  if (coop.owner[id] !== who) return;
  const tr = game.trucks[id];
  let res;
  if (tr && !view.canDispatch(game.partner(tr) ? 2 : 1) && game.canExit(tr)) res = { ok: false, reason: game.partner(tr) ? 'noRamp2' : 'noRamp' };
  else res = game.tap(id);
  if (!res.ok) {
    if (who === 0) tapFeedback(id, res);
    else live.link.send({ type: 'nack', id, round: coop.round, reason: res.reason, blocker: res.blocker, key: res.key });
    return;
  }
  live.link.send({ type: 'mv', id, round: coop.round });
  coopPlay(res);
}

// Gast: Zug des Gastgebers nachspielen
function coopRemoteMove(id) {
  if (!game || game.status !== 'playing') return;
  const res = game.tap(id);
  if (!res.ok) { live.link.send({ type: 'resync' }); return; }
  coopPlay(res);
}

function coopPlay(res) {
  hideBanner();
  sfx.tap();
  view.play(res.events);
  updateWarn();
}

function coopEnd(won) {
  if (!coop || coop.over) return;
  coop.over = true;
  $('#warn').classList.add('hidden');
  let reward = 0;
  if (won) {
    reward = COOP_REWARD;
    save.coins += reward;
    save.stats.won++;
    writeSave(save);
    updateCoins();
    sfx.win();
    view.celebrate?.();
    updateProgress();
  } else {
    sfx.lose();
    vibrate(60);
  }
  const host = coop.me === 0;
  const actions = host
    ? [
      { label: won ? t('next') : t('liveRestart'), cls: 'primary pulse', fn: () => coopStart(won ? 0 : live?.pick || levelNo) },
      { label: t('menu'), cls: 'quiet', fn: showMenu },
    ]
    : [{ label: t('menu'), cls: 'quiet', fn: showMenu }];
  showDialog({
    title: won ? t('coopWin') : t('lost'),
    cls: won ? 'win duel' : 'lose',
    html: (won ? `<img class="result-art" src="assets/win.png" alt=""><p>${fill(t('coopWinText'), { n: oppName() })}</p><div class="reward"><span class="coin"></span><span class="reward-num">+${reward}</span></div>` : `<p>${t('coopLostText')}</p>`)
      + (won ? pickHtml() : '')
      + (host ? '' : `<p class="live-status"><i class="live-dot on"></i>${fill(t('coopWait'), { n: oppName() })}</p>`),
    actions,
  });
  bindPick();
}

// Notbremse (ab v1.1.4): Ist das Level laut Spiellogik gewonnen, aber kein Sieg-Fenster da,
// obwohl die Anzeige seit 3 s ruht (oder seit 12 s überhaupt), wird der Sieg trotzdem gemeldet.
let wonWait = 0;
setInterval(() => {
  if (!game || game.status !== 'won' || wonHandled || modalOpen()) { wonWait = 0; return; }
  wonWait += view.isIdle() ? 4 : 1;
  if (wonWait >= 12) {
    wonWait = 0;
    view.endEv = null;
    handleWon();
  }
}, 1000);
