import { Sala, W, H } from './sala.js';
import { retrato } from './avatar.js';

const $ = (s) => document.querySelector(s);
function h(tipo, props = {}, ...hijos) {
  const [t, ...cl] = tipo.split('.'), e = document.createElement(t || 'div');
  if (cl.length) e.className = cl.join(' ');
  for (const [k, v] of Object.entries(props)) { if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v); }
  e.append(...hijos.flat(3).filter((x) => x !== null && x !== undefined && x !== false && x !== ''));
  return e;
}
const RED = { youtube: 'YouTube', instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook' };
const ESTADO = { propuesta: 'Propuesta', en_curso: 'En marcha', esperando_aprobacion: 'Espera tu aprobación', publicando: 'Enviando', publicada: 'Aprobada y enviada', lista: 'Guardada, sin publicar', pausada: 'En pausa', descartada: 'Descartada', programado: 'Programado', enviando: 'Enviando', procesando: 'Procesando', publicado: 'Publicado', error: 'Falló', previsto: 'Previsto' };
let E, equipo = [], PASOS = {}, info = {}, sala;
const nombre = (id) => equipo.find((a) => a.id === id)?.nombre || id;
const pendientes = () => E.producciones.filter((p) => p.estado === 'esperando_aprobacion');
const contenido = (p, ...r) => `/contenido/02-producciones/${[p.id, ...r].map(encodeURIComponent).join('/')}?v=${p.avisada || 0}`;

async function api(metodo, ruta, datos) {
  const r = await fetch(ruta, { method: metodo, headers: { 'X-Oficina': '1' }, body: datos === undefined ? undefined : datos instanceof Blob ? datos : JSON.stringify(datos) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error);
  return j;
}
function avisar(texto, mal) { const d = h(mal ? 'div.mal' : 'div', {}, texto); $('#avisos').append(d); setTimeout(() => d.remove(), mal ? 9000 : 5000); }
const accion = (fn) => async (ev) => {
  const b = ev?.currentTarget instanceof HTMLButtonElement ? ev.currentTarget : ev?.submitter;
  ev?.preventDefault?.(); if (b) b.disabled = true;
  try { await fn(ev); } catch (e) { avisar(e.message === 'Failed to fetch' ? 'La oficina está cerrada. Vuelve a abrir INICIAR.bat.' : e.message, true); } finally { if (b) b.disabled = false; }
};

// ---------- Ventanas ----------
const ventanas = new Map();
let capa = 100;
function abrir(id, titulo, clase, pintar, { vivo } = {}) {
  let v = ventanas.get(id);
  if (!v) {
    const cuerpo = h('div.cuerpo'), cab = h('header', {}, h('h2', {}, titulo), h('button.cerrar', { type: 'button', 'aria-label': `Cerrar ${titulo}`, onclick: () => cerrar(id) }, 'X'));
    const el = h(`section.ventana${clase ? `.${clase}` : ''}`, { role: 'dialog', 'aria-label': titulo, tabIndex: -1 }, cab, cuerpo);
    v = { el, cuerpo, foco: document.activeElement }; ventanas.set(id, v); $('#ventanas').append(el);
    const n = ventanas.size - 1, ancho = el.offsetWidth;
    el.style.left = `${Math.max(8, Math.min(innerWidth - ancho - 8, (innerWidth - ancho) / 2 + n * 28))}px`; el.style.top = `${16 + n * 24}px`;
    el.addEventListener('pointerdown', () => (el.style.zIndex = ++capa));
    cab.addEventListener('pointerdown', (ev) => {
      if (ev.target.closest('button')) return;
      const dx = ev.clientX - el.offsetLeft, dy = ev.clientY - el.offsetTop; cab.setPointerCapture(ev.pointerId);
      const mueve = (m) => { el.style.left = `${Math.max(60 - el.offsetWidth, Math.min(innerWidth - 60, m.clientX - dx))}px`; el.style.top = `${Math.max(0, Math.min(innerHeight - 110, m.clientY - dy))}px`; };
      cab.addEventListener('pointermove', mueve); cab.addEventListener('lostpointercapture', () => cab.removeEventListener('pointermove', mueve), { once: true });
    });
    el.addEventListener('keydown', (ev) => ev.key === 'Escape' && cerrar(id));
  }
  v.el.style.zIndex = ++capa; v.pintar = pintar; v.vivo = vivo; refrescar(v); v.el.focus({ preventScroll: true });
  return v;
}
function cerrar(id) { const v = ventanas.get(id); if (!v) return; v.el.remove(); ventanas.delete(id); if (id.startsWith('agente')) sala.marcado = null; v.foco?.focus?.(); }
function refrescar(v) {
  const y = v.cuerpo.scrollTop, listas = [...v.cuerpo.querySelectorAll('.registro,.charla')].map((x) => [x.scrollTop, x.scrollTop + x.clientHeight >= x.scrollHeight - 8]);
  v.firma = v.vivo?.();
  v.cuerpo.replaceChildren(...[v.pintar()].flat(3).filter(Boolean)); v.cuerpo.scrollTop = y;
  v.cuerpo.querySelectorAll('.registro,.charla').forEach((x, i) => { const [t, abajo] = listas[i] || [0, true]; x.scrollTop = abajo ? x.scrollHeight : t; });
}
// Las ventanas vivas se repintan solo si cambio lo que muestran y nadie esta escribiendo en ellas.
function refrescarVivas() {
  for (const v of ventanas.values()) {
    if (!v.vivo || v.vivo() === v.firma) continue;
    const a = document.activeElement;
    if (v.cuerpo.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.value) continue;
    refrescar(v);
  }
}

// ---------- Secciones ----------
let refsElegidas = [];
async function verNueva() {
  const aj = await api('GET', '/api/ajustes');
  abrir('nueva', 'Nueva idea', 'media', () => {
    const f = h('form', { className: 'cuerpo', style: 'padding:0', onsubmit: accion(async () => {
      const d = new FormData(f), r = await api('POST', '/api/producciones', { idea: d.get('idea'), formato: d.get('formato'), duracion: d.get('duracion'), musica: d.get('musica'), estilo: d.get('estilo'), redes: d.getAll('red'), referencias: d.getAll('ref') });
      refsElegidas = []; cerrar('nueva'); avisar('Encargo en marcha. Mira cómo trabaja el equipo.'); return r;
    }) },
      h('label.campo', {}, '¿De qué va el video?', h('textarea', { name: 'idea', required: true, minLength: 5, maxLength: 3000, rows: 4, placeholder: 'Ej.: por qué los pulpos prefieren caminar, contado por un pulpo gruñón' })),
      h('div.fila.dos', {},
        h('label.campo', {}, 'Formato', h('select', { name: 'formato', onchange: (e) => { const corto = e.target.value === 'corto', dur = f.elements.duracion; dur.max = corto ? 90 : 600; dur.value = corto ? 35 : 180; for (const c of f.querySelectorAll('[name=red]')) c.checked = corto || ['youtube', 'facebook'].includes(c.value); } }, h('option', { value: 'corto' }, 'Corto vertical (Shorts, Reels, TikTok)'), h('option', { value: 'largo' }, 'Largo horizontal (YouTube)'))),
        h('label.campo', {}, 'Duración en segundos', h('input', { name: 'duracion', type: 'number', min: 10, max: 90, value: 35, required: true })),
        elegirEstilo('2d'),
        h('label.campo', {}, 'Música de fondo', h('select', { name: 'musica' }, h('option', { value: '' }, 'Sin música'), aj.musica.map((m) => h('option', { value: m }, m))))),
      h('fieldset', { style: 'border:0;padding:0' }, h('legend', { style: 'font-weight:700;font-size:12.5px' }, 'Redes'), h('div.fila', {}, Object.entries(RED).map(([k, n]) => h('label.marca', {}, h('input', { type: 'checkbox', name: 'red', value: k, checked: true }), n)))),
      E.referencias.length > 0 && h('fieldset', { style: 'border:0;padding:0' }, h('legend', { style: 'font-weight:700;font-size:12.5px' }, 'Usar como guía'), h('div', { style: 'max-height:130px;overflow:auto;display:grid' }, E.referencias.map((r) => h('label.marca', {}, h('input', { type: 'checkbox', name: 'ref', value: r.id, checked: refsElegidas.includes(r.id) }), r.nombre)))),
      h('p.tenue', {}, `Cada video usa tu cuenta de Claude en unas 12 tareas o más. ${aj.musica.length ? '' : 'Para usar música, deja archivos con licencia en contenido/00-musica.'}`),
      h('div', {}, h('button.boton.si', {}, 'Empezar')));
    return f;
  });
}
function tarjeta(p) {
  const actuales = Object.entries(p.pasos).filter(([, v]) => v === 'en_curso').map(([k]) => `${PASOS[k].nombre} (${nombre(PASOS[k].agente)})`);
  const post = (a) => accion(() => api('POST', `/api/producciones/${p.id}/${a}`, {}));
  return h('article.hoja', {},
    h('div.titular', {}, h('h3', {}, p.titulo), h(`span.estado.${p.estado}`, {}, ESTADO[p.estado])),
    p.estado !== 'propuesta' && h('ol.pasos', { 'aria-label': 'Pasos' }, Object.entries(PASOS).map(([k, d]) => h(`li.${p.pasos[k]}`, { title: `${d.nombre}: ${p.pasos[k].replace('_', ' ')}` }))),
    actuales.length > 0 && h('p.tenue', {}, `Ahora: ${actuales.join(', ')}`),
    p.estado === 'propuesta' && h('p', {}, p.idea),
    p.error && h('p.error', {}, p.error),
    Object.entries(p.envios).map(([r, e]) => h('p.tenue', {}, `${RED[r]}: ${ESTADO[e.estado]}${e.fecha ? ` para ${e.fecha.replace('T', ' ')}` : ''} ${e.error || ''} `, e.url && /^https:/.test(e.url) && h('a', { href: e.url, target: '_blank', rel: 'noreferrer' }, 'Ver'))),
    h('div.fila', {},
      p.estado === 'propuesta' && h('button.boton.si', { onclick: post('iniciar') }, 'Empezar'),
      p.estado === 'pausada' && h('button.boton.sol', { onclick: post('iniciar') }, 'Continuar'),
      p.estado === 'en_curso' && h('button.boton', { onclick: post('detener') }, 'Pausar'),
      p.estado === 'esperando_aprobacion' && h('button.boton.sol', { onclick: accion(() => verAprobar(p.id)) }, 'Revisar y aprobar'),
      p.estado === 'lista' && h('button.boton', { onclick: accion(() => verAprobar(p.id)) }, 'Ver video'),
      p.estado !== 'propuesta' && h('button.boton', { onclick: accion(() => verMaterial(p)) }, 'Material'),
      ['propuesta', 'pausada'].includes(p.estado) && h('button.boton.no', { onclick: post('descartar') }, 'Descartar'),
      p.costo > 0 && h('span.tenue', {}, `Uso estimado: ${p.costo.toFixed(2)} USD`)));
}
function verProducciones() {
  abrir('producciones', 'Producciones', 'media', () => {
    const l = E.producciones.filter((p) => p.estado !== 'descartada');
    return l.length ? l.map(tarjeta) : h('div.hoja', {}, h('p', {}, 'Aún no hay videos. Cuéntale una idea al equipo y míralos ponerse en marcha.'), h('div', {}, h('button.boton.si', { onclick: accion(verNueva) }, 'Nueva idea')));
  }, { vivo: () => JSON.stringify(E.producciones) });
}
async function verMaterial(p) {
  const d = await api('GET', `/api/producciones/${p.id}`);
  abrir(`material-${p.id}`, 'Material', 'media', () => [
    h('h3', {}, p.titulo),
    d.guion?.escenas && h('details.hoja', { open: true }, h('summary', {}, 'Guion'), h('ol', { style: 'padding-left:22px;display:grid;gap:8px' }, d.guion.escenas.map((e) => h('li', {}, e.narracion, h('br'), h('span.tenue', {}, e.visual))))),
    d.brief && h('details.hoja', {}, h('summary', {}, 'Encargo'), h('pre', {}, d.brief)),
    d.investigacion && h('details.hoja', {}, h('summary', {}, 'Investigación'), h('pre', {}, d.investigacion)),
    revisiones(p),
    h('div', {}, h('button.boton', { onclick: accion(() => api('POST', '/api/abrir-carpeta', { id: p.id })) }, 'Abrir carpeta'))]);
}
const revisiones = (p) => p.revisiones.length > 0 && h('details.hoja', {}, h('summary', {}, `Revisiones del equipo (${p.revisiones.length})`), p.revisiones.map((r) => h('div', {}, h('strong', {}, `${nombre(r.de)} a ${nombre(r.para)}: `), r.comentario, r.cambios.length > 0 && h('ul', { style: 'padding-left:20px' }, r.cambios.map((c) => h('li', {}, c))))));

const NIVEL = { PUBLIC_TO_EVERYONE: 'Todo el mundo', MUTUAL_FOLLOW_FRIENDS: 'Amigos', FOLLOWER_OF_CREATOR: 'Mis seguidores', SELF_ONLY: 'Solo yo' };
async function verAprobar(id) {
  const l = pendientes(), p = id ? E.producciones.find((x) => x.id === id) : l[0];
  if (!p) return abrir('aprobar', 'Aprobar', 'media', () => h('div.hoja', {}, h('p', {}, 'No hay nada esperando tu aprobación. Clara te avisará en cuanto haya un video listo.')));
  const d = await api('GET', `/api/producciones/${p.id}`);
  const redes = p.redes.filter((r) => d.publicacion?.redes?.[r] && !(p.envios[r] && p.envios[r].estado !== 'error'));
  const datos = Object.fromEntries(redes.map((r) => [r, { ...d.publicacion.redes[r], activa: true, ya: false }]));
  let ver = redes[0], niveles = [];
  if (info.conectado) {
    await cargarUplika(); // las redes sin cuenta enlazada empiezan desmarcadas
    for (const r of redes) if (uplika.redes && !uplika.redes[r].elegida) { datos[r].activa = false; datos[r].falta = true; }
    if (datos.tiktok?.activa) { datos.tiktok.privacidad = ''; niveles = (await api('GET', '/api/uplika/tiktok').catch(() => ({ niveles: [] }))).niveles; }
  }
  cerrar('aprobar');
  // El video se crea una vez para que no se reinicie al editar los textos.
  const media = h('video', { src: contenido(p, 'video.mp4'), poster: contenido(p, 'miniatura', 'miniatura.jpg'), controls: true, playsInline: true, preload: 'metadata' });
  const v = abrir('aprobar', 'Aprobar', 'ancha', () => {
    const activas = redes.filter((r) => datos[r].activa), x = datos[ver];
    const programar = activas.some((r) => !datos[r].ya), lugares = activas.map((r) => RED[r]).join(', ');
    const texto = !info.conectado ? 'Aprobar y guardar' : programar ? (activas.some((r) => datos[r].ya) ? 'Aprobar y enviar' : 'Aprobar y programar') : 'Aprobar y publicar ya';
    const campo = (etq, el) => h('label.campo', {}, etq, el);
    const cambios = h('textarea', { id: 'txt-cambios', rows: 2, placeholder: 'Ej.: la voz más alegre y la portada con menos texto' });
    return [
      l.length > 1 && h('label.campo', {}, 'Pendientes', h('select', { onchange: (e) => accion(() => verAprobar(e.target.value))() }, l.map((q) => h('option', { value: q.id, selected: q.id === p.id }, q.titulo)))),
      h('h3', {}, p.titulo), p.error && h('p.error', {}, p.error),
      h(`div.aprobar${p.formato === 'largo' ? '.largo' : ''}`, {},
        h('div', { style: 'display:grid;gap:10px' }, media, h('details', {}, h('summary', {}, 'Miniatura'), h('img.mini', { src: contenido(p, 'miniatura', 'miniatura.jpg'), alt: `Miniatura de ${p.titulo}` }))),
        h('div', { style: 'display:grid;gap:12px;min-width:0' },
          p.comentarioLider && h('div.nota', {}, h('strong', {}, 'Clara: '), p.comentarioLider),
          x && h('div.pestanas', { role: 'tablist' }, redes.map((r) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(r === ver), onclick: () => { ver = r; refrescar(v); } }, RED[r] + (datos[r].activa ? '' : ' (no)')))),
          x && h('div.hoja', {},
            h('label.marca', {}, h('input', { type: 'checkbox', checked: x.activa, onchange: (e) => { x.activa = e.target.checked; refrescar(v); } }), `Incluir ${RED[ver]}`),
            x.falta && h('p.nota', {}, `No hay una cuenta de ${RED[ver]} enlazada. Enlázala en Cuentas para publicar ahí.`),
            ver === 'tiktok' && info.conectado && x.activa && campo('¿Quién puede ver el video en TikTok?', h('select', { onchange: (e) => (x.privacidad = e.target.value) }, h('option', { value: '' }, 'Elige una opción'), niveles.map((n) => h('option', { value: n, selected: n === x.privacidad }, NIVEL[n] || n)))),
            campo('Título', h('input', { value: x.titulo, maxLength: 100, oninput: (e) => (x.titulo = e.target.value) })),
            campo('Descripción', h('textarea', { rows: 4, value: x.descripcion, oninput: (e) => (x.descripcion = e.target.value) })),
            campo('Hashtags, separados por espacios', h('input', { value: x.hashtags.map((t) => `#${t.replace(/^#/, '')}`).join(' '), oninput: (e) => (x.hashtags = e.target.value.split(/[\s,]+/).map((t) => t.replace(/^#/, '')).filter(Boolean)) })),
            campo(`Fecha y hora (${info.zona})`, h('input', { type: 'datetime-local', value: x.fecha || '', disabled: x.ya, onchange: (e) => (x.fecha = e.target.value) })),
            h('label.marca', {}, h('input', { type: 'checkbox', checked: x.ya, onchange: (e) => { x.ya = e.target.checked; refrescar(v); } }), 'Publicar ya, sin programar')),
          !info.conectado && h('p.nota', {}, info.demo ? 'Modo demo: al aprobar solo se guarda en la carpeta demo.' : 'Uplika no está conectado. Conéctalo en Cuentas para publicar desde aquí. Si apruebas ahora, el video y sus textos quedan en 06-listos para que los subas tú.'),
          h('div', {}, h('button.boton.si', { disabled: !activas.length, onclick: accion(async () => {
            await api('POST', `/api/producciones/${p.id}/aprobar`, { redes: Object.fromEntries(activas.map((r) => { const { titulo, descripcion, hashtags, fecha, ya, privacidad } = datos[r]; return [r, { titulo, descripcion, hashtags, privacidad, fecha: ya ? null : fecha }]; })) });
            cerrar('aprobar'); avisar(info.conectado ? `Aprobado. Gael lo envía a ${lugares}.` : 'Aprobado y guardado en 06-listos.');
          }) }, `${texto} en ${activas.length} ${activas.length === 1 ? 'red' : 'redes'}`)),
          !Object.keys(p.envios).length && h('div.hoja', {}, campo('¿Quieres cambiar algo?', cambios), h('div.fila', {},
            h('button.boton', { onclick: accion(async () => { await api('POST', `/api/producciones/${p.id}/cambios`, { texto: cambios.value }); cerrar('aprobar'); avisar('Clara reparte los cambios entre el equipo.'); }) }, 'Pedir cambios'),
            h('button.boton.no', { onclick: accion(async () => { await api('POST', `/api/producciones/${p.id}/descartar`, {}); cerrar('aprobar'); avisar('Descartado. Sus archivos siguen en la carpeta.'); }) }, 'Descartar video'))),
          revisiones(p)))];
  });
}
function verCronograma() {
  abrir('cronograma', 'Cronograma', 'media', () => {
    const previstos = E.series.flatMap((s) => s.items.filter((i) => !i.produccion && i.fecha).flatMap((i) => s.redes.map((red) => ({ red, fecha: i.fecha, p: { titulo: i.titulo, estado: 'previsto', envios: {} } }))));
    const f = E.producciones.filter((p) => p.calendario && p.estado !== 'descartada').flatMap((p) => Object.entries(p.calendario).map(([red, fecha]) => ({ red, fecha, p }))).concat(previstos).sort((a, b) => a.fecha.localeCompare(b.fecha));
    if (!f.length) return h('div.hoja', {}, h('p', {}, 'El calendario está vacío. Gael propone fechas en cuanto un guion está listo. También puedes pedirle a Clara un plan para toda la semana.'));
    const dias = Object.groupBy(f, (x) => x.fecha.slice(0, 10));
    return Object.entries(dias).map(([d, xs]) => h('div.hoja', { style: 'gap:2px' }, h('h3', {}, new Date(`${d}T12:00`).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' })), xs.map((x) => h('div.dia', {}, h('strong', {}, x.fecha.slice(11)), h('span', {}, RED[x.red]), h('span', {}, x.p.titulo), h(`span.estado.${x.p.estado}`, {}, ESTADO[x.p.envios[x.red]?.estado || x.p.estado])))));
  }, { vivo: () => JSON.stringify([E.series, E.producciones.map((p) => [p.titulo, p.calendario, p.estado, p.envios])]) });
}
function verReferencias() {
  abrir('referencias', 'Referencias', 'media', () => {
    const f = h('form.hoja', { onsubmit: accion(async () => {
      const url = f.elements.url.value.trim(), nota = f.elements.nota.value, archivos = [...f.elements.archivo.files];
      if (!url && !archivos.length) throw new Error('Pega un enlace o elige un archivo.');
      if (url) await api('POST', '/api/referencias', { url, nota });
      for (const a of archivos) await api('POST', `/api/referencias/archivo?nombre=${encodeURIComponent(a.name)}&nota=${encodeURIComponent(nota)}`, a);
      f.reset(); document.activeElement.blur(); refrescar(ventanas.get('referencias')); avisar('Referencia guardada.');
    }) },
      h('label.campo', {}, 'Enlace a un canal, perfil o video', h('input', { name: 'url', type: 'url', placeholder: 'https://www.instagram.com/…' })),
      h('label.campo', {}, 'O sube videos, imágenes o documentos', h('input', { name: 'archivo', type: 'file', multiple: true })),
      h('label.campo', {}, '¿Qué te gusta de esto?', h('input', { name: 'nota', maxLength: 500 })),
      h('p.tenue', {}, 'Instagram, TikTok y Facebook suelen impedir la entrada a los agentes. Si sigues un canal de esas redes, sube también capturas o un par de videos.'),
      h('div', {}, h('button.boton.si', {}, 'Guardar referencia')));
    return [f, E.referencias.map((r) => h('article.hoja', {}, h('h3', {}, r.nombre), r.nota && h('p', {}, r.nota), r.error && h('p.error', {}, r.error), h('div.fila', {},
      h('button.boton', { disabled: Boolean(r.estudiando), onclick: accion(() => api('POST', `/api/referencias/${r.id}/estudiar`, {})) }, r.estudiando ? 'Nico la está estudiando…' : r.informe ? 'Volver a estudiar' : 'Que Nico la estudie'),
      r.informe && h('button.boton', { onclick: accion(async () => { const d = await api('GET', `/api/referencias/${r.id}`); abrir(`informe-${r.id}`, 'Informe de Nico', 'media', () => h('pre.hoja', {}, d.informe)); }) }, 'Leer informe'),
      h('button.boton.sol', { onclick: accion(() => { refsElegidas = [r.id]; return verNueva(); }) }, 'Crear video con esta guía'))))];
  }, { vivo: () => JSON.stringify(E.referencias) });
}
function verReels() {
  abrir('reels', 'Reels', 'media', () => {
    const m = E.marca || { texto: '', lugar: 'abajo', propias: [] };
    const f = h('form.hoja', { onsubmit: accion(async () => {
      const x = f.elements, a = x.archivo.files[0], url = x.url.value.trim(), o = { marca: x.marca.value, lugar: x.lugar.value, propias: x.propias.value, permiso: x.permiso.checked };
      if (!url && !a) throw new Error('Pega el enlace de un Reel o elige un archivo.');
      if (a) await api('POST', `/api/reels/archivo?${new URLSearchParams({ ...o, autor: x.autor.value })}`, a); else await api('POST', '/api/reels', { ...o, url });
      x.url.value = ''; x.archivo.value = ''; x.permiso.checked = false; document.activeElement.blur(); avisar('En marcha. Aparecerá aquí abajo.');
    }) },
      h('label.campo', {}, 'Enlace del Reel', h('input', { name: 'url', placeholder: 'https://www.instagram.com/reel/…' })),
      h('details', {}, h('summary', {}, 'O usa un video de tu equipo'), h('div', { style: 'display:grid;gap:9px;padding-top:9px' },
        h('label.campo', {}, 'Video', h('input', { name: 'archivo', type: 'file', accept: 'video/*' })), h('label.campo', {}, 'Instagram de su autor (vacío si es tuyo)', h('input', { name: 'autor', maxLength: 60, placeholder: '@autor' })))),
      h('div.fila.dos', {}, h('label.campo', {}, 'Tu marca de agua', h('input', { name: 'marca', required: true, maxLength: 40, value: m.texto, placeholder: '@MICANAL' })),
        h('label.campo', {}, 'Dónde', h('select', { name: 'lugar' }, [['abajo', 'Abajo'], ['centro', 'En el centro'], ['arriba', 'Arriba']].map(([v, n]) => h('option', { value: v, selected: v === m.lugar }, n))))),
      h('label.campo', {}, 'Tus cuentas de Instagram', h('input', { name: 'propias', value: m.propias.join(', '), placeholder: '@micanal' })),
      h('label.marca', {}, h('input', { name: 'permiso', type: 'checkbox', required: true }), 'El video es mío o su autor me dio permiso para publicarlo'),
      h('p.tenue', {}, 'Se descarga sin marcas de Instagram. En la imagen solo se añade tu marca. Lo que el autor haya escrito dentro del video no se borra.'),
      h('div', {}, h('button.boton.si', {}, 'Descargar y poner mi marca')));
    return [f, E.reels.map((r) => h('article.hoja', {}, h('h3', {}, r.autor ? `@${r.autor}` : r.url ? 'Reel' : 'Video propio'),
      r.estado === 'trabajando' && h('p', {}, r.fase), r.error && h('p.error', {}, r.error),
      r.estado === 'listo' && h('video', { src: `/contenido/08-reels/${r.id}/final.mp4`, controls: true, preload: 'metadata', style: 'max-height:320px;max-width:100%' }),
      r.estado === 'listo' && h('p.tenue', {}, `${r.marca} · ${r.duracion} s`),
      r.estado === 'listo' && r.credito && h('p', {}, h('strong', {}, 'Para la descripción: '), r.credito.replace('Video: ', 'Video de ')),
      r.estado !== 'trabajando' && h('div.fila', {}, r.estado === 'listo' && !E.producciones.some((p) => p.reel?.id === r.id && p.estado !== 'descartada') && h('button.boton.si', { onclick: () => subirReel(r) }, 'Subir a mis cuentas'), r.estado === 'listo' && h('a.boton.sol', { href: `/contenido/08-reels/${r.id}/final.mp4`, download: `${r.autor || 'video'}-${r.id}.mp4` }, 'Guardar video'),
        r.estado === 'listo' && h('button.boton', { onclick: accion(() => api('POST', '/api/abrir-carpeta', { reel: r.id })) }, 'Abrir carpeta'),
        h('button.boton', { onclick: accion(async () => { if (confirm('¿Borrar este video de tu equipo?')) await api('POST', `/api/reels/${r.id}/borrar`, {}); }) }, 'Borrar'))))];
  }, { vivo: () => JSON.stringify([E.reels, E.producciones.map((p) => p.reel && [p.reel.id, p.estado])]) });
}
function subirReel(r) {
  abrir('subir-reel', 'Subir este Reel', '', () => {
    const f = h('form', { className: 'cuerpo', style: 'padding:0', onsubmit: accion(async () => {
      const d = new FormData(f);
      await api('POST', `/api/reels/${r.id}/subir`, { redes: d.getAll('red'), nota: d.get('nota'), permiso: d.get('permiso') === 'on' });
      cerrar('subir-reel'); avisar('Gael escribe los textos. Lo tendrás en Aprobar.');
    }) },
      casillas('¿En qué redes?', 'red', Object.entries(RED), ['tiktok', 'instagram']),
      h('label.campo', {}, '¿De qué trata? (opcional)', h('textarea', { name: 'nota', rows: 3, maxLength: 1000 })),
      r.credito && h('label.marca', {}, h('input', { type: 'checkbox', name: 'permiso', required: true }), `Tengo permiso de @${r.autor} para publicarlo en mis cuentas`),
      h('p.tenue', {}, `Gael prepara título, descripción, hashtags y fecha. Se sube cuando tú lo apruebes.${r.credito ? ` La descripción dirá «${r.credito.replace('Video: ', 'Video de ')}».` : ''}`),
      h('div', {}, h('button.boton.si', {}, 'Encargar a Gael')));
    return f;
  });
}
async function verRendimiento() {
  const d = await api('GET', '/api/aprendizajes');
  abrir('rendimiento', 'Rendimiento', 'media', () => [
    h('div.hoja', {}, h('p', {}, 'Nico revisa las métricas y las referencias, explica qué funciona y qué no, y cada especialista se compromete a un cambio. Esos aprendizajes entran en los próximos videos.'), h('div', {}, h('button.boton.sol', { onclick: accion(async () => { await api('POST', '/api/reunion', {}); avisar('El equipo se reúne. Clara avisará en el chat al terminar.'); }) }, 'Reunir al equipo'))),
    d.texto ? h('pre.hoja', {}, d.texto) : h('p.tenue', {}, 'Todavía no hay aprendizajes. Necesitas videos publicados o capturas de tus estadísticas en Referencias.')]);
}
async function verAjustes() {
  const a = await api('GET', '/api/ajustes');
  abrir('ajustes', 'Ajustes', 'media', () => {
    const t = h('textarea', { rows: 11, value: a.perfil || 'Nombre del canal:\nNicho o tema:\nA quién va dirigido:\nTono y personalidad:\nIdioma y acento:\nVoz preferida:\nMeta (monetizar con…):\nTemas o cosas que NO quiero:' });
    return [
      h('div.hoja', {}, h('label.campo', {}, 'Perfil del canal (lo leen todos los agentes)', t), h('div', {}, h('button.boton.si', { onclick: accion(async () => { await api('POST', '/api/perfil', { texto: t.value }); avisar('Perfil guardado.'); }) }, 'Guardar perfil'))),
      h('div.hoja', {}, h('h3', {}, 'Conexiones'),
        h('p', {}, h('strong', {}, 'Claude: '), info.demo ? 'no se usa en modo demo.' : a.claude.conectado ? `usa tu cuenta${a.claude.plan ? ` (plan ${a.claude.plan})` : ''}, sin clave de API.` : 'sin conectar. Abre CONECTAR-CLAUDE.bat y entra con tu cuenta.'),
        h('p', {}, h('strong', {}, 'Uplika: '), info.demo ? 'desactivado en modo demo.' : info.conectado ? 'conectado.' : 'sin conectar. Hazlo en Cuentas.'),
        h('div', {}, h('button.boton', { onclick: verCuentas }, 'Ver mis cuentas'))),
      h('div', {}, h('button.boton', { onclick: accion(() => api('POST', '/api/abrir-carpeta', {})) }, 'Abrir carpeta de contenido'))];
  });
}
function charla(filtro) {
  const m = E.chat.filter(filtro);
  return h('div.charla', {}, m.length ? m.map((x) => h(x.de === 'dueno' ? 'div.dueno' : 'div', {}, h('b', {}, x.de === 'dueno' ? 'Tú' : nombre(x.de)), x.texto)) : h('p.tenue', {}, 'Cuéntale a Clara de qué va tu canal, pídele ideas o un plan para la semana.'));
}
const verChat = () => abrir('chat', 'Chat de la oficina', '', () => charla(() => true), { vivo: () => E.chat.length });
function verAgente(id) {
  const a = equipo.find((x) => x.id === id);
  for (const k of [...ventanas.keys()]) if (k.startsWith('agente')) cerrar(k);
  sala.marcado = id;
  abrir(`agente-${id}`, a.nombre, '', () => {
    const s = E.agentes[id], i = h('input', { placeholder: `Pregúntale a ${a.nombre}…`, maxLength: 4000, 'aria-label': `Mensaje para ${a.nombre}` });
    return [
      h('div', { className: 'fila', style: 'flex-wrap:nowrap' }, retrato(id), h('div', {}, h('h3', {}, a.puesto), h('p.tenue', {}, a.resumen))),
      h('p.hoja', {}, s.estado === 'libre' ? `${sala.haciendo(id) || 'Libre'}, esperando encargo.` : s.con ? `${s.tarea}, con ${nombre(s.con)}.` : s.tarea),
      h('div.hoja', {}, h('h3', {}, 'Lo que va haciendo'), s.registro.length ? h('ul.registro', {}, s.registro.map((r) => h('li', {}, r.texto))) : h('p.tenue', {}, 'Todavía nada hoy.')),
      h('form', { className: 'fila', style: 'flex-wrap:nowrap', onsubmit: accion(async () => { const texto = i.value; await api('POST', '/api/chat', { para: id, texto }); i.value = ''; verChat(); }) }, i, h('button.boton.sol', {}, 'Enviar'))];
  }, { vivo: () => JSON.stringify([E.agentes[id], sala.haciendo(id)]) });
}

// ---------- Cuentas que sirven de guia ----------
const miles = (n) => (n === null || n === undefined ? 'sin dato' : new Intl.NumberFormat('es', { notation: 'compact', maximumFractionDigits: 1 }).format(n));
let uplika = null; // null: cargando
async function cargarUplika() {
  try { uplika = info.demo ? { conectado: false } : await api('GET', '/api/uplika'); } catch (e) { uplika = { conectado: info.conectado, error: e.message }; }
  info.conectado = uplika.conectado;
  if (ventanas.get('cuentas')) refrescar(ventanas.get('cuentas'));
}
const PANEL_UPLIKA = 'https://uplika.com/dashboard/connections';
function publicamos() {
  const u = uplika, cab = h('div.titular', {}, h('h3', {}, 'Dónde publicamos'), u && h(`span.estado${u.conectado ? '.lista' : ''}`, {}, u.conectado ? 'Uplika conectado' : 'Sin conectar'));
  if (!u) return h('div.hoja', {}, cab, h('p.tenue', {}, 'Buscando tus cuentas…'));
  if (!u.conectado) return h('div.hoja', {}, cab, u.error && h('p.error', {}, u.error),
    h('p', {}, 'Conecta Uplika para enlazar tus redes y publicar desde aquí. Se abre su página, entras con tu cuenta y autorizas. No hay que copiar claves.'),
    info.demo && h('p.nota', {}, 'En modo demo no se enlazan cuentas. Cierra la demo y abre INICIAR.bat.'),
    h('div', {}, h('button.boton.si', { disabled: info.demo, onclick: accion(async () => { const { url } = await api('POST', '/api/uplika/conectar', {}); location.href = url; }) }, 'Conectar Uplika')));
  return h('div.hoja', {}, cab, u.error && h('p.error', {}, u.error),
    u.redes && h('div.redes', {}, Object.entries(RED).map(([red, nombre]) => {
      const { cuentas, elegida } = u.redes[red], c = cuentas.find((x) => x.id === elegida);
      return h('div', {}, h('strong', {}, nombre),
        cuentas.length > 1 ? h('select', { 'aria-label': `Cuenta de ${nombre}`, onchange: (e) => accion(async () => { await api('POST', '/api/uplika/elegir', { red, id: e.target.value }); await cargarUplika(); })() }, !c && h('option', { value: '' }, 'Elige una cuenta'), cuentas.map((x) => h('option', { value: x.id, selected: x.id === elegida }, x.nombre)))
          : h('span', {}, c ? c.nombre : h('span.tenue', {}, 'Sin enlazar')),
        c && c.activa ? h(`span.estado${c.aviso ? '' : '.lista'}`, {}, c.aviso || 'Lista') : cuentas.length > 1 && !c ? null : h('a.boton.sol', { href: PANEL_UPLIKA, target: '_blank', rel: 'noreferrer' }, c ? 'Volver a enlazar' : 'Enlazar'));
    })),
    h('p.tenue', {}, 'Enlazar abre Uplika en otra pestaña. Elige allí la red, autoriza y vuelve aquí: la cuenta aparece sola.'),
    h('div.fila', {}, h('button.boton', { onclick: accion(cargarUplika) }, 'Comprobar de nuevo'), h('button.boton', { onclick: accion(async () => { await api('POST', '/api/uplika/desconectar', {}); await cargarUplika(); avisar('Uplika desconectado de la oficina.'); }) }, 'Desconectar Uplika')));
}
addEventListener('focus', () => { if (ventanas.get('cuentas') && uplika?.conectado) cargarUplika(); });
function verCuentas() {
  cargarUplika();
  abrir('cuentas', 'Cuentas', 'media', () => {
    const f = h('form.hoja', { onsubmit: accion(async () => { await api('POST', '/api/cuentas', { url: f.elements.url.value, nota: f.elements.nota.value }); f.reset(); document.activeElement.blur(); refrescar(ventanas.get('cuentas')); avisar('Nico abre la cuenta y lee todos sus videos.'); }) },
      h('label.campo', {}, 'Enlace del perfil (TikTok, YouTube o Instagram)', h('input', { name: 'url', required: true, placeholder: 'https://www.tiktok.com/@usuario' })),
      h('label.campo', {}, '¿Qué quieres aprender de ella? (opcional)', h('input', { name: 'nota', maxLength: 500 })),
      h('p.tenue', {}, 'Nico lee la lista completa con vistas y fechas, mira las portadas y lo que se dice en los más vistos. Instagram no deja leer cuentas ajenas: sube capturas o videos en Referencias.'),
      h('div', {}, h('button.boton.si', {}, 'Leer y estudiar')));
    return [publicamos(), h('h3', {}, 'Cuentas que estudiamos'), f, E.cuentas.map((c) => h('article.hoja', {},
      h('div.titular', {}, h('h3', {}, c.nombre), h('span.estado', {}, RED[c.red])),
      h('p.tenue', {}, `${c.total ? `${c.total} videos leídos` : c.url}${c.seguidores ? ` · ${miles(c.seguidores)} seguidores` : ''}`),
      c.fase && h('p.nota', { role: 'status' }, c.fase), c.error && h('p.error', {}, c.error), c.aviso && h('p.nota', {}, c.aviso),
      h('div.fila', {},
        c.informe && h('button.boton.sol', { onclick: accion(() => nuevaSerie(c.id)) }, 'Crear serie'),
        c.informe && h('button.boton.sol', { onclick: accion(() => nuevaHistoria(c.id)) }, 'Crear historia por partes'),
        c.total > 0 && h('button.boton', { onclick: accion(() => verVideos(c)) }, 'Ver videos'),
        c.informe && h('button.boton', { onclick: accion(async () => { const d = await api('GET', `/api/cuentas/${c.id}`); abrir(`informe-${c.id}`, `Informe: ${c.nombre}`, 'media', () => h('pre.hoja', {}, d.informe)); }) }, 'Leer informe'),
        !c.fase && h('button.boton', { onclick: accion(() => api('POST', `/api/cuentas/${c.id}/actualizar`, {})) }, 'Actualizar'))))];
  }, { vivo: () => JSON.stringify(E.cuentas) });
}
async function verVideos(c) {
  const { videos } = await api('GET', `/api/cuentas/${c.id}`);
  let orden = 'recientes', hasta = 60;
  const v = abrir(`videos-${c.id}`, `Videos de ${c.nombre}`, 'ancha', () => {
    const l = orden === 'recientes' ? videos : orden === 'antiguos' ? [...videos].reverse() : [...videos].sort((a, b) => (b.vistas ?? -1) - (a.vistas ?? -1));
    return [h('label.campo', {}, `${videos.length} videos, ordenados por`, h('select', { onchange: (e) => { orden = e.target.value; refrescar(v); } }, [['recientes', 'Más recientes'], ['antiguos', 'Desde el primero'], ['mejores', 'Más vistos']].map(([k, n]) => h('option', { value: k, selected: k === orden }, n)))),
      h('div', { style: 'overflow-x:auto' }, h('table.tabla', {}, h('thead', {}, h('tr', {}, ['Video', 'Vistas', 'Likes', 'Duración', 'Fecha'].map((x) => h('th', { scope: 'col' }, x)))),
        h('tbody', {}, l.slice(0, hasta).map((x) => h('tr', {}, h('td', {}, /^https:/.test(x.url) ? h('a', { href: x.url, target: '_blank', rel: 'noreferrer' }, x.titulo || 'Sin título') : x.titulo), h('td', {}, miles(x.vistas)), h('td', {}, miles(x.likes)), h('td', {}, x.duracion ? `${Math.round(x.duracion)} s` : 'sin dato'), h('td', {}, x.fecha?.slice(0, 10) || 'sin dato')))))),
      l.length > hasta && h('div', {}, h('button.boton', { onclick: () => { hasta += 100; refrescar(v); } }, 'Ver más'))];
  });
}

// ---------- Series e historias ----------
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const casillas = (titulo, nombre, ops, marcadas) => h('fieldset.grupo', {}, h('legend', {}, titulo), h('div.fila', {}, ops.map(([v, n]) => h('label.marca', {}, h('input', { type: 'checkbox', name: nombre, value: v, checked: !marcadas || marcadas.includes(v) }), n))));
const elegirEstilo = (def) => h('label.campo', {}, 'Animación', h('select', { name: 'estilo' }, h('option', { value: '3d', selected: def === '3d' }, '3D por código (más lenta)'), h('option', { value: '2d', selected: def === '2d' }, '2D ilustrada')));
const cuentasListas = () => E.cuentas.filter((c) => c.informe);
function nuevaSerie(cuenta) {
  if (!cuentasListas().length) { avisar('Primero añade una cuenta y deja que Nico la estudie.'); return verCuentas(); }
  abrir('nueva-serie', 'Nueva serie', 'media', () => {
    const f = h('form', { className: 'cuerpo', style: 'padding:0', onsubmit: accion(async () => {
      const d = new FormData(f), g = (k) => d.get(k);
      await api('POST', '/api/series', { cuenta: g('cuenta'), nombre: g('nombre'), cantidad: g('cantidad'), orden: g('orden'), formato: g('formato'), duracion: g('duracion'), estilo: g('estilo'), inicio: g('inicio'), horas: [g('hora'), g('hora2')].filter(Boolean), dias: d.getAll('dia'), redes: d.getAll('red'), nota: g('nota') });
      cerrar('nueva-serie'); verSeries(); avisar('Clara prepara el plan. Podrás cambiarlo antes de empezar.');
    }) },
      h('div.fila.dos', {}, h('label.campo', {}, 'Inspirada en', h('select', { name: 'cuenta' }, cuentasListas().map((c) => h('option', { value: c.id, selected: c.id === cuenta }, c.nombre)))), h('label.campo', {}, 'Nombre de la serie', h('input', { name: 'nombre', maxLength: 80, placeholder: 'Opcional' }))),
      h('div.fila.dos', {}, h('label.campo', {}, '¿Cuántos videos?', h('input', { name: 'cantidad', type: 'number', min: 1, max: 30, value: 10, required: true })), h('label.campo', {}, 'Empezar por', h('select', { name: 'orden' }, h('option', { value: 'mejores' }, 'Los más vistos'), h('option', { value: 'antiguos' }, 'El primero que publicó'), h('option', { value: 'recientes' }, 'Los más recientes')))),
      h('div.fila.dos', {}, h('label.campo', {}, 'Formato', h('select', { name: 'formato', onchange: (e) => { const c = e.target.value === 'corto', x = f.elements.duracion; x.max = c ? 90 : 600; x.value = c ? 35 : 180; } }, h('option', { value: 'corto' }, 'Corto vertical'), h('option', { value: 'largo' }, 'Largo horizontal'))), h('label.campo', {}, 'Duración en segundos', h('input', { name: 'duracion', type: 'number', min: 10, max: 90, value: 35, required: true })), elegirEstilo('2d')),
      h('div.fila.dos', {}, h('label.campo', {}, 'Primer día', h('input', { name: 'inicio', type: 'date' })), h('label.campo', {}, 'Hora', h('input', { name: 'hora', type: 'time', value: '19:00', required: true })), h('label.campo', {}, 'Segunda hora', h('input', { name: 'hora2', type: 'time' }))),
      casillas('Días de publicación', 'dia', [1, 2, 3, 4, 5, 6, 0].map((d) => [String(d), DIAS[d]])), casillas('Redes', 'red', Object.entries(RED)),
      h('label.campo', {}, 'Indicaciones para el equipo', h('textarea', { name: 'nota', rows: 2, maxLength: 1000 })),
      h('p.tenue', {}, 'Usamos los temas y la mecánica de la cuenta con guiones, personajes y animación propios. Copiar sus textos o personajes puede costarte la monetización o una reclamación.'),
      h('div', {}, h('button.boton.si', {}, 'Preparar plan')));
    return f;
  });
}
function nuevaHistoria(cuenta) {
  abrir('nueva-historia', 'Nueva historia por partes', 'media', () => {
    const f = h('form', { className: 'cuerpo', style: 'padding:0', onsubmit: accion(async () => {
      const d = new FormData(f), o = Object.fromEntries(['nombre', 'premisa', 'cuenta', 'opciones', 'horasVoto', 'maxPartes', 'duracion', 'estilo'].map((k) => [k, d.get(k)]));
      await api('POST', '/api/historias', { ...o, redes: d.getAll('red') }); cerrar('nueva-historia'); verSeries(); avisar('La parte 1 está en marcha.');
    }) },
      h('label.campo', {}, 'Nombre', h('input', { name: 'nombre', required: true, maxLength: 60, placeholder: 'Ej.: El faro que no aparece en los mapas' })),
      h('label.campo', {}, '¿Cómo empieza?', h('textarea', { name: 'premisa', required: true, minLength: 15, maxLength: 3000, rows: 4, placeholder: 'Quién es el protagonista, dónde está y qué le amenaza' })),
      h('div.fila.dos', {}, h('label.campo', {}, 'Opciones para votar', h('input', { name: 'opciones', type: 'number', min: 2, max: 4, value: 3, required: true })), h('label.campo', {}, 'Horas para votar', h('input', { name: 'horasVoto', type: 'number', min: 1, max: 168, value: 24, required: true })), h('label.campo', {}, 'Partes (0 = sin fin)', h('input', { name: 'maxPartes', type: 'number', min: 0, max: 100, value: 10, required: true }))),
      h('div.fila.dos', {}, h('label.campo', {}, 'Segundos por parte', h('input', { name: 'duracion', type: 'number', min: 15, max: 90, value: 45, required: true })), elegirEstilo('3d'), h('label.campo', {}, 'Cuenta guía', h('select', { name: 'cuenta' }, h('option', { value: '' }, 'Ninguna'), cuentasListas().map((c) => h('option', { value: c.id, selected: c.id === cuenta }, c.nombre))))),
      casillas('Redes', 'red', Object.entries(RED)),
      h('p.tenue', {}, 'Cada parte termina con una decisión. Sol cuenta un voto por persona en cada red y el equipo produce la parte siguiente. Tú la apruebas antes de publicarla.'),
      h('div', {}, h('button.boton.si', {}, 'Empezar la parte 1')));
    return f;
  });
}
const ESERIE = { planeando: 'Clara prepara el plan', plan: 'Plan listo', activa: 'En marcha', pausada: 'En pausa', completada: 'Lote terminado', error: 'Falló', terminada: 'Terminada' };
const verProd = (p) => p && (p.estado === 'esperando_aprobacion' ? h('button.boton.sol', { onclick: accion(() => verAprobar(p.id)) }, 'Revisar') : h(`span.estado.${p.estado}`, {}, ESTADO[p.estado]));
function editarIdea(s, i) {
  abrir('idea', `Video ${i.n}`, 'media', () => {
    const t = h('input', { value: i.titulo, maxLength: 100 }), d = h('textarea', { value: i.idea, rows: 6, maxLength: 1500 }), enviar = (x) => accion(async () => { await api('POST', `/api/series/${s.id}/item`, { n: i.n, ...x() }); cerrar('idea'); });
    return [h('label.campo', {}, 'Título', t), h('label.campo', {}, 'Idea', d), h('p.tenue', {}, `Parte de: ${i.origen.titulo}`), h('div.fila', {}, h('button.boton.si', { onclick: enviar(() => ({ titulo: t.value, idea: d.value })) }, 'Guardar'), h('button.boton.no', { onclick: enviar(() => ({ quitar: true })) }, 'Quitar de la serie'))];
  });
}
function tarjetaSerie(s) {
  const post = (a) => accion(() => api('POST', `/api/series/${s.id}/${a}`, {})), prods = s.items.map((i) => E.producciones.find((p) => p.id === i.produccion)), hechos = prods.filter((p) => ['publicada', 'lista'].includes(p?.estado)).length;
  return h('article.hoja', {},
    h('div.titular', {}, h('h3', {}, s.nombre), h('span.estado', {}, ESERIE[s.estado])),
    h('p.tenue', {}, `${hechos} de ${s.items.length || s.cantidad} aprobados · ${s.dias.length === 7 ? 'todos los días' : s.dias.map((d) => DIAS[d]).join(', ')} a las ${s.horas.join(' y ')}`),
    s.error && h('p.error', {}, s.error),
    s.estado === 'activa' && !hechos && h('p.nota', {}, 'El primer video es el piloto. En cuanto lo apruebes, el equipo sigue con los demás en el mismo estilo.'),
    s.items.length > 0 && h('ol.plan', {}, s.items.map((i, k) => h('li', {}, h('strong', {}, String(i.n)), h('div', {}, i.titulo, h('br'), h('span.tenue', {}, i.fecha ? i.fecha.replace('T', ' ') : 'sin fecha')), prods[k] ? verProd(prods[k]) : h('button.boton', { onclick: () => editarIdea(s, i) }, 'Ver idea')))),
    h('div.fila', {}, ['plan', 'pausada'].includes(s.estado) && s.items.length > 0 && h('button.boton.si', { onclick: post('empezar') }, s.estado === 'plan' ? 'Empezar' : 'Continuar'), s.estado === 'activa' && h('button.boton', { onclick: post('pausar') }, 'Pausar la serie'), ['completada', 'error'].includes(s.estado) && h('button.boton.sol', { onclick: post('mas') }, s.estado === 'error' ? 'Reintentar plan' : `Planear los siguientes ${s.cantidad}`)));
}
function tarjetaHistoria(x) {
  const act = (a) => accion(() => api('POST', `/api/historias/${x.id}/estado`, { accion: a })), parte = x.partes.at(-1), v = parte.votacion, p = E.producciones.find((y) => y.id === parte.produccion), max = v?.votos ? Math.max(1, ...Object.values(v.votos)) : 1;
  const falta = v && Math.max(0, Math.round((v.cierra - Date.now()) / 36e5));
  return h('article.hoja', {},
    h('div.titular', {}, h('h3', {}, x.nombre), h('span.estado', {}, ESERIE[x.estado])),
    h('ol.plan', {}, x.partes.map((y) => { const q = E.producciones.find((z) => z.id === y.produccion), o = y.votacion?.opciones.find((z) => z.clave === y.votacion.ganadora); return h('li', {}, h('strong', {}, String(y.n)), h('div', {}, `Parte ${y.n}`, o && [h('br'), h('span.tenue', {}, `Ganó ${o.clave}: ${o.texto} (${y.votacion.total ? `${y.votacion.votos[o.clave]} de ${y.votacion.total} votos` : y.votacion.motivo.toLowerCase()})`)]), verProd(q)); })),
    v && v.estado !== 'cerrada' && h('div', { style: 'display:grid;gap:8px' }, h('h3', {}, v.pregunta),
      v.opciones.map((o) => h('div.voto', {}, h('span', {}, `${o.clave}. ${o.texto}`), h('span', {}, v.votos ? String(v.votos[o.clave]) : ''), h('div.barra', {}, h('i', { style: `width:${v.votos ? (v.votos[o.clave] / max) * 100 : 0}%` })))),
      h('p.tenue', {}, v.estado === 'contando' ? 'Sol está contando los votos…' : v.estado === 'decidir' ? 'La decisión es tuya.' : `Votación abierta: ${falta < 1 ? 'cierra en menos de una hora' : `quedan unas ${falta} h`}. ${v.total || 0} votos claros hasta ahora.`),
      v.aviso && h('p.error', {}, v.aviso)),
    p && ['publicada', 'lista'].includes(p.estado) && v?.estado !== 'cerrada' && v?.estado !== 'contando' && x.estado !== 'terminada' && h('details', { open: v?.estado === 'decidir' }, h('summary', {}, 'Cerrar la votación ahora'), h('div', { style: 'display:grid;gap:9px;padding-top:9px' },
      v && h('div.fila', {}, v.opciones.map((o) => h('button.boton', { onclick: accion(() => api('POST', `/api/historias/${x.id}/decidir`, { clave: o.clave })) }, `Que gane ${o.clave}`))),
      h('label.campo', {}, info.conectado ? 'Pega aquí los de TikTok, uno por línea (Sol lee los de las otras redes)' : 'O pega los comentarios, uno por línea', h('textarea', { className: 'pegados', rows: 3 })),
      h('div', {}, h('button.boton', { onclick: accion((ev) => api('POST', `/api/historias/${x.id}/contar`, { texto: ev.currentTarget.closest('details').querySelector('.pegados').value })) }, info.conectado ? 'Contar ahora' : 'Contar estos comentarios')))),
    h('div.fila', {}, x.estado === 'activa' && h('button.boton', { onclick: act('pausar') }, 'Pausar la historia'), x.estado === 'pausada' && h('button.boton.si', { onclick: act('continuar') }, 'Continuar'), p?.estado === 'descartada' && h('button.boton.sol', { onclick: act('rehacer') }, `Rehacer la parte ${parte.n}`)));
}
function verSeries() {
  abrir('series', 'Series e historias', 'media', () => [
    h('div.fila', {}, h('button.boton.sol', { onclick: accion(() => nuevaSerie()) }, 'Nueva serie'), h('button.boton.sol', { onclick: accion(() => nuevaHistoria()) }, 'Nueva historia por partes')),
    !E.series.length && !E.historias.length && h('div.hoja', {}, h('p', {}, h('strong', {}, 'Serie: '), 'el equipo estudia una cuenta y hace, por ejemplo, 10 videos en orden. Los revisas uno a uno y salen según el calendario.'), h('p', {}, h('strong', {}, 'Historia por partes: '), 'cada video termina con una pregunta y los comentarios deciden cómo sigue.')),
    E.historias.map(tarjetaHistoria), E.series.map(tarjetaSerie)],
  { vivo: () => JSON.stringify([E.series, E.historias, E.producciones.map((p) => [p.id, p.estado])]) });
}

// ---------- Barra ----------
const px = (d, c = '#ffd84a') => `<svg viewBox="0 0 12 12" aria-hidden="true"><path fill="${c}" d="${d}"/></svg>`;
const BOTONES = [
  ['Nueva idea', verNueva, px('M4 0h4v1h2v2h1v3h-1v1H9v2H3V7H2V6H1V3h1V1h2zM4 10h4v2H4z')],
  ['Producciones', verProducciones, px('M0 1h12v2H0zM0 4h12v7H0zM5 5v5h1V9h1V8h1V7H7V6H6V5z', '#8fd6e0')],
  ['Aprobar', () => verAprobar(), px('M9 1h2v2h-1v2H9v2H8v2H7v2H5V9H4V8H3V7H2V5h2v1h1v1h1V5h1V3h1V2h1z', '#5fe0a0')],
  ['Cronograma', verCronograma, px('M2 0h2v1h4V0h2v1h2v11H0V1h2zM1 4v7h10V4zM2 5h2v2H2zM5 5h2v2H5zM8 8h2v2H8z', '#ff9a5c')],
  ['Cuentas', verCuentas, px('M3 0h5v5H3zM1 7h9v4H1zM10 2h2v2h-2zM10 7h2v3h-1V7z', '#ffb3d1')],
  ['Series', verSeries, px('M0 0h8v3H0zM2 4h8v3H2zM4 8h8v4H4z', '#8fe3c0')],
  ['Referencias', verReferencias, px('M0 1h5v1h7v9H0zM2 4v1h8V4zM2 6v1h6V6z', '#c5b6ff')],
  ['Reels', verReels, px('M1 0h10v12H1zM2 1v2h2V1zM5 1v2h2V1zM8 1v2h2V1zM5 5v5h1V9h1V8h1V7H7V6H6V5z', '#ffa8e0')],
  ['Rendimiento', verRendimiento, px('M0 7h3v5H0zM4 4h3v8H4zM8 0h3v12H8z', '#ff7f97')],
  ['Ajustes', verAjustes, px('M5 0h2v2h2V1h1v1h1v1h-1v2h2v2h-2v2h1v1h-1v1H9v-1H7v2H5v-2H3v1H2v-1H1V9h1V7H0V5h2V3H1V2h1V1h1v1h2zM5 5v2h2V5z', '#cfd5e2')],
];
for (const [n, fn, icono] of BOTONES) { const b = h('button', { type: 'button', onclick: accion(async () => fn()) }); b.innerHTML = icono; b.append(n); b.dataset.n = n; $('#botones').append(b); }
$('#hablar').addEventListener('submit', accion(async () => { const i = $('#mensaje'), texto = i.value.trim(); if (!texto) return; await api('POST', '/api/chat', { para: 'lider', texto }); i.value = ''; verChat(); i.focus(); }));

// ---------- Oficina ----------
const dichos = [];
let escala = 1;
function medir() {
  const s = $('#escena'), dpr = devicePixelRatio || 1, cabe = Math.min(s.clientWidth / W, s.clientHeight / H);
  escala = innerWidth <= 820 ? Math.max(cabe, 0.8) : Math.max(0.6, cabe * dpr >= 1 ? Math.floor(cabe * dpr * 4) / 4 / dpr : cabe);
  $('#sala').style.width = `${W * escala}px`; $('#sala').style.height = `${H * escala}px`;
  if (innerWidth <= 820) s.scrollLeft = (s.scrollWidth - s.clientWidth) / 2;
}
addEventListener('resize', medir);
function dicho({ agente, texto, para }) {
  const el = h('div.dicho', {}, h('b', {}, `${nombre(agente)}${para ? ` a ${nombre(para)}` : ''}: `), texto, h('i'));
  $('#dichos').append(el);
  dichos.push({ el, agente, hasta: performance.now() + 5500 + texto.length * 45, alto: el.offsetHeight, ancho: el.offsetWidth });
  while (dichos.length > 5) dichos.shift().el.remove();
}
function colocar() {
  const ahora = performance.now(), puestos = [];
  for (const a of equipo) { const [x, y] = sala.posicion(a.id), et = etiquetas[a.id]; et.style.left = `${x * escala}px`; et.style.top = `${(y - (['trabajando', 'revisando'].includes(E.agentes[a.id].estado) || sala.gente[a.id].modo === 'aviso' ? 22 : 0)) * escala}px`; }
  for (let i = dichos.length - 1; i >= 0; i--) {
    const d = dichos[i];
    if (d.hasta < ahora) { d.el.remove(); dichos.splice(i, 1); continue; }
    const [px0, py] = sala.posicion(d.agente), s = $('#escena'), base = $('#sala').offsetLeft;
    const cx = px0 * escala, x = Math.max(d.ancho / 2 + 6 - base, Math.min(s.clientWidth - base - d.ancho / 2 - 6, cx));
    let y = py * escala - 44 - d.alto;
    // Como en un chat de sala: los globos nuevos empujan hacia arriba a los anteriores.
    for (const q of puestos) if (Math.abs(q.x - x) < (q.ancho + d.ancho) / 2 + 4 && y + d.alto > q.y - 6 && y < q.y + q.alto + 6) y = q.y - d.alto - 8;
    puestos.push({ x, y, ancho: d.ancho, alto: d.alto });
    d.el.style.left = `${x}px`; d.el.style.top = `${y}px`; d.el.lastChild.style.left = `${Math.max(8, Math.min(d.ancho - 20, cx - x + d.ancho / 2 - 6))}px`;
  }
  requestAnimationFrame(colocar);
}
const etiquetas = {};
function pintarEstado() {
  const n = pendientes().length, marcha = E.producciones.filter((p) => p.estado === 'en_curso').length, activos = Object.values(E.agentes).filter((a) => a.estado !== 'libre').length;
  sala.actualizar(E.agentes, n);
  $('#resumen').textContent = `${activos} de ${equipo.length} trabajando · ${marcha} en marcha · ${n} por aprobar`;
  const b = $('[data-n=Aprobar]'); b.querySelector('.num')?.remove(); if (n) b.append(h('span.num', {}, String(n)));
  document.title = `${n ? `(${n}) ` : ''}ManagerContentX · Oficina`;
  refrescarVivas();
}
function conectar() {
  const es = new EventSource('/api/eventos');
  es.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.tipo === 'inicio') {
      if (equipo.length && equipo.length !== m.equipo.length) return location.reload(); // la oficina se actualizó
      E = m.estado; info = m; equipo = m.equipo; PASOS = m.pasos; $('#cartel').classList.toggle('demo', m.demo);
      if (!sala) {
        sala = new Sala($('#lienzo')); medir();
        for (const a of equipo) { etiquetas[a.id] = h('button', { type: 'button', onclick: () => verAgente(a.id), title: a.puesto }, a.nombre); $('#etiquetas').append(etiquetas[a.id]); }
        const donde = (ev) => { const r = $('#lienzo').getBoundingClientRect(); return sala.tocar((ev.clientX - r.left) / escala, (ev.clientY - r.top) / escala); };
        $('#lienzo').addEventListener('click', (ev) => { const id = donde(ev); if (id) verAgente(id); });
        $('#lienzo').addEventListener('mousemove', (ev) => { ev.currentTarget.style.cursor = donde(ev) ? 'pointer' : 'default'; });
        colocar();
      }
      pintarEstado();
      if (location.hash.startsWith('#uplika')) { const mal = decodeURIComponent(location.hash.slice(8)); history.replaceState(null, '', '/'); verCuentas(); avisar(mal || 'Uplika conectado. Ahora enlaza tus redes.'); }
    } else if (m.tipo === 'estado') { E = m.estado; pintarEstado(); } else if (m.tipo === 'dicho') dicho(m);
  };
  es.onerror = () => { $('#resumen').textContent = 'Oficina cerrada. Reconectando…'; };
}
document.fonts.load('400 14px "Jersey 15"').finally(conectar);
