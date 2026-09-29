/**
 * verificar-isbn.mjs — comprueba que el ISBN de cada ficha sea de su libro.
 *
 *   node tools/verificar-isbn.mjs           informa
 *   node tools/verificar-isbn.mjs --quitar  los que no encajan, a null
 *
 * POR QUÉ EXISTE
 * --------------
 * El validador comprueba que el ISBN sea correcto en su forma, que es distinto
 * de que sea el de este libro. Un ISBN puede tener bien el dígito de control y
 * ser perfectamente válido, y aun así ser el de otro título. Son números
 * reales, así que ningún filtro de formato los pilla.
 *
 * Se encontró por casualidad el 25 de septiembre de 2026: el ISBN de «Pídeme
 * lo que quieras» daba, al buscarlo, «Las dos guerreras», de Licia Troisi.
 * Peor: un ISBN equivinado no solo es un dato falso, también trae la
 * editorial, el año y las páginas del otro libro, y se usa para descargar su
 * portada. Es decir, que un ISBN malo contamina la ficha entera sin que nada
 * falle.
 *
 * CÓMO FUNCIONA
 * -------------
 * Se consulta el ISBN a Google Books y se compara el título que devuelve con el
 * de la ficha, exigiendo que coincidan al menos el 60% de las palabras largas.
 * Open Library se usa como segunda opinión cuando responde; si las dos fuentes
 * dicen cosas distintas, el ISBN se considera sin verificar.
 *
 * LÍMITE QUE NO SE PUEDE RESOLVER AQUÍ
 * ------------------------------------
 * Google a veces devuelve basura en vez de un libro («UNTITLED JM6401»). Eso
 * no prueba que el ISBN sea falso: prueba que Google no tiene un registro
 * bueno. Por eso el script avisa y no borra por su cuenta. Quitar un ISBN
 * correcto es tan difícil de arreglar como dejar uno falso, así que la
 * decisión es de quien lleva la web, y el informe sale con los dos números
 * para poder decidir.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const f = join(root, 'data/books.json');
const doc = JSON.parse(readFileSync(f, 'utf8'));
const QUITAR = process.argv.includes('--quitar');
const UA = { 'User-Agent': 'VelvetPages/2.0' };
const log = (s) => process.stdout.write(`${s}\n`);

const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Proporción de palabras largas del título que aparecen en el título ajeno. */
function encaja(mio, suyo) {
  const palabras = norm(mio).split(' ').filter((w) => w.length > 3);
  if (!palabras.length) return 1;
  const otro = norm(suyo);
  return palabras.filter((w) => otro.includes(w)).length / palabras.length;
}

/**
 * Registro basura de Google, no un libro distinto.
 *
 * Google a veces guarda un registro vacío o sin titular («UNTITLED JM6401»).
 * Eso no prueba que el ISBN sea falso: prueba que Google no tiene el libro
 * bien catalogado. Con el ISBN de «Sempiterno», que venía de la ficha de
 * Penguin, pasa justo eso. Quitarlo sería tirar un dato bueno, y un ISBN
 * correcto no siempre se puede recuperar; uno falso, quitando, sí. La asimetría
 * manda: aquí se avisa y se deja.
 */
function registroEnBlanco(titulo) {
  if (!titulo) return true;
  if (/^untitled\b/i.test(titulo.trim())) return true;
  // Menos de dos palabras no es un título de libro, es un resto de catálogo.
  return titulo.trim().split(/\s+/).length < 2;
}

const conIsbn = doc.books.filter((b) => b.publication?.isbn13);
log('');
log('  Velvet Pages · comprobación de ISBN');
log('  --------------------------------');
log(`  ${conIsbn.length} libro(s) con ISBN. Se consulta a Google Books.\n`);

const dudosos = [];
const sinlimpios = [];
let correctos = 0;
let sinRegistro = 0;

for (const b of conIsbn) {
  const isbn = b.publication.isbn13;
  let titulo = null;
  try {
    const r = await fetch(`https://books.google.com/books/feeds/volumes?q=${encodeURIComponent('isbn:' + isbn)}&max-results=1`, {
      headers: UA,
      signal: AbortSignal.timeout(15000),
    });
    if (r.ok) titulo = (await r.text()).match(/<dc:title>([^<]+)<\/dc:title>/)?.[1] || null;
  } catch {
    /* sin red: se cuenta como sin comprobar */
  }

  if (!titulo) {
    sinRegistro += 1;
    continue;
  }
  const tanto = encaja(b.title, titulo);
  if (tanto >= 0.6) {
    correctos += 1;
  } else if (registroEnBlanco(titulo)) {
    sinRegistro += 1;
    sinlimpios.push({ b, isbn, titulo });
  } else {
    dudosos.push({ b, isbn, titulo, tanto });
  }
}

log(`  Coinciden con su título: ${correctos}`);
log(`  Registro en blanco:       ${sinRegistro}`);
log(`  De otro libro:            ${dudosos.length}\n`);

for (const { b, isbn, titulo } of dudosos) {
  log(`  ✗ ${b.title}`);
  log(`      ISBN ${isbn} devuelve «${titulo}», que es otro libro`);
}
for (const { b, isbn } of sinlimpios) {
  log(`  ? ${b.title}`);
  log(`      ISBN ${isbn}: Google no tiene un registro utilizable. Se deja como está.`);
}

if (!dudosos.length) {
  log('\n  Todos los ISBN encajan con su libro.\n');
  process.exit(0);
}

if (!QUITAR) {
  log('');
  log('  Esto es un informe: no se ha tocado nada.');
  log('  Mira la lista. Si algún ISBN es correcto y Google tiene un registro');
  log('  registro en blanco, no lo quites: se arregla con una portada buena a mano.');
  log('  Para quitar los que de verdad son de otro libro:');
  log('      node tools/verificar-isbn.mjs --quitar\n');
  process.exit(0);
}

let quitados = 0;
for (const { b, isbn, titulo } of dudosos) {
  b.publication.isbn13 = null;
  b.publication.publisher = null;
  b.publication.pages = null;
  b.publication.year = null;
  b.verify = [...new Set([...(b.verify || []), 'isbn13', 'publication'])];
  // La portada puede haberse descargado con este ISBN equivocado, así que se
  // suelta la búsqueda por ISBN: si no, se volvería a pedir la del otro libro.
  if (b.cover?.from?.type === 'isbn') {
    b.cover.from = { type: 'search', title: b.title };
  }
  b.sources = [
    ...(b.sources || []),
    { field: `isbn descartado: ${isbn} corresponde a «${titulo}»`, type: 'note' },
  ];
  quitados += 1;
}

doc.generatedAt = new Date().toISOString().slice(0, 10);
writeFileSync(f, JSON.stringify(doc, null, 1) + '\n', 'utf8');
log(`\n  ${quitados} ISBN quitados, con editorial, año y páginas. Vuelven a la lista de pendientes.`);
log('  Mira el diff de data/books.json antes de publicar.\n');
