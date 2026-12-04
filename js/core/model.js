// Reine Spiellogik von Pallet Rush. Kein DOM, keine Grafik.
// Wird identisch vom Spiel, vom Solver und vom Generator benutzt. Dadurch prüft
// der Solver exakt die Regeln, die der Spieler erlebt.
//
// Leveldaten-Format:
// {
//   id, w, h,              Hofgröße in Feldern
//   angle                  Drehung des Hofs in Grad (nur Darstellung)
//   ramps                  Anzahl Rampen
//   trucks: [{ x, y, d, s, c, c2, h, r, k, tt }]
//       x,y Kopf-Feld (Fahrerhaus), d Richtung U/D/L/R, s Größe S/M/L/T,
//       ODER frei gestellt: a Winkel in Grad (0 = nach rechts, 90 = nach unten),
//       x,y Mitte des LKWs in Feld-Einheiten (Kommazahlen), kein d,
//       c Farbe (c2 Farbe des Anhängers bei T), h=1 Plane (Farbe verdeckt),
//       r Eilauftrag: muss spätestens mit Zug r aus dem Hof sein,
//       k Kette: gesperrt, bis LKW Nr. k den Hof verlassen hat,
//       tt=1 steht auf einer Drehscheibe (dreht sich nach jedem Zug um 90°)
//       v Konvoi (ab v0.8.0): Partner-LKW, beide fahren nur gemeinsam los (2 Rampen)
//       f Kühl-LKW (ab v0.8.0): muss spätestens f Züge nach dem Andocken voll sein
//       s X = Sondertransport (schwarzer Tieflader, Farbe 8 = Kunstwerke)
//   gates: [{ x, y, d, q: [{ s, c, c2, h }] }]   Tore mit wartenden LKWs
//   barriers: [{ cells: [[x,y],...], n }]         Schranke öffnet nach n Abfahrten
//   lights: [{ x, y, p }]   Ampel (ab v0.8.0): grün, wenn (Züge + p) gerade ist,
//                          sonst rot (Hindernis). Schaltet mit jedem Zug um.
//   time                   Zeitlimit in Sekunden (ab v0.8.0, nur Darstellung/Spielablauf)
//   supply: "0120ab..."    Paletten-Schlange in fester Reihenfolge:
//                          Ziffer = Palette, Buchstabe = Karton (Farbe verdeckt)
//   sol: [ids]             (optional) eine Lösung, vom Generator mitgeliefert
// }
//
// Die Schlange besteht aus Blöcken zu BLOCK (4) gleichfarbigen Paletten. Sie läuft
// auf zwei Zulieferbändern: Eine Farbgruppe (aufeinanderfolgende gleiche Blöcke)
// bleibt auf einem Band, die nächste Gruppe kommt aufs andere (laneOf).
// Drei Ausgabeplätze (ab v0.6.4): links nur vom linken Band, rechts nur vom rechten,
// die Mitte von beiden (der vorderste wartende Block der beiden Bänder). Blöcke an
// den Ausgabeplätzen können verladen werden, jeweils als ganzer Block in einen
// geparkten LKW gleicher Farbe. Passt keiner davon, wartet die Schlange. Sind dann
// alle Rampen belegt, ist das Level verloren.
//
// Jede Aktion liefert eine Liste von Ereignissen. Die Darstellung spielt diese
// Ereignisse als Animation ab, die Logik ist dann schon fertig gerechnet.

import {
  DIRS, SIZES, LOT, RAMP, GONE, WAIT, EMPTY, OBST, CLOCKWISE, colorOf, parseSupply,
} from './constants.js';
import { makeRng } from './rng.js';
import {
  gridPose, rectPoly, gatePoly, cellPoly, sweepDist, rasterCells, polyOverlap, truckPoly,
  bodyLen, BODY_W, DIR_RAD,
} from './geom.js';

export const BLOCK = 4;   // Paletten pro Block (eine Reihe auf dem Band)
export const WINDOW = 3;  // gleichzeitig verladbare Blöcke (Ausgabeplätze)
export const SLOTS = ['L', 'R', 'C']; // Reihenfolge beim Auffüllen

function makeComps(t) {
  const caps = SIZES[t.s].caps;
  return caps.map((cap, i) => ({ color: i === 0 ? t.c : (t.c2 ?? t.c), cap, loaded: 0 }));
}

