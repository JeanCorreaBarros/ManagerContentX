// La cadena de trabajo: pasos con dependencias. Todo lo que puede ir en paralelo, va en paralelo.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { REDES, ZONA, carpeta, DEMO } from './config.js';
import { agente } from './equipo.js';
import { estado, buscar, cambio, decir, anotar, chat } from './estado.js';
import { trabajar } from './motor.js';
import { fotogramas, montarVideo, TAMANOS } from './medios.js';
import * as publicar from './publicar.js';
import * as series from './series.js';
import * as historias from './historias.js';

export const PASOS = {
  brief: { agente: 'lider', de: [], nombre: 'Encargo' },
  investigacion: { agente: 'analista', de: ['brief'], nombre: 'Investigación' },
  guion: { agente: 'guionista', de: ['investigacion'], nombre: 'Guion', revisor: 'analista' },
  voz: { agente: 'voz', de: ['guion'], nombre: 'Voz' },
  diseno: { agente: 'disenador', de: ['guion'], nombre: 'Personajes y diseño' },
  publicacion: { agente: 'publicador', de: ['guion'], nombre: 'Textos y fechas' },
  miniatura: { agente: 'miniaturas', de: ['diseno'], nombre: 'Miniatura', revisor: 'disenador' },
  animacion: { agente: 'animador', de: ['voz', 'diseno'], nombre: 'Animación', revisor: 'guionista' },
  video: { agente: 'animador', de: ['animacion'], nombre: 'Montaje' },
  revision: { agente: 'lider', de: ['video', 'miniatura', 'publicacion'], nombre: 'Visto bueno' },
};
const controles = new Map();
export const dirDe = (p) => carpeta('producciones', p.id);
const existe = (p, ...r) => fs.existsSync(path.join(dirDe(p), ...r));
const leerJson = (p, ...r) => JSON.parse(fs.readFileSync(path.join(dirDe(p), ...r), 'utf8'));

