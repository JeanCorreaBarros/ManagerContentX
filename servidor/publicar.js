// Unico lugar del programa que habla con las redes. Los agentes no tienen acceso a este archivo:
// solo se llama cuando el dueño pulsa "Aprobar".
import { openAsBlob } from 'node:fs';
import fs from 'node:fs';
import path from 'node:path';
import { UPLOAD_POST, ZONA, DECLARAR_IA } from './config.js';

const API = 'https://api.upload-post.com/api';
export const conectado = () => Boolean(UPLOAD_POST.clave && UPLOAD_POST.usuario);

async function enviar(url, o) {
  try { return await fetch(url, o); }
  catch (e) { throw Object.assign(new Error(o.method === 'POST' ? `Se cortó la conexión con Upload-Post. Comprueba allí si el video salió antes de reintentar. (${e.message})` : `Sin conexión con Upload-Post: ${e.message}`), { dudoso: true }); }
}
async function pedir(ruta, opciones = {}) {
  const r = await enviar(API + ruta, { ...opciones, headers: { ...opciones.headers, Authorization: `Apikey ${UPLOAD_POST.clave}` }, signal: AbortSignal.timeout(opciones.method === 'POST' ? 900000 : 30000) });
  const texto = await r.text();
  let j; try { j = JSON.parse(texto); } catch { j = { message: texto.slice(0, 300) }; }
  if (!r.ok || j.success === false) throw new Error(`Upload-Post (${r.status}): ${j.message || j.error || 'error desconocido'}`);
  return j;
}
export const cuenta = () => pedir('/uploadposts/me');

export function camposPara(red, pub, { formato, duracion }) {
  const etiquetas = (pub.hashtags || []).map((h) => `#${String(h).replace(/[#\s]/g, '')}`);
  const conEtiquetas = [pub.descripcion, etiquetas.join(' ')].filter(Boolean).join('\n\n');
  const c = [['user', UPLOAD_POST.usuario], ['platform[]', red], ['async_upload', 'true']];
  if (pub.fecha) c.push(['scheduled_date', pub.fecha.length === 16 ? `${pub.fecha}:00` : pub.fecha], ['timezone', ZONA]);
  if (red === 'youtube') {
    c.push(['title', pub.titulo], ['youtube_description', conEtiquetas], ['privacyStatus', 'public'], ['containsSyntheticMedia', String(DECLARAR_IA)]);
    for (const h of pub.hashtags || []) c.push(['tags[]', String(h).replace(/^#/, '')]);
  } else if (red === 'instagram') {
    c.push(['title', conEtiquetas], ['media_type', 'REELS'], ['share_to_feed', 'true']);
  } else if (red === 'tiktok') {
    c.push(['title', conEtiquetas], ['privacy_level', 'PUBLIC_TO_EVERYONE'], ['post_mode', 'DIRECT_POST'], ['is_aigc', String(DECLARAR_IA)]);
  } else if (red === 'facebook') {
    c.push(['title', pub.titulo], ['facebook_description', conEtiquetas], ['facebook_media_type', formato === 'corto' && duracion <= 90 ? 'REELS' : 'VIDEO'], ['facebook_is_ai_generated', String(DECLARAR_IA)]);
    if (UPLOAD_POST.paginaFacebook) c.push(['facebook_page_id', UPLOAD_POST.paginaFacebook]);
  }
  return c;
}
export async function publicarEn(red, pub, { dir, formato, duracion, clave }) {
  const f = new FormData();
  for (const [k, v] of camposPara(red, pub, { formato, duracion })) f.append(k, v);
  f.append('video', await openAsBlob(path.join(dir, 'video.mp4'), { type: 'video/mp4' }), 'video.mp4');
  const mini = path.join(dir, 'miniatura', 'miniatura.jpg');
  const campo = { youtube: 'thumbnail', instagram: 'cover_image', facebook: 'facebook_thumbnail' }[red];
  if (campo && fs.existsSync(mini)) f.append(campo, await openAsBlob(mini, { type: 'image/jpeg' }), 'miniatura.jpg');
  const r = await pedir('/upload', { method: 'POST', body: f, headers: { 'Idempotency-Key': clave } });
  return { request_id: r.request_id, job_id: r.job_id };
}
export async function consultar({ request_id, job_id }) {
  const q = job_id ? `job_id=${encodeURIComponent(job_id)}` : `request_id=${encodeURIComponent(request_id)}`;
  return pedir(`/uploadposts/status?${q}`);
}
export async function metricas(redes) {
  const q = new URLSearchParams({ platforms: redes.join(',') });
  if (UPLOAD_POST.paginaFacebook) q.set('page_id', UPLOAD_POST.paginaFacebook);
  return pedir(`/analytics/${encodeURIComponent(UPLOAD_POST.usuario)}?${q}`);
}