export class Game {
  constructor(level, opts = {}) {
    this.level = level;
    this.w = level.w;
    this.h = level.h;
    this.sandbox = !!opts.sandbox;
    this.noEnd = !!opts.noEnd; // Generator: nie gewinnen/verlieren
    this.trucks = level.trucks.map((t, i) => {
      const free = t.a !== undefined;
      const o = {
        id: i, x: t.x, y: t.y, dir: free ? null : t.d, size: t.s, len: SIZES[t.s].len,
        comps: makeComps(t), hidden: !!t.h, state: LOT, ramp: -1,
        rush: t.r || 0, lock: t.k ?? -1, tt: !!t.tt && !free, gate: -1,
        free, fa: free ? (t.a * Math.PI) / 180 : 0,
        pair: t.v ?? -1, cool: t.f || 0, dm: -1,
      };
      if (free) o.rc = rasterCells(truckPoly(t), this.w, this.h);
      return o;
    });
    // Wartende LKWs in Toren bekommen fortlaufende Nummern hinter den Hof-LKWs.
    this.gates = (level.gates || []).map((g, gi) => {
      const queue = g.q.map((q) => {
        const id = this.trucks.length;
        const len = SIZES[q.s].len;
        const [dx, dy] = DIRS[g.d];
        this.trucks.push({
          id, x: g.x + dx * len, y: g.y + dy * len, dir: g.d, size: q.s, len,
          comps: makeComps(q), hidden: !!q.h, state: WAIT, ramp: -1,
          rush: 0, lock: -1, tt: false, gate: gi, pair: -1, cool: 0, dm: -1,
        });
        return id;
      });
      return { x: g.x, y: g.y, d: g.d, queue, next: 0 };
    });
    this.barriers = (level.barriers || []).map((b) => ({ cells: b.cells, n: b.n, open: false }));
    this.lights = (level.lights || []).map((l) => ({ x: l.x, y: l.y, p: l.p || 0 }));
    this.ramps = new Array(level.ramps + (opts.extraRamps || 0)).fill(-1);
    this.supply = parseSupply(level.supply);
    this.si = 0;        // erste Palette des vordersten noch nicht verladenen Blocks
    this.used = [];     // verladene Blöcke (1 = weg)
    this.slot = { L: -1, R: -1, C: -1 }; // Block an jedem Ausgabeplatz (-1 = leer)
    this.moves = 0;
    this.departed = 0;
    this.extraUsed = false;
    this.status = 'playing';
    this.grid = new Int16Array(this.w * this.h).fill(EMPTY);
    for (const t of this.trucks) {
      if (t.state === LOT) for (const [x, y] of this.cells(t)) this.grid[y * this.w + x] = t.id;
    }
    for (const g of this.gates) {
      this.grid[g.y * this.w + g.x] = OBST;
      const [dx, dy] = DIRS[g.d];
      for (let k = 1; k <= 2; k++) {
        const x = g.x - dx * k, y = g.y - dy * k;
        if (this.inBounds(x, y) && this.grid[y * this.w + x] === EMPTY) this.grid[y * this.w + x] = OBST;
      }
    }
    for (const b of this.barriers) for (const [x, y] of b.cells) this.grid[y * this.w + x] = OBST;
    for (const l of this.lights) this.grid[l.y * this.w + l.x] = OBST;
    this.blk = this._blockLists();
    const ev = [];
    this._spawn(ev);
    this._reveal(ev);
    this.startEvents = ev;
  }

  // Mitte und Winkel eines LKWs (Raster-LKWs optional mit anderer Richtung,
  // für Drehscheiben: gedreht wird um das hintere Feld).
  pose(t, dir = t.dir) {
    if (t.free) return { cx: t.x, cy: t.y, a: t.fa };
    if (dir === t.dir) return gridPose(t.x, t.y, dir, t.len);
    const [dx, dy] = DIRS[t.dir];
    const px = t.x - dx * (t.len - 1), py = t.y - dy * (t.len - 1);
    const [ex, ey] = DIRS[dir];
    return gridPose(px + ex * (t.len - 1), py + ey * (t.len - 1), dir, t.len);
  }

  // Für jeden LKW (und jede Drehscheiben-Richtung): alle Dinge, die ihm im Weg
  // stehen können, nach Abstand sortiert. Das Hofbild ist fest, nur wer gerade
  // da steht, ändert sich – blockerOf muss also nur die Liste ablaufen.
  _blockLists() {
    const obs = [];
    for (const t of this.trucks) {
      const dirs = t.tt ? CLOCKWISE : [t.dir];
      for (const d of dirs) {
        const p = this.pose(t, d);
        obs.push({ j: t.id, jd: t.tt ? d : undefined, poly: rectPoly(p.cx, p.cy, p.a, bodyLen(t.len), BODY_W), cx: p.cx, cy: p.cy, r: bodyLen(t.len) / 2 + 0.5 });
      }
    }
    this.gates.forEach((g) => obs.push({ j: -1, b: -1, poly: gatePoly(g), cx: g.x + 0.5, cy: g.y + 0.5, r: 2 }));
    this.barriers.forEach((b, bi) => { for (const [x, y] of b.cells) obs.push({ j: -1, b: bi, poly: cellPoly(x, y), cx: x + 0.5, cy: y + 0.5, r: 1 }); });
    this.lights.forEach((l, li) => obs.push({ j: -1, b: -1, l: li, poly: cellPoly(l.x, l.y), cx: l.x + 0.5, cy: l.y + 0.5, r: 1 }));
    const lists = [];
    for (const t of this.trucks) {
      const dirs = t.tt ? CLOCKWISE : [t.dir];
      const per = {};
      for (const d of dirs) {
        const p = this.pose(t, d);
        const c = Math.cos(p.a), s = Math.sin(p.a);
        const out = [];
        for (const o of obs) {
          if (o.j === t.id) continue;
          const ox = o.cx - p.cx, oy = o.cy - p.cy;
          if (ox * c + oy * s < -o.r || Math.abs(-ox * s + oy * c) > BODY_W / 2 + o.r) continue;
          const dist = sweepDist(p.cx, p.cy, p.a, BODY_W, o.poly);
          if (dist !== null) out.push({ d: dist, j: o.j, jd: o.jd, b: o.b ?? -1, l: o.l ?? -1 });
        }
        out.sort((a, b) => a.d - b.d);
        per[d] = out;
      }
      lists.push(t.tt ? per : per[t.dir]);
    }
    return lists;
  }

