// Series: un lote de videos en orden, con plan, revision uno a uno y calendario fijo.
import fs from 'node:fs';
import path from 'node:path';
import { REDES, ZONA, carpeta } from './config.js';
import { estado, buscar, cambio, chat, decir } from './estado.js';
import { trabajar } from './motor.js';
import { detallar, dirCuenta, fuerza, videosDe } from './cuentas.js';
import { aUtc, ahoraEn, crear, dirDe, actualizarCronograma } from './produccion.js';

const CERRADAS = ['publicada', 'lista', 'publicando'];
const produccionDe = (i) => i.produccion && buscar(i.produccion);
export const buscarSerie = (id) => estado.series.find((s) => s.id === id);

export function elegir(videos, { orden, formato, cantidad }, usados = new Set()) {
  let l = videos.filter((v) => !usados.has(v.id));
  const mismos = l.filter((v) => (v.duracion !== null ? (v.duracion <= 180) === (formato === 'corto') : v.tipo === formato));
  if (mismos.length) l = mismos;
  // La lista llega del mas nuevo al mas antiguo.
  const conFecha = l.every((v) => v.fecha);
  if (orden === 'antiguos') l = conFecha ? [...l].sort((a, b) => a.fecha.localeCompare(b.fecha)) : [...l].reverse();
  else if (orden === 'mejores') l = [...l].sort((a, b) => fuerza(b) - fuerza(a));
  else if (conFecha) l = [...l].sort((a, b) => b.fecha.localeCompare(a.fecha));
  return l.slice(0, cantidad);
}
/** Proximos huecos libres del calendario de la serie, en hora local. */
export function huecos({ inicio, dias, horas }, cuantos, tomados = new Set(), desde = Date.now()) {
  const r = [];
  for (let d = Date.parse(`${inicio}T00:00Z`), i = 0; r.length < cuantos && i < 3000; i++, d += 864e5) {
    if (!dias.includes(new Date(d).getUTCDay())) continue;
    for (const h of [...horas].sort()) {
      const f = `${new Date(d).toISOString().slice(0, 10)}T${h}`;
      if (r.length < cuantos && !tomados.has(f) && aUtc(f, ZONA) > desde + 2 * 36e5) r.push(f);
    }
  }
  return r;
}
/** Reparte las fechas en orden entre lo que aun no se ha aprobado. Si te retrasas, el calendario se corre solo. */
export function recolocar(s) {
  const cerrada = (i) => { const p = produccionDe(i); return p && (CERRADAS.includes(p.estado) || Object.keys(p.envios).length > 0); };
  const abiertos = s.items.filter((i) => !cerrada(i) && produccionDe(i)?.estado !== 'descartada');
  const tomados = new Set(s.items.filter(cerrada).flatMap((i) => Object.values(produccionDe(i).calendario || {})));
  const libres = huecos(s, abiertos.length, tomados);
  abiertos.forEach((i, k) => {
    i.fecha = libres[k] || null;
    const p = produccionDe(i), f = p && path.join(dirDe(p), 'publicacion.json');
    if (!p || !i.fecha || p.pasos.publicacion !== 'hecho' || !fs.existsSync(f)) return;
    const plan = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (p.redes.every((r) => plan.redes[r]?.fecha === i.fecha)) return;
    for (const r of p.redes) plan.redes[r].fecha = i.fecha;
    fs.writeFileSync(f, JSON.stringify(plan, null, 2));
    p.calendario = Object.fromEntries(p.redes.map((r) => [r, i.fecha]));
  });
  for (const i of s.items.filter(cerrada)) i.fecha = Object.values(produccionDe(i).calendario || {})[0] || i.fecha;
}

