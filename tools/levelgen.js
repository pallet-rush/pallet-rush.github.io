import { LEVEL_PLAN } from '../js/data/levelplan.js';
import { findLevel, replaySolution } from '../js/core/generator.js';
import { playoutRate } from '../js/core/solver.js';
import { validateLevel } from '../js/core/model.js';

const $ = (s) => document.querySelector(s);
const tbody = $('#tbl tbody');
const log = (m) => { $('#log').textContent += m + '\n'; };
// Pause ohne Timer-Drosselung (läuft auch im Hintergrund-Tab weiter)
const pause = () => new Promise((r) => { const ch = new MessageChannel(); ch.port1.onmessage = () => r(); ch.port2.postMessage(0); });
let levels = [];

function mechs(lv) {
  const m = [];
  if (lv.trucks.some((t) => t.h)) m.push('Plane');
  if (lv.gates) m.push('Tor');
  if (lv.barriers) m.push('Schranke');
  if (lv.trucks.some((t) => t.r)) m.push('Eil');
  if (lv.trucks.some((t) => t.s === 'T')) m.push('Anh.');
  if (lv.trucks.some((t) => t.k !== undefined)) m.push('Kette');
  if (/[a-i]/.test(lv.supply)) m.push('Karton');
  if (lv.trucks.some((t) => t.s === 'X')) m.push('Sonder');
  if (lv.lights) m.push('Ampel');
  if (lv.trucks.some((t) => t.v !== undefined)) m.push('Konvoi');
  if (lv.trucks.some((t) => t.f)) m.push('Kühl');
  if (lv.time) m.push('Zeit ' + lv.time + 's');
  if (lv.ramps !== 4) m.push(lv.ramps + ' Rampen');
  if (lv.trucks.some((t) => t.tt)) m.push('Dreh');
  return m.join(' ');
}

function row(i, lv, seed, fair, rate, nodes, ok, note = '') {
  const tr = document.createElement('tr');
  tr.innerHTML = `<td>${i + 1}</td><td>${lv ? lv.trucks.length : '-'}</td><td>${lv ? lv.supply.length : '-'}</td><td>${seed ?? '-'}</td>`
    + `<td>${fair ?? '-'}</td><td>${rate ?? '-'}</td><td>${nodes ?? '-'}</td><td>${lv ? mechs(lv) : ''}</td>`
    + `<td class="${ok ? 'ok' : 'bad'}">${ok ? 'OK' : 'FEHLER'} ${note}</td>`;
  tbody.appendChild(tr);
}

async function loadExisting() {
  try {
    const m = await import('../js/data/levels.js?t=' + Date.now());
    return m.LEVELS.slice();
  } catch {
    return [];
  }
}

// Erzeugt Level from..to (1-basiert) neu und ersetzt sie im Bestand.
async function generate(from = 1, to = LEVEL_PLAN.length) {
  tbody.innerHTML = '';
  $('#log').textContent = '';
  levels = await loadExisting();
  window.genStatus = 'running';
  window.genFailed = [];
  for (let i = from - 1; i < to; i++) {
    await pause();
    const p = LEVEL_PLAN[i];
    const t0 = performance.now();
    const res = findLevel(p, (i + 1) * 1000);
    const ms = Math.round(performance.now() - t0);
    window.genProgress = `${i + 1}/${to}`;
    if (!res) {
      row(i, null, null, null, null, null, false, `kein Seed (${ms} ms)`);
      window.genFailed.push(i + 1);
      continue;
    }
    levels[i] = { id: i + 1, ...res.level };
    (window.genStats ||= {})[i + 1] = { ...res.stats, n: res.level.trucks.length, ms };
    row(i, levels[i], res.seed, levels[i].w + '×' + levels[i].h + ' ' + (p.shape || '') + ' ' + (p.angle || 0) + '°', res.stats.rate, res.stats.moves, true, `${ms} ms`);
  }
  const failed = window.genFailed.length;
  log(failed ? `Fehlgeschlagen: ${window.genFailed.join(', ')}` : 'Alle OK.');
  window.genStatus = failed ? 'failed' : 'done';
  $('#save').disabled = false;
}