  // Schnelle Kopie für den Solver.
  clone() {
    const g = Object.create(Game.prototype);
    g.level = this.level;
    g.w = this.w;
    g.h = this.h;
    g.sandbox = this.sandbox;
    g.noEnd = this.noEnd;
    g.trucks = this.trucks.map((t) => ({ ...t, comps: t.comps.map((c) => ({ ...c })) }));
    g.gates = this.gates.map((x) => ({ ...x }));
    g.barriers = this.barriers.map((b) => ({ ...b }));
    g.lights = this.lights;
    g.ramps = this.ramps.slice();
    g.supply = this.supply; // wird nur von Boni verändert, dann vorher kopiert
    g.si = this.si;
    g.used = this.used.slice();
    g.slot = { ...this.slot };
    g._lane = this._lane; g._laneSup = this._laneSup;
    g.moves = this.moves;
    g.departed = this.departed;
    g.extraUsed = this.extraUsed;
    g.status = this.status;
    g.grid = this.grid.slice();
    g.blk = this.blk;
    return g;
  }

  // Alle Felder, die ein LKW belegt (Kopf zuerst).
  cells(t) {
    if (t.free) return t.rc;
    const [dx, dy] = DIRS[t.dir];
    const out = [];
    for (let i = 0; i < t.len; i++) out.push([t.x - dx * i, t.y - dy * i]);
    return out;
  }

  inBounds(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }

  truckAt(x, y) {
    if (!this.inBounds(x, y)) return EMPTY;
    return this.grid[y * this.w + x];
  }

  // Ampel i grün? Sie schaltet mit jedem Zug um.
  lightGreen(i) {
    return ((this.moves + this.lights[i].p) & 1) === 0;
  }

  // Erstes Hindernis auf dem Weg nach vorne (LKW-Nummer oder OBST), sonst EMPTY.
  // ign: dieser LKW zählt nicht (Konvoi-Partner fährt gleichzeitig los).
  // allGreen: Ampeln als grün ansehen (um „nur die Ampel ist rot“ zu erkennen).
  blockerOf(t, ign = -1, allGreen = false) {
    const list = t.tt ? this.blk[t.id][t.dir] : this.blk[t.id];
    for (const e of list) {
      if (e.l >= 0) {
        if (!allGreen && !this.lightGreen(e.l)) return OBST;
      } else if (e.j >= 0) {
        if (e.j === ign) continue;
        const o = this.trucks[e.j];
        if (o.state === LOT && (e.jd === undefined || o.dir === e.jd)) return e.j;
      } else if (e.b >= 0) {
        if (!this.barriers[e.b].open) return OBST;
      } else return OBST;
    }
    return EMPTY;
  }

  isLocked(t) {
    if (t.lock < 0) return false;
    const k = this.trucks[t.lock].state;
    return k === LOT || k === WAIT;
  }

  // Konvoi-Partner, solange beide noch im Hof stehen (sonst null)
  partner(t) {
    if (t.pair < 0) return null;
    const u = this.trucks[t.pair];
    return u && u.state === LOT ? u : null;
  }

  canExit(t) {
    if (t.state !== LOT || this.isLocked(t)) return false;
    const u = this.partner(t);
    if (!u) return this.blockerOf(t) === EMPTY;
    return !this.isLocked(u) && this.blockerOf(t, u.id) === EMPTY && this.blockerOf(u, t.id) === EMPTY;
  }

  // Wäre der LKW frei, wenn alle Ampeln grün wären? (für die Meldung „Ampel rot“)
  onlyRed(t) {
    if (!this.lights.length) return false;
    const u = this.partner(t);
    const ign = u ? u.id : -1;
    const free = (a, i) => this.blockerOf(a, i, true) === EMPTY;
    return free(t, ign) && (!u || free(u, t.id));
  }

  // Kühl-LKW an der Rampe: in wie vielen Zügen muss er spätestens voll sein? (ab v0.9.7
  // inklusive des letzten erlaubten Zuges – 1 heißt „der nächste Zug muss ihn füllen“;
  // vorher stand dort 0, obwohl noch ein Zug ging). Regel selbst unverändert.
  coolLeft(t) {
    return t.cool && t.state === RAMP ? t.cool - (this.moves - t.dm) + 1 : 0;
  }

