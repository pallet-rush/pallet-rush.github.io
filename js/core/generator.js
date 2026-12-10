// Level-Generator. Erzeugt aus Parametern + Seed ein Level und prüft es.
//
// Ablauf:
//  1. Form des Staus (Herz, Kreis, Stern …) im gedrehten Raster ausstanzen.
//  2. LKWs dicht hineinsetzen, nur so, dass sich der Hof immer räumen lässt.
//  3. Mechaniken (Tore, Schranken, Ketten, Drehscheiben) einbauen.
//  4. Referenz-Partie: Der Generator SPIELT das Level mit der echten Spiellogik
//     und legt dabei die Paletten-Schlange fest. Die Schlange entsteht also aus
//     einer gültigen Lösung – jedes Level ist dadurch garantiert lösbar.
//  5. Schwierigkeit mit simulierten Spielern messen und ins Zielband einpassen.
//
// Parameter p:
//   shape, R, angle            Form, Radius in Feldern, Drehung (Grad)
//   ramps                      Rampen
//   trucks, colors             Anzahl LKWs (Ziel), Anzahl Farben
//   mix: {S, M, L, T}          Gewichtung der Größen
//   chunk: [min, max]          Paletten am Stück für einen geparkten LKW
//   stay                       Wahrscheinlichkeit, erst geparkte LKWs weiter zu beladen
//   deep                       Vorliebe für LKWs, die erst freigeräumt werden müssen
//   slack                      Rampen, die die Referenz-Partie frei lässt (Fehler-Spielraum)
//   target: [min, max]         Erfolgsquote simulierter Spieler (smart = wie umsichtig)
//   hidden, gates, gateQ, barriers, barrierN, rush, chains, covered, turntables
//   chaos                      Anteil frei (schräg, kreuz und quer) gestellter LKWs
//   special                    Anzahl Sondertransporte (schwarzer Tieflader, Kunstwerke) – ab v0.8.0
//   lights                     Anzahl Ampeln (schalten mit jedem Zug um)
//   convoy                     Anzahl Konvois (zwei LKWs fahren nur gemeinsam)
//   cool                       Anzahl Kühl-LKWs (müssen kurz nach dem Andocken voll sein)
//   chameleon, pause, tanker   Anzahl Chamäleon-, Pausen-LKWs und Tankwagen (ab v1.0.0)
//   sweeper, zone              Anzahl Kehrmaschinen und Baustellen (ab v1.0.0)
//   timer                      Sekunden pro Zug der Lösung für ein Zeitlimit (+ timerBase)
//   human                      höchste Gewinnquote eines simulierten, 2 Züge
//                              vorausdenkenden Spielers (ab v0.5.4; niedrig = schwer)
//   humanLo                    … und mindestens so oft (sonst unfair schwer)
//   minTrucks                  Mindestzahl an LKWs
//   minCell                    Mindest-Feldgröße im Hochformat (px), damit die LKWs
//                              groß genug zum Antippen bleiben

import { DIRS, SIZES, LOT, GONE, WAIT, colorOf, parseSupply } from './constants.js';
import { makeRng } from './rng.js';
import { Game, validateLevel } from './model.js';
import { playoutRate, trapStats, humanRate } from './solver.js';
import { truckPoly, rectPoly, gatePoly, cellPoly, rasterCells, polyOverlap, bodyLen, BODY_W } from './geom.js';

const DIR_KEYS = ['U', 'D', 'L', 'R'];

function cellsOf(x, y, d, len) {
  const [dx, dy] = DIRS[d];
  const out = [];
  for (let i = 0; i < len; i++) out.push([x - dx * i, y - dy * i]);
  return out;
}

// ---------- Formen (im Bildschirm-Raum, u/v von -1 bis 1) ----------
const SHAPES = {
  rect: (u, v) => Math.abs(u) <= 1 && Math.abs(v) <= 1,
  circle: (u, v) => u * u + v * v <= 1,
  diamond: (u, v) => Math.abs(u) + Math.abs(v) <= 1.2,
  heart: (u, v) => {
    const x = u * 1.25;
    const y = -v * 1.25 + 0.25;
    const a = x * x + y * y - 1;
    return a * a * a - x * x * y * y * y <= 0;
  },
  cross: (u, v) => (Math.abs(u) <= 0.42 || Math.abs(v) <= 0.42) && Math.abs(u) <= 1 && Math.abs(v) <= 1,
  ring: (u, v) => { const r = u * u + v * v; return r <= 1 && r >= 0.22; },
  hexagon: (u, v) => Math.abs(v) <= 0.9 && Math.abs(u) * 0.866 + Math.abs(v) * 0.5 <= 0.9,
  triangle: (u, v) => v <= 0.9 && Math.abs(u) <= (v + 1.05) * 0.58,
  star: (u, v) => {
    const r = Math.hypot(u, v);
    const a = Math.atan2(v, u) + Math.PI / 2;
    const k = Math.cos(((a % (Math.PI * 2 / 5)) + Math.PI * 2 / 5) % (Math.PI * 2 / 5) - Math.PI / 5);
    return r <= 0.55 + 0.5 * Math.pow(Math.max(0, k), 6) * 1.0 + 0.0 && r <= 1.05;
  },
  hourglass: (u, v) => Math.abs(v) <= 1 && Math.abs(u) <= 0.3 + 0.7 * Math.abs(v),
  arrow: (u, v) => (v <= 0 && Math.abs(u) <= (v + 1.0) * 1.0) || (v > 0 && Math.abs(u) <= 0.42 && v <= 1),
  blob: (u, v) => Math.pow(Math.abs(u), 2.6) + Math.pow(Math.abs(v), 2.6) <= 1,
  wave: (u, v) => Math.abs(v - 0.35 * Math.sin(u * 3.2)) <= 0.62 && Math.abs(u) <= 1,
};
export const SHAPE_NAMES = Object.keys(SHAPES);

// Rastergröße und Maske: Welche Felder gehören zum Stau?
// Das Raster wird um `angle` gedreht dargestellt; die Form gilt auf dem Bildschirm.
export function makeMask(shape, R, angle) {
  const a = (angle * Math.PI) / 180;
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const span = Math.abs(ca) + Math.abs(sa); // Ausdehnung des gedrehten Rasters
  // Breiter als hoch: der Hof im Hochformat ist etwa 3:2, so werden die LKWs größer
  const Rx = R * 1.2;
  const Ry = R * 0.85;
  const W = angle ? Math.ceil(2 * R * 1.2 * span) + 3 : Math.ceil(2 * Rx) + 3;
  const H = angle ? W : Math.ceil(2 * Ry) + 3;
  const f = SHAPES[shape] || SHAPES.rect;
  const mask = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const gx = x + 0.5 - W / 2;
      const gy = y + 0.5 - H / 2;
      const sx = gx * ca - gy * sa;
      const sy = gx * sa + gy * ca;
      if (f(sx / Rx, sy / Ry)) mask[y * W + x] = 1;
    }
  }
  return { W, H, mask };
}

// Statischer Test: Lässt sich der Hof ohne Rampenlimit räumen? (Tore = feste Hindernisse)
// Benutzt die echte Spiellogik (auch für schräg stehende LKWs).
function staticClearable(w, h, trucks, gates) {
  const g = new Game({ w, h, ramps: 1, trucks, gates: gates.map((x) => ({ x: x.x, y: x.y, d: x.d, q: [] })), supply: '' }, { sandbox: true, noEnd: true });
  for (let changed = true; changed;) {
    changed = false;
    for (const t of g.trucks) if (t.state === LOT && g.canExit(t)) { g.tap(t.id); changed = true; }
  }
  return g.trucks.every((t) => t.state === GONE);
}

