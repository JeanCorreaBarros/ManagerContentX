import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
process.argv.push('--demo'); // nunca toca el contenido real
const { permiso } = await import('../servidor/motor.js');
const { aUtc, ahoraEn, revisarRed, aprobar, rehacer, PASOS } = await import('../servidor/produccion.js');
const { camposPara } = await import('../servidor/publicar.js');
const { leerPalabras } = await import('../servidor/medios.js');
const { CONTENIDO, CONOCIMIENTO, RAIZ, dentroDe } = await import('../servidor/config.js');

const cwd = path.join(CONTENIDO, '02-producciones', 'x'), lim = { cwd, escribir: [cwd] };
test('los agentes no salen de su carpeta', () => {
  assert.equal(permiso('Write', { file_path: 'guion.json' }, lim), null);
  assert.equal(permiso('Read', { file_path: path.join(CONOCIMIENTO, 'video-corto.md') }, lim), null);
  for (const [t, i] of [['Read', { file_path: path.join(RAIZ, '.env') }], ['Write', { file_path: '../y/guion.json' }], ['Write', { file_path: path.join(RAIZ, 'servidor/index.js') }], ['Glob', { pattern: '../../**' }], ['Grep', { pattern: 'KEY', path: RAIZ }], ['Bash', { command: 'dir' }],
    ['WebFetch', { url: 'http://localhost:4317/api/ajustes' }], ['WebFetch', { url: 'http://127.0.0.1/' }], ['WebFetch', { url: 'http://[::1]/' }]]) assert.ok(permiso(t, i, lim), `${t} ${JSON.stringify(i)} debía bloquearse`);
  assert.equal(dentroDe('C:/a/b', 'C:/a/bc'), false);
});
test('nada se publica sin estar esperando aprobación', async () => {
  for (const e of ['propuesta', 'en_curso', 'pausada', 'publicando', 'publicada', 'descartada']) await assert.rejects(aprobar({ estado: e, redes: ['tiktok'], envios: {} }, { tiktok: {} }), /no está esperando/);
});
test('no acepta fechas pasadas ni repite redes ya enviadas', async () => {
  const x = { titulo: 'a', descripcion: 'b', hashtags: [], fecha: '2020-01-01T10:00' };
  await assert.rejects(aprobar({ estado: 'esperando_aprobacion', redes: ['tiktok'], envios: {} }, { tiktok: x }), /ya pasó/);
  await assert.rejects(aprobar({ estado: 'esperando_aprobacion', redes: ['tiktok'], envios: { tiktok: { estado: 'programado' } } }, { tiktok: x }), /al menos una red/);
});
test('horas locales con y sin horario de verano', () => {
  assert.equal(new Date(aUtc('2026-07-01T19:00', 'Europe/Madrid')).toISOString(), '2026-07-01T17:00:00.000Z');
  assert.equal(new Date(aUtc('2026-12-01T19:00', 'America/Bogota')).toISOString(), '2026-12-02T00:00:00.000Z');
  assert.equal(ahoraEn('America/Bogota', Date.UTC(2026, 11, 2)), '2026-12-01T19:00');
});
test('rehacer un paso rehace lo que depende de él', () => {
  const p = { pasos: Object.fromEntries(Object.keys(PASOS).map((k) => [k, 'hecho'])), instrucciones: {} };
  rehacer(p, [{ paso: 'voz', instruccion: 'más alegre' }]);
  assert.deepEqual(Object.keys(p.pasos).filter((k) => p.pasos[k] === 'pendiente').sort(), ['animacion', 'revision', 'video', 'voz']);
});
test('campos correctos para cada red', () => {
  const pub = { titulo: 'T', descripcion: 'D', hashtags: ['#uno'], fecha: '2027-01-02T19:00' }, de = (r, x) => Object.fromEntries(camposPara(r, pub, x));
  assert.equal(de('facebook', { formato: 'corto', duracion: 40 }).facebook_media_type, 'REELS');
  assert.equal(de('facebook', { formato: 'largo', duracion: 200 }).facebook_media_type, 'VIDEO');
  assert.equal(de('youtube', {}).scheduled_date, '2027-01-02T19:00:00');
  assert.equal(de('tiktok', {}).title, 'D\n\n#uno');
  assert.match(revisarRed('youtube', { ...pub, titulo: 'x'.repeat(101) }), /título/);
});
test('lee palabras con llaves y comillas dentro', () => {
  const o = (t) => JSON.stringify({ Metadata: [{ Type: 'WordBoundary', Data: { Offset: 1e7, Duration: 5e6, text: { Text: t } } }] });
  assert.deepEqual(leerPalabras(o('a}"{') + o('b')).map((p) => [p.texto, p.inicio, p.fin]), [['a}"{', 1, 1.5], ['b', 1, 1.5]]);
});
