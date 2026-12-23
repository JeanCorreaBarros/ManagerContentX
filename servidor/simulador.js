// MODO DEMO: imita a los agentes sin usar Claude (no gasta nada).
// La voz, la animacion y el montaje si son reales.
import fs from 'node:fs';
import path from 'node:path';
import { decir, anotar, estado } from './estado.js';
import * as medios from './medios.js';
import { ahoraEn } from './produccion.js';
import { ZONA } from './config.js';

const espera = (ms, s) => new Promise((ok, mal) => { const t = setTimeout(ok, ms); s?.addEventListener('abort', () => { clearTimeout(t); mal(new Error('Detenido')); }, { once: true }); });
const PULPO = `<g id="pulpo"><path d="M-150 60C-190-190 190-190 150 60C190 150 150 190 110 120C90 200 30 200 20 125C-10 205-70 200-75 125C-110 190-190 150-150 60Z" fill="#ff6b57" stroke="#1b1436" stroke-width="12"/><g id="ojos"><circle cx="-55" cy="-20" r="38" fill="#fff" stroke="#1b1436" stroke-width="9"/><circle cx="55" cy="-20" r="38" fill="#fff" stroke="#1b1436" stroke-width="9"/><circle cx="-48" cy="-16" r="17" fill="#1b1436"/><circle cx="62" cy="-16" r="17" fill="#1b1436"/></g><ellipse id="boca" cx="2" cy="55" rx="26" ry="12" fill="#1b1436"/></g>`;
export const COMENTARIOS = ['A', 'B', 'b', 'opción B porfa', 'La B!!', 'a mí me encanta el pulpo', 'C', 'que nade hacia la luz jajaja', 'A', 'B sin duda'];
const ESCENAS = [
  ['Un pulpo tiene tres corazones. Y uno se apaga cuando nada.', 'Pulpo saluda; aparecen tres corazones', '3 corazones'],
  ['Dos corazones mueven la sangre por las branquias. El tercero la lleva al resto del cuerpo.', 'Los corazones laten por turnos', '2 + 1'],
  ['Pero al nadar, ese tercero se detiene. Por eso el pulpo prefiere caminar.', 'Un corazón se vuelve gris y el pulpo se desplaza', 'Nadar cansa'],
  ['La próxima vez que veas uno caminando, ya sabes: está cuidando su corazón.', 'El pulpo camina y sonríe', '¿Lo sabías?'],
];
const pagina = ([an, al], cuerpo, script = '') => `<!doctype html><meta charset="utf-8"><style>*{margin:0}body{width:${an}px;height:${al}px;overflow:hidden;background:#231a4d}svg{display:block}</style>${cuerpo}<script>${script}</script>`;