function pickWeighted(rng, weights) {
  const keys = Object.keys(weights).filter((k) => weights[k] > 0);
  const total = keys.reduce((s, k) => s + weights[k], 0);
  let r = rng.next() * total;
  for (const k of keys) {
    r -= weights[k];
    if (r <= 0) return k;
  }
  return keys[keys.length - 1];
}

// ---------- Aufbau des Hofs ----------
function buildLot(p, rng) {
  const { W, H, mask } = makeMask(p.shape, p.R, p.angle || 0);
  const used = new Int8Array(W * H);
  const owner = new Int16Array(W * H).fill(-1);
  const obst = [];
  const trucks = [];
  const gates = [];
  const barriers = [];
  const inMask = (x, y) => x >= 0 && y >= 0 && x < W && y < H && mask[y * W + x];
  const free = (x, y) => inMask(x, y) && !used[y * W + x];

  // Drehscheiben (Transporter auf Drehpunkt, Kreuz drumherum reserviert)
  for (let n = 0; n < (p.turntables || 0); n++) {
    for (let a = 0; a < 300; a++) {
      const px = 1 + rng.int(W - 2);
      const py = 1 + rng.int(H - 2);
      const around = [[px, py], [px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1]];
      if (!around.every(([x, y]) => free(x, y))) continue;
      for (const [x, y] of around) used[y * W + x] = 1;
      const d = rng.pick(DIR_KEYS);
      const [dx, dy] = DIRS[d];
      trucks.push({ x: px + dx, y: py + dy, d, s: 'S', c: 0, tt: 1 });
      break;
    }
  }

  // Tore (Hallen) am Rand des Staus: Halle steht außen, Ausfahrt mit
  // mindestens 3 freien Feldern davor
  for (let n = 0; n < (p.gates || 0); n++) {
    for (let a = 0; a < 600; a++) {
      const x = rng.int(W);
      const y = rng.int(H);
      // Hallen lieber links/rechts: oben/unten kostet im Hochformat Platz
      const d = rng.next() < 0.75 ? rng.pick(['L', 'R']) : rng.pick(['U', 'D']);
      const [dx, dy] = DIRS[d];
      // Halle ganz außen: in Richtung der Halle liegt kein Feld des Staus mehr
      let edge = true;
      for (let i = 0; i < W * H && edge; i++) {
        if (!mask[i]) continue;
        const mx = i % W, my = (i / W) | 0;
        if ((dx === 1 && mx < x) || (dx === -1 && mx > x) || (dy === 1 && my < y) || (dy === -1 && my > y)) edge = false;
      }
      if (!edge) continue;
      if (inMask(x - dx, y - dy) || !free(x, y) || !free(x + dx, y + dy) || !free(x + dx * 2, y + dy * 2) || !free(x + dx * 3, y + dy * 3)) continue;
      if (gates.some((g) => Math.abs(g.x - x) + Math.abs(g.y - y) < 3)) continue;
      used[y * W + x] = 1;
      obst.push(y * W + x);
      const [qmin, qmax] = p.gateQ || [2, 3];
      const qn = qmin + rng.int(qmax - qmin + 1);
      const q = [];
      for (let i = 0; i < qn; i++) q.push({ s: rng.next() < 0.6 ? 'S' : 'M', c: 0 });
      gates.push({ x, y, d, q });
      // Ausfahrt der Garage frei halten, bis die LKWs gesetzt sind
      for (let i = 1; i <= 3; i++) used[(y + dy * i) * W + x + dx * i] = 2;
      break;
    }
  }

  // Anzahl LKWs aus der Fläche der Form (Dichte) oder fest vorgegeben
  let area = 0;
  for (let i = 0; i < mask.length; i++) if (mask[i] && !used[i]) area++;
  const mixW = Object.entries(p.mix);
  const sumW = mixW.reduce((a, [, w]) => a + w, 0);
  const avgLen = mixW.reduce((a, [s, w]) => a + SIZES[s].len * w, 0) / sumW;
  const want = p.density ? Math.min(p.maxTrucks || 40, Math.round((area * p.density) / avgLen)) : p.trucks;
  const chaos = p.chaos || 0;
  const wantGrid = Math.round(want * (1 - chaos));
  // Normale LKWs: viele Versuche, damit der Stau dicht wird
  const mix = { ...p.mix };
  let attempts = 0;
  const maxAttempts = 9000;
  while (trucks.length < wantGrid && attempts < maxAttempts) {
    attempts++;
    const s = pickWeighted(rng, mix);
    const len = SIZES[s].len;
    const d = rng.pick(DIR_KEYS);
    const x = rng.int(W);
    const y = rng.int(H);
    const cells = cellsOf(x, y, d, len);
    if (!cells.every(([cx, cy]) => free(cx, cy))) continue;
    const t = { x, y, d, s, c: 0 };
    trucks.push(t);
    if (!staticClearable(W, H, trucks, gates)) {
      trucks.pop();
      continue;
    }
    for (const [cx, cy] of cells) { used[cy * W + cx] = 1; owner[cy * W + cx] = trucks.length - 1; }
  }
  // Frei gestellte LKWs: beliebiger Winkel, irgendwo dazwischen
  const mixFree = { ...p.mix, T: 0 };
  for (let a = 0; a < 7000 && trucks.length < want; a++) {
    const s = pickWeighted(rng, mixFree);
    const len = SIZES[s].len;
    let deg = rng.int(360);
    const off = deg % 90;
    if (off < 14 || off > 76) continue; // sichtbar schräg
    const t = { x: Math.round((0.5 + rng.next() * (W - 1)) * 100) / 100, y: Math.round((0.5 + rng.next() * (H - 1)) * 100) / 100, a: deg, s, c: 0 };
    const P = truckPoly(t);
    if (P.some(([x, y]) => x < 0.05 || y < 0.05 || x > W - 0.05 || y > H - 0.05)) continue;
    const core = rasterCells(P, W, H);
    if (!core.every(([x, y]) => inMask(x, y))) continue;
    const Pm = rectPoly(t.x, t.y, (deg * Math.PI) / 180, bodyLen(len) + 0.14, BODY_W + 0.14);
    let bad = false;
    const near = new Set();
    trucks.forEach((o, i) => { if (o.a !== undefined) near.add(i); });
    for (const [x, y] of rasterCells(Pm, W, H)) {
      const i = y * W + x;
      if (used[i] && owner[i] < 0) { bad = true; break; }
      if (owner[i] >= 0) near.add(owner[i]);
    }
    if (bad) continue;
    for (const o of near) if (polyOverlap(Pm, truckPoly(trucks[o]))) { bad = true; break; }
    if (!bad) for (const g of gates) if (polyOverlap(Pm, gatePoly(g))) { bad = true; break; }
    if (bad) continue;
    trucks.push(t);
    if (!staticClearable(W, H, trucks, gates)) { trucks.pop(); continue; }
    for (const [x, y] of core) { used[y * W + x] = 1; if (owner[y * W + x] < 0) owner[y * W + x] = trucks.length - 1; }
  }
  if (trucks.length < Math.max(3, Math.floor(want * (0.85 - 0.2 * chaos)))) return null;
  for (let i = 0; i < used.length; i++) if (used[i] === 2) used[i] = 0;

  // Schranken auf freien Feldern im Weg von LKWs
  for (let n = 0; n < (p.barriers || 0); n++) {
    const cand = [];
    for (const t of trucks) {
      if (t.a !== undefined) continue;
      const [dx, dy] = DIRS[t.d];
      let x = t.x + dx;
      let y = t.y + dy;
      while (x >= 0 && y >= 0 && x < W && y < H) {
        if (free(x, y)) cand.push([x, y]);
        x += dx;
        y += dy;
      }
    }
    if (!cand.length) break;
    const [bx, by] = rng.pick(cand);
    used[by * W + bx] = 1;
    const [nmin, nmax] = p.barrierN || [2, 4];
    barriers.push({ cells: [[bx, by]], n: nmin + rng.int(nmax - nmin + 1) });
  }

  // Ampeln (ab v0.8.0): auf freien Feldern im Weg von LKWs, nicht unter schrägen LKWs
  const lights = [];
  const freeTrucks = trucks.filter((t) => t.a !== undefined).map((t) => truckPoly(t));
  for (let n = 0; n < (p.lights || 0); n++) {
    const cand = [];
    for (const t of trucks) {
      if (t.a !== undefined || t.tt) continue;
      const [dx, dy] = DIRS[t.d];
      let x = t.x + dx, y = t.y + dy, k = 0;
      while (x >= 0 && y >= 0 && x < W && y < H && k < 4) {
        if (free(x, y) && !lights.some((l) => Math.abs(l.x - x) + Math.abs(l.y - y) < 2)) cand.push([x, y]);
        x += dx; y += dy; k++;
      }
    }
    rng.shuffle(cand);
    const hit = cand.find(([x, y]) => !freeTrucks.some((P) => polyOverlap(P, cellPoly(x, y))));
    if (!hit) break;
    const [lx, ly] = hit;
    used[ly * W + lx] = 1;
    lights.push({ x: lx, y: ly, p: rng.int(2) });
  }

  // Farben: gleichmäßig verteilt, Anhänger mit zweiter Farbe
  const all = [...trucks, ...gates.flatMap((g) => g.q)];
  const palette = rng.shuffle([...Array(8).keys()]).slice(0, p.colors);
  const pool = [];
  for (let i = 0; i < all.length; i++) pool.push(i % p.colors);
  rng.shuffle(pool);
  all.forEach((t, i) => {
    t.c = palette[pool[i]];
    if (t.s === 'T') t.c2 = palette[rng.int(p.colors)];
  });
  // Sondertransport (ab v0.8.0): große LKWs werden zu schwarzen Tiefladern mit Kunstwerken
  if (p.special) {
    const cand = rng.shuffle(trucks.filter((t) => t.s === 'L' && !t.tt));
    for (const t of cand.slice(0, p.special)) { t.s = 'X'; t.c = 8; }
  }

  const level = { w: W, h: H, angle: p.angle || 0, ramps: p.ramps, trucks, supply: '' };
  if (gates.length) level.gates = gates;
  if (barriers.length) level.barriers = barriers;
  if (lights.length) level.lights = lights;

  // Ketten: gesperrter LKW + Schlüssel-LKW
  for (let n = 0; n < (p.chains || 0); n++) {
    for (let a = 0; a < 20; a++) {
      const i = rng.int(trucks.length);
      const k = rng.int(trucks.length);
      if (i === k || trucks[i].k !== undefined || trucks[k].k === i || trucks[i].tt) continue;
      trucks[i].k = k;
      break;
    }
  }
  // Konvois (ab v0.8.0): zwei nahe LKWs fahren nur gemeinsam los
  const center = (t) => { const P = truckPoly(t); return [P.reduce((a, q) => a + q[0], 0) / P.length, P.reduce((a, q) => a + q[1], 0) / P.length]; };
  for (let n = 0; n < (p.convoy || 0); n++) {
    const ok = (t) => !t.tt && t.k === undefined && t.v === undefined && !trucks.some((o) => o.k === trucks.indexOf(t));
    const pairs = [];
    for (let i = 0; i < trucks.length; i++) {
      if (!ok(trucks[i])) continue;
      const [ax, ay] = center(trucks[i]);
      for (let k = i + 1; k < trucks.length; k++) {
        if (!ok(trucks[k])) continue;
        const [bx, by] = center(trucks[k]);
        const d = Math.hypot(ax - bx, ay - by);
        if (d >= 1.5 && d <= 3.6) pairs.push([i, k]);
      }
    }
    rng.shuffle(pairs);
    let done = false;
    for (const [i, k] of pairs.slice(0, 12)) {
      trucks[i].v = k; trucks[k].v = i;
      if (staticClearable(W, H, trucks, gates)) { done = true; break; }
      delete trucks[i].v; delete trucks[k].v;
    }
    if (!done) break;
  }
  return level;
}

