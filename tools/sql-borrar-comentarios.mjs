/*
 * sql-borrar-comentarios.mjs — escribe el SQL justo para borrar lo que hay que
 * borrar, y solo eso.
 *
 *   node tools/sql-borrar-comentarios.mjs            lo escribe en salida.sql
 *   node tools/sql-borrar-comentarios.mjs --copiar   lo pone en el portapapeles
 *
 * POR QUÉ UN SQL Y NO UN SCRIPT QUE BORRE
 * ----------------------------------------
 * Porque la seguridad de la base no deja que una sesión anónima borre comentarios
 * de otra sesión. Ya se comprobó dos veces: `seed.mjs --clean` decía "Borrados 9
 * comentarios" y no borraba ninguno, y `borrar-comentarios.mjs --si` decía "La
 * base dice que ha tocado 0 fila(s)" y seguían los nueve.
 *
 * El que puede borrarlos es el editor SQL de Supabase, que entra con tu cuenta.
 * Y hay que tener cuidado con WHICH: hay un comentario tuyo ahí que no se toca,
 * y el sql va con los identificadores concretos, no con "borra lo de esta fecha".
 *
 * LA REGLA
 * --------
 * Los comentarios anteriores al 26 de septiembre de 2026 a las 09:00 (hora de
 * España) están escritos por una herramienta, no por una persona. Se borran.
 * Los de esa hora en adelante los escribió ella, y no se tocan.
 *
 * Ojo con las horas: Supabase las guarda en UTC. Las 09:00 de España son las
 * 07:00 UTC. Por eso el filtro está en UTC, y por eso el comentario de Lagos, que
 * sale como "hace 14 h" en la web, está dentro y no fuera.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(readFileSync(join(root, 'site.config.json'), 'utf8'));
const books = JSON.parse(readFileSync(join(root, 'data/books.json'), 'utf8')).books;
const sb = cfg.supabase || {};
const log = (s) => process.stdout.write(s + '\n');
const titulo = (id) => books.find((b) => b.id === id)?.title || id;

/* 26 de septiembre de 2026, 09:00 en España. En UTC son las 07:00. */
const CORTE = '2026-09-26T07:00:00Z';

if (!sb.enabled) {
  log('  La comunidad no esta activada.');
  process.exit(0);
}

const r = await fetch(`${sb.url}/rest/v1/comments?select=id,book_id,nickname,created_at&order=created_at`, {
  headers: { apikey: sb.anonKey },
});
if (!r.ok) {
  log('  No se han podido leer los comentarios: ' + r.status);
  process.exit(1);
}
const filas = await r.json();

const fuera = filas.filter((f) => f.created_at < CORTE);
const dentro = filas.filter((f) => f.created_at >= CORTE);

log('');
log('  Lo que hay ahora mismo');
log('  -----------------------');
log('  Total: ' + filas.length);
log('');
log('  A BORRAR (' + fuera.length + '), anteriores al 26 de septiembre a las 09:00:');
for (const f of fuera) log('    ' + String(f.id).slice(0, 8) + '  ' + f.created_at.slice(0, 16) + '  ' + titulo(f.book_id));
log('');
log('  A DEJAR (' + dentro.length + '), de las 09:00 en adelante:');
for (const f of dentro) log('    ' + String(f.id).slice(0, 8) + '  ' + f.created_at.slice(0, 16) + '  ' + titulo(f.book_id));
log('');

if (!fuera.length) {
  log('  No hay nada que borrar.');
  log('');
  process.exit(0);
}

if (!dentro.length) {
  log('  ! OJO: no queda ningun comentario tuyo. Si hay alguno tuyo, para y mira,');
  log('    porque esto los borraria todos.');
  log('');
  process.exit(1);
}

const lista = fuera.map((f) => `'${f.id}'`).join(',\n  ');
const listaPlana = fuera.map((f) => `'${f.id}'`).join(', ');

/* SIN ACENTOS, A PROPOSITO.
 *
 * Esto se pega en un panel web, en un campo de texto de otra pagina. Si el SQL
 * lleva tildes, hay que confiar en que la cadena viaja bien enterita, y si no
 * viaja bien, el error sale como un problema de sintaxis SQL que no tiene nada
 * que ver con la causa. El SQL no necesita tildes: los identificadores son
 * ASCII y los comentarios son para quien lee.
 *
 * Los comentarios en castellano con acentos estan en el changelog, que es un
 * fichero de texto. Aqui solo hacen falta las ordenes. */
const sql = `-- Velvet Paginas: borrar los comentarios que escribio una herramienta.
-- Son ${fuera.length} de ${filas.length}. NO se toca ninguno de los ${dentro.length} de abajo.
--
-- Pegalo en Supabase > SQL Editor > New query > Run.
-- Antes conviene mirar que son esos:
--   SELECT id, book_id, created_at FROM comments
--   WHERE id IN (${listaPlana});

DELETE FROM reactions
WHERE comment_id IN (
  ${lista}
);

DELETE FROM comments
WHERE id IN (
  ${lista}
);

-- Comprobacion: tiene que salir ${dentro.length}.
SELECT count(*) AS comentarios_que_quedan FROM comments;
`;

const destino = join(root, 'salida.sql');
writeFileSync(destino, sql, 'utf8');
log('  SQL escrito en salida.sql');
log('  Pegalo en: supabase.com > tu proyecto > SQL Editor > New query > Run');
log('');

if (process.argv.includes('--copiar')) {
  try {
    const { execFileSync } = await import('node:child_process');
    execFileSync('clip', { input: sql });
    log('  Y ademas esta en el portapapeles.');
    log('');
  } catch {
    log('  No se ha podido copiar al portapapeles. Abre salida.sql y copialo a mano.');
    log('');
  }
}
