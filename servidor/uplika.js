// Conector de Uplika (https://uplika.com) por MCP. El dueño autoriza en su navegador; aqui no hay claves.
// Solo lo usa publicar.js. Los agentes no lo reciben ni pueden leer datos/uplika.json.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { openAsBlob } from 'node:fs';
import { auth } from '@modelcontextprotocol/sdk/client/auth.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { DATOS, DEMO, PUERTO } from './config.js';

// Solo las pruebas cambian la direccion, y unicamente a este mismo equipo.
const prueba = process.env.UPLIKA_PRUEBA, local = /^http:\/\/127\.0\.0\.1:\d+\//.test(prueba || '');
const SERVIDOR = new URL(local ? prueba : 'https://api.uplika.com/mcp');
const PERMISOS = 'accounts:read posts:read posts:write offline_access';
const archivo = path.join(DATOS, 'uplika.json');
let d = {}; try { d = JSON.parse(fs.readFileSync(archivo, 'utf8')); } catch { /* sin conectar */ }
const guardar = () => { fs.writeFileSync(`${archivo}.tmp`, JSON.stringify(d), { mode: 0o600 }); fs.renameSync(`${archivo}.tmp`, archivo); };

export const conectado = () => !DEMO && Boolean(d.tokens);
let pendiente = null; // autorizacion a medias: { estado, verificador, url }
const permiso = (interactivo) => ({
  get redirectUrl() { return `http://localhost:${PUERTO}/uplika/vuelta`; },
  get clientMetadata() { return { client_name: 'ManagerContentX', redirect_uris: [this.redirectUrl], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none', scope: PERMISOS }; },
  state: () => pendiente?.estado || randomUUID(),
  clientInformation: () => d.cliente, saveClientInformation: (c) => { d.cliente = c; guardar(); },
  tokens: () => (interactivo ? undefined : d.tokens), saveTokens: (t) => { d.tokens = t; guardar(); },
  redirectToAuthorization: (u) => { if (interactivo) pendiente.url = String(u); },
  saveCodeVerifier: (v) => { if (interactivo) pendiente.verificador = v; }, codeVerifier: () => pendiente?.verificador,
  invalidateCredentials: (que) => { if (que === 'all' || que === 'tokens') delete d.tokens; if (que === 'all' || que === 'client') delete d.cliente; guardar(); },
});
/** Devuelve la direccion donde el dueño autoriza la conexion. */
export async function conectar() {
  if (DEMO) throw new Error('En modo demo no se enlazan cuentas. Cierra la demo y abre INICIAR.bat.');
  pendiente = { estado: randomUUID(), vence: Date.now() + 15 * 60000 };
  await auth(permiso(true), { serverUrl: SERVIDOR, scope: PERMISOS });
  if (!pendiente.url || !(local || /^https:\/\/([\w-]+\.)*uplika\.com\//.test(pendiente.url))) throw new Error('Uplika no devolvió una página de autorización válida.');
  return pendiente.url;
}
export async function volver(q) {
  const p = pendiente;
  if (!p || p.vence < Date.now() || q.get('state') !== p.estado) throw new Error('Esta autorización caducó. Vuelve a pulsar Conectar Uplika.');
  if (q.get('error') || !q.get('code')) { pendiente = null; throw new Error('No se autorizó la conexión con Uplika.'); }
  await auth(permiso(true), { serverUrl: SERVIDOR, authorizationCode: q.get('code'), scope: PERMISOS });
  pendiente = null; cliente = null;
}
export function desconectar() { d = { cliente: d.cliente }; cliente = null; guardar(); }

let cliente = null, cola = Promise.resolve();
async function abrir() {
  if (cliente) return cliente;
  const c = new Client({ name: 'ManagerContentX', version: '1.0.0' });
  await c.connect(new StreamableHTTPClientTransport(SERVIDOR, { authProvider: permiso(false) }));
  return (cliente = c);
}
/** Las llamadas van de una en una: el permiso se renueva solo y dos renovaciones a la vez lo anularian. */
export function llamar(herramienta, datos = {}) {
  const r = cola.then(() => llamada(herramienta, datos));
  cola = r.catch(() => {});
  return r;
}
async function llamada(name, args, intento = 0) {
  if (!conectado()) throw new Error('Uplika no está conectado. Conéctalo en Cuentas.');
  let r;
  try { r = await (await abrir()).callTool({ name, arguments: args }, undefined, { timeout: 90000 }); }
  catch (e) {
    cliente = null;
    if (e.name === 'UnauthorizedError' || /unauthori|authorization required|invalid_grant/i.test(e.message)) { delete d.tokens; guardar(); throw new Error('El permiso de Uplika caducó. Vuelve a conectarlo en Cuentas.'); }
    throw Object.assign(new Error(`Se cortó la conexión con Uplika: ${e.message}`), { dudoso: true });
  }
  const t = (r.content || []).filter((c) => c.type === 'text').map((c) => c.text);
  let j = r.structuredContent;
  for (const x of j ? [] : t) { try { j = JSON.parse(x); break; } catch { /* texto suelto */ } }
  const mal = j?.error || (r.isError && (j || { message: t.join(' ') }));
  if (mal) {
    if (mal.code === 'server_restarting' && intento < 2) { await new Promise((ok) => setTimeout(ok, Math.min(Number(mal.retryAfterSeconds || j.retryAfterSeconds) || 10, 60) * 1000)); return llamada(name, args, intento + 1); }
    throw Object.assign(new Error(`Uplika: ${String(mal.message || mal.code || mal).slice(0, 300)}`), { codigo: mal.code, datos: mal });
  }
  if (!j) throw new Error('Uplika respondió algo que no entiendo.');
  return j;
}
export async function subir(ruta, tipo, extra = {}) {
  const m = await llamar('media_presign', { fileName: path.basename(ruta), contentType: tipo, bytes: fs.statSync(ruta).size, ...extra }), x = m.data || m;
  if (!x.id || !(local || /^https:/.test(x.uploadUrl))) throw new Error('Uplika no dio un lugar donde subir el archivo.');
  const r = await fetch(x.uploadUrl, { method: 'PUT', headers: { 'Content-Type': x.contentType || tipo }, body: await openAsBlob(ruta, { type: tipo }), signal: AbortSignal.timeout(900000) }).catch((e) => { throw new Error(`No se pudo subir ${path.basename(ruta)}: ${e.message}`); });
  if (!r.ok) throw new Error(`No se pudo subir ${path.basename(ruta)} (${r.status}).`);
  await llamar('media_complete', { id: x.id });
  return x.id;
}

// ---------- Cuentas enlazadas ----------
let guardadas = { t: 0 };
export async function cuentas(fresco) {
  if (!fresco && Date.now() - guardadas.t < 20000) return guardadas.l;
  const r = await llamar('list_accounts'), l = r.data || r.accounts;
  if (!Array.isArray(l)) throw new Error('Uplika no devolvió la lista de cuentas.');
  guardadas = { t: Date.now(), l: l.map((c) => ({ id: String(c.id), red: c.platform, nombre: c.handle || c.displayName || c.id, activa: c.status === 'active' && !['expired', 'revoked'].includes(c.health) && !c.publishMissing?.length, aviso: c.health === 'expiring' ? `El permiso vence en ${c.expiresInDays} días` : '' })) };
  return guardadas.l;
}
/** Cuenta con la que se publica en una red: la elegida o, si solo hay una, esa. */
export async function cuentaDe(red, fresco) {
  const l = (await cuentas(fresco)).filter((c) => c.red === red);
  return l.find((c) => c.id === d.elegidas?.[red]) || (l.length === 1 ? l[0] : null);
}
export async function elegir(red, id) {
  if (!(await cuentas()).some((c) => c.red === red && c.id === id)) throw new Error('No encuentro esa cuenta.');
  d.elegidas = { ...d.elegidas, [red]: id }; guardar();
}
