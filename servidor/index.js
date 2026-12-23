import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { spawn } from 'node:child_process';
import { RAIZ, CONTENIDO, PUERTO, DEMO, ZONA, carpeta, dentroDe } from './config.js';
import { EQUIPO } from './equipo.js';
import { estado, bus, buscar, cambio, guardar } from './estado.js';
import { perfilCanal } from './motor.js';
import * as prod from './produccion.js';
import * as oficina from './oficina.js';
import * as publicar from './publicar.js';
import * as uplika from './uplika.js';
import * as cuentas from './cuentas.js';
import { conexion } from './claude.js';
import * as series from './series.js';
import * as historias from './historias.js';
import * as reels from './reels.js';

const TIPOS = { html: 'text/html', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', mp4: 'video/mp4', webm: 'video/webm', mp3: 'audio/mpeg', woff2: 'font/woff2', json: 'text/plain', md: 'text/plain', txt: 'text/plain' };
const HOSTS = new Set([`localhost:${PUERTO}`, `127.0.0.1:${PUERTO}`]);

async function cuerpo(req) {
  let t = '';
  for await (const c of req) { t += c; if (t.length > 1e6) throw new Error('Demasiado texto.'); }
  return t ? JSON.parse(t) : {};
}
function servir(req, res, archivo, { ajeno = false } = {}) {
  let s; try { s = fs.statSync(archivo); } catch { /* no existe */ }
  if (!s?.isFile()) return responder(res, 404, { error: 'No existe.' });
  const ext = path.extname(archivo).slice(1).toLowerCase();
  // Lo que crean los agentes nunca se ejecuta en esta pagina: el HTML se muestra como texto.
  const tipo = ajeno && ['html', 'js', 'css'].includes(ext) ? 'text/plain' : TIPOS[ext] || 'application/octet-stream';
  const h = { 'Content-Type': /^text/.test(tipo) ? `${tipo}; charset=utf-8` : tipo, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache', 'Accept-Ranges': 'bytes' };
  if (ajeno) h['Content-Security-Policy'] = "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; media-src 'self'";
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  let ini = 0, fin = s.size - 1, codigo = 200;
  if (m && (m[1] || m[2])) {
    if (m[1]) { ini = +m[1]; if (m[2]) fin = Math.min(+m[2], fin); } else ini = Math.max(0, s.size - +m[2]);
    if (ini > fin) { res.writeHead(416, { 'Content-Range': `bytes */${s.size}` }); return res.end(); }
    codigo = 206; h['Content-Range'] = `bytes ${ini}-${fin}/${s.size}`;
  }
  h['Content-Length'] = Math.max(0, fin - ini + 1);
  res.writeHead(codigo, h);
  if (!s.size) return res.end();
  pipeline(fs.createReadStream(archivo, { start: ini, end: fin }), res).catch(() => {});
}
function responder(res, codigo, j) { res.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(j)); }
const pedirProd = (id) => { const p = buscar(id); if (!p) throw new Error('No encuentro esa producción.'); return p; };
const pedirRef = (id) => { const r = estado.referencias.find((x) => x.id === id); if (!r) throw new Error('No encuentro esa referencia.'); return r; };
const pedirCuenta = (id) => { const c = estado.cuentas.find((x) => x.id === id); if (!c) throw new Error('No encuentro esa cuenta.'); return c; };
const pedirHistoria = (id) => { const h = historias.buscarHistoria(id); if (!h) throw new Error('No encuentro esa historia.'); return h; };
const pedirReel = (id) => { const r = reels.buscarReel(id); if (!r) throw new Error('No encuentro ese Reel.'); return r; };
const pedirSerie = (id) => { const s = series.buscarSerie(id); if (!s) throw new Error('No encuentro esa serie.'); return s; };
const ocupados = () => estado.producciones.filter((p) => ['en_curso', 'publicando'].includes(p.estado)).length + estado.reels.filter((r) => r.estado === 'trabajando').length || Object.values(estado.agentes).filter((a) => a.estado !== 'libre').length;
const leer = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };

