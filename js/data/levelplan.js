// Parameterplan für den Level-Generator (300 Level in 30 Abschnitten zu 10; im Spiel 15 Welten à 20).
// v0.7.0: alle Level ab 11 schwerer (mehr LKWs, schwächere Gewinnquote des simulierten Spielers), Level 4 und 8
// jedes Abschnitts sind lange Level (siehe makeLong).
// Wird nur von tools/levelgen.html genutzt, nicht vom Spiel selbst.
// Bedeutung der Parameter: siehe js/core/generator.js.
//
// Abwechslung: Jedes Level hat eine eigene Stau-Form (Herz, Stern, Kreis …),
// der Hof steht immer gerade (ab v0.5.1). Ab Welt 2 stehen immer mehr LKWs
// kreuz und quer (chaos = Anteil frei gestellter LKWs). Schwierigkeit steigt über
//  - mehr LKWs und Farben,
//  - dichteren Stau,
//  - kleinere Paletten-Pakete (die Schlange wechselt öfter die Farbe),
//  - target = Erfolgsquote simulierter Spieler (hoch = leicht).
//  Seit v0.3.2 liegen 3 Blöcke gleichzeitig an den Ausgabeplätzen; damit es ein
//  Rätsel bleibt, sind die Zielbänder deutlich niedriger und der Spielraum knapper.
// Das erste Level jeder Welt ist leichter (neue Mechanik lernen).

// minCell: Feldgröße im Hochformat mindestens 24 px → LKWs groß genug zum Antippen (ab v0.5.4)
const base = { ramps: 4, playouts: 60, slack: 2, minCell: 24 };

// Ab v0.5.4: höchste Gewinnquote eines simulierten Spielers, der 2 Züge vorausdenkt.
// Vorher gewann er Welt 1–2 fast immer – so leicht fühlten sich die Level auch an.
const W1_HUMAN = [1, 1, 0.75, 0.65, 0.55, 0.5, 0.45, 0.4, 0.35, 0.25];
const W1_HUMAN_LO = [0, 0, 0.25, 0.2, 0.15, 0.12, 0.1, 0.1, 0.06, 0];
const R_MAX = 5.0;

// Formen-Reihenfolge: keine zwei gleichen hintereinander
const SHAPE_CYCLE = [
  'circle', 'heart', 'diamond', 'star', 'hexagon', 'cross', 'blob', 'triangle',
  'ring', 'hourglass', 'arrow', 'wave', 'rect',
];

// Ab v0.5.0: Schwierigkeit über Fallen statt Erfolgsquote. traps = Mindestzahl an
// Stellen, an denen einer der zwei naheliegendsten Züge das Level unlösbar macht.
// Dazu mehr Farben (bis 8) und kein Spielraum (slack 0) außer in den ersten Leveln.
const W1_HARD = [
  { colors: 2, traps: 0 },
  { colors: 3, traps: 0 },
  { colors: 4, traps: 1, slack: 0 },
  { colors: 4, traps: 1, slack: 0 },
  { colors: 5, traps: 1, slack: 0 },
  { colors: 5, traps: 2, slack: 0 },
  { colors: 6, traps: 2, slack: 0 },
  { colors: 6, traps: 2, slack: 0 },
  { colors: 6, traps: 3, slack: 0 },
  { colors: 6, traps: 4, slack: 0 },
];

