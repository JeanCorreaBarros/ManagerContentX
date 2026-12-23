// La oficina isometrica: suelo, muebles, caminos y personajes.
import { figura, ANCHO, PIE } from './avatar.js';
export const W = 840, H = 580;
const COL = 13, FIL = 11, OX = 372, OY = 158, MURO = 118;
const iso = (x, y, z = 0) => [Math.round(OX + (x - y) * 32), Math.round(OY + (x + y) * 16 - z)];
const lienzo = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };

function poli(g, pts, color, borde) {
  const ys = pts.map((p) => p[1]), y0 = Math.floor(Math.min(...ys)), y1 = Math.ceil(Math.max(...ys));
  g.fillStyle = color;
  for (let y = y0; y < y1; y++) {
    const xs = [];
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length], c = y + 0.5;
      if ((ay <= c && by > c) || (by <= c && ay > c)) xs.push(ax + ((c - ay) / (by - ay)) * (bx - ax));
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) { const a = Math.round(xs[i]); g.fillRect(a, y, Math.max(1, Math.round(xs[i + 1]) - a), 1); }
  }
  if (borde) for (let i = 0; i < pts.length; i++) linea(g, pts[i], pts[(i + 1) % pts.length], borde);
}
function linea(g, [x0, y0], [x1, y1], color) {
  g.fillStyle = color;
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1;
  for (let i = 0; i <= n; i++) g.fillRect(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n) - 1, 1, 1);
}
const tono = (hex, k) => '#' + [1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))).toString(16).padStart(2, '0')).join('');
function caja(g, x, y, z, w, d, h, color, borde = tono(color, 0.42)) {
  const A = iso(x, y, z + h), B = iso(x + w, y, z + h), C = iso(x + w, y + d, z + h), D = iso(x, y + d, z + h);
  const c = iso(x + w, y + d, z), b = iso(x + w, y, z), e = iso(x, y + d, z);
  poli(g, [D, C, c, e], tono(color, 0.8), borde); poli(g, [C, B, b, c], tono(color, 0.62), borde); poli(g, [A, B, C, D], color, borde);
  linea(g, [D[0] + 1, D[1] + 1], [C[0], C[1] + 1], tono(color, 1.22)); 
}
// Rectangulos sobre los muros. Muro derecho: y=0, a lo largo de x. Muro izquierdo: x=0, a lo largo de y.
const enDer = (x, z, w, h) => [iso(x, 0, z + h), iso(x + w, 0, z + h), iso(x + w, 0, z), iso(x, 0, z)];
const enIzq = (y, z, w, h) => [iso(0, y, z + h), iso(0, y + w, z + h), iso(0, y + w, z), iso(0, y, z)];
// Rectangulo en la cara delantera de un objeto: 'x' mira a SE, 'y' mira a SW
const cara = (eje, x, y, z, w, h) => eje === 'y' ? [iso(x, y, z + h), iso(x + w, y, z + h), iso(x + w, y, z), iso(x, y, z)] : [iso(x, y, z + h), iso(x, y + w, z + h), iso(x, y + w, z), iso(x, y, z)];

export const PUESTOS = {
  analista:   { silla: [3, 1], mira: 'SW', visita: [3, 3] },
  guionista:  { silla: [6, 1], mira: 'SW', visita: [6, 3] },
  publicador: { silla: [10, 1], mira: 'SW', visita: [10, 3] },
  voz:        { silla: [1, 3], mira: 'SE', visita: [3, 4] },
  disenador:  { silla: [1, 6], mira: 'SE', visita: [3, 6] },
  miniaturas: { silla: [1, 9], mira: 'SE', visita: [3, 9] },
  lider:      { silla: [6, 5], mira: 'SW', visita: [6, 7] },
  comunidad:  { silla: [4, 8], mira: 'SW', visita: [4, 10] },
  animador:   { silla: [10, 5], mira: 'SW', visita: [10, 7] },
};
const MESAS = [];
const bloqueadas = new Set();
const ocupa = (...l) => l.forEach(([x, y]) => bloqueadas.add(`${x},${y}`));

