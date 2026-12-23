// Personajes pixel art originales, dibujados por codigo.
const TINTA = '#1a1426';
export const ASPECTO = {
  lider:      { piel: '#f0b98d', pelo: '#3a2130', corte: 'melena', ropa: '#d9344f', ropa2: '#a82440', pierna: '#2c2f4a', extra: 'solapa' },
  analista:   { piel: '#c98a5e', pelo: '#1f1a1c', corte: 'corto', ropa: '#2f8f6b', ropa2: '#226b50', pierna: '#4b4238', extra: 'gafas' },
  guionista:  { piel: '#f6cda6', pelo: '#c8592b', corte: 'mono', ropa: '#6a55c2', ropa2: '#4f3f98', pierna: '#2b2b33', extra: 'lapiz' },
  voz:        { piel: '#8d5a3c', pelo: '#17141a', corte: 'afro', ropa: '#f2b632', ropa2: '#c78f1d', pierna: '#34507a', extra: 'cascos' },
  disenador:  { piel: '#f0b98d', pelo: '#2a6f8f', corte: 'melena', ropa: '#f4f1ea', ropa2: '#cfc8bb', pierna: '#7a4a86', extra: 'boina' },
  animador:   { piel: '#e2a578', pelo: '#6b4326', corte: 'rebelde', ropa: '#3b7dd8', ropa2: '#2a5ba3', pierna: '#3a3a42', extra: 'capucha' },
  miniaturas: { piel: '#a96f49', pelo: '#ec6fa8', corte: 'corto', ropa: '#26262e', ropa2: '#15151b', pierna: '#c2453b', extra: 'camara' },
  publicador: { piel: '#f6cda6', pelo: '#e3b65a', corte: 'corto', ropa: '#ec7a34', ropa2: '#bd5b20', pierna: '#4a5a3a', extra: 'gorra' },
  comunidad:  { piel: '#d99a6c', pelo: '#4a2a5e', corte: 'mono', ropa: '#23a7a0', ropa2: '#187a75', pierna: '#5b3a52', extra: 'movil' },
};
export const ANCHO = 44, ALTO = 78, PIE = 72;

