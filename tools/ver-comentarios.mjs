/*
 * ver-comentarios.mjs — lista los comentarios que hay ahora mismo.
 *
 *   node tools/ver-comentarios.mjs
 *
 * PARA QUE ESTA HECHO ASI
 * -----------------------
 * Porque se va a borrar contenido de una base de datos, y borrar sin mirar antes
 * es como no mirar. Esto solo lee: no toca nada.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(readFileSync(join(root, 'site.config.json'), 'utf8'));
const books = JSON.parse(readFileSync(join(root, 'data/books.json'), 'utf8')).books;
const sb = cfg.supabase || {};
const log = (s) => process.stdout.write(s + '\n');

if (!sb.enabled || !sb.url || !sb.anonKey) {
  log('  La comunidad no esta activada en site.config.json.');
  process.exit(0);
}

const api = async (path) => {
  const res = await fetch(`${sb.url}/rest/v1/${path}`, {
    headers: { apikey: sb.anonKey, Authorization: `Bearer ${sb.anonKey}` },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${res.status} ${text.slice(0, 200)}`);
  return JSON.parse(text);
};

const title = (id) => books.find((b) => b.id === id)?.title || id;

log('');
log('  Comentarios en la base');
log('  ----------------------');

let filas = [];
try {
  filas = await api('comments?select=id,book_id,nickname,is_spoiler,created_at&order=created_at');
} catch (e) {
  log('  No se han podido leer: ' + e.message);
  log('  Puede que la tabla no exista todavia, o que la clave anon no tenga permiso.');
  process.exit(1);
}

if (!filas.length) {
  log('  No hay ninguno.');
  log('');
  process.exit(0);
}

for (const f of filas) {
  log('  ' + String(f.id).padEnd(6) + (title(f.book_id) || f.book_id).padEnd(30) + String(f.nickname).padEnd(20) + (f.is_spoiler ? 'spoiler ' : '        ') + (f.created_at || '').slice(0, 19));
}

log('');
const porNick = {};
for (const f of filas) porNick[f.nickname] = (porNick[f.nickname] || 0) + 1;
log('  ' + filas.length + ' comentario(s), por nombre:');
for (const [n, c] of Object.entries(porNick)) log('    ' + String(n).padEnd(24) + c);
log('');