  freeRampCount() {
    let n = 0;
    for (const r of this.ramps) if (r < 0) n++;
    return n;
  }

  lotCount() {
    let n = 0;
    for (const t of this.trucks) if (t.state === LOT || t.state === WAIT) n++;
    return n;
  }

  rushLeft(t) {
    return t.rush ? t.rush - this.moves : 0;
  }

  legalMoves() {
    if (this.status !== 'playing') return [];
    if (!this.sandbox && this.ramps.indexOf(-1) < 0) return [];
    const out = [];
    const two = this.sandbox || this.freeRampCount() >= 2;
    for (const t of this.trucks) if (this.canExit(t) && (two || !this.partner(t))) out.push(t.id);
    return out;
  }

  // ---------- Spieler-Aktionen ----------

  // Spieler tippt einen LKW an.
  tap(id) {
    if (this.status !== 'playing') return { ok: false, reason: 'over' };
    const t = this.trucks[id];
    if (!t || t.state !== LOT) return { ok: false, reason: 'invalid' };
    if (this.isLocked(t)) return { ok: false, reason: 'locked', key: t.lock };
    const u = this.partner(t);
    if (u && this.isLocked(u)) return { ok: false, reason: 'locked', key: u.lock, id: u.id };
    const red = this.onlyRed(t);
    const b = this.blockerOf(t, u ? u.id : -1);
    if (b !== EMPTY) return { ok: false, reason: red ? 'red' : 'blocked', blocker: b };
    if (u) {
      const b2 = this.blockerOf(u, t.id);
      if (b2 !== EMPTY) return { ok: false, reason: red ? 'red' : 'blocked', blocker: b2, id: u.id, convoy: true };
    }
    if (this.sandbox) {
      for (const x of u ? [t, u] : [t]) {
        this._removeFromLot(x);
        x.state = GONE;
        this.departed++;
      }
      this.moves++;
      const ev = [];
      this._afterLotChange(ev);
      return { ok: true, events: ev };
    }
    const r = this.ramps.indexOf(-1);
    if (r < 0) return { ok: false, reason: 'noRamp' };
    if (u) {
      const r2 = this.ramps.indexOf(-1, r + 1);
      if (r2 < 0) return { ok: false, reason: 'noRamp2' };
      const ev = [];
      this._sendToRamp(t, r, ev, false, true);
      this._sendToRamp(u, r2, ev, false, true);
      this.moves++;
      t.dm = u.dm = this.moves;
      this._afterLotChange(ev);
      return { ok: true, events: ev };
    }
    const ev = [];
    this._sendToRamp(t, r, ev, false);
    return { ok: true, events: ev };
  }

  // Bonus: Extra-Rampe (1× pro Level).
  useExtraRamp() {
    if (this.status !== 'playing' || this.extraUsed) return null;
    this.extraUsed = true;
    this.ramps.push(-1);
    return [{ type: 'addRamp', ramp: this.ramps.length - 1 }];
  }

  // Bonus: Kran hebt einen beliebigen LKW aus dem Hof an eine freie Rampe.
  useCrane(id, pick = 'front') {
    if (this.status !== 'playing') return null;
    const t = this.trucks[id];
    if (!t || t.state !== LOT) return null;
    const r = this.ramps.indexOf(-1);
    if (r < 0) return null;
    const ev = [];
    // Kran hebt nur diesen LKW: der Konvoi löst sich
    if (t.pair >= 0) { const u = this.trucks[t.pair]; u.pair = -1; t.pair = -1; ev.push({ type: 'unpair', id: t.id, other: u.id }); }
    // Ab v0.8.1: Seine Paletten rücken in der Schlange nach vorne – direkt hinter
    // die der schon geparkten LKWs. Sonst stünde er oft lange nutzlos an der Rampe
    // und der Kran machte das Level unlösbar (vorher ~45 % der Fälle).
    // pick: 'front' nimmt die vordersten passenden Blöcke, 'back' die hintersten
    // (wichtig, wenn ein anderer LKW gleicher Farbe die vorderen braucht).
    // main.js wählt per Solver die Variante, die das Level lösbar hält.
    if (this._pullForward(this.ramps.filter((id) => id >= 0), t.id, pick === 'back')) ev.push({ type: 'shuffle' });
    this._sendToRamp(t, r, ev, true);
    return ev;
  }