export function crear({ idea, formato = 'corto', duracion, redes, referencias = [], musica = '', empezar = true, serie, historia, estilo = '2d' }) {
  idea = String(idea || '').trim();
  if (idea.length < 5) throw new Error('Cuéntame un poco más de la idea.');
  formato = formato === 'largo' ? 'largo' : 'corto';
  duracion = Math.min(Math.max(Number(duracion) || (formato === 'corto' ? 35 : 180), 10), formato === 'corto' ? 90 : 600);
  redes = (redes || []).filter((r) => REDES.includes(r));
  if (!redes.length) redes = formato === 'corto' ? [...REDES] : ['youtube', 'facebook'];
  const slug = idea.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40).replace(/^-|-$/g, '') || 'video';
  const base = `${new Date().toISOString().slice(0, 10)}-${slug}`;
  let id = base, n = 2;
  while (buscar(id) || fs.existsSync(carpeta('producciones', id))) id = `${base}-${n++}`;
  const p = { id, titulo: idea.slice(0, 80), idea, formato, duracion, redes, musica: path.basename(musica || ''), creada: Date.now(),
    referencias: referencias.filter((r) => estado.referencias.some((x) => x.id === r)),
    estado: 'propuesta', pasos: Object.fromEntries(Object.keys(PASOS).map((k) => [k, 'pendiente'])), instrucciones: {}, revisiones: [], costo: 0, rondas: 0, envios: {}, estilo: estilo === '3d' ? '3d' : '2d', ...(serie && { serie }), ...(historia && { historia }) };
  for (const c of ['voz', 'diseno', 'miniatura', 'animacion']) fs.mkdirSync(path.join(dirDe(p), c), { recursive: true });
  estado.producciones.unshift(p);
  if (empezar) iniciar(p); else cambio();
  return p;
}
/** Reel ya hecho: solo falta que Gael escriba los textos. Despues espera en Aprobar como cualquier otro video. */
export async function crearDeReel(r, video, { redes, nota, permiso }) {
  if (r.estado !== 'listo') throw new Error('Ese Reel todavía no está listo.');
  if (estado.producciones.some((p) => p.reel?.id === r.id && p.estado !== 'descartada')) throw new Error('Gael ya tiene este Reel. Míralo en Producciones.');
  if (r.credito && permiso !== true) throw new Error(`Confirma que tienes permiso de @${r.autor} para publicarlo en tus cuentas.`);
  redes = (redes || []).filter((x) => REDES.includes(x));
  if (!redes.length) throw new Error('Elige al menos una red.');
  const p = crear({ idea: `Reel ${r.credito ? `de @${r.autor}` : 'propio'} ${r.id.slice(-4)}`, redes, empezar: false }), d = dirDe(p);
  Object.assign(p, { reel: { id: r.id, autor: r.credito ? r.autor : '' }, idea: String(nota || '').trim().slice(0, 1000) || p.titulo, duracion: r.duracion, duracionReal: r.duracion });
  for (const k in p.pasos) p.pasos[k] = k === 'publicacion' ? 'pendiente' : 'hecho';
  try {
    fs.copyFileSync(video, path.join(d, 'video.mp4'));
    await fotogramas(path.join(d, 'video.mp4'), path.join(d, 'animacion', 'fotogramas'), 8);
    const imagenes = fs.readdirSync(path.join(d, 'animacion', 'fotogramas')).filter((f) => /\.jpg$/.test(f)).sort();
    fs.copyFileSync(path.join(d, 'animacion', 'fotogramas', imagenes[1] || imagenes[0]), path.join(d, 'miniatura', 'miniatura.jpg'));
  } catch (e) { p.estado = 'descartada'; cambio(); throw e; }
  iniciar(p);
  return p;
}
const encargoReel = (p) => `Este video ya está hecho y no se toca: solo escribes sus textos. Mira las 8 imágenes de animacion/fotogramas/ (van en orden) y los subtítulos que se lean en ellas.${p.idea !== p.titulo ? ` El dueño cuenta: """${p.idea}"""` : ''} Lee limites-por-red.md de las guías. No inventes lo que no se ve.${p.reel.autor ? ` El video es de @${p.reel.autor}, con su permiso: cada descripción termina con «Video de @${p.reel.autor}» y no da a entender que lo hizo este canal.` : ''}`;
export function iniciar(p) {
  if (!['propuesta', 'pausada'].includes(p.estado)) throw new Error('Esta producción no se puede iniciar ahora.');
  // Si ya paso el visto bueno, no hay nada que rehacer: vuelve a esperar al dueño.
  if (Object.values(p.pasos).every((x) => x === 'hecho')) { p.estado = 'esperando_aprobacion'; delete p.error; return cambio(); }
  p.estado = 'en_curso';
  delete p.error;
  const control = new AbortController();
  controles.set(p.id, control);
  cambio();
  producir(p, control)
    .catch((e) => { if (p.estado === 'descartada') return; p.estado = 'pausada'; p.error = e.message; if (e.message !== 'Detenido') decir('lider', `Tuvimos un problema con «${p.titulo.slice(0, 40)}». Míralo cuando puedas.`); })
    .finally(() => { controles.delete(p.id); cambio(); });
}
export function detener(p) { controles.get(p.id)?.abort(); }
export function descartar(p) {
  if (p.estado === 'publicando' || Object.values(p.envios).some((e) => e.estado !== 'error')) throw new Error('Ya se envió a una red; gestiónala desde Uplika.');
  p.estado = 'descartada'; detener(p); cambio();
}

async function producir(p, control) {
  const activos = new Map();
  let fallo;
  while (true) {
    if (!fallo && !control.signal.aborted) {
      for (const [k, d] of Object.entries(PASOS)) {
        if (p.pasos[k] !== 'pendiente' || activos.has(k) || !d.de.every((x) => p.pasos[x] === 'hecho')) continue;
        p.pasos[k] = 'en_curso'; cambio();
        activos.set(k, hacer[k](p, control.signal)
          .then(() => { if (p.pasos[k] === 'en_curso') p.pasos[k] = 'hecho'; delete p.instrucciones[k]; })
          .catch((e) => { p.pasos[k] = 'pendiente'; fallo ??= e; })
          .finally(() => { activos.delete(k); cambio(); }));
      }
    }
    if (!activos.size) break;
    await Promise.race(activos.values());
  }
  if (fallo) throw fallo;
  if (control.signal.aborted) throw new Error('Detenido');
  p.estado = 'esperando_aprobacion';
  p.avisada = Date.now();
  series.alTerminar(p);
  actualizarCronograma();
  decir('lider', `¡«${p.titulo.slice(0, 60)}» está listo! Necesito tu aprobación para publicarlo.`);
  chat('lider', `«${p.titulo}» está listo y revisado por el equipo. Míralo en Aprobar: nada se publica hasta que tú digas que sí.`);
}
export function rehacer(p, cambios) {
  const tocados = new Set(cambios.map((c) => c.paso).filter((k) => PASOS[k]));
  for (const c of cambios) if (tocados.has(c.paso)) p.instrucciones[c.paso] = [p.instrucciones[c.paso], c.instruccion].filter(Boolean).join('\n');
  let crecio = true;
  while (crecio) { crecio = false; for (const [k, d] of Object.entries(PASOS)) if (!tocados.has(k) && d.de.some((x) => tocados.has(x))) { tocados.add(k); crecio = true; } }
  for (const k of tocados) p.pasos[k] = 'pendiente';
}

