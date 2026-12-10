// Gemeinsame Konstanten für Spiellogik, Solver, Generator und Darstellung.

// Richtungen: Kopf des LKWs zeigt in diese Richtung, er fährt dorthin raus.
export const DIRS = {
  U: [0, -1],
  D: [0, 1],
  L: [-1, 0],
  R: [1, 0],
};

// Fahrzeuggrößen: Länge in Feldern und Ladekapazität in Paletten.
// T = Anhängerzug mit zwei Abteilen (caps), jedes Abteil hat eine eigene Farbe.
export const SIZES = {
  S: { len: 2, cap: 8, caps: [8], name: 'van' },
  M: { len: 3, cap: 24, caps: [24], name: 'truck' },
  L: { len: 4, cap: 40, caps: [40], name: 'semi' },
  T: { len: 5, cap: 16, caps: [8, 8], name: 'trailer' },
  // Sondertransport (ab v0.8.0): schwarzer Tieflader, holt nur Kunstwerke (Farbe 8)
  X: { len: 4, cap: 8, caps: [8], name: 'lowboy' },
};

// Drehscheibe: Reihenfolge im Uhrzeigersinn.
export const CLOCKWISE = ['U', 'R', 'D', 'L'];

// Farbcode einer Palette: 0–7 Farbe, +16 = Karton (Farbe verdeckt).
export const COVER = 16;
export const colorOf = (code) => code & 15;

// Nachschub-String: '0'–'8' normale Palette, 'a'–'i' Kartonpalette (8/i = Kunstwerk).
export function parseSupply(str) {
  const out = new Array(str.length);
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    out[i] = ch >= 97 ? ch - 97 + COVER : ch - 48;
  }
  return out;
}

// Palettenfarben. Index = Farbcode in den Leveldaten.
export const COLORS = [
  { key: 'red',    hex: '#ff0a1e', light: '#ff5560', dark: '#c00010', symbol: '●' },
  { key: 'blue',   hex: '#0a5cff', light: '#4d8cff', dark: '#0036c9', symbol: '▲' },
  { key: 'yellow', hex: '#ffe000', light: '#fff04d', dark: '#e0a800', symbol: '■' },
  { key: 'green',  hex: '#14d200', light: '#5cf03c', dark: '#0a9000', symbol: '★' },
  { key: 'purple', hex: '#9410ff', light: '#b85cff', dark: '#6000cc', symbol: '◆' },
  { key: 'orange', hex: '#ff6a00', light: '#ff9a40', dark: '#d04800', symbol: '✚' },
  { key: 'cyan',   hex: '#00c8ff', light: '#55dcff', dark: '#008cc8', symbol: '♥' },
  { key: 'pink',   hex: '#ff6ad6', light: '#ffaeee', dark: '#d42aa6', symbol: '✿' },
  // Sonderfarbe (ab v0.8.0): Kunstwerke/Statuen für den schwarzen Sondertransport
  { key: 'black',  hex: '#23252e', light: '#4a4d5c', dark: '#0d0e13', symbol: '♛', special: true },
  // Tankwagen (ab v1.0.0): silbern, holt keine Paletten
  { key: 'silver', hex: '#b8c2ce', light: '#e2e7ee', dark: '#7b8795', symbol: '⛽', special: true },
  // Pannen-LKW (ab v1.1.0): rostig-grau, holt keine Paletten
  { key: 'wreck',  hex: '#8b7d70', light: '#b3a698', dark: '#5c5148', symbol: '⚠', special: true },
];
export const SPECIAL = 8;

// Zustände eines LKWs.
export const LOT = 0;   // steht im Hof
export const RAMP = 1;  // steht an einer Rampe
export const GONE = 2;  // voll beladen abgefahren
export const WAIT = 3;  // wartet noch im Tor

// Inhalt eines Hof-Feldes.
export const EMPTY = -1;
export const OBST = -2; // Tor oder Schranke
