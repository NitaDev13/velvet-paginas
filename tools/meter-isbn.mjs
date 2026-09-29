/**
 * meter-isbn.mjs — apunta los ISBN encontrados en sus libros.
 *
 *   node tools/meter-isbn.mjs            dice qué haría
 *   node tools/meter-isbn.mjs --escribir lo aplica
 *
 * POR QUÉ HAY QUE APUNTAR EL ISBN ANTES DE HACER EL ENLACE
 * ---------------------------------------------------------
 * El enlace de Amazon que sale de aquí es `amazon.es/dp/{ISBN-10}`, y el
 * ISBN-10 se calcula a partir del ISBN-13. Si el ISBN-13 no es el del libro, el
 * enlace lleva a otro libro, y no hay forma de que el enlace avise de eso: es
 * una dirección correcta con el número equivocado.
 *
 * Así que el orden importa: primero el ISBN, comprobado contra Google Books con
 * `npm run verificar-isbn`, y despues el enlace. Al reves se construiría el
 * enlace con un ISBN de la nada.
 *
 * LO QUE NO SE HACE
 * -----------------
 * El paginado se anota solo cuando todas las fuentes coinciden. Hay un caso, el
 * de Megan Maxwell, en el que una dice 544 páginas y otra 624, y no hay manera de
 * saber cual es la buena. Se deja en null y se dice: un número de páginas
 * equivocado es de los pocos datos que no se ven en la página y se nota en la
 * estantería de cada quien.
 *
 * LAS EDICIONES
 * -------------
 * Los cinco libros del Clan Z tienen dos ediciones: la autopublicada, que es la
 * que teníamos, y la definitiva en castellano de una editorial, que es la que
 * tiene ISBN. Se apunta la de la editorial porque es la que se puede comprar en
 * cualquier sitio, y se deja escrito en la ficha cuál es. Un enlace a otra
 * edición del mismo libro no es un error, pero tiene que saberlo quien lo lee.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const ESCRIBIR = process.argv.includes('--escribir');
const HOY = new Date().toISOString().slice(0, 10);
const log = (s) => process.stdout.write(`${s}\n`);

/* El ISBN-13 tiene que superar su propio digito de control. */
function isbn13Valido(i) {
  if (!/^97[89]\d{10}$/.test(i)) return false;
  let suma = 0;
  for (let k = 0; k < 12; k++) suma += Number(i[k]) * (k % 2 === 0 ? 1 : 3);
  return (10 - (suma % 10)) % 10 === Number(i[12]);
}

const datos = JSON.parse(readFileSync('data/isbn-faltantes.json', 'utf8'));
const doc = JSON.parse(readFileSync('data/books.json', 'utf8'));
const porId = new Map(doc.books.map((b) => [b.id, b]));

log('');
log('  ISBN encontrados en librerías');
log('  ------------------------------');

let puestos = 0;
const problemas = [];
const conEditorial = [];

for (const x of datos.books) {
  const b = porId.get(x.id);
  if (!b) {
    problemas.push(x.id + ': ese id no esta en el catalogo');
    continue;
  }
  if (!isbn13Valido(x.isbn13)) {
    problemas.push(b.title + ': el ISBN ' + x.isbn13 + ' no supera su digito de control, no se anota');
    continue;
  }
  if (b.publication?.isbn13) {
    log('  ' + b.title.slice(0, 38).padEnd(40) + 'ya tenia ISBN ' + b.publication.isbn13 + ', se deja');
    continue;
  }
  b.publication = { ...b.publication, isbn13: x.isbn13, publisher: x.publisher, year: x.year ?? b.publication?.year ?? null, pages: x.pages ?? b.publication?.pages ?? null };
  if (x._edicion && !b.verify.includes('edicion')) b.verify.push('edicion');
  b.updatedAt = HOY;
  puestos++;
  conEditorial.push(b);
  log('  ' + b.title.slice(0, 38).padEnd(40) + x.isbn13 + '  ' + x.publisher);
}

log('');
log('  ' + puestos + ' libro(s) con ISBN nuevo');
if (problemas.length) {
  log('  Con problemas:');
  for (const p of problemas) log('    · ' + p);
}

if (!ESCRIBIR) {
  log('');
  log('  Esto es un simulacro. Para aplicarlo:  node tools/meter-isbn.mjs --escribir');
  log('');
  process.exit(0);
}

doc.generatedAt = HOY;
writeFileSync('data/books.json', JSON.stringify(doc, null, 1) + '\n', 'utf8');
log('  Aplicado.');
log('  Ahora, en este orden:');
log('    npm run verificar-isbn    comprueba que el ISBN es del libro');
log('    npm run enlaces-por-isbn   saca los enlaces de Amazon');
log('    npm run build');
log('');
