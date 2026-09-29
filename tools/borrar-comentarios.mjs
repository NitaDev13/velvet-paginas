/*
 * borrar-comentarios.mjs — borra los comentarios que puso la semilla, y
 * comprueba que se han ido.
 *
 *   node tools/borrar-comentarios.mjs               ver primero, no borra
 *   node tools/borrar-comentarios.mjs --si          borra de verdad
 *   node tools/borrar-comentarios.mjs --nick "X"   solo los de ese nombre
 *
 * POR QUE ESTE Y NO seed.mjs --clean
 * ----------------------------------
 * Porque seed.mjs --clean dice "Borrados 9 comentarios" y no borra ninguno. Se
 * ejecuto el 26 de septiembre de 2026 y la base siguió con los nueve.
 *
 * La razon: contra una tabla con seguridad a nivel de fila, un DELETE que no
 * tiene permiso no da error. Supabase responde que no habia nada que borrar, que
 * es lo mismo que responder que si, y el script lo cuenta como borrado. O sea,
 * el comprobador verificaba lo facil (que la llamada no fallara) y aprobo la
 * parte dificil (que los comentarios estuvieran fuera).
 *
 * Eso ya ha pasado tres veces en este proyecto, asi que aqui no se cuenta lo que
 * se ha pedido borrar. Se borra, y despues se vuelve a leer la tabla con la
 * clave publica, que es como la lee el sitio, y se comprueba que no queda
 * ninguno. Si se queda, se dice por que y que hay que hacer a mano.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(readFileSync(join(root, 'site.config.json'), 'utf8'));
const books = JSON.parse(readFileSync(join(root, 'data/books.json'), 'utf8')).books;
const sb = cfg.supabase || {};
const log = (s) => process.stdout.write(s + '\n');

const BORRAR = process.argv.includes('--si');
const iNick = process.argv.indexOf('--nick');
const NICK = iNick > 0 ? process.argv[iNick + 1] : 'Tania Algarra';

if (!sb.enabled || !sb.url || !sb.anonKey) {
  log('  La comunidad no esta activada en site.config.json.');
  process.exit(0);
}

const ANON = { apikey: sb.anonKey };
const title = (id) => books.find((b) => b.id === id)?.title || id;

const pedir = async (path, { method = 'GET', headers = {}, body = null } = {}) => {
  const res = await fetch(`${sb.url}/rest/v1/${path}`, {
    method,
    headers: { apikey: sb.anonKey, ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${res.status} ${text.slice(0, 200)}`);
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

let token = null;
const H = () => ({ apikey: sb.anonKey, Authorization: `Bearer ${token}`, Prefer: 'return=representation' });

async function abrirSesion() {
  if (token) return true;
  const res = await fetch(`${sb.url}/auth/v1/signup`, {
    method: 'POST',
    headers: { apikey: sb.anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: {} }),
  });
  const data = await res.json();
  if (!data.access_token) {
    log('  No se ha podido abrir sesion: ' + (data.msg || data.message || data.error_description || 'sin detalle'));
    if (String(data.error_code || '').includes('rate') || data.code === 429) {
      log('  Supabase limita a 30 sesiones anonimas por hora y por IP. Vuelve en un rato.');
    }
    return false;
  }
  token = data.access_token;
  return true;
}

const listar = async () =>
  (await pedir(`comments?nickname=eq.${encodeURIComponent(NICK)}&select=id,book_id,nickname`, { headers: ANON })) || [];

log('');
log('  Comentarios de ' + NICK);

let antes = [];
try {
  antes = await listar();
} catch (e) {
  log('  No se han podido leer: ' + e.message);
  process.exit(1);
}

if (!antes.length) {
  log('  No hay ninguno. No hay nada que borrar.');
  log('');
  process.exit(0);
}

for (const c of antes) log('  ' + String(c.id).slice(0, 8) + '  ' + title(c.book_id));

log('');
if (!BORRAR) {
  log('  ' + antes.length + ' comentario(s). Todavia no se ha borrado nada.');
  log('  Para borrarlos:  node tools/borrar-comentarios.mjs --si');
  log('');
  process.exit(0);
}

if (!(await abrirSesion())) {
  log('  Sin sesion no se puede borrar. Lo de arriba sigue ahi.');
  log('');
  process.exit(1);
}

/* Primero las reacciones, que apuntan al comentario y la base no los borra sola. */
for (const c of antes) {
  await pedir(`reactions?comment_id=eq.${c.id}`, { method: 'DELETE', headers: H() }).catch((e) =>
    log('  ! reacciones de ' + title(c.book_id) + ': ' + e.message.slice(0, 60)),
  );
}
const etiquetas = await pedir(`tags?nickname=eq.${encodeURIComponent(NICK)}`, { method: 'DELETE', headers: H() }).catch(() => null);

/* Ahora los comentarios. Que la llamada no falle no significa que se borren, asi
   que el DELETE no se da por bueno: se borra y luego se comprueba. */
const resultado = await pedir(`comments?nickname=eq.${encodeURIComponent(NICK)}`, { method: 'DELETE', headers: H() });
const devueltos = Array.isArray(resultado) ? resultado.length : 0;
log('  La base dice que ha tocado ' + devueltos + ' fila(s).');
log('');

/* LA COMPROBACION DE VERDAD: se vuelve a leer con la clave publica. */
const despues = await listar();

if (!despues.length) {
  log('  Comprobado con la clave publica: no queda ninguno. Borrados de verdad.');
  if (etiquetas) log('  Etiquetas de las mismas, borradas tambien.');
  log('');
  process.exit(0);
}

log('  ESTA MAL. La llamada no ha dado error, pero siguen ' + despues.length + ':');
for (const c of despues) log('    ' + String(c.id).slice(0, 8) + '  ' + title(c.book_id));
log('');
log('  Lo mas probable es que la seguridad de la base no deje que una sesion');
log('  anonima borre comentarios de otra sesion. No es un fallo de la web.');
log('');
log('  Para borrarlos de verdad, de dos maneras:');
log('    1. En el editor SQL de Supabase, con tu cuenta:');
log('         delete from comments where nickname = ' + "'" + NICK + "';");
log('         delete from reactions where comment_id not in (select id from comments);');
log('    2. Si /moderacion/ ya abre, desde ahi, que es la via de la web.');
log('');
process.exit(1);