// Welt 1: Grundkurs (handverlesen)
const WORLD1 = [
  { shape: 'rect', angle: 0, R: 2.6, density: 0.55, colors: 2, mix: { S: 1 }, chunk: [4, 8], stay: 0.7, deep: 0, target: [0.85, 1], slack: 2 },
  { shape: 'circle', angle: 0, R: 3.2, density: 0.6, colors: 3, mix: { S: 3, M: 1 }, chunk: [4, 8], stay: 0.6, deep: 0.1, target: [0.7, 0.95], slack: 2 },
  { shape: 'diamond', angle: 0, R: 3.4, density: 0.62, colors: 3, mix: { S: 3, M: 1 }, chunk: [3, 7], stay: 0.6, deep: 0.15, target: [0.5, 0.8], slack: 1 },
  { shape: 'heart', angle: 0, R: 3.8, density: 0.64, colors: 3, mix: { S: 3, M: 2 }, chunk: [3, 7], stay: 0.55, deep: 0.2, target: [0.4, 0.7], slack: 1 },
  { shape: 'hexagon', angle: 0, R: 4.0, density: 0.66, colors: 4, mix: { S: 3, M: 2, L: 0.5 }, chunk: [3, 6], stay: 0.5, deep: 0.25, target: [0.35, 0.6], slack: 1 },
  { shape: 'star', angle: 0, R: 4.4, density: 0.66, colors: 4, mix: { S: 3, M: 2, L: 1 }, chunk: [3, 6], stay: 0.5, deep: 0.3, target: [0.3, 0.55], slack: 1 },
  { shape: 'cross', angle: 0, R: 4.6, density: 0.68, colors: 4, mix: { S: 3, M: 2, L: 1 }, chunk: [2, 6], stay: 0.5, deep: 0.3, target: [0.25, 0.5], slack: 1 },
  { shape: 'blob', angle: 0, R: 4.8, density: 0.7, colors: 5, mix: { S: 3, M: 2, L: 1 }, chunk: [2, 6], stay: 0.45, deep: 0.35, target: [0.22, 0.45], slack: 1 },
  { shape: 'triangle', angle: 0, R: 5.0, density: 0.7, colors: 5, mix: { S: 3, M: 2, L: 1 }, chunk: [2, 5], stay: 0.45, deep: 0.35, target: [0.2, 0.42], slack: 1 },
  { shape: 'ring', angle: 0, R: 5.2, density: 0.7, colors: 5, mix: { S: 3, M: 2, L: 1 }, chunk: [2, 5], stay: 0.4, deep: 0.4, target: [0.12, 0.35], slack: 0 },
].map((p, i) => ({ ...base, ...p, ...W1_HARD[i], human: W1_HUMAN[i], humanLo: W1_HUMAN_LO[i], R: Math.min(R_MAX, p.R) }));

// Ab v0.7.0: Lange Level (je Zehnerblock Level 4 und 8): mehr und größere LKWs
// (mehr Paletten) und – sobald Tore bekannt sind – ein Tor mit 4–6 wartenden LKWs.
const isLong = (j) => j === 3 || j === 7;
function makeLong(p, gateOk, trailerOk) {
  p.long = true;
  p.mix = { ...p.mix, L: (p.mix.L || 1) + 0.8 };
  if (trailerOk) p.mix.T = (p.mix.T || 0) + 0.8;
  p.minTrucks += 2;
  if (p.gates) p.gateQ = [Math.max(p.gateQ[0], 4), Math.max(p.gateQ[1], 6)];
  else if (gateOk && !(p.barriers >= 2)) { p.gates = 1; p.gateQ = [4, 6]; }
}

// ---------- Ab v1.1.0: ein Plan für alle 2000 Level ----------
// Neue Mechaniken: bis Level 100 alle 20 Level, bis 500 alle 50, danach alle 100.
// Jedes Level mischt die neueste Mechanik (in ihren ersten 10 Leveln immer) mit
// älteren, die reihum drankommen – so tauchen alle bekannten Mechaniken regelmäßig auf.
// Schwere (6.) und sehr schwere (10.) Level jedes Zehnerblocks sind immer schwerer als
// alle normalen Level des Blocks: mehr Fallen, mehr LKWs, dichter, eine Mechanik mehr.
export const MECH_SCHEDULE = [
  [21, 'hidden'], [41, 'gate'], [61, 'barrier'], [81, 'rush'],
  [101, 'trailer'], [151, 'chain'], [201, 'covered'], [251, 'turntable'],
  [301, 'special'], [351, 'cool'], [401, 'light'], [451, 'convoy'],
  [501, 'chameleon'], [601, 'pause'], [701, 'sweeper'], [801, 'zone'], [901, 'tanker'],
  [1001, 'cold'], [1101, 'door'], [1201, 'customs'], [1301, 'maint'], [1401, 'flip'],
  [1501, 'paint'], [1601, 'rampcolor'], [1701, 'tow'], [1801, 'wide'], [1901, 'fresh'],
];
// Level-Typen: erstes Level (siehe MECH_INTRO in js/main.js)
//   timer 123 · narrow 173 · bulk 225 · night 327 · precise 437
export const LEVEL_TYPE = {}; // Level-Nr. → Typ (für Banner und Anzeige)
export function isFinal(n) { return n % 20 === 0; }
export function planDifficulty(n) {
  if (n >= 20 && n % 10 === 0) return 'vhard';
  if (n === 10 || (n > 10 && n % 10 === 6)) return 'hard';
  return 'normal';
}

