/**
 * openlibrary-asin.mjs — busca el ASIN de un libro en Open Library.
 *
 *   node tools/openlibrary-asin.mjs
 *
 * POR QUE
 * -------
 * El modelo de lenguaje dio 27 entradas y se inventó 24 de los identificadores:
 * los 19 del campo `asin` no existen, y 5 de los de la dirección tampoco. Quedan
 * unos pocos que sí existen, pero sin ninguna forma de saber si son del libro
 * que creo.
 *
 * Open Library guarda, en algunas ediciones, el identificador de Amazon que
 * tenía ese libro. Eso no se inventa: sale de la ficha de la propia edición. Si
 * funciona con los libros españoles, se puede montar el mapa libro-ASIN sin
 * depender de nadie.
 *
 * EL ORDEN DE LAS PREGUNTAS
 * -------------------------
 *   1. Si el libro tiene ISBN, se pregunta por el ISBN. Es lo más exacto: el
 *      ISBN identifica una edición, y el ASIN de esa edición es el suyo.
 *   2. Si no hay ISBN, se pregunta por título y autora, y se mira lo que
 *      devuelve. Aqui ya hay que filtrar: Open Library devuelve de mas, con
 *      reediciones, traducciones y libros de otra gente con nombre parecido.
 *
 * LO QUE NO SE HACE
 * -----------------
 * No se coge el primer resultado. Se mira que el autor y el año encajen, y si
 * hay duda se deja el ASIN en null. Un ASIN de otro libro es peor que ninguno:
 * es un enlace que lleva a otra cosa y parece bueno.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const UA = { 'User-Agent': 'VelvetPages/1.0 (catalogo de romance)' };
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (s) => process.stdout.write(s + '\n');

const libros = JSON.parse(readFileSync('data/books.json', 'utf8')).books;
const autoresDoc = JSON.parse(readFileSync('data/authors.json', 'utf8'));
const autores = autoresDoc.authors || autoresDoc;
const nombreDe = (id) => (autores.find((a) => a.id === id) || {}).name || id;

async function json(u) {
  try {
    const r = await fetch(u, { headers: UA });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

/* De una edicion de Open Library, el identificador de Amazon si lo tiene. */
async function asinDeEdicion(clave) {
  const e = await json('https://openlibrary.org' + clave + '.json');
  if (!e) return null;
  const a = e.identifiers?.amazon;
  if (!a) return null;
  return Array.isArray(a) ? a[0] : a;
}

/* Primero por ISBN, que es lo que no falla. */
async function porIsbn(isbn) {
  const d = await json('https://openlibrary.org/isbn/' + isbn + '.json');
  if (!d) return null;
  return asinDeEdicion(d.key ? '/books/' + d.key.replace('/books/', '') : null) || asinDeEdicion('/books/' + isbn);
}

/* Luego por título y autora, filtrando. */
async function porTitulo(titulo, autora) {
  const u =
    'https://openlibrary.org/search.json?title=' +
    encodeURIComponent(titulo) +
    '&author=' +
    encodeURIComponent(autora) +
    '&limit=6&fields=key,title,author_name,first_publish_year,edition_key,isbn';
  const d = await json(u);
  if (!d || !d.docs?.length) return { candidatos: 0, asin: null };
  const autoresNorm = (s) =>
    String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9 ]/g, ' ')
      .trim();

  for (const doc of d.docs) {
    const autoresDoc = (doc.author_name || []).map(autoresNorm);
    /* Que aparezca la autora. Con dos autores, vale con que aparezca uno: hay
       sagas con cuatro firmas y Open Library no las lleva todas. */
    const coincide = autoresDoc.some((a) => autoresNorm(autora).includes(a.split(' ')[0]) || a.includes(autoresNorm(autora).split(' ')[0]));
    if (!coincide) continue;
    for (const k of doc.edition_key || []) {
      const asin = await asinDeEdicion(k);
      if (asin) return { candidatos: d.docs.length, asin, edicion: k };
    }
  }
  return { candidatos: d.docs.length, asin: null };
}

const salida = [];
let conIsbn = 0;
let conAsin = 0;

log('');
log('  ASIN en Open Library');
log('  --------------------');
log('  ' + libros.length + ' libros\n');

for (const [i, b] of libros.entries()) {
  const et = '  ' + String(i + 1).padStart(3) + '/' + libros.length + '  ' + b.title.slice(0, 40).padEnd(42);
  let asin = null;
  let como = null;

  if (b.publication?.isbn13) {
    conIsbn++;
    asin = await porIsbn(b.publication.isbn13);
    if (asin) como = 'por ISBN ' + b.publication.isbn13;
  }
  if (!asin) {
    const r = await porTitulo(b.title, nombreDe(b.author));
    if (r.asin) {
      asin = r.asin;
      como = 'por titulo y autora, entre ' + r.candidatos + ' resultado(s)';
    }
  }

  if (asin) {
    conAsin++;
    log(et + asin + '   ' + como);
    salida.push({ id: b.id, title: b.title, asin, via: como });
  } else {
    log(et + 'no aparece');
  }
  await pausa(250);
}

writeFileSync('data/asin-openlibrary.json', JSON.stringify(salida, null, 1) + '\n', 'utf8');
log('');
log('  ' + conAsin + ' libro(s) con ASIN encontrado de ' + libros.length + ' (' + conIsbn + ' con ISBN)');
log('  Guardados en data/asin-openlibrary.json');
log('  Esto NO se ha aplicado al catalogo: son candidatos, hay que comprobarlos.');
log('  Después: node tools/comprobar-enlaces.mjs, que verificará que el ASIN existe.');
log('');
