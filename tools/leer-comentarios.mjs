/*
 * leer-comentarios.mjs — lee los comentarios con su texto entero.
 *
 *   node tools/leer-comentarios.mjs
 *
 * Solo lee. Sirve para no borrar por id sin saber lo que hay debajo.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(readFileSync(join(root, 'site.config.json'), 'utf8'));
const books = JSON.parse(readFileSync(join(root, 'data/books.json'), 'utf8')).books;
const sb = cfg.supabase || {};
const log = (s) => process.stdout.write(s + '\n');
const titulo = (id) => books.find((b) => b.id === id)?.title || id;

if (!sb.enabled) {
  log('  La comunidad no esta activada.');
  process.exit(0);
}

const r = await fetch(`${sb.url}/rest/v1/comments?select=id,book_id,nickname,body,is_spoiler,created_at&order=created_at`, {
  headers: { apikey: sb.anonKey },
});
if (!r.ok) {
  log('  No se han podido leer: ' + r.status);
  process.exit(1);
}
const filas = await r.json();

log('');
for (const f of filas) {
  const esp = f.is_spoiler ? '   [spoiler]' : '';
  log('  ' + '-'.repeat(74));
  log('  ' + (titulo(f.book_id) || f.book_id) + esp);
  log('  ' + f.created_at + '   id ' + f.id.slice(0, 8) + '   ' + f.nickname);
  log('');
  for (const linea of String(f.body || '').split('\n')) log('  | ' + linea);
}
log('  ' + '-'.repeat(74));
log('');
log('  ' + filas.length + ' comentario(s).');
log('');