// Basis-Parameter (ohne Mechaniken), Level 11–100: Kurve wie bisher
function earlyBase(w, j) {
  const n = 10 + w * 10 + j;
  const intro = j === 0;
  const k = intro ? 0 : j;
  const lvl = w + k * 0.1;
  const minCell = w <= 2 ? 24 : w <= 5 ? 23 : 22;
  const rMax = (R_MAX * 24) / minCell;
  const p = {
    ...base,
    minCell,
    minTrucks: intro ? 9 + w : 10 + w + Math.floor(k / 4),
    shape: SHAPE_CYCLE[(n * 5) % SHAPE_CYCLE.length],
    angle: 0,
    chaos: intro ? Math.max(0, 0.1 * (w - 2)) : Math.min(0.85, Math.max(0, 0.1 * w + 0.02 * k - 0.1)),
    R: Math.min(rMax, 4.3 + lvl * 0.17 + (intro ? -0.2 : 0)),
    density: Math.min(0.82, 0.66 + lvl * 0.018),
    maxTrucks: 34,
    colors: Math.min(8, 6 + Math.floor(lvl / 3) - (intro ? 1 : 0)),
    mix: { S: 3, M: 2, L: 1 + lvl * 0.08 },
    chunk: [Math.max(1, 3 - Math.floor(lvl / 4)), Math.max(3, 6 - Math.floor(lvl / 3))],
    stay: Math.max(0.15, 0.45 - lvl * 0.03),
    deep: Math.min(0.75, 0.35 + lvl * 0.04),
    slack: 0,
    traps: intro ? 2 : Math.min(7, 2 + Math.floor(w / 2) + (j % 3 === 2 ? 1 : 0)),
    human: intro ? Math.max(0.25, 0.5 - w * 0.03) : Math.max(0.08, 0.36 - w * 0.03 - k * 0.015),
    humanLo: intro ? 0.1 : Math.max(0, 0.08 - w * 0.015),
  };
  if (w >= 5 && p.shape === 'triangle') p.shape = 'blob';
  if (p.shape === 'ring' || p.shape === 'cross' || p.shape === 'star') p.R = Math.min(rMax + 0.4, p.R + 0.4);
  return p;
}

// Basis-Parameter ab Level 101 (Stufe steigt mit den Leveln, ab 1001 alle 100 Level)
function lateBase(w, j) {
  const n = 10 + w * 10 + j;
  const intro = j === 0;
  const rest = j === 4;
  const tier = w >= 60 ? 2 : w >= 20 ? 1 : 0;
  const k = intro ? 0 : j;
  const lvl = Math.min(11, 7 + k * 0.3 + tier * 0.6 + (rest ? -1 : 0));
  const minCell = 22;
  const rMax = (R_MAX * 24) / minCell;
  const p = {
    ...base,
    minCell,
    minTrucks: intro || rest ? 13 + tier : 15 + tier + Math.floor(k / 3),
    shape: SHAPE_CYCLE[(n * 5) % SHAPE_CYCLE.length],
    angle: 0,
    chaos: Math.min(0.85, 0.55 + k * 0.03 + tier * 0.05),
    R: rMax,
    density: Math.min(0.82, 0.66 + lvl * 0.018),
    maxTrucks: 34,
    colors: intro ? 7 : 8,
    mix: { S: 3, M: 2, L: 1 + lvl * 0.08, T: 0 },
    chunk: [lvl >= 8 ? 1 : 2, lvl >= 9 ? 3 : 4],
    stay: Math.max(0.15, 0.45 - lvl * 0.03),
    deep: Math.min(0.75, 0.35 + lvl * 0.04),
    slack: 0,
    traps: intro || rest ? 2 + tier : Math.min(7, 3 + tier + Math.floor(k / 3)),
    human: intro || rest ? 0.38 - tier * 0.05 : Math.max(0.07, 0.3 - k * 0.025 - tier * 0.04),
    humanLo: intro || rest ? 0.08 : 0.02,
    target: [0.05, 0.6],
  };
  if (p.shape === 'triangle') p.shape = 'blob';
  if (p.shape === 'ring' || p.shape === 'cross' || p.shape === 'star') p.R = rMax + 0.4;
  // ab Level 1001: alle 100 Level eine Stufe schwerer
  if (w >= 100) {
    const h = Math.floor((w - 100) / 10);
    p.traps = Math.min(8, p.traps + (h >= 3 ? 1 : 0) + (h >= 7 ? 1 : 0));
    p.human = Math.max(0.04, p.human * (1 - 0.05 * h));
    p.minTrucks = Math.min(34, p.minTrucks + Math.floor(h / 2));
    p.density = Math.min(0.88, p.density + 0.006 * h);
    if (h >= 5) p.chunk = [1, Math.max(3, p.chunk[1] - 1)];
  }
  return p;
}

