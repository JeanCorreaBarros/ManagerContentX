// Lee todos los videos publicos de una cuenta y prepara su estudio.
// Se guardan datos, portadas y transcripciones; nunca se descargan los videos de otros.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { RAIZ, carpeta } from './config.js';
import { estado, cambio, anotar, chat, decir } from './estado.js';
import { trabajar } from './motor.js';
import { ejecutar } from './medios.js';
import { UPLOAD_POST } from './config.js';

const local = path.join(RAIZ, 'herramientas', process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');
const YTDLP = fs.existsSync(local) ? local : 'yt-dlp';
export const dirCuenta = (c) => carpeta('cuentas', c.id);
export const videosDe = (c) => { try { return JSON.parse(fs.readFileSync(path.join(dirCuenta(c), 'videos.json'), 'utf8')); } catch { return []; } };
const guardarVideos = (c, v) => fs.writeFileSync(path.join(dirCuenta(c), 'videos.json'), JSON.stringify(v));

export function interpretar(enlace) {
  let u; try { u = new URL(/^https?:/i.test(enlace) ? enlace : `https://${enlace}`); } catch { throw new Error('Ese enlace no es válido.'); }
  const h = u.hostname.replace(/^(www|m)\./, ''), ruta = decodeURIComponent(u.pathname);
  let m;
  if (h === 'tiktok.com' && (m = /^\/@([\w.]{2,30})\/?$/.exec(ruta))) return { red: 'tiktok', usuario: m[1], url: `https://www.tiktok.com/@${m[1]}` };
  if (h === 'instagram.com' && (m = /^\/([\w.]{1,30})(\/(reels|tagged))?\/?$/.exec(ruta)) && !['p', 'reel', 'reels', 'explore', 'stories'].includes(m[1])) return { red: 'instagram', usuario: m[1], url: `https://www.instagram.com/${m[1]}/` };
  if (h === 'youtube.com' && (m = /^\/(@[\p{L}\p{N}._·-]{2,40}|channel\/[\w-]{10,40}|c\/[\p{L}\p{N}._-]{1,60}|user\/[\w.-]{1,60})(\/(videos|shorts|featured|streams|playlists|about))?\/?$/u.exec(ruta))) return { red: 'youtube', usuario: m[1].replace(/^(channel|c|user)\//, ''), url: `https://www.youtube.com/${m[1]}` };
  throw new Error('Pega el enlace del perfil, por ejemplo https://www.tiktok.com/@usuario, https://www.youtube.com/@canal o https://www.instagram.com/usuario');
}

function ytdlp(args, { limite = 60000, porLinea } = {}) {
  return new Promise((ok, mal) => {
    const p = spawn(YTDLP, ['--ignore-config', '--no-warnings', '--js-runtimes', 'node', ...args], { windowsHide: true, env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUNBUFFERED: '1' } });
    let resto = '', err = '';
    const filas = [];
    const fila = (l) => { if (l.startsWith('{')) { try { filas.push(JSON.parse(l)); porLinea?.(filas.length); } catch { /* linea cortada */ } } };
    const reloj = setTimeout(() => { err += ' La lectura tardó demasiado.'; if (process.platform === 'win32') spawn('taskkill', ['/pid', String(p.pid), '/T', '/F'], { windowsHide: true }).on('error', () => p.kill()); else p.kill(); }, limite);
    p.stdout.setEncoding('utf8');
    p.stdout.on('data', (d) => { const l = (resto + d).split('\n'); resto = l.pop(); l.forEach(fila); });
    p.stderr.on('data', (d) => (err = (err + d).slice(-1500)));
    p.on('error', (e) => { clearTimeout(reloj); mal(new Error(e.code === 'ENOENT' ? 'Falta yt-dlp. Mira «Leer cuentas» en README.md.' : e.message)); });
    p.on('close', (codigo) => { clearTimeout(reloj); fila(resto); filas.cortada = codigo !== 0; if (filas.length) ok(filas); else mal(new Error(err.trim().split('\n').pop().replace(/^ERROR: /, '').slice(0, 250) || 'La cuenta no tiene videos visibles.')); });
  });
}
export async function deAPocos(lista, n, fn) {
  const cola = [...lista.entries()], r = [];
  await Promise.all(Array.from({ length: n }, async () => { for (let x; (x = cola.shift());) r[x[0]] = await fn(x[1], x[0]); }));
  return r;
}
const num = (x) => (Number.isFinite(Number(x)) && x !== null && x !== undefined && x !== '' ? Number(x) : null);
const dia = (s) => (s ? new Date(s * 1000).toISOString().slice(0, 16) : null);
const normal = (e, tipo) => ({ id: String(e.id), url: e.webpage_url || e.url, titulo: String(e.title || e.description || '').slice(0, 200), descripcion: String(e.description || '').slice(0, 800), duracion: num(e.duration),
  vistas: num(e.view_count), likes: num(e.like_count), comentarios: num(e.comment_count), compartidos: num(e.repost_count), guardados: num(e.save_count), fecha: dia(e.timestamp), tipo,
  portada: (e.thumbnails || []).filter((t) => t.id !== 'dynamicCover').at(-1)?.url || e.thumbnail || null });

/** Las redes a veces cortan la lista sin avisar: se relee y se conserva la lectura mas completa. */
async function leerCompleta(args, avance, sospechoso) {
  let mejor, fallo;
  for (let i = 0; i < 3; i++) {
    if (i) await new Promise((r) => setTimeout(r, 20000 * i));
    try {
      const l = await ytdlp(args, { limite: 600000, porLinea: (n) => avance(Math.max(n, mejor?.length || 0)) }), igual = mejor && l.length === mejor.length;
      if (!mejor || l.length > mejor.length) mejor = l;
      if (!l.cortada && l.length === mejor.length && (l.length >= sospechoso || igual)) { mejor.cortada = false; return mejor; }
    } catch (e) { fallo = e; if (/not have a|does not exist|404|private|falta yt-dlp/i.test(e.message)) break; }
  }
  if (!mejor) throw fallo;
  mejor.cortada = true;
  return mejor;
}
async function listar(c, avance) {
  delete c.aviso;
  const base = ['--flat-playlist', '--lazy-playlist', '-j', '--playlist-end', '3000'];
  if (c.red === 'tiktok') { const l = await leerCompleta([...base, '--sleep-requests', '1', c.url], avance, 100); if (l.cortada) c.aviso = 'TikTok cortó la lectura y pueden faltar videos. Pulsa Actualizar más tarde.'; c.nombre = l[0].channel || c.usuario; return l.map((e) => normal(e, 'corto')); }
  if (c.red === 'youtube') {
    const cuenta = { shorts: 0, videos: 0 };
    const r = await Promise.allSettled(['shorts', 'videos'].map((t) => leerCompleta([...base, '--extractor-args', 'youtubetab:approximate_date', `${c.url}/${t}`], (n) => { cuenta[t] = n; avance(cuenta.shorts + cuenta.videos); }, 0)));
    const l = r.flatMap((x, i) => (x.status === 'fulfilled' ? x.value.map((e) => normal(e, i ? 'largo' : 'corto')) : []));
    if (!l.length) throw r[1].reason;
    if (r.some((x) => x.value?.cortada)) c.aviso = 'YouTube cortó la lectura y pueden faltar videos. Pulsa Actualizar más tarde.';
    c.nombre = r.find((x) => x.value)?.value[0].playlist_uploader || c.usuario;
    return l;
  }
  if (!UPLOAD_POST.clave || !UPLOAD_POST.usuario) throw new Error('Instagram no deja leer cuentas ajenas, y Uplika tampoco ofrece esa función. Sube capturas y videos de esa cuenta en Referencias.');
  const items = []; let cursor;
  for (let i = 0; i < 60; i++) {
    const r = await descubrirInstagram(c.usuario, cursor);
    c.nombre = r.account?.name || c.usuario; c.seguidores = num(r.account?.followers_count);
    items.push(...(r.items || [])); avance(items.length);
    if (!(cursor = r.next_cursor)) break;
  }
  const v = items.filter((m) => /VIDEO|REEL/i.test(`${m.media_type} ${m.media_product_type}`)).map((m) => ({ ...normal({ id: m.id, title: m.caption, description: m.caption, url: m.permalink || m.url, view_count: m.view_count ?? m.views, like_count: m.like_count ?? m.likes, comment_count: m.comments_count ?? m.comments, thumbnail: m.thumbnail_url }, 'corto'), fecha: m.timestamp ? String(m.timestamp).slice(0, 16) : null }));
  if (!v.length) throw new Error('No encontré videos en esa cuenta. Tiene que ser una cuenta profesional (creador o empresa).');
  return v;
}

/** Opcional: lee otra cuenta profesional de Instagram con Upload-Post. No publica nada. */
async function descubrirInstagram(usuario, cursor) {
  const q = new URLSearchParams({ profile: UPLOAD_POST.usuario, username: usuario, media_limit: '50', ...(cursor && { after: cursor }) });
  const r = await fetch(`https://api.upload-post.com/api/uploadposts/instagram/business-discovery?${q}`, { headers: { Authorization: `Apikey ${UPLOAD_POST.clave}` }, signal: AbortSignal.timeout(30000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.success === false) throw new Error(`Instagram (${r.status}): ${j.message || j.error || 'no respondió'}`);
  return j;
}
export function limpiarSubtitulos(t) {
  const l = [];
  for (let x of t.replace(/\r/g, '').split('\n')) {
    x = x.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&gt;/g, '>').replace(/&lt;/g, '<').trim();
    if (!x || /^(WEBVTT|Kind:|Language:|NOTE|\d+$)/.test(x) || x.includes('-->') || l.at(-1) === x) continue;
    l.push(x);
  }
  return l.join(' ');
}
const HOSTS = /(^|\.)(youtube\.com|ytimg\.com|googlevideo\.com|tiktok\.com|tiktokcdn(-us|-eu)?\.com|tiktokv(\.us)?\.com|cdninstagram\.com|fbcdn\.net)$/;
async function bajar(url, tope = 8e6) {
  const u = new URL(url);
  if (u.protocol !== 'https:' || !HOSTS.test(u.hostname)) throw new Error('Origen no permitido.');
  const r = await fetch(u, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const b = Buffer.from(await r.arrayBuffer());
  if (b.length > tope) throw new Error('Archivo muy grande.');
  return b;
}
/** Completa datos y transcripcion de los videos indicados (si la red los ofrece). */
export async function detallar(c, videos, avance = () => {}) {
  const dir = path.join(dirCuenta(c), 'transcripciones'); fs.mkdirSync(dir, { recursive: true });
  if (c.red === 'instagram') return;
  let n = 0;
  await deAPocos(videos.filter((v) => !v.detallado), 4, async (v) => {
    try {
      const [e] = await ytdlp(['--skip-download', '--no-playlist', '-j', v.url], { limite: 45000 }), x = normal(e, v.tipo);
      for (const k of ['duracion', 'vistas', 'likes', 'comentarios', 'fecha', 'descripcion']) if (x[k] !== null && x[k] !== '') v[k] = x[k];
      v.detallado = true;
      const pistas = { ...e.automatic_captions, ...e.subtitles }, nombres = Object.keys(pistas).filter((k) => k !== 'live_chat');
      const lengua = nombres.find((k) => k.endsWith('-orig')) || nombres.find((k) => e.language && k.startsWith(e.language)) || nombres.find((k) => /^(es|spa)/.test(k)) || nombres.find((k) => /^en/.test(k)) || nombres[0];
      const pista = pistas[lengua]?.find((p) => p.ext === 'vtt') || pistas[lengua]?.find((p) => p.ext === 'srt');
      const texto = pista && limpiarSubtitulos(pista.data || String(await bajar(pista.url)));
      if (texto) { fs.writeFileSync(path.join(dir, `${v.id.replace(/[^\w-]/g, '_')}.txt`), texto.slice(0, 20000)); v.transcrito = true; }
    } catch { /* sin detalle: se estudia con lo que hay */ }
    avance(++n);
  });
}
async function hoja(c, videos, nombre) {
  const tmp = path.join(dirCuenta(c), '.portadas'); fs.mkdirSync(tmp, { recursive: true });
  try {
    const listas = (await deAPocos(videos.slice(0, 12), 4, async (v, i) => {
      if (!v.portada) return null;
      try { const f = path.join(tmp, `${i}.img`); fs.writeFileSync(f, await bajar(v.portada)); await ejecutar('ffprobe', ['-v', 'error', f]); return { f, v }; } catch { return null; }
    })).filter(Boolean);
    if (!listas.length) return null;
    const cols = Math.min(4, listas.length), filas = Math.ceil(listas.length / cols);
    const caja = videos[0].tipo === 'largo' ? '400:225' : '270:480';
    const f = listas.map((_, i) => `[${i}:v]scale=${caja}:force_original_aspect_ratio=decrease,pad=${caja}:-1:-1,setsar=1,format=yuv420p[p${i}]`).join(';');
    const [w, h] = caja.split(':'), pos = listas.map((_, i) => `${(i % cols) * w}_${Math.floor(i / cols) * h}`).join('|');
    const salida = path.join(dirCuenta(c), nombre);
    const mezcla = listas.length === 1 ? ';[p0]null[s]' : `;${listas.map((_, i) => `[p${i}]`).join('')}xstack=inputs=${listas.length}:layout=${pos}:fill=black[s]`;
    await ejecutar('ffmpeg', ['-y', '-v', 'error', ...listas.flatMap((x) => ['-i', x.f]), '-filter_complex', f + mezcla, '-map', '[s]', '-frames:v', '1', '-q:v', '4', salida]);
    return `${nombre} (${filas} filas de ${cols}, de izquierda a derecha): ${listas.map((x, i) => `${i + 1}=${x.v.id}`).join(', ')}`;
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

// ---------- Numeros que calcula el programa, no la IA ----------
export const fuerza = (v) => v.vistas ?? (v.likes === null ? -1 : v.likes / 1000);
const mediana = (l) => { const x = l.filter((n) => n !== null && n !== undefined).sort((a, b) => a - b); return x.length ? x[Math.floor(x.length / 2)] : null; };
export function resumir(c, videos) {
  const con = videos.filter((v) => v.vistas !== null), med = mediana(con.map((v) => v.vistas));
  const fechas = videos.map((v) => v.fecha).filter(Boolean).sort(), semanas = fechas.length > 1 ? Math.max(1, (Date.parse(fechas.at(-1)) - Date.parse(fechas[0])) / 6048e5) : null;
  const tramos = [[0, 15], [15, 30], [30, 60], [60, 180], [180, 600], [600, 1e9]].map(([a, b]) => { const x = videos.filter((v) => v.duracion !== null && v.duracion >= a && v.duracion < b); return x.length && `- ${b > 1e8 ? 'más de 600' : `${a} a ${b}`} s: ${x.length} videos, mediana ${mediana(x.map((v) => v.vistas)) ?? 'sin dato'} vistas`; }).filter(Boolean);
  const dias = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'].map((d, i) => { const x = videos.filter((v) => v.fecha && new Date(v.fecha).getUTCDay() === i); return x.length && `- ${d}: ${x.length} videos, mediana ${mediana(x.map((v) => v.vistas)) ?? 'sin dato'} vistas`; }).filter(Boolean);
  const etiquetas = {}; for (const v of videos) for (const h of new Set((`${v.titulo} ${v.descripcion}`.match(/#[\p{L}\p{N}_]+/gu) || []).map((x) => x.toLowerCase()))) etiquetas[h] = (etiquetas[h] || 0) + 1;
  const top = [...con].sort((a, b) => b.vistas - a.vistas).slice(0, 15);
  return `# Números de ${c.nombre} (${c.red})\n\nVideos leídos: ${videos.length}. Con dato de vistas: ${con.length}. Mediana de vistas: ${med ?? 'sin dato'}.\nPrimer video: ${fechas[0]?.slice(0, 10) ?? 'sin dato'}. Último: ${fechas.at(-1)?.slice(0, 10) ?? 'sin dato'}. ${semanas ? `Ritmo: ${(fechas.length / semanas).toFixed(1)} por semana.` : ''}${c.red === 'youtube' ? '\nLas fechas de YouTube son aproximadas salvo en los videos detallados.' : ''}\n\n## Por duración\n${tramos.join('\n')}\n\n## Por día (hora UTC)\n${dias.join('\n')}\n\n## Etiquetas más usadas\n${Object.entries(etiquetas).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([h, n]) => `${h} (${n})`).join(', ') || 'ninguna'}\n\n## Más vistos\n${top.map((v, i) => `${i + 1}. ${v.titulo.slice(0, 110)} | ${v.vistas} vistas${med ? ` (${(v.vistas / med).toFixed(1)} veces la mediana)` : ''} | ${v.duracion ?? '?'} s | id ${v.id}${v.transcrito ? ' | con transcripción' : ''}`).join('\n')}\n`;
}
const csv = (v) => ['id,fecha,tipo,duracion_s,vistas,likes,comentarios,titulo', ...v.map((x) => [x.id, x.fecha?.slice(0, 10) ?? '', x.tipo, x.duracion ?? '', x.vistas ?? '', x.likes ?? '', x.comentarios ?? '', `"${x.titulo.replace(/"/g, "'").replace(/\s+/g, ' ').slice(0, 120)}"`].join(','))].join('\n');

// ---------- Ciclo completo ----------
export function agregarCuenta({ url, nota = '' }) {
  const d = interpretar(String(url || '').trim());
  const id = `${d.red}-${d.usuario.normalize('NFD').replace(/[^\w.-]/g, '').replace(/\./g, '_').toLowerCase()}`;
  let c = estado.cuentas.find((x) => x.id === id);
  if (c && c.fase) throw new Error('Esa cuenta ya se está leyendo.');
  if (!c) { c = { id, ...d, nombre: d.usuario, total: 0, creada: Date.now() }; estado.cuentas.unshift(c); }
  if (nota) c.nota = String(nota).slice(0, 1000);
  fs.mkdirSync(dirCuenta(c), { recursive: true });
  estudiarCuenta(c);
  return c;
}
export async function estudiarCuenta(c) {
  if (c.fase) throw new Error('Nico ya está con esa cuenta.');
  const fase = (t) => { c.fase = t; cambio(); };
  delete c.error; fase('Abriendo la cuenta…');
  try {
    const previos = new Map(videosDe(c).map((v) => [v.id, v]));
    let ultimo = 0;
    let videos = (await listar(c, (n) => { if (Date.now() - ultimo > 700) { ultimo = Date.now(); fase(`Leyendo videos: ${n}`); } })).map((v) => (previos.get(v.id)?.detallado ? { ...previos.get(v.id), ...Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null && x !== '')) } : v));
    if (c.aviso) { const ids = new Set(videos.map((v) => v.id)); videos = [...videos, ...[...previos.values()].filter((v) => !ids.has(v.id))]; } // lectura cortada: no perder lo ya leido
    c.total = videos.length; c.leida = Date.now(); guardarVideos(c, videos);
    anotar('analista', `📚 Leyó ${videos.length} videos de ${c.nombre}`);
    const sinVistas = videos.filter((v) => v.vistas === null && v.tipo === 'corto').slice(0, 40);
    if (c.red === 'youtube' && sinVistas.length) await detallar(c, sinVistas, (n) => fase(`Buscando vistas: ${n} de ${sinVistas.length}`));
    const top = [...videos].sort((a, b) => fuerza(b) - fuerza(a)).slice(0, 12);
    await detallar(c, top, (n) => fase(`Transcribiendo los más vistos: ${n}`));
    guardarVideos(c, videos);
    fase('Mirando las portadas…');
    const hojas = [];
    for (const [tipo, nombre] of [['corto', 'portadas-cortos.jpg'], ['largo', 'portadas-largos.jpg']]) { const l = [...videos].filter((v) => v.tipo === tipo).sort((a, b) => fuerza(b) - fuerza(a)); if (l.length) hojas.push(await hoja(c, l, nombre)); }
    fs.writeFileSync(path.join(dirCuenta(c), 'tabla.csv'), csv(videos)); fs.writeFileSync(path.join(dirCuenta(c), 'resumen.md'), resumir(c, videos));
    fase('Nico escribe el informe…');
    const cwd = dirCuenta(c);
    await trabajar('analista', { tarea: `Estudia la cuenta ${c.nombre}`, cwd, escribir: [cwd], paso: 'cuenta', cuenta: c, turnosMax: 40,
      prompt: `El dueño quiere hacer videos como los de ${c.nombre} (${c.url}), con animación y voz propias. ${c.nota ? `Su nota: ${c.nota}. ` : ''}${c.aviso ? `Ojo, la lista puede estar incompleta: ${c.aviso} ` : ''}En tu carpeta tienes los ${videos.length} videos de la cuenta:\n- resumen.md: números ya calculados. Úsalos tal cual, no los recalcules.\n- tabla.csv: todos los videos, del más nuevo al más antiguo. Recórrela entera por partes: necesitas ver todos los títulos.\n- transcripciones/: lo que se dice en los más vistos (si la red lo ofrece).\n- Portadas de los más vistos: ${hojas.filter(Boolean).join('; ') || 'no disponibles'}.\nNo has visto los videos en movimiento: dilo si algo depende de eso.\n\nEscribe informe.md (máx. 700 palabras):\n1. Qué tipo de cuenta es y a quién le habla.\n2. Temas agrupados: cuántos videos de cada uno, y cuáles rinden por encima de la mediana.\n3. Estructura que se repite: gancho, desarrollo y cierre, con duración y ritmo de frases.\n4. Cómo son sus títulos y portadas.\n5. Qué no les funciona.\n6. Receta para nuestra versión: formato, duración, tono, estilo de animación y personaje propio.\n7. Qué no debemos copiar.` });
    if (!fs.existsSync(path.join(cwd, 'informe.md'))) throw new Error('Nico no dejó el informe. Pulsa Actualizar para reintentar.');
    c.informe = true; delete c.fase;
    decir('analista', `Estudié los ${videos.length} videos de ${c.nombre}. ¡Ya podemos armar una serie!`);
    chat('analista', `Terminé con ${c.nombre}: ${videos.length} videos. Lee el informe en Cuentas y, si te gusta, crea una serie.`);
  } catch (e) { c.error = e.message; } finally { delete c.fase; cambio(); }
}
