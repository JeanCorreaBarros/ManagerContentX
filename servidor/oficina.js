// Referencias, reunion de aprendizaje y conversacion con el dueño.
import fs from 'node:fs';
import path from 'node:path';
import { CONTENIDO, REDES, ZONA, carpeta } from './config.js';
import { EQUIPO, agente } from './equipo.js';
import { estado, cambio, chat, decir, anotar } from './estado.js';
import { trabajar, conversar, tool, z, texto } from './motor.js';
import { fotogramas } from './medios.js';
import * as publicar from './publicar.js';
import * as prod from './produccion.js';
import { agregarCuenta } from './cuentas.js';
import { crearSerie } from './series.js';
import { crearHistoria } from './historias.js';

// ---------- Referencias ----------
export function agregarReferencia({ url = '', nombre = '', nota = '' }) {
  if (url) { let u; try { u = new URL(url); } catch { throw new Error('Ese enlace no es válido.'); } if (!/^https?:$/.test(u.protocol)) throw new Error('El enlace debe empezar por https://'); url = u.href; }
  const id = `${Date.now().toString(36)}-${(nombre || new URL(url).hostname + new URL(url).pathname).normalize('NFD').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40).toLowerCase()}`;
  const r = { id, url, nombre: nombre || url, nota: String(nota).slice(0, 1000), creada: Date.now(), informe: false };
  fs.mkdirSync(carpeta('referencias', id), { recursive: true });
  fs.writeFileSync(carpeta('referencias', id, 'referencia.md'), `# ${r.nombre}\n\n${url ? `Enlace: ${url}\n` : ''}Nota del dueño: ${r.nota || '(ninguna)'}\n`);
  estado.referencias.unshift(r); cambio();
  return r;
}
export async function prepararArchivo(r, archivo) {
  if (!/\.(mp4|mov|webm|mkv|m4v)$/i.test(archivo)) return;
  try {
    const f = await fotogramas(archivo, path.join(path.dirname(archivo), 'fotogramas'), 12);
    r.duracion = Math.round(f.duracion);
  } catch (e) { r.error = `No pude abrir el video: ${e.message.slice(0, 150)}`; }
  cambio();
}
export async function estudiar(r) {
  if (r.estudiando) throw new Error('Nico ya la está estudiando.');
  r.estudiando = true; delete r.error; cambio();
  const cwd = carpeta('referencias', r.id);
  try {
    await trabajar('analista', { tarea: `Estudia la referencia ${r.nombre.slice(0, 40)}`, cwd, escribir: [cwd], web: true, paso: 'informe',
      prompt: `El dueño quiere trabajar inspirándose en esta referencia: ${r.url || r.nombre}. ${r.nota ? `Su nota: ${r.nota}. ` : ''}${r.duracion ? `Es un video de ${r.duracion} s; en fotogramas/ hay 12 imágenes repartidas de principio a fin (sin audio). ` : ''}Mira todo lo que haya en tu carpeta. Si es un canal o perfil, intenta abrirlo y busca también información pública sobre él. Instagram, TikTok y Facebook suelen bloquear la entrada: si pasa, dilo claramente y pide al dueño capturas o videos.\nEscribe informe.md: qué hace (formato, duración, ritmo, ganchos, estética, temas), qué parece funcionarle y en qué te basas, qué podemos adaptar con identidad propia, qué no debemos copiar, y 5 ideas originales para nuestro canal.` });
    if (!fs.existsSync(path.join(cwd, 'informe.md'))) throw new Error('Nico no dejó el informe. Vuelve a intentarlo.');
    r.informe = true;
  } catch (e) { r.error = e.message; } finally { delete r.estudiando; cambio(); }
}

