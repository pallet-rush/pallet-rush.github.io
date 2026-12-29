// Web Worker für tools/levelgen.js: erzeugt ein einzelnes Level (parallel auf mehreren Kernen).
import { LEVEL_PLAN, relaxPlan } from '../js/data/levelplan.js';
import { findLevel } from '../js/core/generator.js';

// Schwierigkeit wie in tools/reorder.py: Fallen zählen am meisten, viele LKWs etwas,
// eine hohe Gewinnquote des simulierten Spielers macht leichter.
const score = (r) => r.stats.traps * 10 + r.level.trucks.length - (r.stats.human || 0) * 20;

// Jagd-Modus (ab v1.1.4, für Abschlusslevel): so lange Varianten suchen, bis eine mindestens
// so schwer ist wie das schwerste Level der Welt (target) oder die Zeit (budget ms) um ist.
// Die Fallen-Vorgabe bleibt dabei immer bei targetTraps, gelockert werden nur Dichte/Stärken.
function hunt(i, { target, targetTraps, baseTraps = 0, budget, seedOff = 7000000 }) {
  const t0 = performance.now();
  let best = null, rounds = 0;
  while (performance.now() - t0 < budget && !(best && score(best) >= target)) {
    const st = rounds % 4;
    const q = st ? relaxPlan(LEVEL_PLAN[i], st) : { ...LEVEL_PLAN[i] };
    // Fallen-Vorgabe pendelt zwischen dem Ziel und knapp über dem bisherigen Abschlusslevel
    q.traps = Math.max(baseTraps + 1, targetTraps - (rounds % 4));
    const res = findLevel(q, (i + 1) * 1000 + seedOff + rounds * 50000, { maxTries: 150 });
    rounds++;
    if (res && (!best || score(res) > score(best))) { best = res; best.stats.relax = st; }
  }
  if (best) best.stats.hunt = { score: Math.round(score(best)), target, rounds };
  return best;
}

onmessage = (e) => {
  const { i, maxTries } = e.data;
  if (e.data.hunt) {
    const t0 = performance.now();
    const res = hunt(i, e.data.hunt);
    postMessage({ i, res, ms: Math.round(performance.now() - t0) });
    return;
  } // maxStage: wie weit relaxPlan gehen darf (Standard 2)
  const t0 = performance.now();
  const opt = maxTries ? { maxTries } : undefined;
  let res = findLevel(LEVEL_PLAN[i], (i + 1) * 1000, opt);
  // Ab Level 11 (v1.1.0): klappt es nicht, automatisch etwas leichter versuchen (keine Lücken)
  for (let st = 1; !res && i >= 10 && st <= (e.data.maxStage || 3); st++) {
    res = findLevel(relaxPlan(LEVEL_PLAN[i], st), (i + 1) * 1000 + st * 100000, opt);
    if (res) res.stats.relax = st;
  }
  postMessage({ i, res, ms: Math.round(performance.now() - t0) });
};