// ---------- Encargos ----------
const REVISION = { type: 'object', additionalProperties: false, required: ['aprobado', 'comentario', 'cambios'], properties: {
  aprobado: { type: 'boolean' }, comentario: { type: 'string', description: 'Frase corta para tu compañero, máx. 140 caracteres' },
  cambios: { type: 'array', items: { type: 'string' }, description: 'Cambios concretos e imprescindibles; vacío si apruebas' } } };

async function encargo(p, paso, senal, { tarea, prompt, validar, escribir, web, queRevisar }) {
  const d = PASOS[paso], id = d.agente, cwd = dirDe(p);
  prompt += series.contexto(p) + historias.contexto(p);
  const pide = async (texto) => {
    const op = { tarea, prod: p, cwd, escribir: [cwd, ...(escribir || [])], web, senal, paso };
    await trabajar(id, { ...op, prompt: texto });
    let mal = validar();
    if (mal) { await trabajar(id, { ...op, prompt: `${texto}\n\nYa lo intentaste, pero falta corregir esto en los archivos que dejaste: ${mal}` }); mal = validar(); }
    if (mal) throw new Error(`${agente(id).nombre} no logró entregar ${d.nombre}: ${mal}`);
  };
  const extra = p.instrucciones[paso];
  await pide(extra ? `${prompt}\n\nYA HAY UNA VERSIÓN ANTERIOR en la carpeta. Ajústala, sin empezar de cero, con estas indicaciones:\n${extra}` : prompt);
  if (!d.revisor) return;
  const r = await trabajar(d.revisor, { tarea: `Revisa ${d.nombre.toLowerCase()} de ${agente(id).nombre}`, con: id, prod: p, cwd, esquema: REVISION, senal, paso,
    prompt: `Tu compañero ${agente(id).nombre} entregó «${d.nombre}» para el video «${p.titulo}». Lee brief.md y revisa: ${queRevisar}\nPide cambios solo si mejoran de verdad la retención, la claridad o la calidad. Aprueba si ya está bien.` });
  apuntarRevision(p, d.revisor, id, paso, r);
  if (!r.aprobado && r.cambios.length) {
    await pide(`${prompt}\n\nTu compañero ${agente(d.revisor).nombre} revisó tu entrega y pide:\n- ${r.cambios.join('\n- ')}\nCorrige lo que ya hiciste, sin empezar de cero.`);
    decir(id, `Listo, ${agente(d.revisor).nombre}: cambios hechos.`, d.revisor);
  }
}
function apuntarRevision(p, de, para, paso, r) {
  decir(de, r.comentario, para);
  p.revisiones.push({ de, para, paso, aprobado: r.aprobado, comentario: r.comentario, cambios: r.cambios, t: Date.now() });
  fs.appendFileSync(path.join(dirDe(p), 'revisiones.md'), `\n## ${agente(de).nombre} → ${agente(para).nombre} (${PASOS[paso].nombre}): ${r.aprobado ? 'aprobado' : 'pide cambios'}\n${r.comentario}\n${r.cambios.map((c) => `- ${c}`).join('\n')}\n`);
  cambio();
}
const json = (p, archivo, comprobar) => { try { return comprobar(leerJson(p, ...archivo.split('/'))); } catch (e) { return `${archivo}: ${e.message}`; } };
const falta = (p, ...a) => { const f = a.filter((x) => !existe(p, ...x.split('/'))); return f.length ? `faltan ${f.join(', ')}` : ''; };
const ficha = (p) => `Video: ${p.formato === 'corto' ? 'vertical 9:16 (Shorts, Reels, TikTok)' : 'horizontal 16:9 (YouTube)'}, unos ${p.duracion} segundos, para ${p.redes.join(', ')}.\nIdea del dueño: ${p.idea}`;
const textoReferencias = (p) => p.referencias.map((id) => estado.referencias.find((r) => r.id === id)).filter(Boolean)
  .map((r) => `- ${r.url || r.nombre}${r.nota ? ` (nota del dueño: ${r.nota})` : ''}. Carpeta: ${carpeta('referencias', r.id)}${r.informe ? ' (ya hay informe.md: úsalo)' : ''}`).join('\n');