// ---------- Referenz-Partie ----------
// Plant auf einer Kopie, welche LKWs (in welcher Reihenfolge) losfahren müssen,
// damit LKW x an eine Rampe kommt. Liefert die Liste oder null.
function planFor(g, x, budget) {
  const c = g.clone();
  const plan = [];
  for (let guard = 0; guard < 40; guard++) {
    if (c.trucks[x].state !== LOT) return plan.length ? plan : null;
    if (plan.length >= budget) return null;
    // Ersten fahrbereiten LKW in der Kette vor x finden
    let target = x;
    const seen = new Set();
    for (;;) {
      if (seen.has(target)) return null;
      seen.add(target);
      const t = c.trucks[target];
      if (t.state === WAIT) return null;
      if (c.isLocked(t)) { target = t.lock; continue; }
      const u = c.partner(t);
      if (u && c.isLocked(u)) { target = u.lock; continue; }
      const b = c.blockerOf(t, u ? u.id : -1);
      if (b === -1) {
        if (!u) break;
        const b2 = c.blockerOf(u, t.id);
        if (b2 === -1) break;
        if (b2 < 0) return null;
        target = b2;
        continue;
      }
      if (b < 0) return null; // Tor, Schranke oder rote Ampel
      target = b;
    }
    const r = c.tap(target);
    if (!r.ok) return null;
    plan.push(target);
  }
  return null;
}

// Paletten gleicher Farbe kommen immer als Block (4 nebeneinander auf dem Band)
export const BLOCK = 4;

