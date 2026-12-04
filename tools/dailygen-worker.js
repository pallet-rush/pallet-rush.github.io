// Web Worker für tools/dailygen.js: erzeugt ein eigenes Tageslevel (ab v0.9.7).
// Grundlage ist der Parameterplan eines Boss-Levels (jedes 10.), aber mit anderen Seeds –
// so entsteht ein neues Level, das es unter den normalen Leveln nicht gibt, mit gleichem
// Schwierigkeitsanspruch und genau den Mechaniken dieses Abschnitts.
import { LEVEL_PLAN, relaxPlan } from '../js/data/levelplan.js';
import { findLevel } from '../js/core/generator.js';

const DAILY_SEED = 9000000;
onmessage = (e) => {
  const { n, v, pass = 0, maxTries } = e.data; // n = Boss-Level-Nr., v = Variante, pass = Wiederholung
  const t0 = performance.now();
  const opt = maxTries ? { maxTries } : undefined;
  const seed = DAILY_SEED + n * 10000 + v * 1000 + pass * 5000000;
  // zuerst zwei Seed-Bereiche mit dem vollen Plan
  let res = findLevel(LEVEL_PLAN[n - 1], seed, opt) || findLevel(LEVEL_PLAN[n - 1], seed + 500, opt);
  // wie bei den normalen Leveln ab 301 (tools/levelgen-worker.js): klappt der Plan nicht,
  // dieselben Ersatzstufen – also nicht leichter als die normalen Boss-Level
  for (let st = 1; !res && n > 300 && st <= 2; st++) {
    res = findLevel(relaxPlan(LEVEL_PLAN[n - 1], st), seed + st * 100000, opt);
    if (res) res.stats.relax = st;
  }
  postMessage({ n, v, res, ms: Math.round(performance.now() - t0) });
};