export async function simular(id, { paso, cwd, prod, senal, con, charla, cuenta, fuentes }) {
  if (charla) { await espera(900); return id === 'lider' ? 'Esto es el modo demo: mis respuestas son de ejemplo. Abre «Nueva idea» para ver trabajar al equipo, o inicia el modo normal para hablar conmigo de verdad.' : 'Estoy en modo demo. En el modo normal te cuento en qué ando.'; }
  const g = (f, t) => fs.writeFileSync(path.join(cwd, f), typeof t === 'string' ? t : JSON.stringify(t, null, 2));
  const tam = prod ? medios.TAMANOS[prod.formato] : null;
  await espera(1800, senal);
  if (con) { await espera(2600, senal); return { aprobado: true, comentario: { guion: 'El gancho entra en dos segundos. ¡Me gusta!', miniatura: 'Se lee perfecto en pequeño.', animacion: 'Cada escena cuenta lo suyo. Aprobado.' }[paso] || 'Aprobado.', cambios: [] }; }
  switch (paso) {
    case 'brief': decir(id, '¡Equipo, tenemos encargo nuevo!'); g('brief.md', `# Encargo (demo)\n\n${prod.idea}\n`); break;
    case 'investigacion': decir(id, 'Voy a mirar qué ganchos funcionan en este tema.'); await espera(2500, senal); g('investigacion.md', '# Investigación (demo)\n\nTexto de ejemplo.\n'); break;
    case 'guion': decir(id, 'Empiezo por el gancho. Lo demás viene solo.'); await espera(2500, senal);
      prod.duracion = 25;
      g('guion.json', { titulo: 'El corazón que se apaga (demo)', gancho: ESCENAS[0][0], escenas: ESCENAS.map(([narracion, visual, texto_pantalla], i) => ({ id: i + 1, narracion, visual, texto_pantalla })), ...(prod.historia && { votacion: { pregunta: '¿Qué hace el pulpo?', opciones: [['A', 'Se esconde en la cueva'], ['B', 'Nada hacia la luz'], ['C', 'Pide ayuda al tiburón'], ['D', 'Finge estar dormido']].map(([clave, texto]) => ({ clave, texto })).slice(0, estado.historias.find((h) => h.id === prod.historia.id).opciones) } }) }); break;
    case 'voz': decir(id, 'Silencio en la cabina… ¡grabando!'); await medios.generarVoz(cwd, { voz: 'es-MX-DaliaNeural', velocidad: 8 }); break;
    case 'diseno': decir(id, 'Este pulpo necesita ojos más grandes.'); await espera(2500, senal);
      g('diseno/pulpo.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-220 -220 440 440">${PULPO}</svg>`); if (prod.estilo === '3d') g('diseno/modelos.js', 'window.MODELOS = {};'); g('diseno/estilo.md', '# Estilo (demo)\n\nMorado #231a4d, coral #ff6b57, amarillo #ffd84a.\n');
      g('diseno/hoja.html', pagina([1200, 1200], `<svg width="1200" height="1200" viewBox="-300 -300 600 600">${PULPO}</svg>`));
      await medios.dibujarImagen(path.join(cwd, 'diseno/hoja.html'), path.join(cwd, 'diseno/hoja.jpg'), [1200, 1200]); break;
    case 'publicacion': { decir(id, 'Busco un hueco libre en el calendario.'); await espera(2000, senal);
      const fecha = `${ahoraEn(ZONA, Date.now() + 864e5).slice(0, 10)}T19:00`;
      g('publicacion.json', { motivo: 'Demo', redes: Object.fromEntries(prod.redes.map((r) => [r, { titulo: 'El corazón que se apaga', descripcion: `Un pulpo tiene tres corazones, y nadar le cuesta uno.${prod.historia ? ' Comenta A, B, C o D.' : ''}${prod.reel?.autor ? ` Video de @${prod.reel.autor}` : ''}`, hashtags: ['curiosidades', 'pulpo', 'animales'], fecha }])) }); break; }
    case 'miniatura': { decir(id, 'Dos palabras, bien grandes.'); await espera(2000, senal);
      const t = prod.formato === 'corto' ? tam : [1280, 720], [x, y] = t;
      g('miniatura/miniatura.html', pagina(t, `<svg width="${x}" height="${y}"><rect width="100%" height="100%" fill="#ffd84a"/><g transform="translate(${x / 2} ${y * 0.6}) scale(${y / 1000})">${PULPO}</g><text x="50%" y="${y * 0.3}" text-anchor="middle" font-family="Arial Black" font-weight="900" font-size="${x * 0.15}" fill="#231a4d">SE APAGA</text></svg>`));
      await medios.dibujarImagen(path.join(cwd, 'miniatura/miniatura.html'), path.join(cwd, 'miniatura/miniatura.jpg'), t); break; }
    case 'animacion': { decir(id, '¡Ocho brazos que animar! Dame un café.'); await espera(3000, senal);
      const [x, y] = tam, v = y > x;
      g('animacion/animacion.html', pagina(tam, `<svg width="${x}" height="${y}"><g id="burbujas"></g><g id="cor"></g><g id="p">${PULPO}</g><text id="t" x="${v ? '46%' : '50%'}" y="${y * (v ? 0.2 : 0.17)}" text-anchor="middle" font-family="Arial Black" font-weight="900" font-size="${v ? 110 : 96}" fill="#ffd84a"></text></svg>`,
        `const T=${JSON.stringify(ESCENAS.map((e) => e[2]))},X=${x},Y=${y},ns='http://www.w3.org/2000/svg',$=i=>document.getElementById(i);
const mk=(n,a,p)=>{const e=document.createElementNS(ns,n);for(const k in a)e.setAttribute(k,a[k]);p.append(e);return e};
const B=[...Array(26)].map((_,i)=>mk('circle',{r:8+i*37%26,fill:'#5a49b5',opacity:.55},$('burbujas')));
const C=[0,1,2].map(()=>mk('path',{d:'M0 30C-70-20-35-70 0-35C35-70 70-20 0 30Z',stroke:'#1b1436','stroke-width':9},$('cor')));
const sal=u=>{u=Math.min(1,Math.max(0,u));return 1+2.7*(u-1)**3+1.7*(u-1)**2};
window.irA=t=>{const E=DATOS.escenas;let i=E.findIndex(e=>t<e.fin);if(i<0)i=E.length-1;const l=t-E[i].inicio;
B.forEach((b,k)=>{b.setAttribute('cx',(k*173)%X+Math.sin(t+k)*20);b.setAttribute('cy',Y+40-((t*(60+k*9)+k*211)%(Y+80)))});
const habla=E[i].palabras.some(p=>t>=p.inicio&&t<p.fin),dx=i>=2?Math.sin(t*1.1)*X*.16:0;
$('p').setAttribute('transform','translate('+(X*.46+dx)+' '+(Y*.5+Math.sin(t*3)*16)+') rotate('+Math.sin(t*2)*4+') scale('+(${v ? 1.7 : 1.35}+Math.sin(t*3)*.03)+' '+(${v ? 1.7 : 1.35}-Math.sin(t*3)*.03)+')');
$('boca').setAttribute('ry',habla?10+12*Math.abs(Math.sin(t*16)):5);$('ojos').setAttribute('transform',t%3.1>2.98?'translate(0 -18) scale(1 .1)':'');
C.forEach((c,k)=>{const s=sal(l*2.2-k*.35)*(i==2&&k==2?1:1+.14*Math.max(0,Math.sin(t*6+k*2)));c.setAttribute('transform','translate('+(X*.46+(k-1)*X*${v ? 0.24 : 0.12})+' '+Y*${v ? 0.29 : 0.27}+') scale('+Math.max(0,s)*1.3+')');c.setAttribute('fill',i==2&&k==2?'#8a86a8':'#ff4d79')});
$('t').textContent=T[i];$('t').setAttribute('opacity',Math.min(1,l*5));};`)); break; }
    case 'revision': { await espera(2500, senal); const comentario = 'Demo: gancho claro, ritmo ágil y portada legible. El cierre podría invitar más a comentar.'; return { aprobado: true, comentario, cambios: [] }; }
    case 'cambios': return { cambios: [{ paso: 'miniatura', instruccion: 'Ajusta la miniatura como pide el dueño (demo).' }] };
    case 'votos': return { votos: [{ i: 0, opcion: 'ninguna' }, { i: 1, opcion: 'B' }], resumen: 'Demo: el pulpo cae bien y piden más peligro.' };
    case 'cuenta': await espera(2500, senal); g('informe.md', `# Informe de ${cuenta.nombre} (demo)\n\nLos datos de la cuenta son reales (mira resumen.md). Este texto es de ejemplo: en el modo normal Nico analiza temas, ganchos, estructura y portadas.\n`); break;
    case 'plan-serie': await espera(2500, senal); return { videos: fuentes.map((v, i) => ({ titulo: `Nuestra versión ${i + 1} (demo)`, idea: `Idea de ejemplo a partir de «${v.titulo.slice(0, 80)}». En el modo normal, Clara propone aquí un ángulo propio.` })) };
    case 'informe': g('informe.md', '# Informe de referencia (demo)\n\nEn el modo normal, Nico analiza aquí ganchos, ritmo, formatos y estilo.\n'); decir(id, 'Referencia estudiada.'); break;
    case 'aprendizajes': g('aprendizajes.md', '# Aprendizajes (demo)\n\nTexto de ejemplo.\n'); decir(id, 'Los ganchos con una pregunta retienen más (demo).'); break;
    case 'acuerdo': return { compromiso: 'Lo aplico desde el próximo video (demo).' };
  }
  anotar(id, 'Terminado.');
  return 'Listo.';
}