function referencePlay(level, p, rng) {
  const g = new Game(level, { noEnd: true });
  g.supply = [];
  const path = [];
  const [cmin, cmax] = p.chunk || [2, 6];
  const stay = p.stay ?? 0.5;
  const ev = [];
  const emit = (color) => {
    g.supply.push(color);
    g._resolve(ev);
    g._settle(ev);
  };
  for (let guard = 0; guard < 5000; guard++) {
    if (g.trucks.every((t) => t.state === GONE)) break;
    // Bedarf der geparkten LKWs
    const need = {};
    let anyDocked = false;
    for (const id of g.ramps) {
      if (id < 0) continue;
      anyDocked = true;
      for (const cp of g.trucks[id].comps) if (cp.loaded < cp.cap) need[cp.color] = (need[cp.color] || 0) + cp.cap - cp.loaded;
    }
    // Spielraum: Die Referenz-Partie lässt `slack` Rampen frei, damit der
    // Spieler Fehler machen darf (leicht = viel Spielraum).
    const freeR = Math.max(0, g.freeRampCount() - (p.slack ?? 1));
    let goLoad = anyDocked && (freeR === 0 || rng.next() < stay);
    let choice = null;
    if (!goLoad) {
      // Ziel-LKW wählen, der mit den freien Rampen erreichbar ist
      const cands = [];
      for (const t of g.trucks) {
        if (t.state !== LOT) continue;
        const plan = planFor(g, t.id, freeR);
        if (plan) cands.push({ t, plan });
      }
      if (cands.length) {
        // „deep“: lieber LKWs, für die erst andere weg müssen
        cands.sort((a, b) => a.plan.length - b.plan.length);
        if (rng.next() < (p.deep ?? 0.3)) choice = cands[cands.length - 1 - rng.int(Math.min(3, cands.length))];
        else choice = cands[rng.int(cands.length)];
      } else if (anyDocked) {
        goLoad = true;
      } else {
        return null; // festgefahren
      }
    }
    if (goLoad) {
      const colors = Object.keys(need).map(Number);
      if (!colors.length) return null;
      const c = rng.pick(colors);
      // Paletten kommen immer in Blöcken zu BLOCK (alle LKW-Kapazitäten sind Vielfache davon)
      const want = cmin + rng.int(cmax - cmin + 1);
      const n = Math.min(need[c], Math.max(BLOCK, Math.round(want / BLOCK) * BLOCK));
      for (let i = 0; i < n; i++) emit(c);
      continue;
    }
    // Erste Palette des Ziel-LKWs nach vorne, dann die Kette abfahren,
    // bis die Palette verladen ist (genau wie ein Spieler es tun müsste).
    const tgt = choice.t;
    const comp = tgt.comps.length > 1 ? tgt.comps[rng.int(tgt.comps.length)] : tgt.comps[0];
    const si0 = g.supply.length;
    for (let i = 0; i < BLOCK; i++) emit(comp.color);
    for (const id of choice.plan) {
      if (g.used[si0 / BLOCK]) break;
      const r = g.tap(id);
      if (!r.ok) return null;
      path.push(id);
    }
    if (!g.used[si0 / BLOCK]) return null;
  }
  if (!g.trucks.every((t) => t.state === GONE)) return null;
  return { supply: g.supply, path };
}

/** Baut ein Level. Liefert null, wenn es nicht klappt. */
export function buildLevel(p, seed) {
  const rng = makeRng(seed);
  const level = buildLot(p, rng);
  if (!level) return null;
  const ref = referencePlay(level, p, rng);
  if (!ref) return null;
  // Kartonpaletten: zufällige Stellen, nicht ganz vorne
  let supply = '';
  // Kartonpaletten: immer ein ganzer Block, nicht ganz vorne
  let coverBlock = false;
  ref.supply.forEach((c, i) => {
    if (i % BLOCK === 0) coverBlock = p.covered && i >= BLOCK && rng.next() < p.covered;
    supply += coverBlock ? String.fromCharCode(97 + c) : String(c);
  });
  level.supply = supply;
  level.sol = ref.path;
  // Planen für LKWs, die zu Beginn blockiert sind
  if (p.hidden) {
    const g = new Game(level);
    for (const t of g.trucks) {
      if (t.id < level.trucks.length && t.state === LOT && g.blockerOf(t) !== -1 && rng.next() < p.hidden) level.trucks[t.id].h = 1;
    }
  }
  if (p.type) level.type = p.type;
  if (p.timer) level.time = Math.round(((p.timerBase ?? 25) + level.sol.length * p.timer) / 5) * 5;
  return level;
}

// Spielt die mitgelieferte Lösung nach. true = Level gewonnen.
export function replaySolution(level, path = level.sol) {
  if (!path) return false;
  const g = new Game(level);
  for (const id of path) {
    if (g.status !== 'playing') break;
    const r = g.tap(id);
    if (!r.ok) return false;
  }
  return g.status === 'won';
}

// Eilauftrag nachträglich setzen: anhand der Lösung, mit etwas Spielraum.
function addRush(level, path, rng, count) {
  const nBase = level.trucks.length;
  const cand = path.map((id, i) => ({ id, i })).filter((q) => q.id < nBase && q.i >= 2 && !level.trucks[q.id].tt);
  rng.shuffle(cand);
  for (let n = 0; n < count && n < cand.length; n++) {
    const { id, i } = cand[n];
    level.trucks[id].r = i + 1 + 2 + rng.int(3);
  }
}

// Kühl-LKWs (ab v0.8.0) anhand der Lösung: Wie viele Züge stand der LKW an der Rampe,
// bis er voll war? Das Limit ist genau so knapp bzw. einen Zug großzügiger.
function addCool(level, path, rng, count) {
  const g = new Game(level);
  const nBase = level.trucks.length;
  const dock = {}, need = {};
  for (const id of path) {
    const r = g.tap(id);
    if (!r.ok) return;
    for (const e of r.events) {
      if (e.type === 'exit') dock[e.id] = g.moves;
      if (e.type === 'depart' && dock[e.id] !== undefined) need[e.id] = g.moves - dock[e.id];
    }
  }
  const cand = Object.keys(need).map(Number).filter((id) => id < nBase && need[id] >= 1 && need[id] <= 6 && !level.trucks[id].r && level.trucks[id].s !== 'S');
  rng.shuffle(cand);
  for (const id of cand.slice(0, count)) level.trucks[id].f = need[id] + rng.int(2);
}

// ---------- Mechaniken ab v1.0.0 (Level 1001–2000) ----------
// Alle werden nachträglich anhand der Referenzlösung gesetzt und danach mit der
// echten Spiellogik nachgespielt – so bleibt jedes Level garantiert lösbar.

// Zug-Nummer (Züge davor), zu der jeder LKW laut Lösung losfährt
function tapIndex(level, path) {
  const idx = {};
  path.forEach((id, i) => {
    idx[id] = i;
    const v = level.trucks[id]?.v;
    if (v !== undefined) idx[v] = i;
  });
  return idx;
}
const simple = (t) => !!t && t.v === undefined && t.s !== 'T' && t.s !== 'X' && !t.r && !t.f && t.m === undefined && !t.w && !t.u && !t.h;

// Chamäleon: zweite Farbe aus den Farben des Levels; der Takt passt zur Lösung
function addChameleon(level, path, rng, count) {
  const idx = tapIndex(level, path);
  const cols = [...new Set(level.trucks.map((t) => t.c).filter((c) => c < 8))];
  if (cols.length < 2) return;
  const cand = level.trucks.map((t, id) => id).filter((id) => simple(level.trucks[id]) && idx[id] >= 1 && level.trucks[id].k === undefined);
  rng.shuffle(cand);
  for (const id of cand.slice(0, count)) {
    const t = level.trucks[id];
    const other = cols.filter((c) => c !== t.c);
    t.m = other[rng.int(other.length)];
    t.mp = idx[id] & 1;
  }
}

// Pause: der LKW darf erst kurz vor seinem Zug in der Lösung losfahren
function addPause(level, path, rng, count) {
  const idx = tapIndex(level, path);
  const cand = level.trucks.map((t, id) => id).filter((id) => simple(level.trucks[id]) && idx[id] >= 3);
  rng.shuffle(cand);
  for (const id of cand.slice(0, count)) level.trucks[id].w = Math.max(2, idx[id] - rng.int(3));
}