// ---------- Reunion: que funciona, que no y como mejorar ----------
let reunidos = false;
export async function reunion() {
  if (reunidos) throw new Error('El equipo ya está reunido.');
  const cwd = carpeta('aprendizajes');
  const datos = {};
  if (publicar.conectado()) for (const p of estado.producciones.slice(0, 20)) for (const [r, e] of Object.entries(p.envios)) if (e.estado === 'publicado') { try { datos[`${p.id}/${r}`] = await publicar.metricas(e); } catch (x) { datos[`${p.id}/${r}`] = { error: x.message }; } }
  else if (!estado.referencias.length && !process.argv.includes('--demo')) throw new Error('Aún no hay datos. Conecta Uplika en Cuentas o sube en Referencias capturas de tus estadísticas.');
  reunidos = true;
  (async () => {
    fs.writeFileSync(path.join(cwd, 'metricas.json'), JSON.stringify({ fecha: new Date().toISOString(), datos, publicados: estado.producciones.filter((p) => Object.keys(p.envios).length).map((p) => ({ id: p.id, titulo: p.titulo, formato: p.formato, duracion: p.duracionReal, envios: p.envios })) }, null, 2));
    await trabajar('analista', { tarea: 'Analiza los resultados', cwd, escribir: [cwd], paso: 'aprendizajes', turnosMax: 40,
      prompt: `Lee metricas.json, el aprendizajes.md anterior si existe, los guiones de los videos publicados (en ${carpeta('producciones')}) y las referencias con estadísticas o informes (en ${carpeta('referencias')}). Actualiza aprendizajes.md (máx. 500 palabras): qué funciona, qué no, por qué lo crees y con qué dato, y 3 experimentos para los próximos videos. Con pocos videos no saques conclusiones firmes: dilo.` });
    const lineas = await Promise.all(['guionista', 'disenador', 'miniaturas', 'animador', 'publicador', 'comunidad'].map(async (id) => {
      const r = await trabajar(id, { tarea: 'Reunión de aprendizaje', con: 'analista', cwd, paso: 'acuerdo', prompt: 'Lee aprendizajes.md. Desde tu especialidad, ¿qué cambio concreto harás en el próximo video?',
        esquema: { type: 'object', additionalProperties: false, required: ['compromiso'], properties: { compromiso: { type: 'string', description: 'Una frase, máx. 140 caracteres' } } } });
      decir(id, r.compromiso === undefined ? 'De acuerdo.' : r.compromiso, 'analista');
      return `- **${agente(id).nombre}** (${agente(id).puesto}): ${r.compromiso ?? 'De acuerdo.'}`;
    }));
    fs.appendFileSync(path.join(cwd, 'aprendizajes.md'), `\n\n## Compromisos del equipo (${prod.ahoraEn(ZONA).slice(0, 10)})\n${lineas.join('\n')}\n`);
    chat('lider', 'Terminamos la reunión. Los aprendizajes están en Rendimiento y el equipo los usará en los próximos videos.');
  })().catch((e) => { chat('lider', `La reunión no terminó: ${e.message}`); }).finally(() => { reunidos = false; cambio(); });
}

