// Menü-Leben (ab v0.9.2): ein LKW fährt die Straße im Hintergrundbild hinunter in die Ferne,
// ein Stapler kreuzt die Straße (hin mit Ladung, zurück leer).
// Alle Positionen in Pixeln des Bilds menu-bg3.jpg (1024×2220); .ml-scene deckt das Bild exakt ab.
const IW = 1024, IH = 2220;
const HORIZON = 1069;          // Fluchtpunkt-Höhe der Straße
const MID = 512;               // Mittellinie
const halfRoad = (y) => 1.35 * (y - HORIZON); // halbe Straßenbreite bei Bildhöhe y

let started = false;
let step = 0;

const pct = (v, total) => `${(v / total) * 100}%`;

// Bildhöhe (in Bildpixeln) an einer Bildschirm-Höhe
function imageYAt(scene, screenY) {
  const r = scene.getBoundingClientRect();
  if (!r.height) return IH;
  return ((screenY - r.top) / r.height) * IH;
}
const visibleBottomY = (scene) => imageYAt(scene, window.innerHeight);

function driveTruck(scene, el) {
  // Start unten (am Bildschirmrand oder spätestens bei y=1440), Ziel kurz vor dem Horizont
  const y0 = Math.min(Math.max(visibleBottomY(scene) + 30, 1200), 1440);
  const y1 = HORIZON + 22;
  const d0 = y0 - HORIZON, d1 = y1 - HORIZON;
  const frames = [];
  const N = 24;
  for (let i = 0; i <= N; i++) {
    const k = i / N;
    const d = d0 * Math.pow(d1 / d0, k); // gleichmäßiges Kleinerwerden statt „wegschießen“
    const y = HORIZON + d;
    const w = 0.95 * d;                  // LKW-Breite ≈ 70 % der Fahrspur
    const x = MID + 0.5 * halfRoad(y) + 0.02 * d;
    frames.push({
      offset: k, left: pct(x, IW), top: pct(y, IH), width: pct(w, IW),
      opacity: k < 0.07 ? k / 0.07 : k > 0.9 ? Math.max(0, (1 - k) / 0.1) : 1,
    });
  }
  return el.animate(frames, { duration: 12000, easing: 'linear', fill: 'both' });
}

function driveFork(scene, el, back) {
  // Querformat: kleiner und knapp über der unteren Knopfleiste, damit er sichtbar bleibt
  const land = document.body.classList.contains('land');
  const bar = document.getElementById('btn-play')?.getBoundingClientRect();
  const y = land && bar?.height ? Math.min(1440, Math.max(1180, imageYAt(scene, bar.top - 6))) : 1405;
  const w = (land ? 0.42 : 0.68) * halfRoad(y);
  const xs = [IW + w * 0.6, -w * 0.6];
  if (back) xs.reverse();
  el.classList.toggle('back', back);
  el.classList.toggle('empty', back);
  const base = { top: pct(y, IH), width: pct(w, IW) };
  return el.animate([
    { ...base, left: pct(xs[0], IW), opacity: 1 },
    { ...base, left: pct(xs[1], IW), opacity: 1 },
  ], { duration: 10500, easing: 'linear', fill: 'both' });
}

function menuVisible(menu) {
  return menu && !menu.classList.contains('hidden') && !document.hidden && menu.getClientRects().length > 0;
}

function loop() {
  const menu = document.getElementById('menu');
  const scene = menu?.querySelector('.ml-scene');
  if (!scene) return;
  if (!menuVisible(menu)) { setTimeout(loop, 2000); return; }
  const truck = scene.querySelector('.ml-truck');
  const fork = scene.querySelector('.ml-fork');
  const which = step++ % 2;
  const anim = which === 0 ? driveTruck(scene, truck) : driveFork(scene, fork, Math.floor(step / 2) % 2 === 0);
  anim.onfinish = () => { anim.cancel(); setTimeout(loop, 3500); };
}

export function startMenuLife() {
  if (started) return;
  started = true;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  setTimeout(loop, 2500);
}