// Tankwagen: ein kleiner LKW wird zum Tankwagen. Seine Paletten fallen weg, er pumpt
// so viele Züge, wie er in der Lösung an der Rampe stand.
function addTanker(level, path, rng, count) {
  for (let n = 0; n < count; n++) {
    const g = new Game(level);
    const dock = {}, need = {}, blocks = {};
    for (const id of path) {
      const r = g.tap(id);
      if (!r.ok) return;
      for (const e of r.events) {
        if (e.type === 'exit') dock[e.id] = g.moves;
        if (e.type === 'load') (blocks[e.id] = blocks[e.id] || new Set()).add(Math.floor(e.q / 4));
        if (e.type === 'depart' && dock[e.id] !== undefined) need[e.id] = g.moves - dock[e.id];
      }
    }
    const cand = Object.keys(need).map(Number).filter((id) => id < level.trucks.length && simple(level.trucks[id])
      && (level.trucks[id].s === 'S' || level.trucks[id].s === 'M') && need[id] >= 1 && need[id] <= 5 && level.trucks[id].k === undefined);
    rng.shuffle(cand);
    let ok = false;
    for (const id of cand.slice(0, 6)) {
      const t = level.trucks[id];
      const old = { supply: level.supply, c: t.c };
      const del = blocks[id] || new Set();
      let sup = '';
      for (let b = 0; b * 4 < level.supply.length; b++) if (!del.has(b)) sup += level.supply.slice(b * 4, b * 4 + 4);
      level.supply = sup;
      t.c = 9; t.u = need[id];
      if (replaySolution(level, path)) { ok = true; break; }
      level.supply = old.supply; t.c = old.c; delete t.u;
    }
    if (!ok) return;
  }
}

// Welche Hof-LKWs fahren über welches freie Feld? (Feld-Index → Liste von LKW-Nummern)
function crossings(level) {
  const g0 = new Game(level);
  const free = [];
  const bad = new Set();
  // Drehscheiben-Kreise und Torausfahrten bleiben frei
  for (const t of g0.trucks) {
    if (t.tt) {
      const [dx, dy] = DIRS[t.dir];
      const px = t.x - dx * (t.len - 1), py = t.y - dy * (t.len - 1);
      for (let ex = -t.len; ex <= t.len; ex++) for (let ey = -t.len; ey <= t.len; ey++) bad.add((py + ey) * level.w + px + ex);
    }
  }
  for (const gt of g0.gates) {
    const [dx, dy] = DIRS[gt.d];
    for (let i = -2; i <= 6; i++) bad.add((gt.y + dy * i) * level.w + gt.x + dx * i);
  }
  for (let y = 0; y < level.h; y++) for (let x = 0; x < level.w; x++) {
    if (g0.grid[y * level.w + x] === -1 && !bad.has(y * level.w + x) && !g0.res.has(y * level.w + x)) free.push([x, y]);
  }
  if (!free.length) return { free, hits: new Map() };
  const probe = { ...level, zones: [...(level.zones || []), ...free.map((c) => ({ cells: [c], n: 9999 }))] };
  const g = new Game(probe);
  const z0 = (level.zones || []).length;
  const hits = new Map();
  g.blk.forEach((list, id) => {
    const lists = Array.isArray(list) ? [list] : Object.values(list);
    for (const L of lists) for (const e of L) {
      if (e.z < z0) continue;
      const [x, y] = free[e.z - z0];
      const k = y * level.w + x;
      if (!hits.has(k)) hits.set(k, new Set());
      hits.get(k).add(id);
    }
  });
  return { free, hits };
}

// Baustelle: 1–2 Felder, über die mehrere LKWs fahren müssen; gesperrt ab dem Zug
// nach dem letzten dieser LKWs (laut Lösung), manchmal einen Zug später.
function addZone(level, path, rng, count) {
  const idx = tapIndex(level, path);
  for (let n = 0; n < count; n++) {
    const { hits } = crossings(level);
    const total = path.length;
    const cand = [];
    for (const [k, ids] of hits) {
      if (ids.size < 2) continue;
      let last = 0;
      for (const id of ids) last = Math.max(last, idx[id] ?? total);
      if (last >= total * 0.75 || last < 2) continue;
      cand.push({ k, last, ids: ids.size });
    }
    rng.shuffle(cand);
    cand.sort((a, b) => b.ids - a.ids);
    let ok = false;
    for (const c of cand.slice(0, 8)) {
      const x = c.k % level.w, y = Math.floor(c.k / level.w);
      const cells = [[x, y]];
      // Nachbarfeld dazu, wenn es auch frei ist und ähnlich früh gebraucht wird
      for (const [dx, dy] of rng.shuffle([[1, 0], [-1, 0], [0, 1], [0, -1]])) {
        const k2 = (y + dy) * level.w + x + dx;
        if (x + dx < 0 || x + dx >= level.w || !hits.has(k2)) continue;
        cells.push([x + dx, y + dy]);
        break;
      }
      let last = c.last;
      for (const [cx, cy] of cells) for (const id of hits.get(cy * level.w + cx)) last = Math.max(last, idx[id] ?? total);
      const zone = { cells, n: last + 1 + (rng.next() < 0.35 ? 1 : 0) };
      level.zones = [...(level.zones || []), zone];
      if (!validateLevel(level).length && replaySolution(level, path)) { ok = true; break; }
      level.zones.pop();
      if (!level.zones.length) delete level.zones;
    }
    if (!ok) return;
  }
}

// Kehrmaschine: gerader Weg aus 2–3 freien Feldern, über den möglichst viele LKWs fahren
function addSweeper(level, path, rng, count) {
  for (let n = 0; n < count; n++) {
    const { hits } = crossings(level);
    const cand = [];
    for (const [k] of hits) {
      const x = k % level.w, y = Math.floor(k / level.w);
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        for (const len of [3, 2]) {
          const cells = [];
          const seen = new Set();
          let score = 0, twice = false;
          for (let i = 0; i < len; i++) {
            const cx = x + dx * i, cy = y + dy * i;
            const kk = cy * level.w + cx;
            if (cx >= level.w || !hits.has(kk)) break;
            cells.push([cx, cy]);
            for (const id of hits.get(kk)) { if (seen.has(id)) twice = true; seen.add(id); }
            score += hits.get(kk).size;
          }
          // Kein LKW darf über zwei Felder des Weges fahren müssen (sonst wäre er immer versperrt)
          if (cells.length === len && !twice) cand.push({ cells, score: Math.min(score, 4) + rng.next() * 2 });
        }
      }
    }
    cand.sort((a, b) => b.score - a.score);
    let ok = false;
    for (const c of cand.slice(0, 30)) {
      const per = 2 * (c.cells.length - 1);
      const ps = rng.shuffle([...Array(per).keys()]);
      for (const p of ps) {
        const sw = { path: rng.next() < 0.5 ? c.cells : c.cells.slice().reverse(), p };
        level.sweepers = [...(level.sweepers || []), sw];
        if (!validateLevel(level).length && replaySolution(level, path)) { ok = true; break; }
        level.sweepers.pop();
        if (!level.sweepers.length) delete level.sweepers;
      }
      if (ok) break;
    }
    if (!ok) return;
  }
}

// ---------- Mechaniken ab v1.1.0 (je eine neue alle 100 Level ab 1001) ----------