// Parameter einer Mechanik setzen bzw. entfernen
function addMech(p, m, strong) {
  if (m === 'hidden') p.hidden = Math.max(p.hidden || 0, strong ? 0.4 : 0.25);
  if (m === 'gate') { p.gates = 1; p.gateQ = strong ? [3, 4] : [2, 3]; } // 2 Tore lassen zu wenig Platz
  if (m === 'barrier') { p.barriers = strong ? 2 : 1; p.barrierN = [2, 4]; }
  if (m === 'rush') p.rush = strong ? 2 : 1;
  if (m === 'trailer') p.mix.T = strong ? 2 : 1.5;
  if (m === 'chain') p.chains = strong ? 2 : 1;
  if (m === 'covered') p.covered = strong ? 0.3 : 0.2;
  if (m === 'turntable') p.turntables = strong ? 2 : 1;
  if (m === 'special') { p.special = strong ? 2 : 1; p.mix.L = (p.mix.L || 1) + 1.2; }
  if (m === 'light') p.lights = strong ? 2 : 1;
  if (m === 'convoy') p.convoy = strong ? 2 : 1;
  if (m === 'cool') p.cool = strong ? 2 : 1;
  if (m === 'chameleon') p.chameleon = strong ? 3 : 2;
  if (m === 'pause') p.pause = strong ? 2 : 1;
  if (m === 'sweeper') p.sweeper = strong ? 2 : 1;
  if (m === 'zone') p.zone = strong ? 2 : 1;
  if (m === 'tanker') p.tanker = strong ? 2 : 1;
  if (m === 'cold') p.cold = strong ? 3 : 2;
  if (m === 'door') p.door = strong ? 2 : 1;
  if (m === 'customs') p.customs = strong ? 3 : 2;
  if (m === 'maint') p.maint = 1;
  if (m === 'flip') p.flip = strong ? 3 : 2;
  if (m === 'paint') p.paint = strong ? 2 : 1;
  if (m === 'rampcolor') p.rampcolor = strong ? 2 : 1;
  if (m === 'tow') p.tow = strong ? 2 : 1;
  if (m === 'wide') p.wide = strong ? 2 : 1;
  if (m === 'fresh') p.fresh = strong ? 3 : 2;
}
const MECH_KEYS = {
  hidden: ['hidden'], gate: ['gates', 'gateQ'], barrier: ['barriers', 'barrierN'], rush: ['rush'], chain: ['chains'],
  covered: ['covered'], turntable: ['turntables'], special: ['special'], light: ['lights'], convoy: ['convoy'], cool: ['cool'],
  chameleon: ['chameleon'], pause: ['pause'], sweeper: ['sweeper'], zone: ['zone'], tanker: ['tanker'], cold: ['cold'],
  door: ['door'], customs: ['customs'], maint: ['maint'], flip: ['flip'], paint: ['paint'], rampcolor: ['rampcolor'],
  tow: ['tow'], wide: ['wide'], fresh: ['fresh'],
};
function removeMech(p, m) {
  if (m === 'trailer') p.mix = { ...p.mix, T: 0 };
  for (const k of MECH_KEYS[m] || []) delete p[k];
  p.require = [].concat(p.require || []).filter((x) => x !== m);
}