// Wie generate(), aber parallel in Web Workern (ein Level pro Worker gleichzeitig).
async function generateParallel(from = 1, to = LEVEL_PLAN.length, workers = 16, maxTries, maxStage) {
  tbody.innerHTML = '';
  $('#log').textContent = '';
  // from als Liste von Level-Nummern: nur diese neu erzeugen, übrige Ergebnisse im Speicher behalten
  const list = Array.isArray(from);
  if (!list || !levels.length) levels = await loadExisting();
  window.genStatus = 'running';
  window.genFailed = [];
  const todo = list ? from.map((n) => n - 1) : [];
  if (!list) for (let i = from - 1; i < to; i++) todo.push(i);
  const total = todo.length;
  let done = 0;
  const run = () => new Promise((resolve) => {
    const wk = new Worker(new URL('./levelgen-worker.js', import.meta.url), { type: 'module' });
    const next = () => {
      const i = todo.shift();
      if (i === undefined) { wk.terminate(); resolve(); return; }
      wk.postMessage({ i, maxTries, maxStage });
    };
    wk.onmessage = ({ data: { i, res, ms } }) => {
      done++;
      window.genProgress = `${done}/${total}`;
      if (!res) {
        row(i, null, null, null, null, null, false, `kein Seed (${ms} ms)`);
        window.genFailed.push(i + 1);
      } else {
        levels[i] = { id: i + 1, ...res.level };
        (window.genStats ||= {})[i + 1] = { ...res.stats, n: res.level.trucks.length, ms };
        row(i, levels[i], res.seed, levels[i].w + '×' + levels[i].h, res.stats.rate, res.stats.moves, true, `${ms} ms`);
      }
      if (window.onGenDone) window.onGenDone(i, res, ms);
      next();
    };
    wk.onerror = (e) => { log('Worker-Fehler: ' + e.message); window.genFailed.push('worker'); wk.terminate(); resolve(); };
    next();
  });
  await Promise.all(Array.from({ length: Math.min(workers, todo.length) }, run));
  window.genFailed.sort((a, b) => a - b);
  const failed = window.genFailed.length;
  log(failed ? `Fehlgeschlagen: ${window.genFailed.join(', ')}` : 'Alle OK.');
  window.genStatus = failed ? 'failed' : 'done';
  $('#save').disabled = false;
}

async function save() {
  const out = levels.filter(Boolean);
  if (out.length !== levels.length) { log('Lücken im Bestand, nicht gespeichert.'); return; }
  const lines = out.map((l) => '  ' + JSON.stringify(l));
  const body = '// AUTOMATISCH ERZEUGT von tools/levelgen.html – nicht von Hand bearbeiten.\n'
    + '// Jedes Level enthält eine nachgespielte Lösung (sol), lösbar ohne Boni.\n'
    + 'export const LEVELS = [\n' + lines.join(',\n') + '\n];\n';
  const r = await fetch('/__save?file=levels.js', { method: 'POST', body });
  log(r.ok ? `Gespeichert: ${out.length} Level` : 'Speichern fehlgeschlagen: ' + r.status);
  window.saveStatus = r.ok ? 'saved' : 'error';
}

async function check() {
  tbody.innerHTML = '';
  $('#log').textContent = '';
  const LEVELS = await loadExisting();
  let bad = [];
  window.checkStatus = 'running';
  for (let i = 0; i < LEVELS.length; i++) {
    await pause();
    const lv = LEVELS[i];
    const errs = validateLevel(lv);
    const solved = replaySolution(lv);
    const rate = playoutRate(lv, 100, 7).toFixed(2);
    const ok = !errs.length && solved;
    if (!ok) bad.push(i + 1);
    row(i, lv, '-', lv.w + '×' + lv.h + ' ' + (lv.angle || 0) + '°', rate, lv.sol ? lv.sol.length : '-', ok, errs.join('; ') + (solved ? '' : ' Lösung geht nicht auf'));
    window.checkProgress = `${i + 1}/${LEVELS.length}`;
  }
  log(bad.length ? `NICHT ok: ${bad.join(', ')}` : `Alle ${LEVELS.length} Level lösbar.`);
  window.checkStatus = bad.length ? 'failed' : 'done';
  window.checkBad = bad;
}

$('#gen').onclick = () => generate(+$('#from').value, +$('#to').value);
$('#save').onclick = save;
$('#check').onclick = check;
window.lg = { generate, generateParallel, save, check };