function mueble(x, y, dibuja) {
  const c = lienzo(), g = c.getContext('2d', { willReadFrequently: true }); dibuja(g);
  const d = g.getImageData(0, 0, W, H).data; let a = W, b = H, e = 0, f = 0;
  for (let v = 0; v < H; v++) for (let u = 0; u < W; u++) if (d[(v * W + u) * 4 + 3]) { if (u < a) a = u; if (u > e) e = u; if (v < b) b = v; if (v > f) f = v; }
  const r = document.createElement('canvas'); r.width = e - a + 1; r.height = f - b + 1; r.getContext('2d').drawImage(c, -a, -b);
  MESAS.push({ orden: x + y, img: r, x: a, y: b });
}
function silla(x, y, mira, color) {
  mueble(x + 0.1, y + 0.1, (g) => {
    caja(g, x + 0.42, y + 0.42, 0, 0.16, 0.16, 10, '#565d70'); caja(g, x + 0.2, y + 0.2, 10, 0.6, 0.6, 5, color);
    if (mira === 'SW') caja(g, x + 0.2, y + 0.12, 14, 0.6, 0.12, 22, color); else caja(g, x + 0.12, y + 0.2, 14, 0.12, 0.6, 22, color);
  });
}
function pantalla(g, eje, x, y, z, w, h, color) { // vista por detras, con brillo
  if (eje === 'y') { caja(g, x + w / 2 - 0.08, y, z, 0.16, 0.12, 5, '#3a4052'); caja(g, x, y, z + 5, w, 0.1, h, color); }
  else { caja(g, x, y + w / 2 - 0.08, z, 0.12, 0.16, 5, '#3a4052'); caja(g, x, y, z + 5, 0.1, w, h, color); }
}
function mesaSW(x, y, w, color, cosas) { // mesa delante de alguien que mira a SW
  for (let i = 0; i < w; i++) ocupa([x + i, y]);
  mueble(x + w / 2, y + 0.4, (g) => {
    caja(g, x + 0.06, y + 0.15, 0, 0.12, 0.6, 24, tono(color, 0.8)); caja(g, x + w - 0.18, y + 0.15, 0, 0.12, 0.6, 24, tono(color, 0.8));
    caja(g, x + 0.02, y + 0.08, 24, w - 0.04, 0.78, 4, color); cosas?.(g);
  });
}
function mesaSE(x, y, w, color, cosas) {
  for (let i = 0; i < w; i++) ocupa([x, y + i]);
  mueble(x + 0.4, y + w / 2, (g) => {
    caja(g, x + 0.15, y + 0.06, 0, 0.6, 0.12, 24, tono(color, 0.8)); caja(g, x + 0.15, y + w - 0.18, 0, 0.6, 0.12, 24, tono(color, 0.8));
    caja(g, x + 0.08, y + 0.02, 24, 0.78, w - 0.04, 4, color); cosas?.(g);
  });
}
function planta(x, y, k = 1) {
  ocupa([x, y]);
  mueble(x + 0.5, y + 0.5, (g) => {
    caja(g, x + 0.3, y + 0.3, 0, 0.4, 0.4, 13, '#e9e4d8');
    const [cx, cy] = iso(x + 0.5, y + 0.5, 13);
    for (const [dx, dy, s, c] of [[0, -30, 8, '#2f9e63'], [-11, -22, 7, '#237a4c'], [11, -21, 7, '#2a8c57'], [-7, -11, 7, '#2f9e63'], [8, -10, 7, '#237a4c'], [1, -18, 8, '#43bd7b']])
      poli(g, [[cx + dx * k, cy + (dy - s) * k], [cx + (dx + s) * k, cy + dy * k], [cx + dx * k, cy + (dy + s) * k], [cx + (dx - s) * k, cy + dy * k]], c, '#123c28');
  });
}

