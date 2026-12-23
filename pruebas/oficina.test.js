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

const { interpretar, limpiarSubtitulos } = await import('../servidor/cuentas.js');
const { elegir, huecos, siguiente, recolocar } = await import('../servidor/series.js');
const { votoDe, contar } = await import('../servidor/historias.js');
const { estado } = await import('../servidor/estado.js');
test('reconoce perfiles y rechaza lo demás', () => {
  assert.equal(interpretar('https://www.instagram.com/paralisisaldormir?hvrq=abc').usuario, 'paralisisaldormir');
  assert.equal(interpretar('tiktok.com/@natgeo').url, 'https://www.tiktok.com/@natgeo');
  assert.equal(interpretar('https://www.youtube.com/@kurzgesagt/shorts').url, 'https://www.youtube.com/@kurzgesagt');
  for (const x of ['https://www.instagram.com/reel/abc/', 'https://malo.com/@x', 'https://www.tiktok.com/@a;calc', 'https://www.youtube.com/watch?v=1', '--exec calc']) assert.throws(() => interpretar(x), undefined, x);
});
test('subtítulos a texto limpio', () => assert.equal(limpiarSubtitulos('WEBVTT\nKind: captions\n\n1\n00:00.000 --> 00:01.000\nHola <c>mundo</c>\n\n00:01.000 --> 00:02.000\nHola mundo\nadiós'), 'Hola mundo adiós'));
test('elige videos en orden y sin repetir', () => {
  const v = [['c', 30, 5], ['b', 20, 90], ['a', 25, 10], ['largo', 900, 999]].map(([id, duracion, vistas], i) => ({ id, duracion, vistas, likes: null, tipo: 'corto', fecha: `2026-01-0${4 - i}T10:00` }));
  const ids = (orden, usados) => elegir(v, { orden, formato: 'corto', cantidad: 2 }, usados).map((x) => x.id);
  assert.deepEqual(ids('antiguos'), ['a', 'b']); assert.deepEqual(ids('mejores'), ['b', 'a']); assert.deepEqual(ids('recientes', new Set(['c'])), ['b', 'a']);
});
test('el calendario respeta días, horas y huecos ocupados', () => assert.deepEqual(huecos({ inicio: '2030-01-07', dias: [1, 3], horas: ['19:00', '12:00'] }, 3, new Set(['2030-01-07T19:00'])), ['2030-01-07T12:00', '2030-01-09T12:00', '2030-01-09T19:00']));
test('la serie espera al piloto y luego deja como mucho 2 por revisar', () => {
  const s = { id: 's', inicio: '2030-01-07', dias: [1], horas: ['19:00'], items: [1, 2, 3, 4].map((n) => ({ n, produccion: null })) }, pon = (n, e, calendario) => { estado.producciones.push({ id: `t${n}`, estado: e, envios: {}, pasos: {}, calendario }); s.items[n - 1].produccion = `t${n}`; };
  assert.equal(siguiente(s).n, 1); pon(1, 'en_curso'); assert.equal(siguiente(s), null);
  estado.producciones.at(-1).estado = 'esperando_aprobacion'; assert.equal(siguiente(s), null);
  Object.assign(estado.producciones.at(-1), { estado: 'lista', calendario: { tiktok: '2030-01-14T19:00' } }); assert.equal(siguiente(s).n, 2);
  pon(2, 'esperando_aprobacion'); assert.equal(siguiente(s).n, 3); pon(3, 'esperando_aprobacion'); assert.equal(siguiente(s), null);
  recolocar(s); assert.deepEqual(s.items.map((i) => i.fecha.slice(0, 10)), ['2030-01-14', '2030-01-07', '2030-01-21', '2030-01-28']);
});
test('votos: claros, dudosos y una persona una vez', () => {
  const op = [['A', 'Abrir la puerta'], ['B', 'Huir'], ['C', 'Gritar']].map(([clave, texto]) => ({ clave, texto }));
  for (const [t, v] of [['A', 'A'], ['b!!', 'B'], ['Opción C porfa', 'C'], ['voto por la B', 'B'], ['2', 'B'], ['huir', 'B'], ['a mí me gusta', null], ['A mi hermano le pasó', null], ['no a la opción A', null], ['opción A u opción B', null], ['D', null], ['jajaja', null]]) assert.equal(votoDe(t, op), v, t);
  const c = (usuario, texto, t, red = 'tiktok') => ({ red, usuario, texto, t });
  const r = contar([c('ana', 'A', '2'), c('ana', 'B', '1'), c('luis', 'C', '1'), c('eva', 'A', '1'), c('eva', 'A', '1', 'youtube'), c('x', 'qué miedo', '1')], op);
  assert.deepEqual([r.votos, r.total, r.ganadora, r.dudosos.length], [{ A: 3, B: 0, C: 1 }, 4, 'A', 1]);
  assert.equal(contar([c('a', 'A', '1'), c('b', 'B', '1')], op).ganadora, null);
  assert.equal(contar([], op).ganadora, null);
});
test('los agentes nunca reciben claves de API', async () => {
  const { entorno } = await import('../servidor/claude.js');
  assert.deepEqual(entorno({ PATH: 'x', ANTHROPIC_API_KEY: 'k', ANTHROPIC_AUTH_TOKEN: 'k', ANTHROPIC_BASE_URL: 'u', CLAUDE_CODE_USE_BEDROCK: '1', CLAUDECODE: '1', CLAUDE_CODE_OAUTH_TOKEN: 't' }), { PATH: 'x', CLAUDE_CODE_OAUTH_TOKEN: 't' });
});