// ---------- Unbeaufsichtigter Lauf (z. B. in Headless-Chrome) ----------
// levelgen.html?auto=1&w=3 erzeugt alle Level, sichert den Fortschritt laufend in
// js/data/genprogress.js (reines JSON) und setzt nach einem Abbruch dort wieder an.
// Durchgang 1 normal, Durchgang 2 wiederholt Fehlschläge mit mehr Versuchen.
// Am Ende werden alle Level nach js/data/levels.js gespeichert.
async function autoRun(workers, only = null, file = 'genprogress.js') {
  let prog = { done: {}, stats: {}, failed: [], pass: 1, status: 'running' };
  try {
    const r = await fetch('/js/data/' + file + '?t=' + Date.now());
    if (r.ok) prog = JSON.parse(await r.text());
  } catch { /* neu anfangen */ }
  let dirty = 0;
  const flush = async () => {
    dirty = 0;
    prog.updated = new Date().toISOString();
    try { await fetch('/__save?file=' + file, { method: 'POST', body: JSON.stringify(prog) }); } catch { /* nächster Versuch */ }
  };
  window.onGenDone = (i, res, ms) => {
    const n = i + 1;
    if (res) {
      prog.done[n] = { id: n, ...res.level };
      prog.stats[n] = { ...res.stats, n: res.level.trucks.length, ms, pass: prog.pass };
      prog.failed = prog.failed.filter((x) => x !== n);
    } else if (!prog.failed.includes(n)) prog.failed.push(n);
    prog.progress = `${Object.keys(prog.done).length}/${only ? only.length : LEVEL_PLAN.length}`;
    if (++dirty >= 10) flush();
  };
  levels = [];
  const N = LEVEL_PLAN.length;
  while (prog.pass <= 2) {
    const todo = [];
    for (let n = 1; n <= N; n++) if ((!only || only.includes(n)) && !prog.done[n] && (prog.pass === 2 || !prog.failed.includes(n))) todo.push(n);
    if (todo.length) {
      if (prog.pass === 1) await generateParallel(todo, 0, workers);
      else await generateParallel(todo, 0, workers, only ? 3000 : 1200, 3);
    }
    await flush();
    if (prog.pass === 1) prog.pass = 2;
    else break;
  }
  if (only) {
    // Teilmenge: nur Fortschrittsdatei, levels.js wird extern zusammengeführt
    prog.status = only.every((n) => prog.done[n]) ? 'saved' : 'incomplete';
    await flush();
    window.autoStatus = prog.status;
    return;
  }
  levels = Array.from({ length: N }, (_, k) => prog.done[k + 1]);
  if (levels.every(Boolean)) {
    await save();
    prog.status = window.saveStatus === 'saved' ? 'saved' : 'save-error';
  } else prog.status = 'incomplete';
  await flush();
  window.autoStatus = prog.status;
}
// levelgen.html?auto=1&only=hunt&w=3: Abschlusslevel nachschärfen. Liest js/data/finaltargets.js
// ({n: {target, targetTraps, base}}), sucht je Level bis budget ms nach einer schwereren
// Variante und schreibt nur Verbesserungen nach js/data/genhunt.js (fortsetzbar).
async function autoHunt(workers, budget) {
  const targets = JSON.parse(await (await fetch('/js/data/finaltargets.js?t=' + Date.now())).text());
  let prog = { done: {}, stats: {}, tried: [], status: 'running' };
  try {
    const r = await fetch('/js/data/genhunt.js?t=' + Date.now());
    if (r.ok) prog = JSON.parse(await r.text());
  } catch { /* neu */ }
  const todo = Object.keys(targets).map(Number).filter((n) => !prog.tried.includes(n)).sort((a, b) => a - b);
  const total = Object.keys(targets).length;
  const flush = async () => {
    prog.updated = new Date().toISOString();
    prog.progress = `${prog.tried.length}/${total}`;
    try { await fetch('/__save?file=genhunt.js', { method: 'POST', body: JSON.stringify(prog) }); } catch { /* weiter */ }
  };
  const run = () => new Promise((resolve) => {
    const wk = new Worker(new URL('./levelgen-worker.js', import.meta.url), { type: 'module' });
    const next = () => {
      const n = todo.shift();
      if (n === undefined) { wk.terminate(); resolve(); return; }
      wk.postMessage({ i: n - 1, hunt: { ...targets[n], budget } });
    };
    wk.onmessage = async ({ data: { i, res, ms } }) => {
      const n = i + 1;
      prog.tried.push(n);
      if (res && res.stats.hunt.score > targets[n].base) {
        prog.done[n] = { id: n, ...res.level };
        prog.stats[n] = { ...res.stats, n: res.level.trucks.length, ms };
      } else prog.stats[n] = { miss: res ? res.stats.hunt : null, ms };
      await flush();
      next();
    };
    wk.onerror = (e) => { prog.error = e.message; wk.terminate(); resolve(); };
    next();
  });
  await Promise.all(Array.from({ length: Math.min(workers, todo.length) }, run));
  prog.status = 'saved';
  await flush();
  window.autoStatus = prog.status;
}

const qs = new URLSearchParams(location.search);
if (qs.get('auto') && qs.get('only') === 'hunt') autoHunt(+(qs.get('w') || 2), +(qs.get('b') || 480000));
else
// &only=final: nur die Abschlusslevel (alle 20), Fortschritt in genfinal.js
if (qs.get('auto')) {
  const fin = qs.get('only') === 'final';
  autoRun(+(qs.get('w') || 2), fin ? Array.from({ length: LEVEL_PLAN.length / 20 }, (_, k) => (k + 1) * 20) : null, fin ? 'genfinal.js' : 'genprogress.js');
}
