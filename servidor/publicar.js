// Unico lugar del programa que publica, por medio de Uplika. Los agentes no tienen acceso a este archivo:
// publicarEn solo se llama cuando el dueño pulsa "Aprobar".
import fs from 'node:fs';
import path from 'node:path';
import { DECLARAR_IA, REDES } from './config.js';
import * as uplika from './uplika.js';

export const conectado = uplika.conectado;
const NOMBRE = { youtube: 'YouTube', instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook' };

/** Lo que ve el dueño en Cuentas: cada red con sus cuentas enlazadas. */
export async function resumen() {
  if (!conectado()) return { conectado: false };
  try {
    const l = await uplika.cuentas(true), redes = {};
    for (const red of REDES) redes[red] = { cuentas: l.filter((c) => c.red === red), elegida: (await uplika.cuentaDe(red))?.id || null };
    return { conectado: true, redes };
  } catch (e) { return { conectado: conectado(), error: e.message }; }
}
/** TikTok obliga a que una persona elija quien ve cada video; estas son las opciones de su cuenta. */
export async function privacidadTikTok() {
  const c = await uplika.cuentaDe('tiktok');
  if (!c) return [];
  const niveles = [], mira = (x) => { if (Array.isArray(x)) x.forEach((y) => (typeof y === 'string' ? /^[A-Z_]+$/.test(y) && /(EVERYONE|FRIENDS|CREATOR|SELF_ONLY)$/.test(y) && niveles.push(y) : mira(y))); else if (x && typeof x === 'object') Object.values(x).forEach(mira); };
  mira(await uplika.llamar('get_publish_options', { accountId: c.id }));
  return [...new Set(niveles)];
}
/** Avisa antes de enviar nada si alguna red no puede publicar. */
export async function comprobar(redes, { duracion }) {
  for (const red of Object.keys(redes)) {
    const c = await uplika.cuentaDe(red);
    if (!c) throw new Error(`Enlaza (o elige) tu cuenta de ${NOMBRE[red]} en Cuentas, o quita esa red.`);
    if (!c.activa) throw new Error(`Tu cuenta de ${NOMBRE[red]} necesita volver a enlazarse en Cuentas.`);
    if (red === 'facebook' && duracion > 90) throw new Error('Uplika solo publica en Facebook videos de hasta 90 segundos. Quita esa red.');
    if (red === 'tiktok' && !(await privacidadTikTok()).includes(redes.tiktok.privacidad)) throw new Error('Elige quién puede ver el video en TikTok.');
  }
}
export function opcionesPara(red, pub, { formato, portada }) {
  const etiquetas = (pub.hashtags || []).map((h) => String(h).replace(/[#\s]/g, '')).filter(Boolean), titulo = pub.titulo.replace(/[<>]/g, '');
  const texto = [pub.descripcion, etiquetas.map((h) => `#${h}`).join(' ')].filter(Boolean).join('\n\n');
  const o = {
    youtube: { title: titulo, tags: etiquetas, privacyStatus: 'public', ...(DECLARAR_IA && { containsSyntheticMedia: true }), ...(formato === 'largo' && portada && { thumbnailMediaId: portada }) },
    instagram: { contentType: 'reel', shareToFeed: true, ...(DECLARAR_IA && { isAiGenerated: true }), ...(portada && { coverMediaId: portada }) },
    tiktok: { privacyLevel: pub.privacidad, ...(DECLARAR_IA && { isAigc: true }) },
    facebook: { contentType: 'reel', title: titulo },
  }[red];
  return { content: texto, options: { [red]: o } };
}
const idDe = (r) => r.id || r.postId || r.post?.id || r.data?.id;
/** clave identifica el envio: si un intento quedo en duda, se busca en Uplika antes de repetirlo. */
export async function publicarEn(red, pub, { dir, formato, duracion, clave, reintento, cuando }) {
  const c = await uplika.cuentaDe(red);
  if (!c) throw new Error(`No hay una cuenta de ${NOMBRE[red]} enlazada.`);
  if (reintento) {
    const r = await uplika.llamar('list_posts', { limit: 100 }), ya = (r.data || r.posts || []).find((x) => x.batchId === clave);
    if (ya) return { id: idDe(ya), cuenta: c.id };
  }
  const ia = DECLARAR_IA ? { aiGenerated: true } : {}, mini = path.join(dir, 'miniatura', 'miniatura.jpg');
  const usaPortada = red === 'instagram' || (red === 'youtube' && formato === 'largo');
  const video = await uplika.subir(path.join(dir, 'video.mp4'), 'video/mp4', { durationMs: Math.round(duracion * 1000) || undefined, ...ia });
  const portada = usaPortada && fs.existsSync(mini) && fs.statSync(mini).size < (red === 'youtube' ? 2e6 : 8e6) ? await uplika.subir(mini, 'image/jpeg', ia) : null;
  const r = await uplika.llamar('publish', { ...opcionesPara(red, pub, { formato, portada }), accountIds: [c.id], mediaIds: [video], batchId: clave, ...(cuando && { scheduledAt: new Date(cuando).toISOString() }) });
  const id = idDe(r);
  if (!id) throw Object.assign(new Error('Uplika aceptó el envío, pero no dio su número. Mira en Uplika si salió antes de reintentar.'), { dudoso: true });
  return { id, cuenta: c.id };
}
export function leerEstado(r) {
  const p = r.post || (r.data && !Array.isArray(r.data) ? r.data : r), t = p.targets?.[0] || {}, estado = t.status || p.status;
  if (estado === 'published') return { estado: 'publicado', url: t.url || t.permalink || null, post_id: t.externalId || null, publicado: Date.parse(t.publishedAt || p.publishedAt) || Date.now() };
  if (['failed', 'cancelled', 'canceled', 'draft'].includes(estado)) return { estado: 'error', error: String(t.errorMessage || t.error?.message || t.message || t.reason || t.errorCode || (estado === 'failed' ? 'la red lo rechazó' : 'se canceló en Uplika')).slice(0, 300) };
  return null;
}
export const consultar = async (envio) => leerEstado(await uplika.llamar('get_post', { id: envio.id }));

export function leerComentarios(red, r) {
  const raiz = r.replies || r.data || r.items || r.comments;
  if (!Array.isArray(raiz)) throw new Error('Uplika no devolvió los comentarios');
  const todos = [], mira = (l) => { for (const c of l) { todos.push(c); for (const k of ['replies', 'children']) if (Array.isArray(c[k])) mira(c[k]); } };
  mira(raiz);
  const buenos = todos.filter((c) => !(c.isOwn || c.isMine || c.own)).map((c) => {
    const a = typeof c.author === 'object' && c.author ? c.author : {}, texto = c.text ?? c.content ?? c.message;
    return { red, id: String(c.id), usuario: String(a.id || c.authorId || a.handle || a.username || c.authorHandle || c.username || c.handle || (typeof c.author === 'string' && c.author) || c.id), texto: String(texto ?? '').slice(0, 1000), sin: texto === undefined, t: c.createdAt || c.timestamp || c.publishedAt || null };
  });
  if (buenos.length && buenos.every((c) => c.sin)) throw new Error('no entiendo el formato de los comentarios');
  return buenos.filter((c) => c.texto).map(({ sin, ...c }) => c);
}
export const LEE_COMENTARIOS = (red) => red !== 'tiktok'; // TikTok no lo permite a ningun programa de este tipo
export async function comentarios(red, envio) {
  const r = await uplika.llamar('list_replies', { id: envio.id, accountId: envio.cuenta });
  return { lista: leerComentarios(red, r), incompleto: r.truncated === true || r.data?.truncated === true };
}
export const metricas = (envio) => uplika.llamar('get_insights', { id: envio.id, accountId: envio.cuenta });