function pintar(a, vista, pose, f) {
  const c = document.createElement('canvas'); c.width = ANCHO; c.height = ALTO;
  const g = c.getContext('2d', { willReadFrequently: true });
  const r = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  const frente = vista === 'frente', sent = pose === 'sentado', b = sent ? 9 : pose === 'andar' && f % 2 ? -1 : 0;
  const zapato = '#241d2b';
  // piernas
  if (sent) {
    if (frente) { r(17, 58, 15, 7, a.pierna); r(23, 62, 5, 7, a.pierna); r(29, 60, 5, 7, a.pierna); r(23, 68, 7, 3, zapato); r(29, 66, 7, 3, zapato); }
    else { r(14, 58, 14, 7, a.pierna); r(15, 64, 4, 6, zapato); r(23, 64, 4, 6, zapato); }
  } else {
    const p = pose === 'andar' ? [[-3, 0, 3, -2], [0, 0, 0, 0], [3, -2, -3, 0], [0, 0, 0, 0]][f % 4] : [0, 0, 0, 0];
    r(15 + p[0], 51, 7, 17 + p[1], a.pierna); r(23 + p[2], 51, 6, 17 + p[3], a.pierna);
    r(15 + p[0], 68 + p[1], frente ? 9 : 7, 4, zapato); r(23 + p[2], 68 + p[3], frente ? 8 : 6, 4, zapato);
    r(21, 52, 1, 14, 'rgba(0,0,0,.25)');
  }
  // torso
  r(14, 32 + b, 16, 20, a.ropa); r(14, 32 + b, 4, 20, a.ropa2); r(15, 31 + b, 14, 1, a.ropa); r(14, 50 + b, 16, 2, a.ropa2);
  if (frente) {
    r(21, 31 + b, 5, 2, a.piel);
    if (a.extra === 'solapa') { r(21, 33 + b, 5, 9, '#fff'); r(20, 33 + b, 2, 11, a.ropa2); r(26, 33 + b, 2, 11, a.ropa2); r(17, 40 + b, 3, 2, '#ffd84a'); }
    if (a.extra === 'capucha') { r(18, 31 + b, 11, 3, a.ropa2); r(22, 34 + b, 1, 5, '#fff'); r(26, 34 + b, 1, 5, '#fff'); }
    if (a.extra === 'camara') { r(20, 41 + b, 9, 6, '#d8dbe2'); r(23, 42 + b, 4, 4, '#4bb4e6'); r(18, 33 + b, 1, 8, '#d8dbe2'); r(28, 33 + b, 1, 8, '#d8dbe2'); }
    if (a.extra === 'boina') { r(17, 43 + b, 3, 2, '#d9344f'); r(23, 46 + b, 3, 2, '#3b7dd8'); r(26, 40 + b, 2, 2, '#f2b632'); }
    if (a.extra === 'movil') { r(17, 36 + b, 5, 4, '#ff7f97'); r(18, 40 + b, 3, 1, '#ff7f97'); r(19, 41 + b, 1, 1, '#ff7f97'); }
    if (a.extra === 'gafas') { r(23, 33 + b, 2, 12, '#f2b632'); }
  } else if (a.extra === 'capucha') r(16, 31 + b, 12, 7, a.ropa2);
  // brazos
  const m = pose === 'andar' ? [3, 0, -3, 0][f % 4] : 0;
  if (sent) {
    const t = f % 2;
    if (frente) { r(12, 33 + b, 4, 10, a.ropa2); r(15, 41 + b + t, 13, 4, a.ropa2); r(28, 41 + b + t, 4, 4, a.piel); r(28, 34 + b, 4, 8, a.ropa); r(30, 40 + b - t, 7, 4, a.ropa); r(36, 40 + b - t, 3, 4, a.piel); }
    else { r(11, 33 + b, 4, 11, a.ropa2); r(29, 33 + b, 4, 9 + t, a.ropa); }
  } else if (pose === 'saludo' && frente) {
    r(11, 33, 4, 14, a.ropa2); r(11, 46, 4, 4, a.piel); r(29, 24 + (f % 2), 4, 12, a.ropa); r(29 + (f % 2) * 2, 19, 4, 5, a.piel);
  } else {
    r(11 + m, 33 + b, 4, 14, a.ropa2); r(11 + m, 46 + b, 4, 4, a.piel); r(29 - m, 33 + b, 4, 14, a.ropa); r(29 - m, 46 + b, 4, 4, a.piel);
  }
  // cabeza
  const y = 9 + b;
  r(13, y + 1, 19, 20, a.piel); r(15, y, 15, 22, a.piel); r(13, y + 8, 2, 10, 'rgba(90,30,20,.22)'); r(15, y + 20, 15, 2, 'rgba(90,30,20,.18)');
  if (frente) {
    const cierra = pose === 'parpadeo';
    if (cierra) { r(20, y + 12, 3, 1, TINTA); r(27, y + 12, 3, 1, TINTA); }
    else { r(20, y + 9, 3, 5, '#fff'); r(27, y + 9, 3, 5, '#fff'); r(21, y + 10, 2, 4, TINTA); r(28, y + 10, 2, 4, TINTA); }
    r(20, y + 7, 3, 1, a.pelo); r(27, y + 7, 3, 1, a.pelo); r(25, y + 13, 1, 2, 'rgba(90,30,20,.35)');
    r(22, y + 17, 6, 1, '#8a3038'); if (pose === 'saludo') r(23, y + 18, 4, 1, '#fff');
    if (a.extra === 'gafas') { r(19, y + 8, 5, 1, TINTA); r(19, y + 14, 5, 1, TINTA); r(19, y + 9, 1, 5, TINTA); r(24, y + 10, 2, 1, TINTA); r(26, y + 8, 5, 1, TINTA); r(26, y + 14, 5, 1, TINTA); r(26, y + 9, 1, 5, TINTA); r(14, y + 10, 5, 1, TINTA); }
  }
  // pelo
  const h = a.pelo, luz = 'rgba(255,255,255,.22)';
  const casco = () => { r(13, y - 2, 19, 6, h); r(15, y - 4, 15, 3, h); r(12, y + 1, 4, 9, h); if (!frente) r(12, y, 20, 15, h); r(18, y - 2, 8, 1, luz); };
  if (a.corte === 'corto') { casco(); if (frente) r(27, y + 3, 5, 2, h); else r(14, y + 15, 16, 2, h); }
  if (a.corte === 'melena') { casco(); r(10, y + 2, 5, 22, h); if (frente) { r(16, y + 3, 6, 3, h); r(30, y + 2, 3, 12, h); } else r(11, y + 4, 22, 21, h); }
  if (a.corte === 'mono') { casco(); r(12, y - 10, 11, 8, h); r(14, y - 11, 7, 1, h); if (frente) r(24, y + 3, 8, 3, h); }
  if (a.corte === 'afro') { r(9, y - 5, 26, 11, h); r(12, y - 9, 20, 5, h); r(8, y - 2, 7, 15, h); if (!frente) r(9, y, 26, 16, h); else r(31, y - 1, 4, 8, h); }
  if (a.corte === 'rebelde') { casco(); r(12, y - 5, 4, 4, h); r(18, y - 7, 5, 5, h); r(25, y - 6, 5, 5, h); r(30, y - 3, 4, 5, h); if (frente) { r(19, y + 3, 3, 3, h); r(25, y + 3, 3, 2, h); } }
  // complementos de cabeza
  if (a.extra === 'boina') { r(10, y - 5, 21, 5, '#d9344f'); r(13, y - 7, 14, 3, '#d9344f'); r(19, y - 9, 2, 2, '#a82440'); r(10, y - 1, 21, 1, '#a82440'); }
  if (a.extra === 'gorra') { r(12, y - 5, 20, 7, '#2f8f6b'); r(15, y - 7, 14, 3, '#2f8f6b'); if (frente) r(25, y + 1, 12, 3, '#226b50'); }
  if (a.extra === 'cascos') { r(12, y - 11, 20, 3, '#e8ecf2'); r(9, y - 8, 3, 12, '#e8ecf2'); r(8, y + 4, 7, 10, '#d9344f'); if (!frente) r(29, y + 4, 6, 10, '#d9344f'); }
  if (a.extra === 'lapiz') { r(9, y + 5, 9, 2, '#ffd84a'); r(7, y + 5, 2, 2, TINTA); }
  // contorno de 1 px
  const d = g.getImageData(0, 0, ANCHO, ALTO), s = d.data, al = (x, v) => x >= 0 && v >= 0 && x < ANCHO && v < ALTO && s[(v * ANCHO + x) * 4 + 3] > 0;
  const borde = [];
  for (let v = 0; v < ALTO; v++) for (let x = 0; x < ANCHO; x++) if (!al(x, v) && (al(x - 1, v) || al(x + 1, v) || al(x, v - 1) || al(x, v + 1))) borde.push([x, v]);
  for (const [x, v] of borde) r(x, v, 1, 1, TINTA);
  return c;
}
const cache = new Map();
/** dir: SE y SW miran al frente; NE y NW dan la espalda. */
export function figura(id, dir, pose, f) {
  const k = `${id}${dir}${pose}${f}`;
  if (cache.has(k)) return cache.get(k);
  let c = pintar(ASPECTO[id], dir[0] === 'S' ? 'frente' : 'espalda', pose, f);
  if (dir[1] === 'W') { const e = document.createElement('canvas'); e.width = ANCHO; e.height = ALTO; const g = e.getContext('2d'); g.translate(ANCHO, 0); g.scale(-1, 1); g.drawImage(c, 0, 0); c = e; }
  cache.set(k, c);
  return c;
}
export function retrato(id) {
  const c = document.createElement('canvas'); c.width = 34; c.height = 34;
  c.getContext('2d').drawImage(figura(id, 'SE', 'quieto', 0), 5, 0, 34, 34, 0, 0, 34, 34);
  c.className = 'retrato'; return c;
}