// Diese Kombinationen lassen zu wenig Platz bzw. zu wenige Rampen
function clash(list, m, type) {
  const has = (x) => list.includes(x);
  if (m === 'light' && has('gate') && has('barrier')) return true;
  if ((m === 'gate' || m === 'barrier') && has('light') && (has('gate') || has('barrier'))) return true;
  const rampy = ['maint', 'wide', 'convoy'];
  if (rampy.includes(m) && list.some((x) => rampy.includes(x) && x !== 'convoy')) return true;
  if (m === 'maint' && (has('convoy') || type === 'narrow')) return true;
  if (m === 'wide' && type === 'narrow') return true;
  if (m === 'sweeper' && has('zone')) return false;
  return false;
}

// Kleiner fester Zufall (für die Reihenfolge gleichrangiger Mechaniken)
const hash = (a, b) => { let h = (a * 2654435761 + b * 40503) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; return (h ^ (h >>> 13)) >>> 0; };
const MECH_ORDER = MECH_SCHEDULE.map(([, m]) => m);

export const LEVEL_PLAN = [...WORLD1];
const lastUsed = {}; // Mechanik → Level, in dem sie zuletzt vorkam
for (const m of MECH_ORDER) lastUsed[m] = 0;

function levelType(n, w, j) {
  if (j === 2 && n >= 121 && w % 2 === 0) return 'timer';
  if (j === 2 && n >= 171 && w % 2 === 1) return 'narrow';
  if (j === 4 && n >= 221 && w % 2 === 0) return 'bulk';
  if (j === 6 && n >= 321 && w % 2 === 0) return 'night';
  if (j === 6 && n >= 431 && w % 2 === 1) return 'precise';
  return null;
}
function applyType(p, type) {
  if (!type) return;
  p.type = type;
  if (type === 'timer') { p.timer = 6; p.timerBase = 30; p.traps = Math.max(2, p.traps - 1); }
  if (type === 'narrow') {
    p.ramps = 3;
    p.traps = Math.max(2, p.traps - 1);
    p.minTrucks = Math.max(10, p.minTrucks - 3);
    p.human = Math.max(p.human, 0.12);
  }
  if (type === 'bulk') { p.colors = 4; p.mix = { S: 1, M: 2, L: 2.5, T: p.mix.T ? 1 : 0 }; p.minTrucks = Math.max(10, p.minTrucks - 2); }
  if (type === 'night') p.hidden = 1;
  if (type === 'precise') p.traps = Math.max(2, p.traps - 1);
}

// Anzahl Mechaniken eines normalen Levels
function mechCount(n, j) {
  if (n <= 20) return 0;
  if (n <= 100) return j === 8 && n > 60 ? 2 : 1;
  if (n <= 300) return j === 8 ? 3 : 2;
  if (n <= 1000) return j === 1 || j === 8 ? 3 : 2;
  return j === 1 || j === 3 || j === 7 || j === 8 ? 3 : 2;
}