const hacer = {
  brief: (p, s) => encargo(p, 'brief', s, { tarea: 'Prepara el encargo',
    prompt: `${ficha(p)}\n${p.referencias.length ? `Referencias:\n${textoReferencias(p)}` : ''}\nEscribe brief.md (máx. 300 palabras): título de trabajo, público, promesa del video, tono, qué debe sentir quien lo ve, meta de monetización, y una instrucción clara para cada compañero.`,
    validar: () => falta(p, 'brief.md') }),
  investigacion: (p, s) => encargo(p, 'investigacion', s, { tarea: 'Investiga el tema y las referencias', web: true,
    prompt: `Lee brief.md. ${p.referencias.length ? `Estudia estas referencias (imágenes y fotogramas incluidos):\n${textoReferencias(p)}\n` : ''}Investiga en la web qué funciona hoy en este tema y formato, y los datos que el guion vaya a necesitar. Máximo 8 búsquedas o páginas.\nEscribe investigacion.md (máx. 500 palabras): patrones que funcionan, qué evitar, 5 ganchos posibles, datos comprobados con su enlace, y qué no pudiste comprobar.`,
    validar: () => falta(p, 'investigacion.md') }),
  guion: (p, s) => encargo(p, 'guion', s, { tarea: 'Escribe el guion', web: true,
    prompt: `Lee brief.md e investigacion.md. Escribe guion.json con esta forma exacta:\n{"titulo": "...", "gancho": "...", "escenas": [{"id": 1, "narracion": "lo que dice la voz", "visual": "qué se ve y qué se mueve", "texto_pantalla": "opcional, máx. 5 palabras"}]}\nLa narración total debe durar unos ${p.duracion} segundos: entre ${Math.round(p.duracion * 2.1)} y ${Math.round(p.duracion * 2.7)} palabras. Escenas de 3 a 8 segundos. La narración es solo texto hablado: sin acotaciones, emojis ni hashtags. Las escenas deben poder animarse ${p.estilo === '3d' ? 'en 3D por código (Three.js, formas sencillas, luz y cámara)' : 'con dibujo vectorial'}, sin video real ni caras de personas reales.`,
    validar: () => json(p, 'guion.json', (g) => {
      if (!g.titulo || !Array.isArray(g.escenas) || !g.escenas.length) return 'guion.json necesita titulo y escenas';
      if (g.escenas.some((e) => typeof e.narracion !== 'string' || !e.narracion.trim() || !e.visual)) return 'cada escena necesita narracion y visual';
      const n = g.escenas.map((e) => e.narracion).join(' ').split(/\s+/).length;
      if (n > p.duracion * 3.1 || n < p.duracion * 1.6) return `la narración tiene ${n} palabras; ajústala a unas ${Math.round(p.duracion * 2.4)}`;
      const mal = historias.revisar(p, 'guion', g); if (mal) return mal;
      if (!p.historia) p.titulo = String(g.titulo).slice(0, 100); return '';
    }),
    queRevisar: 'guion.json. ¿El primer segundo engancha? ¿Hay relleno? ¿Se cumple la promesa? ¿Los datos coinciden con investigacion.md?' }),
  voz: (p, s) => encargo(p, 'voz', s, { tarea: 'Graba la narración',
    prompt: `Lee brief.md y guion.json. Consulta listar_voces, elige la que mejor encaje y graba con generar_voz. Objetivo: unos ${p.duracion} segundos; si te pasas o te quedas corto más de un 20 %, ajusta la velocidad y vuelve a grabar una vez. Si el canal ya usa una voz (mira el perfil), mantenla.`,
    validar: () => {
      const mal = falta(p, 'voz/narracion.mp3', 'voz/tiempos.json'); if (mal) return mal;
      const dicho = leerJson(p, 'voz', 'tiempos.json').escenas.map((e) => e.narracion).join('|');
      return dicho === leerJson(p, 'guion.json').escenas.map((e) => e.narracion).join('|') ? '' : 'la grabación no corresponde al guion actual: vuelve a usar generar_voz';
    } }),
  diseno: (p, s) => encargo(p, 'diseno', s, { tarea: 'Diseña personajes y estilo', escribir: [carpeta('personajes')],
    prompt: `Lee brief.md y guion.json. Mira si en ${carpeta('personajes')} ya hay personajes del canal que convenga reutilizar.\nCrea en diseno/: ${p.estilo === '3d' ? 'modelos.js, un script clásico (sin import) que define window.MODELOS con funciones que construyen personajes, escenarios y objetos con THREE y devuelven un Group con sus partes articuladas en userData (cabeza, ojos, boca, brazos…); THREE ya existe como variable global. Usa geometrías combinadas, biseles, materiales con textura hecha en canvas, sombras y luz con intención: que no parezcan bloques sueltos. Y' : 'uno o más personajes u objetos principales en SVG (piezas agrupadas con id para animarlas), y'} estilo.md con paleta (códigos hex), tipografías del sistema, fondos y reglas de composición. Haz diseno/hoja.html que muestre todo junto y conviértela con dibujar en diseno/hoja.jpg (1200x1200). Mírala y corrige lo que se vea mal. Si creas un personaje recurrente, guarda una copia en ${carpeta('personajes')}. No hay internet al dibujar: todo local.`,
    validar: () => falta(p, 'diseno/estilo.md', 'diseno/hoja.jpg') || (p.estilo === '3d' ? falta(p, 'diseno/modelos.js') : fs.readdirSync(path.join(dirDe(p), 'diseno')).some((f) => f.endsWith('.svg')) ? '' : 'falta al menos un SVG en diseno/') }),
  publicacion: (p, s) => {
    const ocupadas = estado.producciones.filter((x) => x.id !== p.id && x.calendario).flatMap((x) => Object.entries(x.calendario).map(([r, f]) => `${r} ${f}`));
    return encargo(p, 'publicacion', s, { tarea: 'Prepara textos y fechas',
      prompt: `${p.reel ? encargoReel(p) : 'Lee brief.md, guion.json y limites-por-red.md de las guías.'} Ahora es ${ahoraEn(ZONA)} (${ZONA}). Fechas ya ocupadas: ${ocupadas.join('; ') || 'ninguna'}.\nEscribe publicacion.json: {"motivo": "por qué estas fechas", "redes": {${p.redes.map((r) => `"${r}": {"titulo": "...", "descripcion": "...", "hashtags": ["sin almohadilla"], "fecha": "AAAA-MM-DDTHH:mm"}`).join(', ')}}}\nTítulos de hasta 90 caracteres, de 3 a 5 hashtags, descripción propia para cada red sin hashtags dentro. Fechas en hora local, a partir de mañana.${series.fechaDe(p) ? ` Este video ya tiene fecha asignada en su serie: usa ${series.fechaDe(p)} en todas las redes.` : ''}`,
      validar: () => json(p, 'publicacion.json', (x) => { for (const r of p.redes) { const m = revisarRed(r, x.redes?.[r]); if (m) return m; if (p.reel?.autor && !x.redes[r].descripcion.toLowerCase().includes(`@${p.reel.autor}`)) return `${r}: falta «Video de @${p.reel.autor}» en la descripción`; } const mal = historias.revisar(p, 'publicacion', x); if (mal) return mal; p.calendario = Object.fromEntries(p.redes.map((r) => [r, x.redes[r].fecha])); return ''; }) });
  },
  miniatura: (p, s) => {
    const [an, al] = p.formato === 'corto' ? TAMANOS.corto : [1280, 720];
    return encargo(p, 'miniatura', s, { tarea: 'Diseña la miniatura',
      prompt: `Lee brief.md, guion.json y diseno/estilo.md; usa ${p.estilo === '3d' ? 'los modelos de diseno/modelos.js en una escena THREE (variable global) con el título encima en HTML' : 'los SVG de diseno/'}. Crea miniatura/miniatura.html de ${an}x${al} px y conviértela con dibujar en miniatura/miniatura.jpg. Mírala, imagina cómo se ve en un móvil y mejórala al menos una vez.${p.formato === 'corto' ? ' Deja lo importante en el cuadrado central: las redes recortan los bordes.' : ' Deja libre la esquina inferior derecha: ahí va la duración.'} No hay internet al dibujar.`,
      validar: () => falta(p, 'miniatura/miniatura.jpg'), queRevisar: 'la imagen miniatura/miniatura.jpg (ábrela). ¿Se entiende en un segundo y en pequeño? ¿Respeta el estilo? ¿Hay textos cortados?' });
  },
  animacion: (p, s) => {
    const [an, al] = TAMANOS[p.formato];
    return encargo(p, 'animacion', s, { tarea: 'Anima las escenas',
      prompt: `Lee guion.json, voz/tiempos.json, diseno/estilo.md y ${p.estilo === '3d' ? 'diseno/modelos.js' : 'los SVG de diseno/'}. Crea animacion/animacion.html, una página de ${an}x${al} px que contiene toda la animación.\n
Contrato técnico:
- Debe definir window.irA(t): dibuja el estado exacto del segundo t. Se llama en cualquier orden, así que todo depende solo de t: nada de setTimeout, requestAnimationFrame, animaciones CSS, Date ni Math.random sin semilla.
- window.DATOS ya existe al cargar: {duracion, escenas:[{id, inicio, fin, narracion, palabras:[{texto, inicio, fin}]}]}. Sincroniza con esos tiempos, no con números escritos a mano.
- Los subtítulos los añade el motor (${p.formato === 'corto' ? 'entre el 69 % y el 80 % de la altura' : 'a partir del 83 % de la altura'}): deja esa franja sin texto ni elementos clave y no pongas subtítulos tuyos. Si el perfil del canal los pide arriba, escribe <html data-subtitulos="arriba">: saldrán entre el 12 % y el 23 % de la altura y esa será la franja libre.${p.formato === 'corto' ? ' Evita también el 12 % superior, el 20 % inferior y el 13 % derecho, que tapan los botones de las redes.' : ''}
- Sin internet y con fuentes del sistema. ${p.estilo === '3d' ? 'Animación 3D: THREE ya existe como variable global (no lo importes). Carga los modelos con <script src="../diseno/modelos.js"></script>. Un solo WebGLRenderer con preserveDrawingBuffer: true, setPixelRatio(1) y sombras; irA(t) coloca todo y llama a renderer.render. Cámara de cine: planos variados, travellings, primeros planos, niebla, luces que cambian con la emoción. Textos en HTML encima del canvas.' : 'SVG incrustado en el HTML, canvas o CSS.'}
- Rápido: evita filtros pesados y miles de elementos.\n
Calidad: llena el encuadre, personajes con vida (parpadeo, respiración, boca al hablar), entradas y salidas con easing, transiciones entre escenas y el gancho visual ya en t=0. Usa ver_animacion para revisar al menos dos veces momentos de todas las escenas y corrige lo que falle.`,
      validar: () => falta(p, 'animacion/animacion.html'),
      queRevisar: 'la animación: lee animacion/animacion.html y compárala con guion.json y voz/tiempos.json. ¿Cada escena muestra lo que se cuenta? ¿El inicio engancha? ¿Hay tramos de más de 4 segundos sin cambios?' });
  },
  async video(p, s) {
    const a = estado.agentes.animador;
    Object.assign(a, { estado: 'trabajando', tarea: 'Monta el video', produccion: p.id });
    anotar('animador', '🎞️ Monta el video final');
    try {
      const pista = p.musica && fs.existsSync(carpeta('musica', p.musica)) ? carpeta('musica', p.musica) : undefined;
      const r = await montarVideo(dirDe(p), p.formato, { musica: pista, senal: s, avance: (x) => { a.tarea = `Monta el video (${Math.round(x * 100)} %)`; cambio(); } });
      p.duracionReal = r.duracion;
      await fotogramas(r.archivo, path.join(dirDe(p), 'animacion', 'fotogramas'), 8);
    } finally { Object.assign(a, { estado: 'libre', tarea: '', produccion: null }); cambio(); }
  },
  async revision(p, s) {
    const r = await trabajar('lider', { tarea: 'Revisión final', prod: p, cwd: dirDe(p), senal: s, paso: 'revision',
      prompt: `Revisión final de «${p.titulo}» antes de enseñárselo al dueño. Mira las 8 imágenes de animacion/fotogramas/, miniatura/miniatura.jpg, guion.json y publicacion.json. ¿Lo publicarías con tu nombre? Aprueba si está a la altura. Si no, indica qué paso rehacer y cómo, solo lo imprescindible.`,
      esquema: { type: 'object', additionalProperties: false, required: ['aprobado', 'comentario', 'cambios'], properties: { aprobado: { type: 'boolean' }, comentario: { type: 'string', description: 'Resumen honesto para el dueño: puntos fuertes y débiles, máx. 60 palabras' }, cambios: CAMBIOS } } });
    p.comentarioLider = r.comentario;
    if (!r.aprobado && r.cambios.length && !p.rondas) {
      p.rondas = 1;
      for (const c of r.cambios) decir('lider', c.instruccion, PASOS[c.paso].agente);
      rehacer(p, r.cambios);
    }
  },
};
const CAMBIOS = { type: 'array', items: { type: 'object', additionalProperties: false, required: ['paso', 'instruccion'], properties: { paso: { type: 'string', enum: ['guion', 'voz', 'diseno', 'miniatura', 'animacion', 'publicacion'] }, instruccion: { type: 'string' } } } };

