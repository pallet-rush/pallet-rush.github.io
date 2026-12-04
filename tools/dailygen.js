// Tageslevel-Generator (ab v0.9.7). Siehe tools/dailygen.html.
import { LEVEL_PLAN } from '../js/data/levelplan.js';
import { replaySolution } from '../js/core/generator.js';
import { validateLevel } from '../js/core/model.js';

const log = (m) => { document.querySelector('#log').textContent += m + '\n'; };

// Varianten je Boss: frühe Abschnitte bekommen mehr, weil Anfänger nur aus wenigen
// Bossen wählen können und sich das Tageslevel sonst schnell wiederholen würde.
export function variants(n) { return n <= 100 ? 8 : n <= 300 ? 4 : 3; }

// run(): alle Varianten neu. retry(): nur die fehlenden (gegen die gespeicherte Datei)
// mit anderen Seeds (pass) und mehr Versuchen; vorhandene bleiben unverändert.
async function retry(workers = 2, pass = 1, maxTries = 600) {
  let have = [];
  try { have = (await import('../js/data/daily.js?t=' + Date.now())).DAILY_LEVELS; } catch { /* noch keine Datei */ }
  const got = new Set(have.map((l) => l.base + '/' + l.v));
  const todo = [];
  for (let n = 20; n <= LEVEL_PLAN.length; n += 10) for (let v = 0; v < variants(n); v++) if (!got.has(n + '/' + v)) todo.push({ n, v, pass, maxTries });
  log(`Wiederholung ${pass}: ${todo.length} fehlende Varianten`);
  return run(workers, todo, have);
}

async function run(workers = 2, todo = null, keep = []) {
  if (!todo) {
    todo = [];
    for (let n = 20; n <= LEVEL_PLAN.length; n += 10) for (let v = 0; v < variants(n); v++) todo.push({ n, v });
  }
  const total = todo.length;
  const out = [...keep];
  window.dgFailed = [];
  window.dgStatus = 'running';
  let done = 0;
  const one = () => new Promise((resolve) => {
    const wk = new Worker(new URL('./dailygen-worker.js', import.meta.url), { type: 'module' });
    const next = () => {
      const job = todo.shift();
      if (!job) { wk.terminate(); resolve(); return; }
      wk.postMessage(job);
    };
    wk.onmessage = ({ data: { n, v, res, ms } }) => {
      done++;
      window.dgProgress = `${done}/${total}`;
      if (!res || validateLevel(res.level).length || !replaySolution(res.level)) { window.dgFailed.push(`${n}/${v}`); log(`${n}/${v} FEHLER (${ms} ms)`); }
      else { out.push({ base: n, v, ...res.level }); log(`${n}/${v} ok ${res.level.trucks.length} LKWs, Fallen ${res.stats.traps}${res.stats.relax ? ', Stufe ' + res.stats.relax : ''} (${ms} ms)`); }
      next();
    };
    wk.onerror = (e) => { log('Worker-Fehler: ' + e.message); wk.terminate(); resolve(); };
    next();
  });
  await Promise.all(Array.from({ length: workers }, one));
  out.sort((a, b) => a.base - b.base || a.v - b.v);
  const body = '// AUTOMATISCH ERZEUGT von tools/dailygen.html – nicht von Hand bearbeiten.\n'
    + '// Eigene Tageslevel (ab v0.9.7): neue Level nach den Plänen der Boss-Level (base),\n'
    + '// je mit nachgespielter Lösung (sol). Gibt es unter den normalen Leveln nicht.\n'
    + 'export const DAILY_LEVELS = [\n' + out.map((l) => '  ' + JSON.stringify(l)).join(',\n') + '\n];\n';
  const r = await fetch('/__save?file=daily.js', { method: 'POST', body });
  log(r.ok ? `Gespeichert: ${out.length} Tageslevel, Fehler: ${window.dgFailed.length}` : 'Speichern fehlgeschlagen');
  window.dgStatus = r.ok ? 'done' : 'error';
  window.dgCount = out.length;
}
window.dg = { run, retry };
