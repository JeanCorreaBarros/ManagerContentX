// Voz, imagen y video. Todo se procesa en este equipo, salvo la voz (servicio de Microsoft Edge).
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import puppeteer from 'puppeteer-core';
import { build } from 'esbuild';
import { CONTENIDO, RAIZ, dentroDe } from './config.js';

export const TAMANOS = { corto: [1080, 1920], largo: [1920, 1080] };

export function ejecutar(cmd, args, { cwd } = {}) {
  return new Promise((ok, mal) => {
    const p = spawn(cmd, args, { windowsHide: true, cwd });
    let sale = '', err = '';
    p.stdout.on('data', (d) => (sale += d));
    p.stderr.on('data', (d) => (err = (err + d).slice(-4000)));
    p.on('error', (e) => mal(new Error(e.code === 'ENOENT' ? `Falta instalar ${cmd}.` : e.message)));
    p.on('close', (c) => (c === 0 ? ok(sale) : mal(new Error(`${cmd} falló: ${err.slice(-700)}`))));
  });
}
export async function duracionDe(archivo) {
  return Number(await ejecutar('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', archivo]));
}

// ---------- Voz ----------
let voces;
export async function listarVoces(idioma = 'es') {
  voces ??= await new MsEdgeTTS().getVoices();
  return voces.filter((v) => v.Locale.toLowerCase().startsWith(idioma.toLowerCase()))
    .map((v) => ({ voz: v.ShortName, genero: v.Gender, acento: v.Locale }));
}
const escaparXml = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function hablar(texto, voz, opciones, salida) {
  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata(voz, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3, { wordBoundaryEnabled: true });
    const { audioStream, metadataStream } = tts.toStream(escaparXml(texto), opciones);
    const audio = [], meta = [];
    const lee = (s, a) => new Promise((ok, mal) => { s.on('data', (d) => a.push(Buffer.from(d))); s.on('end', ok); s.on('close', ok); s.on('error', mal); });
    await Promise.all([lee(audioStream, audio), metadataStream && lee(metadataStream, meta)]);
    if (!audio.length) throw new Error('El servicio de voz no devolvió audio.');
    await fsp.writeFile(salida, Buffer.concat(audio));
    return leerPalabras(meta.map(String).join(''));
  } finally { tts.close(); }
}
// El servicio devuelve varios objetos JSON seguidos; los separamos contando llaves fuera de comillas.
export function leerPalabras(crudo) {
  const palabras = [];
  let nivel = 0, ini = 0, cadena = false;
  for (let i = 0; i < crudo.length; i++) {
    const c = crudo[i];
    if (cadena) { if (c === '\\') i++; else if (c === '"') cadena = false; continue; }
    if (c === '"') cadena = true;
    else if (c === '{') { if (!nivel++) ini = i; }
    else if (c === '}' && !--nivel) {
      for (const m of JSON.parse(crudo.slice(ini, i + 1)).Metadata || []) {
        if (m.Type !== 'WordBoundary') continue;
        palabras.push({ texto: m.Data.text.Text, inicio: m.Data.Offset / 1e7, fin: (m.Data.Offset + m.Data.Duration) / 1e7 });
      }
    }
  }
  return palabras;
}

const PAUSA = 0.25;
export async function generarVoz(dir, { voz, velocidad = 0, tono = 0 }) {
  if (!/^[a-z]{2,3}-[A-Za-z0-9-]+Neural$/.test(voz)) throw new Error('Voz no válida; usa listar_voces.');
  const guion = JSON.parse(await fsp.readFile(path.join(dir, 'guion.json'), 'utf8'));
  await fsp.mkdir(path.join(dir, 'voz'), { recursive: true });
  const signo = (n, u) => `${n < 0 ? '-' : '+'}${Math.abs(Math.round(n))}${u}`;
  const opciones = { rate: signo(velocidad, '%'), pitch: signo(tono, 'Hz') };
  let t = 0;
  const escenas = [], archivos = [];
  for (const [i, e] of guion.escenas.entries()) {
    const f = path.join(dir, 'voz', `escena-${String(i + 1).padStart(2, '0')}.mp3`);
    const palabras = await hablar(e.narracion, voz, opciones, f);
    const d = await duracionDe(f);
    escenas.push({ id: e.id ?? i + 1, inicio: t, fin: t + d + PAUSA, narracion: e.narracion,
      palabras: palabras.map((p) => ({ texto: p.texto, inicio: t + p.inicio, fin: t + p.fin })) });
    t += d + PAUSA;
    archivos.push(f);
  }
  const filtro = archivos.map((_, i) => `[${i}:a]apad=pad_dur=${PAUSA}[a${i}]`).join(';') + ';' +
    archivos.map((_, i) => `[a${i}]`).join('') + `concat=n=${archivos.length}:v=0:a=1,loudnorm=I=-15:TP=-1.5:LRA=11,aresample=48000[s]`;
  await ejecutar('ffmpeg', ['-y', '-v', 'error', ...archivos.flatMap((f) => ['-i', f]), '-filter_complex', filtro, '-map', '[s]', '-b:a', '192k', path.join(dir, 'voz', 'narracion.mp3')]);
  const tiempos = { voz, velocidad, tono, duracion: Number(t.toFixed(3)), escenas };
  await fsp.writeFile(path.join(dir, 'voz', 'tiempos.json'), JSON.stringify(tiempos, null, 1));
  return tiempos;
}