// ---------- Decisiones del dueño ----------
export async function pedirCambios(p, texto) {
  if (!['esperando_aprobacion', 'lista'].includes(p.estado)) throw new Error('Ahora no se pueden pedir cambios.');
  if (Object.keys(p.envios).length) throw new Error('Ya se envió a alguna red.');
  if (!String(texto || '').trim()) throw new Error('Escribe qué quieres cambiar.');
  if (p.reel) { // el video no cambia: Gael ajusta los textos
    p.notas = [...(p.notas || []), texto]; p.instrucciones.publicacion = String(texto).slice(0, 2000); p.pasos.publicacion = 'pendiente'; p.estado = 'pausada';
    return iniciar(p);
  }
  p.estado = 'en_curso'; p.notas = [...(p.notas || []), texto]; cambio();
  try {
    const r = await trabajar('lider', { tarea: 'Reparte tus cambios', prod: p, cwd: dirDe(p), paso: 'cambios', nota: texto,
      prompt: `El dueño vio «${p.titulo}» y pide: """${texto}"""\nLee lo necesario y decide qué pasos hay que rehacer y con qué instrucción exacta. Toca lo mínimo: rehacer guion obliga a regrabar y reanimar.`,
      esquema: { type: 'object', additionalProperties: false, required: ['cambios'], properties: { cambios: { ...CAMBIOS, minItems: 1 } } } });
    for (const c of r.cambios) decir('lider', c.instruccion, PASOS[c.paso].agente);
    rehacer(p, r.cambios);
    p.rondas = 1;
    p.estado = 'pausada';
    iniciar(p);
  } catch (e) { p.estado = 'esperando_aprobacion'; cambio(); throw e; }
}