export function crearSerie(b) {
  const c = estado.cuentas.find((x) => x.id === b.cuenta);
  if (!c) throw new Error('Elige una cuenta.');
  if (!c.informe) throw new Error('Espera a que Nico termine de estudiar la cuenta.');
  const formato = b.formato === 'largo' ? 'largo' : 'corto', cantidad = Math.min(Math.max(Math.round(Number(b.cantidad)) || 10, 1), 30);
  const redes = (b.redes || []).filter((r) => REDES.includes(r)), dias = [...new Set((b.dias || [1, 2, 3, 4, 5, 6, 0]).map(Number))].filter((d) => d >= 0 && d <= 6);
  const horas = [...new Set(b.horas || ['19:00'])].filter((h) => /^([01]\d|2[0-3]):[0-5]\d$/.test(h)).slice(0, 4);
  if (!dias.length || !horas.length) throw new Error('Elige al menos un día y una hora para publicar.');
  const manana = ahoraEn(ZONA, Date.now() + 864e5).slice(0, 10), inicio = /^\d{4}-\d\d-\d\d$/.test(b.inicio || '') && !Number.isNaN(Date.parse(b.inicio)) ? b.inicio : manana;
  const s = { id: `serie-${Date.now().toString(36)}`, cuenta: c.id, nombre: String(b.nombre || '').trim().slice(0, 80) || `Inspirada en ${c.nombre}`, formato, cantidad, duracion: Math.min(Math.max(Number(b.duracion) || (formato === 'corto' ? 35 : 180), 10), formato === 'corto' ? 90 : 600),
    redes: redes.length ? redes : formato === 'corto' ? [...REDES] : ['youtube', 'facebook'], estilo: b.estilo === '3d' ? '3d' : '2d', orden: ['mejores', 'antiguos', 'recientes'].includes(b.orden) ? b.orden : 'mejores', dias, horas, inicio, nota: String(b.nota || '').slice(0, 1000), estado: 'planeando', items: [], creada: Date.now() };
  estado.series.unshift(s); cambio();
  planear(s);
  return s;
}
/** Prepara el siguiente lote sin repetir los videos ya usados de esa cuenta. */
export async function planear(s) {
  const c = estado.cuentas.find((x) => x.id === s.cuenta), antes = s.items.length;
  s.estado = 'planeando'; delete s.error; cambio();
  try {
    const usados = new Set(estado.series.filter((x) => x.cuenta === s.cuenta).flatMap((x) => x.items.map((i) => i.origen.id)));
    const todos = videosDe(c), fuentes = elegir(todos, s, usados);
    if (!fuentes.length) throw new Error('Ya usamos todos los videos de esa cuenta para este formato. Actualiza la cuenta o prueba con otra.');
    await detallar(c, fuentes);
    fs.writeFileSync(path.join(dirCuenta(c), 'videos.json'), JSON.stringify(todos));
    const r = await trabajar('lider', { tarea: `Planea la serie «${s.nombre.slice(0, 40)}»`, cwd: dirCuenta(c), paso: 'plan-serie', fuentes, turnosMax: 40,
      prompt: `El dueño quiere una serie de ${fuentes.length} videos al estilo de ${c.nombre}, con animación, voz y personajes propios. Lee informe.md. ${s.nota ? `Indicación del dueño: ${s.nota}. ` : ''}${antes ? `Ya hay ${antes} videos en la serie: ${s.items.map((i) => i.titulo).join(' | ')}. No los repitas. ` : ''}\nVideos de partida, en este orden (si existe transcripciones/<id>.txt, léela):\n${fuentes.map((v, i) => `${i + 1}. id ${v.id} | ${v.titulo} | ${v.duracion ?? '?'} s | ${v.vistas ?? '?'} vistas`).join('\n')}\n\nPara cada uno, en el mismo orden, propón nuestra versión: mismo tema y misma mecánica que lo hace funcionar, pero con guion nuevo, ángulo o datos propios y sin repetir sus frases, chistes, personajes ni nombre. La idea debe bastar para que la guionista trabaje sin ver el original (2 a 4 frases). Si un video no sirve para animarlo o no aporta (sorteo, anuncio, colaboración), propón otro tema del mismo estilo. Cuida que la serie tenga hilo: mismo personaje guía y un cierre que invite al siguiente.`,
      esquema: { type: 'object', additionalProperties: false, required: ['videos'], properties: { videos: { type: 'array', minItems: fuentes.length, maxItems: fuentes.length, items: { type: 'object', additionalProperties: false, required: ['titulo', 'idea'], properties: { titulo: { type: 'string' }, idea: { type: 'string' } } } } } } });
    if (r.videos.length < fuentes.length) throw new Error('El plan llegó incompleto. Vuelve a intentarlo.');
    fuentes.forEach((v, i) => s.items.push({ n: antes + i + 1, titulo: r.videos[i].titulo.slice(0, 100), idea: r.videos[i].idea.slice(0, 1500), origen: { id: v.id, url: v.url, titulo: v.titulo, vistas: v.vistas }, produccion: null }));
    s.estado = 'plan'; recolocar(s); actualizarCronograma();
    decir('lider', `Plan listo: ${fuentes.length} videos en orden. Revísalo y dime si empezamos.`);
    chat('lider', `Preparé el plan de «${s.nombre}» con ${fuentes.length} videos y sus fechas. Míralo en Series, cambia lo que quieras y pulsa Empezar.`);
  } catch (e) { s.estado = antes ? 'pausada' : 'error'; s.error = e.message; } finally { cambio(); }
}
export function editarItem(s, n, { titulo, idea, quitar }) {
  const i = s.items.find((x) => x.n === Number(n));
  if (!i || i.produccion) throw new Error('Ese video ya empezó; pide los cambios al revisarlo.');
  if (quitar) { s.items = s.items.filter((x) => x !== i); s.items.forEach((x, k) => { x.n = k + 1; const p = produccionDe(x); if (p) p.serie.n = k + 1; }); }
  else { if (String(idea || '').trim().length < 10 || !String(titulo || '').trim()) throw new Error('Escribe un título y una idea.'); i.titulo = String(titulo).trim().slice(0, 100); i.idea = String(idea).trim().slice(0, 1500); }
  recolocar(s); cambio();
}
export function empezar(s) { if (!['plan', 'pausada'].includes(s.estado) || !s.items.length) throw new Error('El plan aún no está listo.'); s.estado = 'activa'; delete s.error; cambio(); avanzar(); }
export function pausar(s) { if (s.estado !== 'activa') throw new Error('La serie no está en marcha.'); s.estado = 'pausada'; cambio(); }