// Referenzlösung nachspielen und mitschreiben, was wann passiert
function trace(level, path) {
  const g = new Game(level);
  const out = { taps: [], dock: {}, ramp: {}, firstLoad: {}, depart: {}, arr: {}, load: {}, full: [] };
  const seeSlots = () => {
    g._fillSlots();
    for (const k of ['L', 'R', 'C']) { const b = g.slot[k]; if (b >= 0 && out.arr[b] === undefined) out.arr[b] = g.moves; }
  };
  seeSlots();
  for (const id of path) {
    const docked = new Set();
    for (const rid of g.ramps) if (rid >= 0) for (const cp of g.trucks[rid].comps) docked.add(cp.color);
    out.taps.push({ id, moves: g.moves, docked, departed: g.departed, occ: g.ramps.filter((r) => r !== -1).length });
    const r = g.tap(id);
    if (!r.ok) return null;
    for (const e of r.events) {
      if (e.type === 'exit') { out.dock[e.id] = g.moves; out.ramp[e.id] = e.ramp; }
      if (e.type === 'load') {
        if (out.firstLoad[e.id] === undefined) out.firstLoad[e.id] = g.moves;
        const b = Math.floor(e.q / 4);
        if (out.load[b] === undefined) out.load[b] = g.moves;
      }
      if (e.type === 'depart') out.depart[e.id] = g.moves;
    }
    seeSlots();
  }
  return g.status === 'won' ? out : null;
}
// Index des Zuges, mit dem LKW id laut Lösung losfährt (letzter Tipp auf ihn)
const exitIdx = (path, id) => path.lastIndexOf(id);
const plain = (t) => simple(t) && t.k === undefined && !t.tt && !t.g && !t.i && !t.pv && t.bt === undefined && !t.o && t.pc === undefined;

// Kaltstart: Vorglühen kurz vor der Abfahrt einfügen (ändert die Lösung)
function addCold(level, path, rng, count) {
  const nBase = level.trucks.length;
  const cand = level.trucks.map((t, id) => id).filter((id) => plain(level.trucks[id]) && exitIdx(path, id) >= 0 && level.trucks.every((u) => u.bt !== id));
  rng.shuffle(cand);
  let done = 0;
  for (const id of cand) {
    if (done >= count) break;
    const i = exitIdx(path, id);
    const t = level.trucks[id];
    t.g = 1;
    let ok = false;
    const js = [];
    for (let j = i; j >= Math.max(0, i - 4); j--) js.push(j);
    for (const j of rng.next() < 0.5 ? js : js.slice(1).concat(js[0])) {
      const np = path.slice(0, j).concat([id], path.slice(j));
      if (replaySolution(level, np)) { path.splice(0, path.length, ...np); ok = true; break; }
    }
    if (ok) done++; else delete t.g;
    if (id >= nBase) break;
  }
}

// Rolltor: freies Feld, über das LKWs fahren; Farbe = eine Farbe, die bei jeder dieser
// Abfahrten (laut Lösung) an einer Rampe stand
function addDoor(level, path, rng, count) {
  for (let n = 0; n < count; n++) {
    const tr = trace(level, path);
    if (!tr) return;
    const { hits } = crossings(level);
    const cand = [];
    for (const [k, ids] of hits) {
      let allow = null;
      for (const id of ids) {
        const i = exitIdx(path, id);
        if (i < 0) { allow = new Set(); break; }
        const d = tr.taps[i].docked;
        allow = allow ? new Set([...allow].filter((c) => d.has(c))) : new Set([...d]);
      }
      const cols = [...(allow || [])].filter((c) => c < 8);
      if (cols.length) cand.push({ k, cols, score: ids.size + rng.next() });
    }
    cand.sort((a, b) => b.score - a.score);
    let ok = false;
    for (const c of cand.slice(0, 10)) {
      const d = { x: c.k % level.w, y: Math.floor(c.k / level.w), c: c.cols[rng.int(c.cols.length)] };
      level.doors = [...(level.doors || []), d];
      if (!validateLevel(level).length && replaySolution(level, path)) { ok = true; break; }
      level.doors.pop();
      if (!level.doors.length) delete level.doors;
    }
    if (!ok) return;
  }
}

// Zollkontrolle: so viele Züge, wie der LKW laut Lösung bis zur ersten Palette warten musste
function addCustoms(level, path, rng, count) {
  const tr = trace(level, path);
  if (!tr) return;
  const cand = Object.keys(tr.dock).map(Number).filter((id) => id < level.trucks.length && plain(level.trucks[id]) && level.trucks[id].s !== 'S');
  const gap = (id) => (tr.firstLoad[id] ?? tr.dock[id]) - tr.dock[id];
  rng.shuffle(cand);
  cand.sort((a, b) => gap(b) - gap(a));
  let done = 0;
  for (const id of cand.slice(0, 10)) {
    if (done >= count) break;
    const t = level.trucks[id];
    t.i = Math.max(1, Math.min(4, gap(id)));
    if (replaySolution(level, path)) done++; else delete t.i;
  }
}

// Wartungsrampe: die letzte Rampe öffnet erst, wenn sie laut Lösung gebraucht wird
function addMaint(level, path, rng) {
  const tr = trace(level, path);
  if (!tr) return;
  const R = level.ramps;
  let n = 0;
  const firstFull = tr.taps.find((x) => x.occ >= R - 1);
  n = firstFull ? firstFull.departed : Math.max(1, Math.floor(tr.taps.length / 3));
  for (let m = Math.max(n, 1); m >= 1; m--) {
    level.maint = [{ r: R - 1, n: m }];
    if (replaySolution(level, path)) return;
  }
  delete level.maint;
}

// Pendel-LKW: Startrichtung so, dass er im Zug seiner Abfahrt (laut Lösung) richtig herum steht
const OPPD = { U: 'D', D: 'U', L: 'R', R: 'L' };
function addFlip(level, path, rng, count) {
  const tr = trace(level, path);
  if (!tr) return;
  const cand = level.trucks.map((t, id) => id).filter((id) => plain(level.trucks[id]) && level.trucks[id].a === undefined && exitIdx(path, id) >= 0);
  rng.shuffle(cand);
  let done = 0;
  for (const id of cand.slice(0, 12)) {
    if (done >= count) break;
    const t = level.trucks[id];
    const m = tr.taps[exitIdx(path, id)].moves;
    const old = { x: t.x, y: t.y, d: t.d };
    if (m & 1) {
      const [dx, dy] = DIRS[t.d];
      const len = { S: 2, M: 3, L: 4, T: 5, X: 4 }[t.s];
      t.x -= dx * (len - 1); t.y -= dy * (len - 1); t.d = OPPD[t.d];
    }
    t.pv = 1;
    if (!validateLevel(level).length && replaySolution(level, path)) done++;
    else { Object.assign(t, old); delete t.pv; }
  }
}

// Lackiererei: ein LKW fährt laut Lösung über ein freies Feld; er steht anfangs in einer
// anderen Farbe da und wird dort in die Farbe seiner Paletten umlackiert
function addPaint(level, path, rng, count) {
  const cols = [...new Set(level.trucks.map((t) => t.c).filter((c) => c < 8))];
  if (cols.length < 2) return;
  for (let n = 0; n < count; n++) {
    const { hits } = crossings(level);
    const cand = [];
    for (const [k, ids] of hits) {
      for (const id of ids) {
        const t = level.trucks[id];
        if (!t || !plain(t) || t.m !== undefined) continue;
        if ([...ids].every((o) => o === id || (level.trucks[o] && level.trucks[o].c === t.c && level.trucks[o].s !== 'T'))) cand.push({ k, id });
      }
    }
    rng.shuffle(cand);
    let ok = false;
    for (const c of cand.slice(0, 10)) {
      const t = level.trucks[c.id];
      const real = t.c;
      const other = cols.filter((x) => x !== real);
      t.pc = other[rng.int(other.length)];
      level.paints = [...(level.paints || []), { x: c.k % level.w, y: Math.floor(c.k / level.w), c: real }];
      if (!validateLevel(level).length && replaySolution(level, path)) { ok = true; break; }
      level.paints.pop();
      if (!level.paints.length) delete level.paints;
      delete t.pc;
    }
    if (!ok) return;
  }
}