  // Ganze Blöcke nach vorne holen: erst für die LKWs in `ids` (in dieser
  // Reihenfolge, jeweils die vordersten), dann für LKW `last` (vorderste oder
  // hinterste passende). Alle übrigen behalten ihre Reihenfolge.
  // Liefert true, wenn sich etwas ändert.
  _pullForward(ids, last, fromBack) {
    const needOf = (id) => {
      const n = {};
      for (const c of this.trucks[id].comps) n[c.color] = (n[c.color] || 0) + c.cap - c.loaded;
      return n;
    };
    const nb = Math.floor(this.supply.length / BLOCK);
    const slots = [];
    for (let b = this.si / BLOCK; b < nb; b++) if (!this.used[b]) slots.push(b);
    const col = (b) => colorOf(this.supply[b * BLOCK]);
    const taken = new Set();
    const front = [];
    const grab = (n, list, out, atStart) => {
      for (const b of list) {
        if (taken.has(b) || !(n[col(b)] >= BLOCK)) continue;
        n[col(b)] -= BLOCK;
        taken.add(b);
        if (atStart) out.unshift(b); else out.push(b);
      }
    };
    for (const id of ids) grab(needOf(id), slots, front, false);
    const mine = [];
    grab(needOf(last), fromBack ? slots.slice().reverse() : slots, mine, fromBack);
    const order = front.concat(mine, slots.filter((b) => !taken.has(b)));
    if (order.every((b, k) => b === slots[k])) return false;
    const blocks = order.map((b) => this.supply.slice(b * BLOCK, b * BLOCK + BLOCK));
    this.supply = this.supply.slice();
    slots.forEach((b, k) => { for (let i = 0; i < BLOCK; i++) this.supply[b * BLOCK + i] = blocks[k][i]; });
    this.slot = { L: -1, R: -1, C: -1 };
    this._fillSlots();
    return true;
  }

  // Bonus: Umsortieren. Paletten für die LKWs an den Rampen kommen aus der
  // ganzen Schlange nach vorne, die nächsten anderen werden gemischt.
  useShuffle(seed = 1) {
    if (this.status !== 'playing') return null;
    const rng = makeRng(seed + this.moves * 7919);
    const need = {};
    for (const id of this.ramps) {
      if (id < 0) continue;
      for (const c of this.trucks[id].comps) need[c.color] = (need[c.color] || 0) + c.cap - c.loaded;
    }
    // Nur ganze Blöcke umsortieren, damit gleiche Farben zusammen bleiben.
    // Blöcke für die geparkten LKWs kommen nach vorne, die nächsten 10 übrigen werden gemischt.
    const slots = [];
    const fb = [];
    const rb = [];
    const nb = Math.floor(this.supply.length / BLOCK);
    for (let b = this.si / BLOCK; b < nb; b++) {
      if (this.used[b]) continue;
      slots.push(b);
      const blk = this.supply.slice(b * BLOCK, b * BLOCK + BLOCK);
      const c = colorOf(blk[0]);
      if (need[c] >= BLOCK) { need[c] -= BLOCK; fb.push(blk); } else rb.push(blk);
    }
    rng.shuffle(fb);
    const mixN = Math.min(10, rb.length);
    const mb = rb.slice(0, mixN);
    rng.shuffle(mb);
    const order = fb.concat(mb, rb.slice(mixN));
    this.supply = this.supply.slice();
    slots.forEach((b, k) => { for (let i = 0; i < BLOCK; i++) this.supply[b * BLOCK + i] = order[k][i]; });
    // Neue Reihenfolge → Bänder und Ausgabeplätze neu belegen
    this.slot = { L: -1, R: -1, C: -1 };
    this._fillSlots();
    const ev = [{ type: 'shuffle' }];
    this._resolve(ev);
    this._afterResolve(ev);
    return ev;
  }

  // Bonus: Gabelstapler belädt einen LKW an Rampe r sofort voll
  // (passende Paletten werden irgendwo aus der Schlange geholt).
  useForklift(r) {
    if (this.status !== 'playing') return null;
    const id = this.ramps[r];
    if (id === undefined || id < 0) return null;
    const t = this.trucks[id];
    const ev = [];
    const nb = Math.floor(this.supply.length / BLOCK);
    t.comps.forEach((comp, ci) => {
      let need = comp.cap - comp.loaded;
      let got = 0;
      const blocks = [];
      for (let b = nb - 1; b >= this.si / BLOCK && need >= BLOCK; b--) {
        if (this.used[b] || colorOf(this.supply[b * BLOCK]) !== comp.color) continue;
        this.used[b] = 1;
        blocks.push(b);
        need -= BLOCK;
        got += BLOCK;
      }
      if (got) {
        comp.loaded += got;
        ev.push({ type: 'forkload', ramp: r, id, comp: ci, color: comp.color, count: got, n: comp.loaded, blocks });
      }
    });
    this._advance();
    const t2 = this.trucks[id];
    if (t2.comps.every((cp) => cp.loaded >= cp.cap)) {
      this.ramps[r] = -1;
      t2.state = GONE;
      t2.ramp = -1;
      this.departed++;
      ev.push({ type: 'depart', ramp: r, id });
    }
    ev.push({ type: 'requeue' });
    this._resolve(ev);
    this._afterResolve(ev);
    return ev;
  }

  // ---------- intern ----------

  _removeFromLot(t) {
    for (const [x, y] of this.cells(t)) this.grid[y * this.w + x] = EMPTY;
    // Frei gestellte LKWs können sich ein Feld mit Nachbarn teilen: wieder eintragen
    for (const o of this.trucks) {
      if (!o.free || o === t || o.state !== LOT) continue;
      for (const [x, y] of o.rc) if (this.grid[y * this.w + x] === EMPTY) this.grid[y * this.w + x] = o.id;
    }
  }