function construir() {
  // Analista: tres pantallas
  silla(3, 1, 'SW', '#2f8f6b'); mesaSW(2, 2, 3, '#b9784a', (g) => { pantalla(g, 'y', 2.15, 2.4, 28, 0.75, 17, '#4a5268'); pantalla(g, 'y', 4.1, 2.4, 28, 0.75, 17, '#4a5268'); caja(g, 3.3, 2.55, 28, 0.4, 0.25, 2, '#f4f1ea'); });
  // Guionista: maquina de escribir, papeles, libros
  silla(6, 1, 'SW', '#6a55c2'); mesaSW(6, 2, 2, '#8d5a3c', (g) => { caja(g, 6.25, 2.3, 28, 0.5, 0.35, 6, '#e8604c'); caja(g, 6.32, 2.3, 34, 0.36, 0.05, 9, '#ffffff'); caja(g, 7.2, 2.2, 28, 0.42, 0.5, 5, '#ffffff'); caja(g, 7.25, 2.25, 33, 0.38, 0.44, 4, '#ffd84a'); });
  ocupa([8, 0], [7, 0]);
  mueble(7.6, 0.4, (g) => { caja(g, 7.05, 0.04, 0, 1.5, 0.5, 78, '#7a4a30');
    for (let e = 0; e < 3; e++) { poli(g, cara('y', 7.14, 0.55, 5 + e * 24, 1.32, 19), '#3b2118'); let x = 7.17, i = e; while (x < 8.36) { const w = 0.1 + ((i * 7) % 3) * 0.025; poli(g, cara('y', x, 0.55, 5 + e * 24, w, 12 + ((i * 5) % 6)), ['#d9344f', '#ffd84a', '#3b7dd8', '#2f9e63', '#f4f1ea', '#ec7a34'][i++ % 6]); x += w + 0.015; } } });
  // Publicador
  silla(10, 1, 'SW', '#ec7a34'); mesaSW(9, 2, 3, '#b9784a', (g) => { pantalla(g, 'y', 9.2, 2.4, 28, 0.75, 17, '#4a5268'); for (let i = 0; i < 4; i++) caja(g, 11.1 + (i % 2) * 0.32, 2.25 + (i >> 1) * 0.3, 28, 0.24, 0.12, 12, ['#e33b2e', '#d6479b', '#23c4c0', '#3b6fd8'][i]); });
  // Voz: cabina con microfono
  mueble(0.3, 2.2, (g) => { caja(g, 0.02, 2.05, 0, 1.6, 0.14, 84, '#5b4a9c'); for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) poli(g, cara('y', 0.14 + i * 0.5, 2.2, 6 + j * 19, 0.4, 15), (i + j) % 2 ? '#3d3170' : '#4a3c86', '#2a2152'); }); ocupa([0, 2], [1, 2]);
  silla(1, 3, 'SE', '#f2b632'); mesaSE(2, 3, 2, '#d8dbe2', (g) => { caja(g, 2.3, 4.1, 28, 0.42, 0.7, 4, '#2b2f3d'); for (let i = 0; i < 4; i++) caja(g, 2.36, 4.16 + i * 0.16, 32, 0.2, 0.06, 2, ['#e33b2e', '#ffd84a', '#43bd7b', '#4bb4e6'][i]);
    caja(g, 2.4, 3.45, 28, 0.2, 0.2, 3, '#2b2f3d'); caja(g, 2.47, 3.52, 31, 0.06, 0.06, 16, '#8b93a6'); caja(g, 2.36, 3.42, 46, 0.26, 0.26, 13, '#d9344f'); });
  // Diseño: mesa de luz y caballete
  silla(1, 6, 'SE', '#7a4a86'); mesaSE(2, 6, 2, '#f4f1ea', (g) => { caja(g, 2.2, 6.15, 28, 0.55, 0.75, 2, '#8fe0f0'); caja(g, 2.3, 7.2, 28, 0.2, 0.2, 9, '#ec7a34'); for (const [a, c] of [[0, '#d9344f'], [0.07, '#ffd84a'], [0.14, '#3b7dd8']]) caja(g, 2.33 + a, 7.27, 37, 0.04, 0.04, 9, c); });
  // Miniaturas: camara y focos
  silla(1, 9, 'SE', '#c2453b'); mesaSE(2, 8, 2, '#3a3f52', (g) => { pantalla(g, 'x', 2.4, 8.15, 28, 0.8, 18, '#5a6480'); caja(g, 2.3, 9.35, 28, 0.35, 0.45, 9, '#23242e'); caja(g, 2.62, 9.47, 30, 0.14, 0.2, 5, '#4bb4e6'); });
  ocupa([0, 10]); mueble(0.5, 10.4, (g) => { caja(g, 0.42, 10.42, 0, 0.1, 0.1, 62, '#8b93a6'); caja(g, 0.2, 10.2, 62, 0.55, 0.55, 20, '#fff6cf'); });
  // Lider: mesa grande con placa y telefono
  silla(6, 5, 'SW', '#d9344f'); mesaSW(5, 6, 3, '#6d3b2a', (g) => { poli(g, cara('y', 5.95, 6.87, 6, 1.1, 14), '#ffd84a', '#7a5410'); caja(g, 5.2, 6.35, 28, 0.4, 0.35, 5, '#d9344f'); caja(g, 7.2, 6.3, 28, 0.5, 0.4, 3, '#f4f1ea'); caja(g, 7.28, 6.36, 31, 0.34, 0.28, 2, '#4bb4e6'); });
  // Animacion: puesto doble
  silla(10, 5, 'SW', '#3b7dd8'); mesaSW(9, 6, 3, '#3a3f52', (g) => { pantalla(g, 'y', 9.15, 6.35, 28, 0.85, 19, '#5a6480'); pantalla(g, 'y', 10.95, 6.35, 28, 0.85, 19, '#5a6480'); caja(g, 10.2, 6.5, 28, 0.5, 0.25, 2, '#d8dbe2'); });
  // Comunidad: movil gigante y burbujas de comentarios
  silla(4, 8, 'SW', '#23a7a0'); mesaSW(4, 9, 2, '#d8dbe2', (g) => { caja(g, 5.35, 9.35, 28, 0.42, 0.12, 24, '#23242e'); poli(g, cara('y', 5.39, 9.47, 31, 0.34, 18), '#ff7f97'); caja(g, 4.2, 9.35, 28, 0.45, 0.35, 3, '#23a7a0'); });
  // Zona de descanso
  ocupa([7, 9], [8, 9]);
  mueble(8, 9.4, (g) => { caja(g, 7, 9.1, 0, 2, 0.8, 12, '#1f8f9a'); caja(g, 7, 9.72, 12, 2, 0.2, 14, '#1f8f9a'); caja(g, 7, 9.1, 12, 0.2, 0.7, 9, '#1f8f9a'); caja(g, 8.8, 9.1, 12, 0.2, 0.7, 9, '#1f8f9a'); });
  planta(12, 0); planta(0, 0); planta(2, 10, 0.9); planta(12, 4);
}