export function aUtc(local, zona) {
  // Busca el instante cuya hora de pared en la zona es la indicada.
  const quiero = Date.parse(`${local}:00Z`);
  let t = quiero;
  for (let i = 0; i < 3; i++) t += quiero - Date.parse(`${ahoraEn(zona, t)}:00Z`);
  return t;
}
export function ahoraEn(zona, t = Date.now()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: zona, dateStyle: 'short', timeStyle: 'short' }).format(t).replace(' ', 'T');
}
export function revisarRed(red, x) {
  if (!x || typeof x !== 'object') return `falta la red ${red}`;
  if (typeof x.titulo !== 'string' || !x.titulo.trim() || x.titulo.length > 100) return `${red}: el título debe tener entre 1 y 100 caracteres`;
  if (typeof x.descripcion !== 'string' || x.descripcion.length > (red === 'youtube' ? 4500 : 1900)) return `${red}: revisa la descripción (es muy larga o falta)`;
  if (!Array.isArray(x.hashtags) || x.hashtags.length > 15 || x.hashtags.some((h) => typeof h !== 'string')) return `${red}: hashtags debe ser una lista de hasta 15`;
  if (x.fecha !== null && !(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(x.fecha) && !Number.isNaN(Date.parse(`${x.fecha}:00Z`)))) return `${red}: la fecha debe ser AAAA-MM-DDTHH:mm`;
  return '';
}

