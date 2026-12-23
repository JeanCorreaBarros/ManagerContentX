import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DEMO = process.argv.includes('--demo');
const archivoEnv = path.join(RAIZ, '.env');
if (fs.existsSync(archivoEnv)) process.loadEnvFile(archivoEnv);

const e = process.env;
export const CONTENIDO = path.join(RAIZ, DEMO ? 'demo/contenido' : 'contenido');
export const DATOS = path.join(RAIZ, DEMO ? 'demo/datos' : 'datos');
export const CONOCIMIENTO = path.join(RAIZ, 'conocimiento');
export const PUERTO = Number(e.PUERTO) || 4317;
export const ZONA = e.ZONA_HORARIA || Intl.DateTimeFormat().resolvedOptions().timeZone;
export const MODELOS = { lider: e.MODELO_LIDER || 'sonnet', equipo: e.MODELO_EQUIPO || 'sonnet' };
export const TOPE_USD = Number(e.TOPE_USD_POR_TAREA) || 3;
export const DECLARAR_IA = !/^no$/i.test(e.DECLARAR_IA || 'si');
// Solo para leer otras cuentas de Instagram. Publicar va siempre por uplika.js.
export const UPLOAD_POST = {
  clave: DEMO ? '' : e.UPLOAD_POST_API_KEY || '',
  usuario: e.UPLOAD_POST_USER || '',
};
export const REDES = ['youtube', 'instagram', 'tiktok', 'facebook'];
export const CARPETAS = {
  musica: '00-musica', referencias: '01-referencias', producciones: '02-producciones',
  personajes: '03-personajes', cronograma: '04-cronograma', aprendizajes: '05-aprendizajes', listos: '06-listos', cuentas: '07-cuentas', reels: '08-reels',
};
export const carpeta = (n, ...r) => path.join(CONTENIDO, CARPETAS[n], ...r);
for (const n in CARPETAS) fs.mkdirSync(carpeta(n), { recursive: true });
fs.mkdirSync(DATOS, { recursive: true });

export function dentroDe(base, ruta) {
  const rel = path.relative(base, ruta);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}