// ---------- Hablar con el equipo ----------
export async function hablar(id, mensaje) {
  mensaje = String(mensaje || '').trim().slice(0, 4000);
  if (!mensaje) throw new Error('Escribe un mensaje.');
  if (!EQUIPO.some((a) => a.id === id)) id = 'lider';
  estado.chat.push({ de: 'dueno', para: id, texto: mensaje, t: Date.now() }); cambio();
  const historia = estado.chat.slice(-14, -1).map((m) => `${m.de === 'dueno' ? 'Dueño' : agente(m.de)?.nombre}: ${m.texto}`).join('\n');
  const trabajo = estado.producciones.filter((p) => p.estado !== 'descartada').slice(0, 15).map((p) => `- ${p.titulo} [${p.estado}] ${Object.entries(p.pasos).filter(([, v]) => v === 'en_curso').map(([k]) => prod.PASOS[k].nombre).join(', ')}`).join('\n');
  let nuevas = 0;
  const extra = id !== 'lider' ? [] : [
    tool('proponer_video', 'Añade un video a la lista de propuestas. El dueño lo ve y pulsa Empezar.', { idea: z.string().min(10), formato: z.enum(['corto', 'largo']), duracion: z.number().optional(), redes: z.array(z.enum(['youtube', 'instagram', 'tiktok', 'facebook'])).optional() },
      async (a) => { if (++nuevas > 10) return texto('Máximo 10 propuestas por mensaje.'); const p = prod.crear({ ...a, empezar: false }); anotar('lider', `🗒️ Propone: ${p.titulo}`); return texto('Propuesta añadida.'); }),
    tool('estudiar_cuenta', 'Lee todos los videos de una cuenta de TikTok, YouTube o Instagram y pide a Nico que la estudie. Tarda unos minutos.', { url: z.string(), nota: z.string().optional() }, async (a) => { try { return texto(`En marcha. id: ${agregarCuenta(a).id}`); } catch (e) { return texto(`Error: ${e.message}`); } }),
    tool('crear_serie', 'Planea una serie de videos en orden a partir de una cuenta ya estudiada. El dueño revisa el plan en Series y pulsa Empezar.', { cuenta: z.string().describe('id de la cuenta'), cantidad: z.number().int().min(1).max(30).default(10), orden: z.enum(['mejores', 'antiguos', 'recientes']).describe('mejores = más vistos; antiguos = desde el primer video de la cuenta'), formato: z.enum(['corto', 'largo']).default('corto'), dias: z.array(z.number().int().min(0).max(6)).optional().describe('0 = domingo'), horas: z.array(z.string()).optional().describe('HH:mm'), nota: z.string().optional() }, async (a) => { if (nuevas++) return texto('Solo una serie por mensaje.'); try { crearSerie(a); return texto('Planeando la serie.'); } catch (e) { return texto(`Error: ${e.message}`); } }),
    tool('crear_historia', 'Empieza una historia por partes en la que el público vota en los comentarios cómo sigue. Produce la parte 1; el dueño la aprueba antes de publicar.', { nombre: z.string().max(60), premisa: z.string().min(15), cuenta: z.string().optional().describe('id de una cuenta estudiada que sirve de guía'), opciones: z.number().int().min(2).max(4).default(3), horasVoto: z.number().int().min(1).max(168).default(24), estilo: z.enum(['3d', '2d']).default('3d') }, async (a) => { if (nuevas++) return texto('Solo una por mensaje.'); try { crearHistoria(a); return texto('Parte 1 en marcha.'); } catch (e) { return texto(`Error: ${e.message}`); } }),
    tool('guardar_perfil', 'Reemplaza perfil-canal.md (nicho, público, tono, idioma, voz, metas). Solo con datos que haya dado el dueño.', { contenido: z.string().min(20).max(6000) },
      async (a) => { fs.writeFileSync(path.join(CONTENIDO, 'perfil-canal.md'), a.contenido); cambio(); return texto('Perfil guardado.'); }),
  ];
  try {
    const r = await conversar(id, { cwd: CONTENIDO, extra,
      prompt: `Conversación con el dueño del canal en el chat de la oficina.\n${historia ? `Mensajes anteriores:\n${historia}\n` : ''}\nTrabajo actual:\n${trabajo || '(nada todavía)'}\nCuentas: ${estado.cuentas.map((c) => `${c.id} (${c.nombre}, ${c.total} videos, ${c.informe ? 'estudiada' : c.fase || c.error || 'sin estudiar'})`).join('; ') || 'ninguna'}\nSeries: ${estado.series.map((s) => `${s.nombre} [${s.estado}, ${s.items.length} videos]`).join('; ') || 'ninguna'}\n\nMensaje nuevo del dueño: """${mensaje}"""\n\nResponde breve y natural, sin formato Markdown.${id === 'lider' ? ' Si pide videos o un plan, usa proponer_video por cada uno, con ideas originales y específicas, y dile que pulse Empezar en Producciones. Si pasa el enlace de una cuenta, usa estudiar_cuenta. Si pide videos a partir de una cuenta ya estudiada, usa crear_serie. Si quiere una historia por partes con votación, propón nombre y premisa, y cuando los acepte usa crear_historia. Si te cuenta de qué va su canal, usa guardar_perfil. Si le falta definir el nicho, pregúntaselo. No puedes publicar: solo él aprueba.' : ' Si te pide encargar un trabajo, dile que se lo pida a Clara.'}` });
    chat(id, r); decir(id, r);
  } catch (e) { chat(id, `No pude responder: ${e.message}`); }
}
