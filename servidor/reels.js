// Reels: descarga un Reel propio o autorizado y le pone la marca del dueño. Solo lo usa la pantalla; ningun agente tiene acceso.
// Nunca borra marcas que ya esten dentro de la imagen, y si el video es de otra cuenta añade el credito al autor.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { RAIZ, carpeta } from './config.js';
import { estado, cambio } from './estado.js';
import { ejecutar, duracionDe } from './medios.js';

const local = path.join(RAIZ, 'herramientas', process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');
const YTDLP = fs.existsSync(local) ? local : 'yt-dlp';
const FUENTE = { win32: 'C\\:/Windows/Fonts/arialbd.ttf', darwin: '/System/Library/Fonts/Supplemental/Arial Bold.ttf' }[process.platform] || '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
const LUGARES = { abajo: 0.785, centro: 0.5, arriba: 0.13 };
export const dirReel = (r) => carpeta('reels', r.id);
export const usuario = (t) => String(t || '').trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/^@/, '').split(/[/?#]/)[0].toLowerCase();

export function enlaceReel(t) {
  let u; try { u = new URL(/^https?:/i.test(t) ? t : `https://${t}`); } catch { throw new Error('Ese enlace no es válido.'); }
  const m = /^\/(?:[\w.]+\/)?(?:reels?|p|tv)\/([\w-]{5,40})\/?$/.exec(u.pathname);
  if (!/^(www\.|m\.)?instagram\.com$/i.test(u.hostname) || !m) throw new Error('Pega el enlace de un Reel, por ejemplo https://www.instagram.com/reel/ABC123/');
  return `https://www.instagram.com/reel/${m[1]}/`;
}
export const creditoDe = (autor, propias) => (autor && !propias.includes(usuario(autor)) ? `Video: @${usuario(autor)}` : '');

function preparar(b) {
  if (b.permiso !== true) throw new Error('Confirma que el video es tuyo o que tienes permiso de su autor.');
  const marca = String(b.marca || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!marca) throw new Error('Escribe tu marca de agua, por ejemplo @MICANAL.');
  const lugar = LUGARES[b.lugar] ? b.lugar : 'abajo', propias = String(b.propias || '').split(/[\s,]+/).map(usuario).filter(Boolean).slice(0, 10);
  estado.marca = { texto: marca, lugar, propias };
  const r = { id: `reel-${Date.now().toString(36)}-${randomUUID().slice(0, 4)}`, marca, lugar, propias, autor: '', credito: '', estado: 'trabajando', fase: 'Preparando…', creado: Date.now() };
  fs.mkdirSync(dirReel(r), { recursive: true });
  estado.reels.unshift(r); cambio();
  return r;
}
const fase = (r, t) => { r.fase = t; cambio(); };

/** Escribe la marca (y el credito, si toca) encima del video original. */
export async function marcar(dir, { marca, credito, lugar }) {
  const medidas = await ejecutar('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0:s=x', path.join(dir, 'original.mp4')]);
  const [w, h] = medidas.trim().split('x').map(Number);
  if (!w || !h) throw new Error('Ese archivo no tiene video.');
  const lado = Math.min(w, h), y = h * LUGARES[lugar];
  // Los textos van en archivos: asi ningun simbolo se interpreta como orden de ffmpeg.
  const texto = (archivo, t, tam, alto, alfa) => {
    fs.writeFileSync(path.join(dir, archivo), t);
    const px = Math.round(Math.min(lado * tam, (w * 0.88) / (t.length * 0.62)));
    return `drawtext=fontfile='${FUENTE}':textfile=${archivo}:expansion=none:fontsize=${px}:fontcolor=white@${alfa}:borderw=${Math.max(1, Math.round(px / 16))}:bordercolor=black@0.45:x=(w-text_w)/2:y=${Math.round(alto)}`;
  };
  const filtros = [texto('marca.txt', marca, 0.042, y, 0.62)];
  if (credito) filtros.push(texto('credito.txt', credito, 0.03, y + lado * 0.055, 0.85));
  await ejecutar('ffmpeg', ['-y', '-v', 'error', '-i', 'original.mp4', '-map', '0:v:0', '-map', '0:a:0?', '-vf', `${filtros.join(',')},scale=trunc(iw/2)*2:trunc(ih/2)*2`,
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', 'final.tmp.mp4'], { cwd: dir });
  fs.renameSync(path.join(dir, 'final.tmp.mp4'), path.join(dir, 'final.mp4'));
}
async function acabar(r) {
  r.credito = creditoDe(r.autor, r.propias);
  fase(r, 'Poniendo tu marca…');
  await marcar(dirReel(r), r);
  r.duracion = Math.round(await duracionDe(path.join(dirReel(r), 'final.mp4')));
  r.estado = 'listo'; delete r.fase; delete r.error; cambio();
}
const fallo = (r) => (e) => {
  r.estado = 'error'; delete r.fase;
  r.error = /login|rate-limit|cookies|not available|empty media/i.test(e.message) ? 'Instagram no deja leer este Reel. Puede ser privado o pedir iniciar sesión. Súbelo como archivo.' : e.message.slice(0, 300);
  cambio();
};

export function descargar(b) {
  const url = enlaceReel(String(b.url || '')), r = preparar(b), d = dirReel(r);
  r.url = url; fase(r, 'Descargando de Instagram…');
  (async () => {
    const sale = await ejecutar(YTDLP, ['--ignore-config', '--no-warnings', '--no-playlist', '--playlist-items', '1', '--max-filesize', '500M', '--socket-timeout', '20', '--js-runtimes', 'node',
      '-f', 'bv*+ba/b', '--merge-output-format', 'mp4', '--remux-video', 'mp4', '--no-simulate', '--print', 'AUTOR=%(channel,uploader_id)s', '-o', path.join(d, 'original.%(ext)s'), url]);
    r.autor = usuario(/^AUTOR=(.*)$/m.exec(sale)?.[1]);
    if (!r.autor || r.autor === 'na') { r.autor = ''; throw new Error('No pude saber de quién es el Reel. Súbelo como archivo e indica su autor.'); }
    if (!fs.existsSync(path.join(d, 'original.mp4'))) throw new Error('Ese enlace no tiene un video que se pueda descargar.');
    await acabar(r);
  })().catch(fallo(r));
  return r;
}
/** Para videos que ya estan en el equipo. "recibir" guarda el archivo en la ruta que se le da. */
export async function desdeArchivo(b, recibir) {
  const r = preparar({ ...b, permiso: b.permiso === 'true' }), f = path.join(dirReel(r), 'subido');
  r.autor = usuario(b.autor);
  try { fase(r, 'Recibiendo el archivo…'); await recibir(f); } catch (e) { fallo(r)(e); throw e; }
  (async () => {
    await ejecutar('ffmpeg', ['-y', '-v', 'error', '-i', f, '-map', '0:v:0', '-map', '0:a:0?', '-c', 'copy', path.join(dirReel(r), 'original.mp4')]);
    fs.rmSync(f, { force: true });
    await acabar(r);
  })().catch(fallo(r));
  return r;
}
export const buscarReel = (id) => estado.reels.find((x) => x.id === id);
export function borrar(r) {
  if (r.estado === 'trabajando') throw new Error('Espera a que termine.');
  fs.rmSync(dirReel(r), { recursive: true, force: true });
  estado.reels = estado.reels.filter((x) => x !== r); cambio();
}