  _sendToRamp(t, r, ev, crane, convoy = false) {
    this._removeFromLot(t);
    t.state = RAMP;
    t.ramp = r;
    t.hidden = false;
    this.ramps[r] = t.id;
    ev.push({ type: 'exit', id: t.id, ramp: r, crane, convoy });
    if (convoy) return; // tap() zählt den Zug einmal für beide
    this.moves++;
    t.dm = this.moves;
    this._afterLotChange(ev);
  }

  // Nach jedem Zug: Drehscheiben, Tore, Beladen, Schranken, Planen, Eilaufträge.
  _afterLotChange(ev) {
    this._rotate(ev);
    this._spawn(ev);
    if (!this.sandbox) this._resolve(ev);
    this._afterResolve(ev);
  }

  _afterResolve(ev) {
    if (this._settle(ev)) return;
    if (this.noEnd) return;
    if (this.sandbox) {
      if (this.trucks.every((t) => t.state === GONE)) this.status = 'won';
      return;
    }
    this._checkEnd(ev);
  }

  // Schranken, Tore, Planen, Eilaufträge. Liefert true, wenn ein Eilauftrag verpasst wurde.
  _settle(ev) {
    this._openBarriers(ev);
    this._spawn(ev);
    this._reveal(ev);
    if (this.sandbox) return false;
    for (const t of this.trucks) {
      if (t.rush && (t.state === LOT || t.state === WAIT) && this.moves >= t.rush) {
        this.status = 'lost';
        ev.push({ type: 'lost', reason: 'rush', id: t.id });
        return true;
      }
      if (t.cool && t.state === RAMP && this.moves - t.dm > t.cool) {
        this.status = 'lost';
        ev.push({ type: 'lost', reason: 'cool', id: t.id });
        return true;
      }
    }
    return false;
  }

  // Band eines Blocks (0 = links, 1 = rechts): Farbgruppen wechseln das Band.
  // Hängt nur von den Blöcken davor ab, darf also beim Erzeugen mitwachsen.
  laneOf(b) {
    if (this._laneSup !== this.supply) { this._laneSup = this.supply; this._lane = []; }
    const ln = this._lane;
    for (let i = ln.length; i <= b; i++) {
      ln.push(i === 0 ? 0 : colorOf(this.supply[i * BLOCK]) === colorOf(this.supply[(i - 1) * BLOCK]) ? ln[i - 1] : 1 - ln[i - 1]);
    }
    return ln[b];
  }

  // Ausgabeplätze auffüllen: links/rechts mit dem nächsten Block ihres Bands,
  // die Mitte mit dem vordersten wartenden Block beider Bänder.
  _fillSlots() {
    const sl = this.slot;
    for (const k of SLOTS) if (sl[k] >= 0 && this.used[sl[k]]) sl[k] = -1;
    if (sl.L >= 0 && sl.R >= 0 && sl.C >= 0) return;
    const nb = Math.floor(this.supply.length / BLOCK);
    const head = [-1, -1];
    const taken = (b) => b === sl.L || b === sl.R || b === sl.C;
    const next = (lane, from) => {
      for (let b = from; b < nb; b++) if (!this.used[b] && !taken(b) && this.laneOf(b) === lane) return b;
      return -1;
    };
    const s0 = this.si / BLOCK;
    if (sl.L < 0) sl.L = next(0, s0);
    if (sl.R < 0) sl.R = next(1, s0);
    if (sl.C < 0) {
      head[0] = next(0, s0); head[1] = next(1, s0);
      sl.C = head[0] < 0 ? head[1] : head[1] < 0 ? head[0] : Math.min(head[0], head[1]);
    }
  }

  // Die verladbaren Blöcke (Nummern) an den Ausgabeplätzen, vorderster zuerst.
  openBlocks() {
    this._fillSlots();
    const out = [];
    for (const k of SLOTS) if (this.slot[k] >= 0) out.push(this.slot[k]);
    return out.sort((a, b) => a - b);
  }

  // Vorderste Palette der Schlange (oder -1, wenn leer).
  front() {
    const o = this.openBlocks();
    return o.length ? this.supply[o[0] * BLOCK] : -1;
  }

  // Passt irgendein Block an den Ausgabeplätzen zu einem geparkten LKW?
  canLoadNow() {
    for (const b of this.openBlocks()) if (this._findTarget(colorOf(this.supply[b * BLOCK]))) return true;
    return false;
  }

  _advance() {
    while (this.si < this.supply.length && this.used[this.si / BLOCK]) this.si += BLOCK;
  }