for (let w = 1; w <= 199; w++) {
  const block = [];
  for (let j = 0; j < 10; j++) {
    const n = w * 10 + j + 1; // Level-Nummer (Block w = Level 10w+1 … 10w+10)
    const p = w <= 9 ? earlyBase(w, j) : lateBase(w, j);
    const type = levelType(n, w, j);
    const unlocked = MECH_SCHEDULE.filter(([at]) => at <= n).map(([, m]) => m);
    const newest = MECH_SCHEDULE.filter(([at]) => at <= n).pop();
    const d = planDifficulty(n);
    let cnt = Math.min(unlocked.length, mechCount(n, j) + (d !== 'normal' && n > 20 ? 1 : 0));
    const list = [];
    // Neueste Mechanik: in ihren ersten 10 Leveln immer, danach in jedem zweiten Level
    if (newest && cnt > 0 && (n - newest[0] < 10 || j % 2 === 0 || d !== 'normal')) list.push(newest[1]);
    // In den ersten 10 Leveln einer neuen Mechanik höchstens eine weitere (zum Kennenlernen)
    if (newest && n - newest[0] < 10 && d === 'normal') cnt = Math.min(cnt, n - newest[0] < 3 ? 1 : 2);
    // Rest reihum: die am längsten nicht mehr gesehenen zuerst
    const pool = unlocked.filter((m) => !list.includes(m))
      .sort((a, b) => lastUsed[a] - lastUsed[b] || hash(n, MECH_ORDER.indexOf(a)) - hash(n, MECH_ORDER.indexOf(b)));
    for (const m of pool) {
      if (list.length >= cnt) break;
      if (clash(list, m, type)) continue;
      list.push(m);
    }
    for (const m of list) lastUsed[m] = n;
    const strong = j >= 5;
    list.forEach((m, i) => addMech(p, m, strong && i === 0));
    p.require = list.slice();
    if (isLong(j)) makeLong(p, unlocked.includes('gate') && !list.includes('light') && !(list.includes('barrier') && list.includes('light')), unlocked.includes('trailer'));
    applyType(p, type);
    if (type) LEVEL_TYPE[n] = type;
    if (!unlocked.includes('trailer')) p.mix.T = 0;
    block.push(p);
  }
  // Schwer (6.) und sehr schwer (10.): immer schwerer als alle normalen Level des Blocks
  const normal = block.filter((p, j) => j !== 5 && j !== 9 && !p.type);
  const mx = (f) => Math.max(...normal.map(f));
  const mn = (f) => Math.min(...normal.map(f));
  const cap = (n) => (n <= 100 ? 8 : 9);
  const hp = block[5], vp = block[9];
  const nH = w * 10 + 6, nV = w * 10 + 10;
  if (nH > 10) {
    hp.traps = Math.min(cap(nH), Math.max(hp.traps, mx((p) => p.traps)) + 1);
    hp.minTrucks = Math.min(34, Math.max(hp.minTrucks, mx((p) => p.minTrucks)) + 2);
    hp.density = Math.min(0.9, Math.max(hp.density, mx((p) => p.density)) + 0.03);
    hp.human = Math.max(0.04, Math.min(hp.human, mn((p) => p.human)) * 0.85);
    hp.humanLo = 0;
    hp.mix = { ...hp.mix, L: (hp.mix.L || 1) + 0.3 };
  }
  vp.traps = Math.min(cap(nV), Math.max(vp.traps, hp.traps) + 1);
  vp.minTrucks = Math.min(34, Math.max(vp.minTrucks, hp.minTrucks) + 2);
  vp.density = Math.min(0.9, Math.max(vp.density, hp.density) + 0.02);
  vp.human = Math.max(0.03, Math.min(vp.human, hp.human) * 0.85);
  vp.humanLo = 0;
  vp.mix = { ...vp.mix, L: (vp.mix.L || 1) + 0.4 };
  vp.boss = true;
  LEVEL_PLAN.push(...block);
}
LEVEL_PLAN.length = 2000;

