// Estado unico de la oficina: se guarda en disco y se emite en vivo a la pantalla.
import fs from 'node:fs';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { DATOS } from './config.js';
import { EQUIPO } from './equipo.js';

export const bus = new EventEmitter();
bus.setMaxListeners(100);
const archivo = path.join(DATOS, 'estado.json');

let guardado = {};
if (fs.existsSync(archivo)) {
  try { guardado = JSON.parse(fs.readFileSync(archivo, 'utf8')); }
  catch { fs.copyFileSync(archivo, `${archivo}.danado-${Date.now()}`); }
}
export const estado = {
  producciones: [], chat: [], referencias: [], cuentas: [], series: [], historias: [], reels: [], marca: null, ...guardado,
  agentes: Object.fromEntries(EQUIPO.map((a) => [a.id, { estado: 'libre', tarea: '', con: null, produccion: null, registro: [] }])),
};
// Si el programa se cerro a mitad de un trabajo, se puede reanudar desde el ultimo paso terminado.
for (const p of estado.producciones) {
  if (['en_curso', 'publicando'].includes(p.estado)) {
    p.error = p.estado === 'publicando'
      ? 'El programa se cerró mientras se enviaba. Revisa en Uplika qué redes llegaron a salir antes de reintentar.'
      : 'El programa se cerró a mitad del trabajo. Puedes continuar donde quedó.';
    p.estado = p.estado === 'publicando' ? 'esperando_aprobacion' : 'pausada';
    for (const e of Object.values(p.envios || {})) if (e.estado === 'enviando') Object.assign(e, { estado: 'error', error: 'Se cortó durante el envío.' });
  }
  for (const k in p.pasos) if (p.pasos[k] === 'en_curso') p.pasos[k] = 'pendiente';
}

for (const c of estado.cuentas) if (c.fase) { delete c.fase; c.error = 'El programa se cerró mientras se estudiaba. Pulsa Actualizar.'; }
for (const s of estado.series) if (s.estado === 'planeando') { s.estado = s.items.length ? 'pausada' : 'error'; s.error = 'El programa se cerró mientras se planeaba.'; }
for (const h of estado.historias) for (const x of h.partes) if (x.votacion?.estado === 'contando') x.votacion.estado = 'abierta';
for (const r of estado.referencias) delete r.estudiando;
for (const r of estado.reels) if (r.estado === 'trabajando') { r.estado = 'error'; delete r.fase; r.error = 'El programa se cerró a mitad. Vuelve a intentarlo.'; }

let pendiente = null, reintento = null;
export function cambio() {
  if (pendiente) return;
  pendiente = setTimeout(() => {
    pendiente = null;
    guardar();
    bus.emit('evento', { tipo: 'estado', estado });
  }, 80);
}
export function guardar() {
  const { producciones, chat, referencias, cuentas, series, historias, reels, marca } = estado;
  const tmp = `${archivo}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ producciones, chat: chat.slice(-200), referencias, cuentas, series, historias, reels, marca }, null, 2));
  // OneDrive o un antivirus pueden tener el archivo abierto un instante: se reintenta en vez de cerrar la oficina.
  for (let i = 0; ; i++) {
    try { fs.renameSync(tmp, archivo); return; } catch (e) {
      if (!['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e;
      if (i >= 5) { clearTimeout(reintento); reintento = setTimeout(guardar, 1000); return; }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
    }
  }
}
export function decir(agente, texto, para = null) {
  bus.emit('evento', { tipo: 'dicho', agente, texto: String(texto).slice(0, 220), para });
  anotar(agente, `💬 ${texto}`);
}
export function anotar(agente, texto) {
  const a = estado.agentes[agente];
  a.registro.push({ t: Date.now(), texto: String(texto).slice(0, 600) });
  if (a.registro.length > 60) a.registro.shift();
  cambio();
}
export function chat(de, texto) {
  estado.chat.push({ de, texto, t: Date.now() });
  cambio();
}
export const buscar = (id) => estado.producciones.find((p) => p.id === id);