  // Drehscheiben drehen sich nach jedem Zug um 90° im Uhrzeigersinn (falls Platz).
  _rotate(ev) {
    for (const t of this.trucks) {
      if (!t.tt || t.state !== LOT) continue;
      const [dx, dy] = DIRS[t.dir];
      const px = t.x - dx * (t.len - 1);
      const py = t.y - dy * (t.len - 1);
      let k = CLOCKWISE.indexOf(t.dir);
      for (let step = 1; step <= 3; step++) {
        const nd = CLOCKWISE[(k + step) % 4];
        const [ex, ey] = DIRS[nd];
        let ok = true;
        for (let i = 1; i < t.len; i++) {
          const x = px + ex * i;
          const y = py + ey * i;
          if (!this.inBounds(x, y) || this.grid[y * this.w + x] !== EMPTY) { ok = false; break; }
        }
        if (!ok) continue;
        this._removeFromLot(t);
        const from = t.dir;
        t.dir = nd;
        t.x = px + ex * (t.len - 1);
        t.y = py + ey * (t.len - 1);
        for (const [x, y] of this.cells(t)) this.grid[y * this.w + x] = t.id;
        ev.push({ type: 'rotate', id: t.id, from, to: nd, steps: step });
        break;
      }
    }
  }

  // Tore schicken den nächsten LKW, sobald der Platz davor frei ist.
  _spawn(ev) {
    for (let gi = 0; gi < this.gates.length; gi++) {
      const g = this.gates[gi];
      if (g.next >= g.queue.length) continue;
      const t = this.trucks[g.queue[g.next]];
      const [dx, dy] = DIRS[g.d];
      let ok = true;
      for (let i = 1; i <= t.len; i++) {
        const x = g.x + dx * i;
        const y = g.y + dy * i;
        if (!this.inBounds(x, y) || this.grid[y * this.w + x] !== EMPTY) { ok = false; break; }
      }
      if (!ok) continue;
      t.state = LOT;
      for (const [x, y] of this.cells(t)) this.grid[y * this.w + x] = t.id;
      g.next++;
      ev.push({ type: 'spawn', id: t.id, gate: gi, left: g.queue.length - g.next });
    }
  }

  _openBarriers(ev) {
    for (let bi = 0; bi < this.barriers.length; bi++) {
      const b = this.barriers[bi];
      if (b.open || this.departed < b.n) continue;
      b.open = true;
      for (const [x, y] of b.cells) this.grid[y * this.w + x] = EMPTY;
      ev.push({ type: 'barrier', index: bi });
    }
  }

  // Planen werden aufgedeckt, sobald der Weg des LKWs frei ist.
  _reveal(ev) {
    for (const t of this.trucks) {
      if (t.state === LOT && t.hidden && this.blockerOf(t) === EMPTY) {
        t.hidden = false;
        ev.push({ type: 'reveal', id: t.id });
      }
    }
  }

  // Beladen und Abfahren: Die vorderste Palette geht in einen passenden LKW,
  // so lange das klappt. Ein voller LKW fährt sofort ab.
  _resolve(ev) {
    for (let guard = 0; guard < 10000; guard++) {
      let done = false;
      for (const b of this.openBlocks()) {
        const c = colorOf(this.supply[b * BLOCK]);
        const tg = this._findTarget(c);
        if (!tg) continue;
        const id = this.ramps[tg.r];
        const slot = SLOTS.find((k) => this.slot[k] === b); // Auslauf, über den der Block läuft
        for (let k = 0; k < BLOCK; k++) {
          const q = b * BLOCK + k;
          tg.comp.loaded++;
          ev.push({ type: 'load', q, code: this.supply[q], ramp: tg.r, id, comp: tg.ci, color: c, n: tg.comp.loaded, slot });
        }
        this.used[b] = 1;
        this._advance();
        const t = this.trucks[id];
        if (t.comps.every((cp) => cp.loaded >= cp.cap)) {
          this.ramps[tg.r] = -1;
          t.state = GONE;
          t.ramp = -1;
          this.departed++;
          ev.push({ type: 'depart', ramp: tg.r, id });
        }
        done = true;
        break;
      }
      if (!done) return;
    }
  }

  // Passender geparkter LKW für eine Palette: der, dem am wenigsten fehlt.
  _findTarget(color) {
    let best = null;
    let bestRemain = Infinity;
    for (let r = 0; r < this.ramps.length; r++) {
      const id = this.ramps[r];
      if (id < 0) continue;
      const t = this.trucks[id];
      for (let ci = 0; ci < t.comps.length; ci++) {
        const comp = t.comps[ci];
        if (comp.color !== color || comp.cap - comp.loaded < BLOCK) continue;
        const remain = comp.cap - comp.loaded;
        if (remain < bestRemain) {
          bestRemain = remain;
          best = { r, ci, comp };
        }
      }
    }
    return best;
  }

  _checkEnd(ev) {
    if (this.trucks.every((t) => t.state === GONE)) {
      this.status = 'won';
      ev.push({ type: 'won' });
      return;
    }
    // Nichts geht mehr: kein LKW kann losfahren (Rampen voll oder alle blockiert),
    // und die vorderste Palette passt zu keinem geparkten LKW.
    if (this.legalMoves().length === 0) {
      this.status = 'lost';
      ev.push({ type: 'lost', reason: this.freeRampCount() === 0 ? 'ramps' : 'stuck' });
    }
  }