const acciones = {
  'POST /api/producciones': async (_, b) => ({ id: prod.crear(b).id }),
  'POST /api/producciones/:id/iniciar': (id) => prod.iniciar(pedirProd(id)),
  'POST /api/producciones/:id/detener': (id) => prod.detener(pedirProd(id)),
  'POST /api/producciones/:id/descartar': (id) => prod.descartar(pedirProd(id)),
  'POST /api/producciones/:id/cambios': async (id, b) => {
    const p = pedirProd(id);
    const trabajo = prod.pedirCambios(p, b.texto);
    trabajo.catch((e) => { p.error = e.message; cambio(); });
    await Promise.race([trabajo, new Promise((r) => setTimeout(r, 150))]);
  },
  'POST /api/producciones/:id/aprobar': async (id, b) => {
    const p = pedirProd(id);
    const envio = prod.aprobar(p, b.redes);
    envio.catch((e) => { if (p.estado === 'publicando') { p.estado = 'esperando_aprobacion'; p.error = e.message; cambio(); } });
    // Responde cuando empieza el envio, para que cualquier aviso previo llegue a la pantalla.
    const antes = p.estado; let t;
    await Promise.race([envio, new Promise((r) => { t = setInterval(() => p.estado !== antes && r(), 50); })]).finally(() => clearInterval(t));
  },
  'GET /api/producciones/:id': (id) => {
    const p = pedirProd(id), d = prod.dirDe(p);
    if (p.estado === 'esperando_aprobacion') { series.alTerminar(p); cambio(); }
    let publicacion = null, guion = null;
    try { publicacion = JSON.parse(leer(path.join(d, 'publicacion.json'))); } catch { /* aun no existe */ }
    try { guion = JSON.parse(leer(path.join(d, 'guion.json'))); } catch { /* aun no existe */ }
    return { publicacion, guion, brief: leer(path.join(d, 'brief.md')), investigacion: leer(path.join(d, 'investigacion.md')), video: fs.existsSync(path.join(d, 'video.mp4')), miniatura: fs.existsSync(path.join(d, 'miniatura', 'miniatura.jpg')) };
  },
  'POST /api/referencias': async (_, b) => { if (!b.url) throw new Error('Pega un enlace.'); return { id: oficina.agregarReferencia({ url: b.url, nota: b.nota }).id }; },
  'POST /api/referencias/:id/estudiar': (id) => { oficina.estudiar(pedirRef(id)).catch(() => {}); },
  'GET /api/referencias/:id': (id) => ({ informe: leer(carpeta('referencias', pedirRef(id).id, 'informe.md')) }),
  'POST /api/cuentas': async (_, b) => ({ id: cuentas.agregarCuenta(b).id }),
  'POST /api/cuentas/:id/actualizar': (id) => { const c = pedirCuenta(id); if (c.fase) throw new Error('Nico ya está con esa cuenta.'); cuentas.estudiarCuenta(c); },
  'GET /api/cuentas/:id': (id) => { const c = pedirCuenta(id); return { videos: cuentas.videosDe(c).map(({ descripcion, portada, ...v }) => v), informe: leer(path.join(cuentas.dirCuenta(c), 'informe.md')) }; },
  'POST /api/series': async (_, b) => ({ id: series.crearSerie(b).id }),
  'POST /api/series/:id/empezar': (id) => series.empezar(pedirSerie(id)),
  'POST /api/series/:id/pausar': (id) => series.pausar(pedirSerie(id)),
  'POST /api/series/:id/mas': (id) => { const s = pedirSerie(id); if (['planeando', 'activa', 'plan'].includes(s.estado)) throw new Error('Termina primero el lote actual.'); series.planear(s); },
  'POST /api/series/:id/item': (id, b) => series.editarItem(pedirSerie(id), b.n, b),
  'POST /api/historias': async (_, b) => ({ id: historias.crearHistoria(b).id }),
  'POST /api/historias/:id/estado': (id, b) => historias.cambiarEstado(pedirHistoria(id), b.accion),
  'POST /api/historias/:id/decidir': (id, b) => historias.decidir(pedirHistoria(id), b.clave),
  'POST /api/historias/:id/contar': (id, b) => historias.contarYa(pedirHistoria(id), b.texto),
  'POST /api/reels': (_, b) => ({ id: reels.descargar(b).id }),
  'POST /api/reels/:id/subir': async (id, b) => { const r = pedirReel(id); return { id: (await prod.crearDeReel(r, path.join(reels.dirReel(r), 'final.mp4'), b)).id }; },
  'POST /api/reels/:id/borrar': (id) => reels.borrar(pedirReel(id)),
  'POST /api/reunion': () => oficina.reunion(),
  'POST /api/chat': (_, b) => { if (!String(b.texto || '').trim()) throw new Error('Escribe un mensaje.'); oficina.hablar(b.para, b.texto); },
  // Las usa la app de escritorio (app/ManagerContentX.cs) para saber si la oficina esta encendida y para apagarla.
  'GET /api/app': () => ({ app: 'ManagerContentX', pid: process.pid, demo: DEMO, trabajando: ocupados() }),
  'POST /api/apagar': () => {
    if (estado.producciones.some((p) => p.estado === 'publicando')) throw new Error('Se está publicando un video. Espera a que termine.');
    for (const p of estado.producciones) if (p.estado === 'en_curso') prod.detener(p);
    setTimeout(() => { guardar(); process.exit(0); }, 1200);
  },
  'GET /api/ajustes': async () => {
    return { claude: DEMO ? null : await conexion(), perfil: perfilCanal(), carpeta: CONTENIDO, musica: fs.readdirSync(carpeta('musica')).filter((f) => /\.(mp3|m4a|wav|ogg)$/i.test(f)) };
  },
  'GET /api/uplika': () => publicar.resumen(),
  'GET /api/uplika/tiktok': async () => ({ niveles: publicar.conectado() ? await publicar.privacidadTikTok() : [] }),
  'POST /api/uplika/conectar': async () => ({ url: await uplika.conectar() }),
  'POST /api/uplika/desconectar': async () => uplika.desconectar(),
  'POST /api/uplika/elegir': (_, b) => uplika.elegir(String(b.red), String(b.id)),
  'POST /api/perfil': async (_, b) => { fs.writeFileSync(path.join(CONTENIDO, 'perfil-canal.md'), String(b.texto || '').slice(0, 8000)); },
  'GET /api/aprendizajes': () => ({ texto: leer(carpeta('aprendizajes', 'aprendizajes.md')) }),
  'POST /api/abrir-carpeta': async (_, b) => {
    const d = b.id ? prod.dirDe(pedirProd(b.id)) : b.reel ? reels.dirReel(pedirReel(b.reel)) : CONTENIDO;
    const cmd = { win32: 'explorer.exe', darwin: 'open' }[process.platform] || 'xdg-open';
    spawn(cmd, [d], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
  },
};

const servidor = http.createServer(async (req, res) => {
  try {
    if (!HOSTS.has(req.headers.host)) return responder(res, 403, { error: 'Acceso solo desde este equipo.' });
    const url = new URL(req.url, `http://${req.headers.host}`), ruta = decodeURIComponent(url.pathname);
    // Otra pagina abierta en el navegador no puede dar ordenes a la oficina.
    if (req.method !== 'GET' && (req.headers['x-oficina'] !== '1' || (req.headers.origin && !HOSTS.has(req.headers.origin.replace('http://', ''))))) return responder(res, 403, { error: 'Petición no permitida.' });
    if (ruta === '/api/eventos') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      const enviar = (e) => res.write(`data: ${JSON.stringify(e)}\n\n`);
      enviar({ tipo: 'inicio', estado, equipo: EQUIPO.map(({ rol, ...a }) => a), pasos: prod.PASOS, demo: DEMO, zona: ZONA, conectado: publicar.conectado() });
      bus.on('evento', enviar);
      const latido = setInterval(() => res.write(': \n\n'), 25000);
      return req.on('close', () => { bus.off('evento', enviar); clearInterval(latido); });
    }
    if (ruta === '/api/referencias/archivo' && req.method === 'POST') {
      const nombre = path.basename(url.searchParams.get('nombre') || '').replace(/[^\p{L}\p{N}._ -]/gu, '_');
      if (!/\.(mp4|mov|webm|mkv|m4v|png|jpe?g|webp|gif|pdf|txt|md|csv|mp3|wav)$/i.test(nombre)) throw new Error('Ese tipo de archivo no se admite.');
      if (Number(req.headers['content-length']) > 1e9) throw new Error('Máximo 1 GB por archivo.');
      const r = oficina.agregarReferencia({ nombre, nota: url.searchParams.get('nota') || '' });
      const destino = carpeta('referencias', r.id, nombre);
      await pipeline(req, fs.createWriteStream(destino));
      oficina.prepararArchivo(r, destino);
      return responder(res, 200, { id: r.id });
    }
    if (ruta === '/api/reels/archivo' && req.method === 'POST') {
      if (Number(req.headers['content-length']) > 1e9) throw new Error('Máximo 1 GB por archivo.');
      const r = await reels.desdeArchivo(Object.fromEntries(url.searchParams), (f) => pipeline(req, fs.createWriteStream(f)));
      return responder(res, 200, { id: r.id });
    }
    if (ruta === '/uplika/vuelta' && req.method === 'GET') {
      let error = ''; try { await uplika.volver(url.searchParams); } catch (e) { error = e.message; }
      res.writeHead(302, { Location: `/#uplika${error ? `=${encodeURIComponent(error)}` : ''}`, 'Referrer-Policy': 'no-referrer' }); return res.end();
    }
    if (ruta.startsWith('/api/')) {
      const m = /^\/api\/(producciones|referencias|cuentas|series|historias|reels)\/([\w-]+)(\/[a-z]+)?$/.exec(ruta);
      const fn = acciones[`${req.method} ${ruta}`] || (m && acciones[`${req.method} /api/${m[1]}/:id${m[3] || ''}`]);
      if (!fn) return responder(res, 404, { error: 'No existe.' });
      const r = await fn(m?.[2], req.method === 'POST' ? await cuerpo(req) : {});
      return responder(res, 200, r || { ok: true });
    }
    if (req.method !== 'GET') return responder(res, 405, { error: 'No permitido.' });
    if (ruta.startsWith('/contenido/')) {
      const f = path.join(CONTENIDO, ruta.slice(11));
      return dentroDe(CONTENIDO, f) ? servir(req, res, f, { ajeno: true }) : responder(res, 403, { error: 'No permitido.' });
    }
    if (ruta.startsWith('/fuentes/')) return servir(req, res, path.join(RAIZ, 'node_modules/@fontsource/jersey-15/files', path.basename(ruta)));
    const f = path.join(RAIZ, 'publico', ruta === '/' ? 'index.html' : ruta);
    return dentroDe(path.join(RAIZ, 'publico'), f) ? servir(req, res, f) : responder(res, 403, { error: 'No permitido.' });
  } catch (e) {
    if (!res.headersSent) responder(res, 400, { error: e.message }); else res.end();
  }
});
servidor.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `La oficina ya está abierta en http://localhost:${PUERTO}` : e.message); process.exit(1); });
servidor.listen(PUERTO, '127.0.0.1', () => {
  const dir = `http://localhost:${PUERTO}`;
  console.log(`\n  Oficina abierta${DEMO ? ' (MODO DEMO)' : ''}: ${dir}\n  Para cerrarla pulsa Ctrl+C.\n`);
  if (process.argv.includes('--abrir') && process.platform === 'win32') spawn('explorer.exe', [dir], { detached: true, stdio: 'ignore' }).unref();
});
setInterval(() => { try { series.avanzar(); } catch (e) { console.error('Series:', e.message); } }, 3000);
setInterval(() => historias.vigilar().catch((e) => console.error('Historias:', e.message)), DEMO ? 3000 : 60000);
setInterval(() => prod.comprobarEnvios().catch(() => {}), 60000);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { guardar(); process.exit(0); });