function fondo() {
  const c = lienzo(), g = c.getContext('2d');
  // canto del suelo
  poli(g, [iso(0, FIL), iso(COL, FIL), iso(COL, FIL, -12), iso(0, FIL, -12)], '#6b3a2c'); poli(g, [iso(COL, FIL), iso(COL, 0), iso(COL, 0, -12), iso(COL, FIL, -12)], '#4f2a22');
  for (let x = 0; x < COL; x++) for (let y = 0; y < FIL; y++) {
    const base = (x + y) % 2 ? '#d99a63' : '#cf8d57';
    poli(g, [iso(x, y), iso(x + 1, y), iso(x + 1, y + 1), iso(x, y + 1)], base, '#b8763f');
    linea(g, iso(x, y + 0.5), iso(x + 1, y + 0.5), '#c4824b');
  }
  // alfombras
  poli(g, [iso(4.5, 4.5), iso(8.5, 4.5), iso(8.5, 7.9), iso(4.5, 7.9)], '#8f2740', '#5c1628'); poli(g, [iso(4.7, 4.7), iso(8.3, 4.7), iso(8.3, 7.7), iso(4.7, 7.7)], '#b23350', '#f0b04a');
  poli(g, [iso(10.1, 8.6), iso(11.9, 8.6), iso(11.9, 9.9), iso(10.1, 9.9)], '#2b3a67', '#16203f'); poli(g, [iso(10.25, 8.75), iso(11.75, 8.75), iso(11.75, 9.75), iso(10.25, 9.75)], '#3d5190', '#ffd84a');
  // muros
  const mi = '#2f7f8c', md = '#256a76';
  poli(g, [iso(0, 0, MURO), iso(0, FIL, MURO), iso(0, FIL), iso(0, 0)], mi); poli(g, [iso(0, 0, MURO), iso(COL, 0, MURO), iso(COL, 0), iso(0, 0)], md);
  for (let i = 0; i < FIL; i++) linea(g, iso(0, i, MURO), iso(0, i, 0), '#2a7480'); for (let i = 1; i < COL; i++) linea(g, iso(i, 0, MURO), iso(i, 0, 0), '#21606b');
  poli(g, enIzq(0, 0, FIL, 9), '#f0e6d2', '#8f8168'); poli(g, enDer(0, 0, COL, 9), '#d8ccb4', '#8f8168');
  poli(g, [iso(0, 0, MURO + 5), iso(0, FIL, MURO + 5), iso(0, FIL, MURO), iso(0, 0, MURO)], '#f6efdf', '#6d6048'); poli(g, [iso(0, 0, MURO + 5), iso(COL, 0, MURO + 5), iso(COL, 0, MURO), iso(0, 0, MURO)], '#e4d9c1', '#6d6048');
  linea(g, iso(0, 0, MURO), iso(0, 0, 0), '#1a4e58');
  // tablero del analista
  poli(g, enDer(1.5, 46, 3.2, 56), '#f7f9fb', '#17323a');
  [18, 30, 24, 40].forEach((h, i) => poli(g, enDer(1.75 + i * 0.4, 50, 0.28, h), ['#4bb4e6', '#43bd7b', '#f2b632', '#d9344f'][i]));
  let ant; [12, 20, 16, 30, 38].forEach((h, i) => { const p = iso(3.45 + i * 0.27, 0, 52 + h); if (ant) { linea(g, ant, p, '#d9344f'); linea(g, [ant[0], ant[1] + 1], [p[0], p[1] + 1], '#d9344f'); } ant = p; });
  // ventana con ciudad de noche
  poli(g, enDer(5.1, 40, 1.7, 62), '#f6efdf', '#17323a'); poli(g, enDer(5.2, 44, 1.5, 54), '#1d2452');
  [[5.25, 20], [5.5, 34], [5.8, 26], [6.05, 40], [6.4, 24]].forEach(([x, h], i) => { poli(g, enDer(x, 44, 0.24, h), i % 2 ? '#39407f' : '#4a529b'); for (let k = 0; k < h - 6; k += 7) poli(g, enDer(x + 0.06 + (k % 2) * 0.07, 47 + k, 0.05, 3), '#ffd84a'); });
  poli(g, enDer(5.92, 44, 0.06, 54), '#f6efdf');
  // cuadros del muro izquierdo
  [['#d9344f', '#ffd84a', 5], ['#4bb4e6', '#f4f1ea', 6.1]].forEach(([a, b, y]) => { poli(g, enIzq(y, 56, 0.85, 40), '#f6efdf', '#17323a'); poli(g, enIzq(y + 0.08, 60, 0.69, 32), a); poli(g, enIzq(y + 0.25, 66, 0.35, 16), b); });
  // panel de muestras de miniaturas
  for (let i = 0; i < 6; i++) poli(g, enIzq(7.9 + (i % 3) * 0.75, 54 + (i > 2 ? 0 : 25), 0.62, 19), ['#ffd84a', '#d9344f', '#43bd7b', '#ec7a34', '#4bb4e6', '#6a55c2'][i], '#17323a');
  // calendario del publicador
  poli(g, enDer(9.1, 42, 2.4, 60), '#ffffff', '#17323a'); poli(g, enDer(9.1, 90, 2.4, 12), '#ec7a34', '#17323a');
  for (let i = 0; i < 20; i++) poli(g, enDer(9.22 + (i % 5) * 0.45, 77 - Math.floor(i / 5) * 11, 0.36, 8), [2, 8, 11, 14, 17].includes(i) ? ['#d9344f', '#4bb4e6', '#43bd7b', '#6a55c2', '#f2b632'][i % 5] : '#e3e8ee');
  return c;
}

