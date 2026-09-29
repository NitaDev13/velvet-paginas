/**
 * Quita "fantasia" de los libros que ya tienen "romantasy".
 *
 * EL FALLO
 * --------
 * Al volver a poner "romantasy" en el catálogo, solo se quitó de donde estaba y
 * se añadió a los ocho que la necesitan. Pero esos ocho ya tenían "fantasia"
 * desde el paso en que se juntaron las dos etiquetas, y eso no se deshizo. Como
 * resultado, los ocho tienen las dos, que es exactamente lo que hace que las
 * dos etiquetas sean la misma cosa.
 *
 * LO QUE QUEDA
 * ------------
 *   romantasy   8 libros. Magia de fondo, la historia de amor es lo que lleva.
 *   fantasia    2 libros, Kimera y Brax. Fantasía que no es sobre todo una
 *               novela de amor, que es lo único que queda de la etiqueta vieja.
 *
 * Y ningún libro con las dos, que es la condición para que signifiquen cosas
 * distintas.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const log = (s) => process.stdout.write(`${s}\n`);

const doc = JSON.parse(readFileSync('data/books.json', 'utf8'));
const HOY = new Date().toISOString().slice(0, 10);

let quitadas = 0;
const cambios = [];

for (const b of doc.books) {
  if (!(b.genres || []).includes('romantasy')) continue;
  if (!(b.genres || []).includes('fantasia')) continue;
  b.genres = b.genres.filter((g) => g !== 'fantasia');
  b.updatedAt = HOY;
  quitadas++;
  cambios.push(b.title);
}

doc.generatedAt = HOY;
writeFileSync('data/books.json', JSON.stringify(doc, null, 1) + '\n', 'utf8');

log('');
log('  ' + quitadas + ' libro(s) se quedan solo con romantasy:');
for (const t of cambios) log('    · ' + t);

const conAmbas = doc.books.filter((b) => (b.genres || []).includes('fantasia') && (b.genres || []).includes('romantasy'));
const soloF = doc.books.filter((b) => (b.genres || []).includes('fantasia'));
const soloR = doc.books.filter((b) => (b.genres || []).includes('romantasy'));
log('');
log('  con las dos a la vez: ' + conAmbas.length + (conAmbas.length ? '  ->  ' + conAmbas.map((b) => b.title).join(', ') : '  (nadie)'));
log('  solo fantasia:  ' + soloF.length + '  ->  ' + soloF.map((b) => b.title).join(', '));
log('  solo romantasy: ' + soloR.length);
log('');