/** Solo se llega aqui desde el boton Aprobar de la pantalla. */
export async function aprobar(p, redes) {
  if (!['esperando_aprobacion', 'lista'].includes(p.estado)) throw new Error('Esta producción no está esperando aprobación.');
  const elegidas = Object.keys(redes || {}).filter((r) => p.redes.includes(r) && !(p.envios[r] && p.envios[r].estado !== 'error'));
  if (!elegidas.length) throw new Error('Elige al menos una red.');
  for (const r of elegidas) {
    const mal = revisarRed(r, redes[r]); if (mal) throw new Error(mal);
    if (p.reel?.autor && !redes[r].descripcion.toLowerCase().includes(`@${p.reel.autor}`)) throw new Error(`${r}: deja «Video de @${p.reel.autor}» en la descripción.`);
    if (redes[r].fecha && aUtc(redes[r].fecha, ZONA) < Date.now() + 15 * 60000) throw new Error(`${r}: elige una fecha al menos 15 minutos después de ahora o marca «Publicar ya».`);
  }
  if (publicar.conectado()) {
    const antes = p.estado;
    await publicar.comprobar(Object.fromEntries(elegidas.map((r) => [r, redes[r]])), { duracion: p.duracionReal });
    if (p.estado !== antes || elegidas.some((r) => p.envios[r] && p.envios[r].estado !== 'error')) throw new Error('Ya se está enviando.'); // dos clics seguidos
  }
  p.estado = 'publicando';
  const dir = dirDe(p), plan = leerJson(p, 'publicacion.json');
  for (const r of elegidas) { const { titulo, descripcion, hashtags, fecha, privacidad } = redes[r]; plan.redes[r] = { titulo, descripcion, hashtags, fecha, ...(r === 'tiktok' && privacidad && { privacidad: String(privacidad) }) }; }
  fs.writeFileSync(path.join(dir, 'publicacion.json'), JSON.stringify(plan, null, 2));
  p.calendario = Object.fromEntries(p.redes.filter((r) => elegidas.includes(r) || p.envios[r]).map((r) => [r, plan.redes[r].fecha || ahoraEn(ZONA)]));
  cambio();
  for (const r of elegidas) {
    const d = carpeta('listos', r, p.id);
    fs.mkdirSync(d, { recursive: true });
    fs.copyFileSync(path.join(dir, 'video.mp4'), path.join(d, 'video.mp4'));
    fs.copyFileSync(path.join(dir, 'miniatura', 'miniatura.jpg'), path.join(d, 'miniatura.jpg'));
    const x = plan.redes[r];
    fs.writeFileSync(path.join(d, 'texto.txt'), `${x.titulo}\n\n${x.descripcion}\n\n${x.hashtags.map((h) => `#${h.replace(/^#/, '')}`).join(' ')}\n\nFecha: ${x.fecha || 'ahora'} (${ZONA})\n`);
  }
  if (!publicar.conectado()) {
    p.estado = 'lista';
    decir('publicador', DEMO ? 'Modo demo: guardado, pero sin publicar nada.' : 'Todo guardado en 06-listos. Falta conectar Uplika en Cuentas para publicarlo.');
  } else {
    for (const r of elegidas) {
      // Si el intento anterior quedó en duda, la misma clave permite encontrarlo en Uplika y no duplicarlo.
      const previa = p.envios[r]?.clave, clave = previa || randomUUID();
      p.envios[r] = { estado: 'enviando', clave }; cambio();
      try {
        const x = await publicar.publicarEn(r, plan.redes[r], { dir, formato: p.formato, duracion: p.duracionReal, clave, reintento: Boolean(previa), cuando: plan.redes[r].fecha && aUtc(plan.redes[r].fecha, ZONA) });
        p.envios[r] = { ...x, estado: plan.redes[r].fecha ? 'programado' : 'procesando', fecha: plan.redes[r].fecha };
        decir('publicador', `${r}: ${plan.redes[r].fecha ? `programado para ${plan.redes[r].fecha.replace('T', ' ')}` : 'enviado'}.`);
      } catch (e) { p.envios[r] = { estado: 'error', error: e.message, ...(e.dudoso && { clave }) }; anotar('publicador', `⚠️ ${r}: ${e.message}`); }
      cambio();
    }
    p.estado = Object.values(p.envios).some((e) => e.estado === 'error') ? 'esperando_aprobacion' : 'publicada';
    if (p.estado !== 'publicada') p.error = 'Alguna red falló. Las que salieron bien no se repetirán.'; else delete p.error;
  }
  series.alTerminar(p); actualizarCronograma(); cambio();
}

export async function comprobarEnvios() {
  if (!publicar.conectado()) return;
  for (const p of estado.producciones) for (const [r, e] of Object.entries(p.envios || {})) {
    if (!['procesando', 'programado'].includes(e.estado) || (e.fecha && aUtc(e.fecha, ZONA) > Date.now())) continue;
    try {
      const x = await publicar.consultar(e);
      if (!x) continue;
      Object.assign(e, x);
      if (x.estado === 'error') { p.estado = 'esperando_aprobacion'; p.error = `${r}: ${x.error}`; }
      cambio();
    } catch (err) { console.warn(`Estado de ${p.id}/${r}: ${err.message}`); }
  }
}

export function actualizarCronograma() {
  const filas = estado.producciones.filter((p) => p.calendario && p.estado !== 'descartada')
    .flatMap((p) => Object.entries(p.calendario).map(([red, fecha]) => ({ red, fecha, titulo: p.titulo, estado: p.envios[red]?.estado || p.estado, carpeta: p.id })))
    .concat(estado.series.flatMap((s) => s.items.filter((i) => !i.produccion && i.fecha).flatMap((i) => s.redes.map((red) => ({ red, fecha: i.fecha, titulo: i.titulo, estado: 'previsto' })))))
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
  for (const red of REDES) {
    const f = filas.filter((x) => x.red === red);
    fs.writeFileSync(carpeta('cronograma', `${red}.md`), `# Cronograma de ${red}\n\n| Fecha (${ZONA}) | Video | Estado |\n|---|---|---|\n${f.map((x) => `| ${x.fecha.replace('T', ' ')} | ${x.titulo.replace(/\|/g, '/')} | ${x.estado.replace(/_/g, ' ')} |`).join('\n')}\n`);
  }
}