// ---------- Abschlusslevel ----------
// Das letzte Level jeder Welt (alle 20 Level) ist das schwerste der Welt: die häufigsten
// Mechaniken der Welt (die neueste immer dabei; ab v1.1.4 bis 100 höchstens 3, bis 500 vier, dann fünf;
// vorher 2/3/4). Danach die am längsten nicht mehr gesehenen aus früheren Kapiteln.
// Ab v1.1.6: Diese Abschlusslevel haben eine Mechanik weniger. Mit voller Zahl fand der
// Generator dort keine Variante, die so schwer ist wie das schwerste Level der Welt.
const FINAL_FEWER = new Set([120, 220, 240, 280, 340, 480, 540, 600, 740, 780, 800, 900, 1020, 1120, 1160, 1260, 1340, 1680, 1780, 1900, 1960]);
// v1.1.9: 360, 580, 620, 780, 1040, 1520, 1540, 1800 und 1860 stehen noch in der alten Fassung
// (vor v1.1.4) in levels.js: Die neue hätte dort mindestens zwei Fallen weniger.
const finalUsed = {};
for (let n = 20; n <= LEVEL_PLAN.length; n += 20) {
  const cnt = {};
  for (let i = n - 19; i <= n; i++) for (const m of [].concat(LEVEL_PLAN[i - 1].require || [])) if (m) cnt[m] = (cnt[m] || 0) + 1;
  const max = n <= 100 ? 3 : n <= 500 ? 4 : 5;
  const newest = MECH_SCHEDULE.filter(([at]) => at <= n).pop();
  const sorted = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a] || MECH_ORDER.indexOf(b) - MECH_ORDER.indexOf(a));
  const list = [];
  if (newest) list.push(newest[1]);
  // zwei häufige der Welt, dann ältere Mechaniken, die lange in keinem Abschlusslevel waren
  for (const m of sorted) { if (list.length >= Math.min(max, 3)) break; if (!list.includes(m) && !clash(list, m, null)) list.push(m); }
  const older = MECH_ORDER.filter((m) => MECH_SCHEDULE.find(([, k]) => k === m)[0] <= n && !list.includes(m))
    .sort((a, b) => (finalUsed[a] || 0) - (finalUsed[b] || 0) || MECH_ORDER.indexOf(a) - MECH_ORDER.indexOf(b));
  for (const m of older) { if (list.length >= max) break; if (!clash(list, m, null)) list.push(m); }
  for (const m of list) finalUsed[m] = n;
  // Weglassen erst nach dem Merken, damit sich die Abfolge der übrigen Abschlusslevel nicht verschiebt
  if (FINAL_FEWER.has(n) && list.length > 1) list.pop();
  const old = LEVEL_PLAN[n - 1];
  const w = Math.floor((n - 1) / 10);
  const p = n <= 20 ? { ...old, mix: { ...old.mix } } : w <= 9 ? earlyBase(w, 9) : lateBase(w, 9);
  for (const m of list) addMech(p, m, false);
  p.require = list.slice();
  if (n > 20) {
    p.traps = Math.min(n <= 100 ? 8 : 9, Math.max(p.traps, old.traps || 0) + 1);
    p.minTrucks = Math.min(34, Math.max(p.minTrucks, old.minTrucks || 0) + 1);
    p.density = Math.min(0.9, Math.max(p.density, old.density || 0));
    p.human = Math.max(0.03, Math.min(p.human, old.human ?? 1) * 0.9);
    p.humanLo = 0;
    p.mix = { ...p.mix, L: Math.max(p.mix.L || 1, old.mix?.L || 1) };
  }
  if (!MECH_SCHEDULE.some(([at, m]) => m === 'trailer' && at <= n)) p.mix.T = 0;
  p.type = 'final';
  p.final = true;
  p.boss = true;
  LEVEL_TYPE[n] = 'final';
  LEVEL_PLAN[n - 1] = p;
}

// Fehlgeschlagene Level: automatisch leichtere Versuche statt Lücken.
// stage 1: weniger Mindest-LKWs, eine Falle weniger, Testspieler darf öfter gewinnen;
// stage 2: noch einmal leichter, Mechanik-Stärke auf das Minimum;
// stage 3: weniger dichter Stau, höchstens zwei Mechaniken (die ersten der Liste).
export function relaxPlan(p, stage) {
  const q = { ...p, mix: { ...p.mix } };
  q.minTrucks = Math.max(8, (q.minTrucks || 0) - 3 * stage);
  if (q.traps) q.traps = Math.max(1, q.traps - stage);
  if (q.human != null) q.human += 0.05 * stage;
  if (stage >= 2) {
    q.humanLo = 0;
    if (q.gates) { q.gates = 1; q.gateQ = [2, 3]; }
    if (q.barriers) q.barriers = 1;
    for (const k of ['lights', 'convoy', 'cool', 'special', 'chains', 'turntables', 'rush', 'chameleon', 'pause', 'sweeper', 'zone', 'tanker',
      'cold', 'door', 'customs', 'flip', 'paint', 'rampcolor', 'tow', 'wide', 'fresh']) if (q[k] > 1) q[k] = 1;
  }
  if (stage >= 3) {
    q.density = Math.max(0.66, (q.density || 0.7) - 0.04);
    q.human = (q.human ?? 0.2) + 0.05;
    q.chunk = [1, Math.max(4, (q.chunk || [1, 4])[1])];
    // Abschlusslevel behalten alle Mechaniken (ab v1.1.4)
    const req = [].concat(q.require || []);
    if (!q.final) for (const m of req.slice(2)) removeMech(q, m);
  }
  return q;
}

// Welt-Infos (Level-Nummer, an der eine Mechanik eingeführt wird)
export const WORLDS = [{ from: 1, mech: null }, ...MECH_SCHEDULE.map(([from, mech]) => ({ from, mech }))];