// Farbrampe: eine Rampe nur für eine Farbe, die dort laut Lösung oft stand
function addRampColor(level, path, rng, count) {
  const tr = trace(level, path);
  if (!tr) return;
  const cnt = {};
  for (const id in tr.ramp) {
    const t = level.trucks[id] || null;
    const c = t ? t.c : null;
    if (c === null || c >= 8) continue;
    const key = tr.ramp[id] + ':' + c;
    cnt[key] = (cnt[key] || 0) + 1;
  }
  const cand = Object.entries(cnt).sort((a, b) => b[1] - a[1] || rng.next() - 0.5).map(([k]) => k.split(':').map(Number));
  let done = 0;
  const used = new Set();
  for (const [r, c] of cand.slice(0, 10)) {
    if (done >= count || used.has(r)) continue;
    level.rampCol = [...(level.rampCol || []), { r, c }];
    if (replaySolution(level, path)) { done++; used.add(r); continue; }
    level.rampCol.pop();
    if (!level.rampCol.length) delete level.rampCol;
  }
}

// Panne: ein kleiner LKW fährt nicht; ein anderer LKW schleppt ihn bei seiner Abfahrt mit.
// Seine Paletten fallen weg, sein Zug verschwindet aus der Lösung.
function addTow(level, path, rng, count) {
  for (let n = 0; n < count; n++) {
    const tr = trace(level, path);
    if (!tr) return;
    const blocks = {};
    {
      const g = new Game(level);
      for (const id of path) {
        const r = g.tap(id);
        for (const e of r.events || []) if (e.type === 'load') (blocks[e.id] = blocks[e.id] || new Set()).add(Math.floor(e.q / 4));
      }
    }
    const nBase = level.trucks.length;
    const cand = level.trucks.map((t, id) => id).filter((id) => plain(level.trucks[id]) && (level.trucks[id].s === 'S' || level.trucks[id].s === 'M')
      && path.indexOf(id) >= 0 && path.indexOf(id) === exitIdx(path, id) && level.trucks.every((u) => u.k !== id && u.bt !== id));
    rng.shuffle(cand);
    let ok = false;
    for (const b of cand.slice(0, 5)) {
      const ib = exitIdx(path, b);
      const tows = path.map((id, i) => ({ id, i })).filter((q) => q.id !== b && q.id < nBase && q.i === exitIdx(path, q.id)
        && level.trucks[q.id].bt === undefined && level.trucks.every((u) => u.bt !== q.id))
        .sort((x, y) => Math.abs(x.i - ib) - Math.abs(y.i - ib) || (x.i > ib) - (y.i > ib)).slice(0, 4);
      const tb = level.trucks[b];
      const old = { supply: level.supply, c: tb.c };
      const del = blocks[b] || new Set();
      let sup = '';
      for (let k = 0; k * 4 < level.supply.length; k++) if (!del.has(k)) sup += level.supply.slice(k * 4, k * 4 + 4);
      for (const tw of tows) {
        level.supply = sup;
        tb.c = 10; tb.bt = tw.id;
        const np = path.filter((id, i) => i !== ib);
        if (!validateLevel(level).length && replaySolution(level, np)) { path.splice(0, path.length, ...np); ok = true; break; }
        level.supply = old.supply; tb.c = old.c; delete tb.bt;
      }
      if (ok) break;
    }
    if (!ok) return;
  }
}

// Überbreite: ein großer LKW belegt an der Rampe zwei Plätze
function addWide(level, path, rng, count) {
  const cand = level.trucks.map((t, id) => id).filter((id) => plain(level.trucks[id]) && level.trucks[id].s !== 'S' && exitIdx(path, id) >= 0);
  rng.shuffle(cand);
  cand.sort((a, b) => (level.trucks[b].s === 'L') - (level.trucks[a].s === 'L'));
  let done = 0;
  for (const id of cand.slice(0, 10)) {
    if (done >= count) break;
    level.trucks[id].o = 1;
    if (replaySolution(level, path)) done++; else delete level.trucks[id].o;
  }
}

// Frischware: ein Block, der laut Lösung bald nach seiner Ankunft verladen wird
function addFresh(level, path, rng, count) {
  const tr = trace(level, path);
  if (!tr) return;
  const cand = Object.keys(tr.load).map(Number).filter((b) => tr.arr[b] !== undefined && tr.load[b] - tr.arr[b] >= 1 && tr.load[b] - tr.arr[b] <= 4
    && colorOf(parseSupply(level.supply.slice(b * 4, b * 4 + 1))[0]) < 8);
  rng.shuffle(cand);
  cand.sort((a, b) => (tr.load[b] - tr.arr[b]) - (tr.load[a] - tr.arr[a]));
  let done = 0;
  for (const b of cand.slice(0, 10)) {
    if (done >= count) break;
    const k = tr.load[b] - tr.arr[b] + (rng.next() < 0.3 ? 1 : 0);
    level.fresh = [...(level.fresh || []), { b, k }];
    if (replaySolution(level, path)) { done++; continue; }
    level.fresh.pop();
    if (!level.fresh.length) delete level.fresh;
  }
}

// Enthält das Level die geforderte Mechanik wirklich?
export function hasMechanic(lv, m) {
  const T = lv.trucks;
  switch (m) {
    case 'hidden': return T.some((t) => t.h);
    case 'gate': return !!lv.gates?.length;
    case 'barrier': return !!lv.barriers?.length;
    case 'rush': return T.some((t) => t.r);
    case 'trailer': return T.some((t) => t.s === 'T');
    case 'chain': return T.some((t) => t.k !== undefined);
    case 'covered': return /[a-i]/.test(lv.supply);
    case 'turntable': return T.some((t) => t.tt);
    case 'special': return T.some((t) => t.s === 'X');
    case 'light': return !!lv.lights?.length;
    case 'convoy': return T.some((t) => t.v !== undefined);
    case 'cool': return T.some((t) => t.f);
    case 'chameleon': return T.some((t) => t.m !== undefined);
    case 'pause': return T.some((t) => t.w);
    case 'tanker': return T.some((t) => t.u);
    case 'sweeper': return !!lv.sweepers?.length;
    case 'zone': return !!lv.zones?.length;
    case 'cold': return T.some((t) => t.g);
    case 'door': return !!lv.doors?.length;
    case 'customs': return T.some((t) => t.i);
    case 'maint': return !!lv.maint?.length;
    case 'flip': return T.some((t) => t.pv);
    case 'paint': return !!lv.paints?.length;
    case 'rampcolor': return !!lv.rampCol?.length;
    case 'tow': return T.some((t) => t.bt !== undefined);
    case 'wide': return T.some((t) => t.o);
    case 'fresh': return !!lv.fresh?.length;
    default: return true;
  }
}