export function camino(de, a, evitar = bloqueadas) {
  const k = (p) => `${p[0]},${p[1]}`, cola = [de], previo = new Map([[k(de), null]]);
  while (cola.length) {
    const p = cola.shift();
    if (k(p) === k(a)) { const r = []; let q = p; while (q) { r.unshift(q); q = previo.get(k(q)); } return r.slice(1); }
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const n = [p[0] + dx, p[1] + dy];
      if (n[0] < 0 || n[1] < 0 || n[0] >= COL || n[1] >= FIL || previo.has(k(n)) || (evitar.has(k(n)) && k(n) !== k(a))) continue;
      previo.set(k(n), p); cola.push(n);
    }
  }
  return [];
}
const rumbo = (dx, dy) => (dx > 0 ? 'SE' : dx < 0 ? 'NW' : dy > 0 ? 'SW' : 'NE');

export class Sala {
  constructor(canvas) {
    this.c = canvas; canvas.width = W; canvas.height = H; this.g = canvas.getContext('2d'); this.g.imageSmoothingEnabled = false;
    construir(); this.fondo = fondo();
    this.quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.gente = {};
    for (const [id, p] of Object.entries(PUESTOS)) this.gente[id] = { id, x: p.silla[0], y: p.silla[1], casa: [...p.silla], ruta: [], dir: p.mira, modo: 'casa', fase: Math.random() * 9, pausa: 2 + Math.random() * 9 };
    this.antes = performance.now(); this.pendientes = 0;
    const paso = (t) => { this.mover(Math.min(0.1, (t - this.antes) / 1000)); this.antes = t; this.dibujar(t / 1000); requestAnimationFrame(paso); };
    requestAnimationFrame(paso);
  }
  /** Coloca a cada uno donde corresponde a su estado real. */
  actualizar(agentes, pendientes) {
    this.pendientes = pendientes;
    for (const p of Object.values(this.gente)) {
      const a = agentes[p.id]; p.estado = a.estado;
      const modo = a.estado === 'revisando' && a.con ? `visita:${a.con}` : a.estado === 'trabajando' ? 'trabajo' : p.id === 'lider' && pendientes ? 'aviso' : 'libre';
      if (modo === p.modo) continue;
      p.modo = modo;
      if (modo === 'trabajo') this.ir(p, PUESTOS[p.id].silla);
      else if (modo === 'aviso') this.ir(p, [11, 9]);
      else if (modo.startsWith('visita')) this.ir(p, this.libreCerca(PUESTOS[a.con].visita, p));
      else { p.pausa = 3 + Math.random() * 6; }
    }
  }
  libreCerca([x, y], yo) {
    const usado = new Set(Object.values(this.gente).filter((q) => q !== yo).map((q) => `${(q.ruta.at(-1) || [Math.round(q.x), Math.round(q.y)]).join(',')}`));
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [1, 1], [-1, 1], [2, 0], [0, 2]]) { const k = `${x + dx},${y + dy}`; if (x + dx >= 0 && x + dx < COL && y + dy >= 0 && y + dy < FIL && !bloqueadas.has(k) && !usado.has(k)) return [x + dx, y + dy]; }
    return [x, y];
  }
  ir(p, destino) {
    const de = p.ruta[0] || [Math.round(p.x), Math.round(p.y)], r = camino(de, destino);
    p.ruta = p.ruta[0] ? [p.ruta[0], ...r] : r;
    if (this.quieto && p.ruta.length) { [p.x, p.y] = p.ruta.at(-1); p.ruta = []; this.llego(p); }
  }
  enSilla(p) { const s = PUESTOS[p.id].silla; return !p.ruta.length && p.x === s[0] && p.y === s[1]; }
  llego(p) {
    if (this.enSilla(p)) p.dir = PUESTOS[p.id].mira;
    else if (p.modo === 'aviso') p.dir = 'SE';
    else if (p.modo.startsWith('visita')) { const s = PUESTOS[p.modo.slice(7)].silla, dx = s[0] - p.x, dy = s[1] - p.y; p.dir = Math.abs(dx) > Math.abs(dy) ? rumbo(dx, 0) : rumbo(0, dy); }
  }
  mover(dt) {
    for (const p of Object.values(this.gente)) {
      if (p.ruta.length) {
        const [tx, ty] = p.ruta[0], dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy), v = 2.7 * dt;
        if (d <= v) { p.x = tx; p.y = ty; p.ruta.shift(); if (!p.ruta.length) this.llego(p); } else { p.x += (dx / d) * v; p.y += (dy / d) * v; p.dir = Math.abs(dx) > Math.abs(dy) ? rumbo(dx, 0) : rumbo(0, dy); }
      } else if (p.modo === 'libre' && !this.quieto && (p.pausa -= dt) < 0) {
        // Tiempo libre: pasea por la oficina o vuelve a su sitio.
        p.pausa = 6 + Math.random() * 14;
        if (this.enSilla(p) || Math.random() < 0.4) this.ir(p, this.libreCerca([3 + Math.floor(Math.random() * 9), [3, 4, 7, 8][Math.floor(Math.random() * 4)]], p)); else this.ir(p, PUESTOS[p.id].silla);
      }
    }
  }
  posicion(id) { const p = this.gente[id], s = this.enSilla(p), [x, y] = iso(p.x + 0.5, p.y + 0.5); return [x, y - (s ? 66 : 74)]; }
  dibujar(t) {
    const g = this.g; g.clearRect(0, 0, W, H); g.drawImage(this.fondo, 0, 0); this.pizarra(g);
    const cosas = [...MESAS];
    for (const p of Object.values(this.gente)) cosas.push({ orden: p.x + p.y + 0.5 + (this.enSilla(p) ? 0.1 : 0), p });
    cosas.sort((a, b) => a.orden - b.orden);
    for (const c of cosas) { if (c.img) g.drawImage(c.img, c.x, c.y); else this.persona(g, c.p, t); }
    for (const p of Object.values(this.gente)) this.globo(g, p, t);
  }
  persona(g, p, t) {
    const [x, y] = iso(p.x + 0.5, p.y + 0.5), s = this.enSilla(p), anda = p.ruta.length > 0;
    let pose = 'quieto', f = 0;
    if (anda) { pose = 'andar'; f = Math.floor(t * 8) % 4; }
    else if (s) { pose = 'sentado'; f = p.estado === 'trabajando' && !this.quieto ? Math.floor(t * 5 + p.fase) % 2 : 0; }
    else if (p.modo === 'aviso') { pose = 'saludo'; f = this.quieto ? 0 : Math.floor(t * 4) % 2; }
    else if ((t + p.fase) % 4 < 0.14) pose = 'parpadeo';
    g.fillStyle = 'rgba(40,15,10,.28)'; for (let i = -3; i <= 3; i++) { const w = Math.round(13 * Math.sqrt(1 - (i / 4) ** 2)); g.fillRect(x - w, y + i, w * 2, 1); }
    if (this.marcado === p.id) { g.fillStyle = '#ffd84a'; for (let i = -6; i <= 6; i++) { const w = Math.round(20 * Math.sqrt(1 - (i / 7) ** 2)); g.fillRect(x - w, y + i, 2, 1); g.fillRect(x + w - 2, y + i, 2, 1); } }
    g.drawImage(figura(p.id, p.dir, pose, f), x - ANCHO / 2, y - PIE - (s ? 2 : 0) + 3);
  }
  globo(g, p, t) {
    if (!['trabajando', 'revisando'].includes(p.estado) && p.modo !== 'aviso') return;
    const [x, y0] = this.posicion(p.id), y = y0 - 14 + (this.quieto ? 0 : Math.round(Math.sin(t * 3 + p.fase))), aviso = p.modo === 'aviso';
    g.fillStyle = '#1a1426'; g.fillRect(x - 12, y - 6, 24, 13); g.fillRect(x - 11, y - 7, 22, 15); g.fillRect(x - 2, y + 7, 4, 4);
    g.fillStyle = aviso ? '#ffd84a' : '#fff'; g.fillRect(x - 11, y - 5, 22, 11); g.fillRect(x - 10, y - 6, 20, 13); g.fillRect(x - 1, y + 7, 2, 2);
    g.fillStyle = aviso ? '#1a1426' : p.estado === 'revisando' ? '#d9344f' : '#256a76';
    if (aviso) { g.fillRect(x - 1, y - 4, 3, 6); g.fillRect(x - 1, y + 3, 3, 2); }
    else for (let i = 0; i < 3; i++) g.fillRect(x - 7 + i * 6, y - 1 - (Math.floor(t * 4) % 3 === i && !this.quieto ? 2 : 0), 3, 3);
  }
  pizarra(g) { // marcador en el muro izquierdo, con datos reales
    poli(g, enIzq(2.5, 58, 2, 42), '#14121f', '#0b0a12');
    const [x, y] = iso(0, 4.5, 100); g.save(); g.setTransform(1, -0.5, 0, 1, x, y); g.textAlign = 'center';
    g.fillStyle = this.pendientes ? '#ffd84a' : '#5fe0a0'; g.font = '400 21px "Jersey 15", monospace'; g.fillText(String(this.pendientes), 32, 20);
    g.font = '400 14px "Jersey 15", monospace'; g.fillText('por aprobar', 32, 34); g.restore();
  }
  tocar(px, py) {
    return Object.values(this.gente).sort((a, b) => b.x + b.y - a.x - a.y).find((p) => { const [x, y] = iso(p.x + 0.5, p.y + 0.5); return Math.abs(px - x) < 17 && py < y + 4 && py > y - 72; })?.id;
  }
}
