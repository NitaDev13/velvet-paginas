/**
 * lote-5.mjs — mete en el catalogo los trece libros de data/lote-5-pendiente.json
 * y las seis autoras nuevas.
 *
 * POR QUE LOS DATOS ESTAN EN UN JSON Y NO AQUI
 * ---------------------------------------------
 * Escribir prosa en castellano dentro de un fichero de codigo ha fallado
 * muchas veces: se cuelan caracteres de otros alfabetos, se pierden comillas y
 * se pegan palabras. Un JSON escrito de una sola vez se lee y se comprueba;
 * un fichero de codigo con la misma prosa dentro no. Ademas asi este script no
 * contiene ni una palabra de castellano, que es lo que lo hace seguro.
 *
 *   node tools/lote-5.mjs            dice que haria, no toca nada
 *   node tools/lote-5.mjs --write    lo aplica
 *
 * ES SECUENCIAL A PROPOSITO
 * -------------------------
 * Cada lote se ejecuta una vez y no se vuelve a ejecutar. Los anteriores ya
 * estan aplicados, asi que correrlos otra vez no hacia falta. Este comprueba
 * que ningun id este repetido antes de escribir nada, que es el unico peligro
 * real de volver a correrlo.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ESCRIBIR = process.argv.includes('--write');
const log = (s) => process.stdout.write(`${s}\n`);

const pendiente = JSON.parse(readFileSync(join(RAIZ, 'data/lote-5-pendiente.json'), 'utf8'));
const librosDoc = JSON.parse(readFileSync(join(RAIZ, 'data/books.json'), 'utf8'));
const autoresDoc = JSON.parse(readFileSync(join(RAIZ, 'data/authors.json'), 'utf8'));

const libros = librosDoc.books;
const autores = autoresDoc.authors || autoresDoc;
const HOY = new Date().toISOString().slice(0, 10);

/* Lo que ya hay, para no duplicar. */
const idsLibro = new Set(libros.map((b) => b.id));
const idsAutor = new Set(autores.map((a) => a.id));

/* Campos que el build espera siempre. */
function completar(b) {
  return {
    coAuthors: [],
    status: 'published',
    publication: { year: null, publisher: null, isbn13: null, pages: null },
    hea: 'UNKNOWN',
    cw: [],
    spice: { level: null, of: 5, door: 'UNKNOWN', source: 'unknown', votes: 0, mean: null, conflict: false },
    ...b,
    cover: b.cover || { src: null, from: null, sourceUrl: null, credited: null, sizes: null, width: null, height: null },
    buy: b.buy || [],
    sources: b.sources || [],
    verify: b.verify || [],
    updatedAt: HOY,
  };
}

log('');
log('  Velvet Pages · lote 5');
log('  ----------------------');

const nuevosLibros = pendiente.books.filter((b) => !idsLibro.has(b.id));
const repetidos = pendiente.books.filter((b) => idsLibro.has(b.id));
const nuevasAutoras = pendiente.authors.filter((a) => !idsAutor.has(a.id));
const autorasRepetidas = pendiente.authors.filter((a) => idsAutor.has(a.id));

log(`  ${pendiente.books.length} libro(s) en el fichero, ${pendiente.authors.length} autora(s)`);
if (repetidos.length) {
  log('');
  log('  Ya estan en el catalogo, se dejan como estan:');
  for (const b of repetidos) log('    · ' + b.title);
}
if (autorasRepetidas.length) {
  for (const a of autorasRepetidas) log('    · ' + a.name + ' (autora)');
}

log(`  ${nuevosLibros.length} libro(s) nuevos, ${nuevasAutoras.length} autora(s) nuevas`);

if (ESCRIBIR && nuevosLibros.length) {
  /* Las autoras primero: un libro que apunta a una autora que no existe
     rompe el indice de autoras del build. */
  for (const a of nuevasAutoras) autores.push({ links: [], bio: null, ...a });
  for (const b of nuevosLibros) libros.push(completar(b));

  librosDoc.generatedAt = HOY;
  if (autoresDoc.authors) autoresDoc.generatedAt = HOY;
  else autores.generatedAt = HOY;

  writeFileSync(join(RAIZ, 'data/books.json'), JSON.stringify(librosDoc, null, 1) + '\n', 'utf8');
  writeFileSync(join(RAIZ, 'data/authors.json'), JSON.stringify(autoresDoc, null, 1) + '\n', 'utf8');

  log('');
  log('  Anadidos:');
  for (const b of nuevosLibros) {
    const a = pendiente.authors.find((x) => x.id === b.author);
    const extra = b.coAuthors?.length ? ` con ${b.coAuthors.length} coautora(s)` : '';
    log(`    · ${b.title} — ${a ? a.name : b.author}${extra}`);
  }
  log('');
  log(`  El catalogo queda en ${libros.length} libros y ${autores.length} autoras.`);
  log('  Ahora: npm run validar, npm run verificar-isbn, npm run build');
  log('');
} else {
  log('');
  log(ESCRIBIR ? '  No hay nada nuevo que anadir.' : '  Esto es un simulacro. Para aplicarlo:  node tools/lote-5.mjs --write');
  log('');
}