/** Que toca ahora: el piloto se aprueba antes de seguir; despues, como mucho 2 videos esperando revision. */
export function siguiente(s) {
  const ps = s.items.map(produccionDe).filter(Boolean);
  if (ps.some((p) => ['en_curso', 'pausada', 'publicando', 'propuesta'].includes(p.estado))) return null;
  const esperan = ps.filter((p) => p.estado === 'esperando_aprobacion').length, aprobados = ps.some((p) => CERRADAS.includes(p.estado));
  if (esperan >= (aprobados ? 2 : 1)) return null;
  return s.items.find((i) => !i.produccion) || null;
}
export function avanzar() {
  for (const s of estado.series) {
    if (s.estado !== 'activa') continue;
    const i = siguiente(s);
    if (i) { const p = crear({ idea: `${i.titulo}. ${i.idea}`, formato: s.formato, duracion: s.duracion, redes: s.redes, estilo: s.estilo, serie: { id: s.id, n: i.n } }); i.produccion = p.id; p.titulo = i.titulo; recolocar(s); cambio(); }
    else if (s.items.every((x) => x.produccion && [...CERRADAS, 'descartada'].includes(produccionDe(x)?.estado))) {
      s.estado = 'completada'; cambio();
      chat('lider', `¡Terminamos el lote de «${s.nombre}»! En Series puedes pedir los siguientes.`);
    }
  }
}
/** Lo que cada agente debe saber cuando un video pertenece a una serie. */
export function contexto(p) {
  const s = p.serie && buscarSerie(p.serie.id), i = s?.items.find((x) => x.produccion === p.id);
  if (!i) return '';
  const c = estado.cuentas.find((x) => x.id === s.cuenta), d = dirCuenta(c), hechos = s.items.map(produccionDe).filter((x) => x && x !== p && CERRADAS.includes(x.estado));
  const notas = s.items.map(produccionDe).filter(Boolean).flatMap((x) => x.notas || []).slice(-8), t = path.join(d, 'transcripciones', `${i.origen.id.replace(/[^\w-]/g, '_')}.txt`);
  return `\n\nSERIE «${s.nombre}», video ${i.n} de ${s.items.length}. Se inspira en ${c.nombre}: su estudio está en ${path.join(d, 'informe.md')}. Punto de partida: «${i.origen.titulo}»${fs.existsSync(t) ? ` (transcripción en ${t}, solo para entender el tema y la mecánica)` : ''}. Nuestra versión es original: no repitas sus frases, personajes ni nombre.${hechos.length ? `\nMantén la misma voz, personajes, paleta y estilo del video ya aprobado en ${dirDe(hechos[0])} (mira diseno/estilo.md, diseno/*.svg, voz/tiempos.json y miniatura/).` : ' Es el piloto: define el estilo de toda la serie.'}${notas.length ? `\nCorrecciones que ya pidió el dueño en esta serie, aplícalas desde el principio:\n- ${notas.join('\n- ')}` : ''}`;
}
export const fechaDe = (p) => { const s = p.serie && buscarSerie(p.serie.id); return s?.items.find((i) => i.produccion === p.id)?.fecha || null; };
export function alTerminar(p) { const s = p.serie && buscarSerie(p.serie.id); if (s) recolocar(s); }
