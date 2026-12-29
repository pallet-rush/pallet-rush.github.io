// Angefangenes Level sichern (ab v1.1.8): Handys schließen Apps im Hintergrund oft ganz.
// Nach jedem Zug liegt der Spielstand des laufenden Levels unter einem eigenen Schlüssel,
// getrennt vom Haupt-Spielstand. Fortgesetzt wird nur, wenn das Level noch dasselbe ist.

const KEY = { level: 'palletrush.run', daily: 'palletrush.run.daily' };

// Prüfsumme der Leveldaten: Nach einem Update mit neuem Level wird nichts Altes geladen.
export function levelSig(lv) {
  const s = JSON.stringify(lv);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36) + '.' + s.length;
}

// Alles, was sich im Spiel ändert (der Rest entsteht neu aus den Leveldaten).
export function packGame(g) {
  return {
    trucks: g.trucks.map(({ rc, ...t }) => t),
    gates: g.gates.map((x) => x.next),
    open: g.barriers.map((b) => (b.open ? 1 : 0)),
    arr: g.arr, ramps: g.ramps, supply: Array.from(g.supply), si: g.si,
    used: Array.from(g.used, (v) => (v ? 1 : 0)), slot: g.slot,
    moves: g.moves, departed: g.departed, extraUsed: g.extraUsed, grid: Array.from(g.grid),
  };
}

// Gesicherten Stand auf ein frisch gebautes Spiel desselben Levels übertragen.
export function unpackGame(g, p) {
  if (p.trucks.length !== g.trucks.length || p.grid.length !== g.grid.length) throw new Error('run');
  p.trucks.forEach((t, i) => Object.assign(g.trucks[i], t));
  p.gates.forEach((n, i) => { g.gates[i].next = n; });
  p.open.forEach((o, i) => { g.barriers[i].open = !!o; });
  for (const k of ['arr', 'ramps', 'supply', 'si', 'used', 'slot', 'moves', 'departed', 'extraUsed']) g[k] = p[k];
  g.grid = Int16Array.from(p.grid);
  g.status = 'playing';
  g.startEvents = [];
  return g;
}

export function storeRun(kind, run) {
  try { localStorage.setItem(KEY[kind], JSON.stringify(run)); } catch { /* voll oder gesperrt */ }
}
export function clearRun(kind) {
  try { localStorage.removeItem(KEY[kind]); } catch { /* egal */ }
}
export function loadRun(kind) {
  try { return JSON.parse(localStorage.getItem(KEY[kind])); } catch { return null; }
}
