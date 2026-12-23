// Conexion con Claude: siempre la cuenta (suscripcion) del dueño, nunca una clave de API de pago por uso.
import { createRequire } from 'node:module';
import { execFile, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

/** Entorno de los agentes, sin claves de API ni ajustes heredados de otra sesion de Claude Code. */
export function entorno(base = process.env) {
  const guarda = ['CLAUDE_CODE_OAUTH_TOKEN', 'CLAUDE_CODE_GIT_BASH_PATH', 'CLAUDE_CONFIG_DIR'];
  return Object.fromEntries(Object.entries(base).filter(([k]) => guarda.includes(k.toUpperCase()) || !/^(ANTHROPIC|CLAUDE)/i.test(k)));
}
function programa() {
  const req = createRequire(createRequire(import.meta.url).resolve('@anthropic-ai/claude-agent-sdk'));
  const base = `@anthropic-ai/claude-agent-sdk-${process.platform}-${process.arch}`, exe = process.platform === 'win32' ? 'claude.exe' : 'claude';
  for (const b of [base, `${base}-musl`]) { try { return req.resolve(`${b}/${exe}`); } catch { /* otra variante */ } }
  throw new Error('No encuentro el programa de Claude. Ejecuta npm install.');
}
export const conexion = () => new Promise((ok) => {
  try {
    execFile(programa(), ['auth', 'status'], { env: entorno(), windowsHide: true, timeout: 20000 }, (_, salida) => {
      try { const x = JSON.parse(salida); ok({ conectado: x.loggedIn === true, plan: x.subscriptionType || '' }); } catch { ok({ conectado: false }); }
    });
  } catch (e) { ok({ conectado: false, error: e.message }); }
});

// CONECTAR-CLAUDE.bat e INICIAR.bat ejecutan este archivo. "--si-falta" no hace nada si ya hay sesion.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const c = await conexion();
  if (c.conectado && process.argv.includes('--si-falta')) process.exit(0);
  if (c.conectado) console.log('\n  Ya hay una sesion de Claude. Puedes entrar de nuevo para renovarla o cambiar de cuenta.');
  console.log('\n  Se abrira tu navegador: entra con tu cuenta de Claude y autoriza.\n');
  const r = spawnSync(programa(), ['auth', 'login', '--claudeai'], { env: entorno(), stdio: 'inherit' });
  const listo = r.status === 0 && (await conexion()).conectado;
  console.log(listo ? '\n  Listo: la oficina usara tu cuenta de Claude.\n' : '\n  No se completo la conexion. Abre CONECTAR-CLAUDE.bat para intentarlo otra vez.\n');
  process.exit(listo ? 0 : 1);
}