// ---------- Navegador invisible para dibujar ----------
const NAVEGADORES = [process.env.NAVEGADOR,
  'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'];

let tres;
/** Three.js en un solo script, para que las paginas sin red puedan hacer 3D. */
const tresD = () => (tres ??= build({ stdin: { contents: "export * from 'three'", resolveDir: RAIZ }, bundle: true, format: 'iife', globalName: 'THREE', minify: true, write: false }).then((r) => `${r.outputFiles[0].text};window.THREE=THREE;`));
const usa3D = async (html) => { const t = await fsp.readFile(html, 'utf8'); return /\bTHREE\b|modelos\.js/.test(t); };

async function conPagina(html, [ancho, alto], datos, fn) {
  const exe = NAVEGADORES.find((r) => r && fs.existsSync(r));
  if (!exe) throw new Error('Necesito Chrome o Edge instalado para dibujar el video.');
  const nav = await puppeteer.launch({ executablePath: exe, headless: true,
    // Sin red: lo que escriben los agentes no puede llamar a ningun sitio.
    args: ['--host-resolver-rules=MAP * ~NOTFOUND', '--hide-scrollbars', '--mute-audio', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--force-color-profile=srgb'] });
  try {
    const pag = await nav.newPage();
    const errores = [];
    pag.on('pageerror', (e) => errores.push(String(e.message || e)));
    await pag.setViewport({ width: ancho, height: alto });
    await pag.setRequestInterception(true);
    pag.on('request', (r) => {
      const u = r.url();
      let bien = u.startsWith('data:') || u.startsWith('blob:');
      if (u.startsWith('file:')) { try { bien = dentroDe(CONTENIDO, fileURLToPath(u)); } catch { bien = false; } }
      if (bien) r.continue(); else { errores.push(`Recurso bloqueado: ${u.slice(0, 120)}`); r.abort(); }
    });
    await pag.evaluateOnNewDocument((d) => { window.DATOS = d; }, datos);
    if (await usa3D(html)) await pag.evaluateOnNewDocument(await tresD());
    await pag.goto(pathToFileURL(html).href, { waitUntil: 'load', timeout: 30000 });
    await pag.evaluate(() => document.fonts.ready.then(() => true));
    return await fn(pag, errores);
  } finally { await nav.close(); }
}
export async function dibujarImagen(html, salida, tamano) {
  return conPagina(html, tamano, {}, async (pag, errores) => {
    await fsp.mkdir(path.dirname(salida), { recursive: true });
    await pag.screenshot({ path: salida, type: 'jpeg', quality: 92 });
    return { errores };
  });
}

// Subtitulos: los pone el motor, asi siempre estan sincronizados y en zona segura.
function ponerSubtitulos() {
  const D = window.DATOS, capa = document.createElement('div');
  const vertical = innerHeight > innerWidth;
  // Las paginas pueden pedirlos arriba con <html data-subtitulos="arriba">.
  const arriba = document.documentElement.dataset.subtitulos === 'arriba';
  capa.style.cssText = `position:fixed;left:7%;right:${vertical ? 13 : 7}%;top:${arriba ? 12.5 : vertical ? 69 : 83}%;text-align:center;z-index:2147483647;pointer-events:none;font:900 ${vertical ? 74 : 60}px/1.12 "Arial Black",Arial,sans-serif;color:#fff;-webkit-text-stroke:14px #000;paint-order:stroke fill;`;
  document.documentElement.appendChild(capa);
  const grupos = [];
  for (const e of D.escenas) {
    let g = [];
    for (const p of e.palabras) {
      if (g.length && (g.length >= 4 || p.inicio - g.at(-1).fin > 0.22 || g.map((x) => x.texto).join(' ').length + p.texto.length > 20)) { grupos.push(g); g = []; }
      g.push(p);
    }
    if (g.length) grupos.push(g);
  }
  window.__subtitulos = (t) => {
    const g = grupos.find((x, i) => t >= x[0].inicio && t < Math.min(x.at(-1).fin + 0.35, grupos[i + 1]?.[0].inicio ?? Infinity));
    capa.replaceChildren(...(g || []).flatMap((p) => {
      const s = document.createElement('span');
      s.textContent = p.texto;
      if (t >= p.inicio && t < p.fin + 0.08) s.style.color = '#ffd84a';
      return [s, ' '];
    }));
  };
}
async function preparar(pag, errores) {
  if (!(await pag.evaluate(() => typeof window.irA === 'function'))) {
    throw new Error(`animacion.html debe definir window.irA(segundos). ${errores.join(' | ').slice(0, 600)}`);
  }
  await pag.evaluate(ponerSubtitulos);
}
const irA = (pag, t) => pag.evaluate(async (s) => { await window.irA(s); window.__subtitulos(s); }, t);

async function datosDe(dir) {
  return JSON.parse(await fsp.readFile(path.join(dir, 'voz', 'tiempos.json'), 'utf8'));
}
export async function muestras(dir, formato, segundos) {
  const datos = await datosDe(dir);
  return conPagina(path.join(dir, 'animacion', 'animacion.html'), TAMANOS[formato], datos, async (pag, errores) => {
    await preparar(pag, errores);
    const imagenes = [];
    for (const s of segundos) {
      await irA(pag, Math.min(s, datos.duracion - 0.05));
      imagenes.push({ s, data: Buffer.from(await pag.screenshot({ type: 'jpeg', quality: 70 })) });
    }
    return { imagenes, errores };
  });
}
export async function encogerJpg(buf, ancho) {
  const d = await fsp.mkdtemp(path.join(os.tmpdir(), 'mcx-'));
  try {
    await fsp.writeFile(path.join(d, 'a.jpg'), buf);
    await ejecutar('ffmpeg', ['-y', '-v', 'error', '-i', path.join(d, 'a.jpg'), '-vf', `scale=${ancho}:-2`, path.join(d, 'b.jpg')]);
    return await fsp.readFile(path.join(d, 'b.jpg'));
  } finally { await fsp.rm(d, { recursive: true, force: true }); }
}

const FPS = 30;
export async function montarVideo(dir, formato, { musica, avance = () => {}, senal } = {}) {
  const datos = await datosDe(dir);
  const total = Math.ceil(datos.duracion * FPS);
  // Varias ventanas dibujan tramos a la vez; ffmpeg los une al final.
  const partes = Math.min(Math.max(1, Math.floor(os.cpus().length / 4)), 3, Math.ceil(total / 60));
  const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'mcx-'));
  let hechos = 0;
  try {
    await Promise.all(Array.from({ length: partes }, (_, n) => {
      const desde = Math.floor((total * n) / partes), hasta = Math.floor((total * (n + 1)) / partes);
      return conPagina(path.join(dir, 'animacion', 'animacion.html'), TAMANOS[formato], datos, async (pag, errores) => {
        await preparar(pag, errores);
        const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
          '-vf', 'scale=in_range=full:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', path.join(tmp, `${n}.mp4`)], { windowsHide: true });
        let err = '';
        ff.stderr.on('data', (d) => (err += d));
        ff.stdin.on('error', () => {});
        const fin = new Promise((ok, mal) => { ff.on('error', mal); ff.on('close', (c) => (c ? mal(new Error(`ffmpeg: ${err.slice(-500)}`)) : ok())); });
        fin.catch(() => {});
        try {
          for (let f = desde; f < hasta; f++) {
            if (senal?.aborted) throw new Error('Detenido');
            if (ff.exitCode !== null) break;
            await irA(pag, f / FPS);
            const img = await pag.screenshot({ type: 'jpeg', quality: 90, optimizeForSpeed: true });
            if (!ff.stdin.write(img)) await Promise.race([once(ff.stdin, 'drain'), fin]);
            if (++hechos % 30 === 0) avance(hechos / total);
          }
        } finally { ff.stdin.end(); }
        await fin;
      });
    }));
    await fsp.writeFile(path.join(tmp, 'l.txt'), Array.from({ length: partes }, (_, n) => `file '${n}.mp4'`).join('\n'));
    const sale = path.join(dir, 'video.mp4');
    const voz = path.join(dir, 'voz', 'narracion.mp3');
    const args = ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(tmp, 'l.txt'), '-i', voz];
    if (musica) args.push('-stream_loop', '-1', '-i', musica, '-filter_complex', '[2:a]volume=0.18[m];[1:a][m]amix=inputs=2:duration=first:normalize=0[a]', '-map', '0:v', '-map', '[a]');
    else args.push('-map', '0:v', '-map', '1:a');
    args.push('-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-t', String(datos.duracion), '-movflags', '+faststart', sale);
    await ejecutar('ffmpeg', args);
    return { duracion: await duracionDe(sale), archivo: sale };
  } finally { await fsp.rm(tmp, { recursive: true, force: true }); }
}
// Saca fotogramas repartidos de un video, para que los agentes puedan "verlo".
export async function fotogramas(video, dir, cuantos = 8) {
  await fsp.mkdir(dir, { recursive: true });
  const d = await duracionDe(video);
  const salidas = [];
  for (let i = 0; i < cuantos; i++) {
    const f = path.join(dir, `foto-${String(i + 1).padStart(2, '0')}.jpg`);
    await ejecutar('ffmpeg', ['-y', '-v', 'error', '-ss', String((d * (i + 0.5)) / cuantos), '-i', video, '-frames:v', '1', '-vf', "scale='min(720,iw)':-2", f]);
    salidas.push(f);
  }
  return { duracion: d, fotos: salidas };
}