  // Eindeutiger Schlüssel des Spielzustands für den Solver-Cache.
  key() {
    this._fillSlots();
    let s = '';
    for (const t of this.trucks) s += t.state;
    for (const t of this.trucks) if (t.tt && t.state === LOT) s += t.dir;
    const rs = [];
    for (const id of this.ramps) {
      if (id >= 0) rs.push(id + ':' + this.trucks[id].comps.map((c) => c.loaded).join(','));
    }
    rs.sort();
    let u = '';
    for (let b = this.si / BLOCK, n = b + 12; b < n; b++) u += this.used[b] ? 1 : 0;
    let x = '';
    if (this.lights.length) x += '|' + (this.moves & 1);
    for (const t of this.trucks) if (t.cool && t.state === RAMP) x += '|' + t.id + 'c' + (this.moves - t.dm);
    return s + '|' + rs.join(';') + '|' + this.si + u + '|' + this.ramps.length + '|' + this.slot.L + ',' + this.slot.R + ',' + this.slot.C + x;
  }
}

// Prüft, ob ein Level formal stimmig ist (Palettenzahl = Kapazität je Farbe usw.).
export function validateLevel(level) {
  const errors = [];
  const need = {};
  const addNeed = (t) => {
    const sz = SIZES[t.s];
    if (!sz) { errors.push(`unbekannte Größe ${t.s}`); return; }
    sz.caps.forEach((cap, i) => {
      const c = i === 0 ? t.c : (t.c2 ?? t.c);
      need[c] = (need[c] || 0) + cap;
    });
  };
  const grid = new Int16Array(level.w * level.h).fill(-1);
  const occupy = (x, y, what) => {
    if (x < 0 || y < 0 || x >= level.w || y >= level.h) { errors.push(`${what} ragt aus dem Hof`); return; }
    if (grid[y * level.w + x] >= 0) errors.push(`${what} überlappt etwas`);
    grid[y * level.w + x] = 1;
  };
  const polys = [];
  level.trucks.forEach((t, i) => {
    addNeed(t);
    const sz = SIZES[t.s];
    if (!sz) return;
    if (t.a !== undefined) {
      const P = truckPoly(t);
      if (P.some(([x, y]) => x < 0 || y < 0 || x > level.w || y > level.h)) errors.push(`LKW ${i} ragt aus dem Hof`);
      polys.push({ P, free: true, what: `LKW ${i}` });
      if (t.tt) errors.push(`LKW ${i}: frei gestellt auf Drehscheibe`);
      return;
    }
    polys.push({ P: truckPoly(t), what: `LKW ${i}` });
    const [dx, dy] = DIRS[t.d];
    for (let k = 0; k < sz.len; k++) occupy(t.x - dx * k, t.y - dy * k, `LKW ${i}`);
    if (t.k !== undefined && (t.k < 0 || t.k >= level.trucks.length || t.k === i)) errors.push(`LKW ${i}: ungültige Kette`);
  });
  level.trucks.forEach((t, i) => {
    if (t.v !== undefined && (level.trucks[t.v]?.v !== i || t.v === i)) errors.push(`LKW ${i}: ungültiger Konvoi`);
    if ((t.s === 'X') !== (t.c === 8) && !(t.s === 'T')) errors.push(`LKW ${i}: Sondertransport/Kunstwerk passt nicht`);
  });
  (level.lights || []).forEach((l, li) => occupy(l.x, l.y, `Ampel ${li}`));
  (level.gates || []).forEach((g, gi) => {
    occupy(g.x, g.y, `Tor ${gi}`);
    g.q.forEach(addNeed);
  });
  (level.barriers || []).forEach((b, bi) => b.cells.forEach(([x, y]) => occupy(x, y, `Schranke ${bi}`)));
  (level.gates || []).forEach((g, gi) => polys.push({ P: gatePoly(g), what: `Tor ${gi}` }));
  (level.barriers || []).forEach((b, bi) => b.cells.forEach(([x, y]) => polys.push({ P: cellPoly(x, y), what: `Schranke ${bi}` })));
  (level.lights || []).forEach((l, li) => polys.push({ P: cellPoly(l.x, l.y), what: `Ampel ${li}` }));
  for (let i = 0; i < polys.length; i++) {
    for (let k = i + 1; k < polys.length; k++) {
      const A = polys[i], B = polys[k];
      if (!A.free && !B.free && !A.what.startsWith('Tor') && !B.what.startsWith('Tor')) continue;
      if (polyOverlap(A.P, B.P)) errors.push(`${A.what} überlappt ${B.what}`);
    }
  }
  const have = {};
  for (const code of parseSupply(level.supply)) {
    const c = colorOf(code);
    have[c] = (have[c] || 0) + 1;
  }
  const colors = new Set([...Object.keys(need), ...Object.keys(have)]);
  for (const c of colors) {
    if ((need[c] || 0) !== (have[c] || 0)) {
      errors.push(`Farbe ${c}: ${have[c] || 0} Paletten, aber ${need[c] || 0} Ladeplätze`);
    }
  }
  return errors;
}