// Hof-Fläche im Hochformat (virtuelle px, iPhone-Maß). Siehe view.js layout().
const LOT_PX = { w: 300, h: 204 };
// Ausdehnung aller belegten Felder (wie die Darstellung sie einpasst) → Feldgröße
export function lotCell(lv) {
  const g = new Game(lv);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const add = (x, y) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); };
  for (const t of g.trucks) for (const [x, y] of g.cells(t)) add(x, y);
  for (const gt of g.gates) { const [dx, dy] = DIRS[gt.d]; add(gt.x, gt.y); add(gt.x - dx * 1.6, gt.y - dy * 1.6); }
  for (const b of g.barriers) for (const [x, y] of b.cells) add(x, y);
  for (const l of g.lights) add(l.x, l.y);
  for (const w of g.sweepers) for (const [x, y] of w.path) add(x, y);
  for (const z of g.zones) for (const [x, y] of z.cells) add(x, y);
  for (const d of g.doors) add(d.x, d.y);
  for (const d of g.paints) add(d.x, d.y);
  return Math.min(30, LOT_PX.w / (x1 - x0), LOT_PX.h / (y1 - y0));
}

// Mechaniken, die erst nach der Referenz-Partie gesetzt werden
const POST = new Set(['rush', 'cool', 'tanker', 'zone', 'sweeper', 'chameleon', 'pause',
  'cold', 'door', 'customs', 'maint', 'flip', 'paint', 'rampcolor', 'tow', 'wide', 'fresh']);

/** Sucht einen Seed, der alle Prüfungen besteht. */
export function findLevel(p, startSeed, { maxTries = 300 } = {}) {
  let [lo, hi] = p.target || [0, 1];
  let best = null;
  const p0 = p;
  let cellFails = 0, easyFails = 0, smallFails = 0;
  for (let i = 0; i < maxTries; i++) {
    // Passt der Stau zu oft nicht auf den Bildschirm, wird er schrittweise kleiner;
    // ist das Level zu oft zu leicht, parkt die Referenz-Partie mehr LKWs gleichzeitig.
    const ez = Math.floor(easyFails / 20);
    p = { ...p0,
      R: cellFails >= 12 ? p0.R * Math.max(0.7, 1 - 0.04 * Math.floor(cellFails / 12)) : p0.R,
      stay: (p0.stay ?? 0.5) * Math.pow(0.7, ez),
      deep: Math.min(0.9, (p0.deep ?? 0.3) + 0.1 * ez),
    };
    if (i > maxTries / 2 && i % 30 === 0) { lo = Math.max(0, lo - 0.05); hi = Math.min(1, hi + 0.05); }
    const seed = startSeed + i;
    const lv = buildLevel(p, seed);
    if (!lv) continue;
    if (validateLevel(lv).length) continue;
    // Zu wenige LKWs? (Grenze sinkt langsam, falls die Form nicht mehr hergibt)
    if (p.minTrucks && lv.trucks.length < p.minTrucks - Math.floor(smallFails / 40)) { smallFails++; continue; }
    if (p.minCell && lotCell(lv) < p.minCell) { cellFails++; continue; }
    // require: eine Mechanik oder Liste (ab v0.6.0); Eilaufträge kommen erst danach dazu
    if (p.require && [].concat(p.require).some((m) => !POST.has(m) && !hasMechanic(lv, m))) continue;
    if (p.rush) addRush(lv, lv.sol, makeRng(seed * 31), p.rush);
    if (p.cool) addCool(lv, lv.sol, makeRng(seed * 37), p.cool);
    if (p.tanker) addTanker(lv, lv.sol, makeRng(seed * 41), p.tanker);
    if (p.zone) addZone(lv, lv.sol, makeRng(seed * 43), p.zone);
    if (p.sweeper) addSweeper(lv, lv.sol, makeRng(seed * 47), p.sweeper);
    if (p.chameleon) addChameleon(lv, lv.sol, makeRng(seed * 53), p.chameleon);
    if (p.pause) addPause(lv, lv.sol, makeRng(seed * 59), p.pause);
    if (p.tow) addTow(lv, lv.sol, makeRng(seed * 61), p.tow);
    if (p.paint) addPaint(lv, lv.sol, makeRng(seed * 67), p.paint);
    if (p.door) addDoor(lv, lv.sol, makeRng(seed * 71), p.door);
    if (p.flip) addFlip(lv, lv.sol, makeRng(seed * 73), p.flip);
    if (p.wide) addWide(lv, lv.sol, makeRng(seed * 79), p.wide);
    if (p.rampcolor) addRampColor(lv, lv.sol, makeRng(seed * 83), p.rampcolor);
    if (p.maint) addMaint(lv, lv.sol, makeRng(seed * 89));
    if (p.customs) addCustoms(lv, lv.sol, makeRng(seed * 97), p.customs);
    if (p.fresh) addFresh(lv, lv.sol, makeRng(seed * 101), p.fresh);
    if (p.cold) addCold(lv, lv.sol, makeRng(seed * 103), p.cold);
    if (p.require && [].concat(p.require).some((m) => POST.has(m) && m !== 'rush' && !hasMechanic(lv, m))) continue;
    if (validateLevel(lv).length) continue;
    if (!replaySolution(lv)) continue;
    const rate = playoutRate(lv, p.playouts || 60, seed, p.smart ?? 0.85);
    const res = { level: lv, seed, stats: { rate: +rate.toFixed(2), moves: lv.sol.length } };
    // Schwierigkeit über Fallen (ab v0.5.0): Stellen, an denen der naheliegende Zug
    // das Level unlösbar macht. Die Erfolgsquote simulierter Spieler war kein gutes
    // Maß – echte Spieler gewannen trotzdem alles beim ersten Versuch.
    // Ab v0.5.4 zusätzlich: Ein simulierter Spieler, der 2 Züge vorausdenkt, darf
    // höchstens `human` seiner Partien gewinnen. Sonst schafft man das Level nebenbei.
    if (p.traps != null) {
      const hr = p.human != null ? humanRate(lv, 16, seed, 2, 2) : 0;
      const hLo = p.humanLo ?? 0;
      if (p.human != null && hr > p.human) easyFails++;
      if (p.human != null && (hr > p.human + 0.35 || hr < hLo - 0.2)) continue;
      const ts = trapStats(lv);
      if (!ts.won) continue;
      res.stats.traps = ts.traps;
      res.stats.fatal = +ts.fatal.toFixed(2);
      res.stats.human = +hr.toFixed(2);
      const tMax = p.trapsMax ?? 99;
      const okH = p.human == null || (hr <= p.human && hr >= hLo);
      if (ts.traps >= p.traps && ts.traps <= tMax && okH) return res;
      const hd = p.human == null ? 0 : Math.max(0, hr - p.human, hLo - hr);
      const score = hd * 10 + Math.max(0, p.traps - ts.traps);
      if (ts.traps <= tMax && (!best || score < best.score)) best = { ...res, dist: 0, score };
      continue;
    }
    if (rate >= lo && rate <= hi) return res;
    // Notfalls das Level, das dem Zielband am nächsten kommt
    const dist = rate < lo ? lo - rate : rate - hi;
    if (!best || dist < best.dist) best = { ...res, dist };
  }
  if (p.traps != null) return best && best.stats.traps >= p.traps - 1 && (p.human == null || (best.stats.human <= p.human + 0.2 && best.stats.human >= (p.humanLo ?? 0) - 0.15)) ? best : null;
  return best && best.dist < 0.2 ? best : null;
}

// Für Tests in tools/levelgen.html
export const _post = { addChameleon, addPause, addTanker, addZone, addSweeper, crossings,
  addCold, addDoor, addCustoms, addMaint, addFlip, addPaint, addRampColor, addTow, addWide, addFresh, trace };
