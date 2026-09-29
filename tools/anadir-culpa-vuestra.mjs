/**
 * anadir-culpa-vuestra.mjs — mete el cuarto libro de Culpables en el catálogo.
 *
 *   node tools/anadir-culpa-vuestra.mjs            dice qué haría
 *   node tools/anadir-culpa-vuestra.mjs --escribir lo aplica
 *
 * POR QUÉ HA HECHO FALTA
 * ---------------------
 * Llegó un enlace de Amazon de «Culpa vuestra» en el fichero de enlaces y el
 * verificador avisó de que había un enlace sin libro reconocible. Ese aviso
 * es justo para esto: un enlace a un libro que falta en el catálogo es un
 * agujero, y aquí era el cuarto de una saga de la que teníamos tres.
 *
 * POR QUÉ LOS DATOS ESTÁN EN UN JSON
 * -----------------------------------
 * La sinopsis oficial es un párrafo largo en castellano con comillas y tildes.
 * Escribirla dentro de este fichero de código ya falló una vez: el resultado
 * fue un ReferenceError en una línea donde el código estaba bien mirado, con
 * las llaves cuadradas, las comas parejas y el identificador sin rarezas. No
 * las llaves cuadradas, las comas parejas y el identificador sin rarezas. No
 * merecía la pena seguir: en un JSON el error se ve al abrir el fichero.
 * ES SECUENCIAL
 * -------------
 * Como todos los lotes: se ejecuta una vez. Si el libro ya está, no hace nada.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const ESCRIBIR = process.argv.includes('--escribir');
const HOY = new Date().toISOString().slice(0, 10);
const log = (s) => process.stdout.write(`${s}\n`);

const nuevo = JSON.parse(readFileSync('data/culpa-vuestra.json', 'utf8'));
delete nuevo._nota;
delete nuevo._nota2;

const doc = JSON.parse(readFileSync('data/books.json', 'utf8'));
const existe = doc.books.some((b) => b.id === nuevo.id);

log('');
log('  Velvet Pages · Culpa vuestra');
log('  ----------------------------');

if (existe) {
  log('  Ya está en el catálogo, no se toca.');
  log('');
  process.exit(0);
}

log('  ' + nuevo.title + ', de Mercedes Ron, ' + nuevo.series.name + ' ' + nuevo.series.order);
log('  ' + nuevo.publication.publisher + ', ' + nuevo.publication.year + ', ' + nuevo.publication.pages + ' páginas');
log('  ISBN ' + nuevo.publication.isbn13);
log('  Sinopsis oficial: ' + (nuevo.sinopsis || '').length + ' caracteres');
log('  Portada: ' + (nuevo.cover.from ? nuevo.cover.from.path : 'ninguna'));

if (!ESCRIBIR) {
  log('');
  log('  Esto es un simulacro. Para aplicarlo:  node tools/anadir-culpa-vuestra.mjs --escribir');
  log('');
  process.exit(0);
}

nuevo.updatedAt = HOY;
doc.books.push(nuevo);
doc.generatedAt = HOY;
writeFileSync('data/books.json', JSON.stringify(doc, null, 1) + '\n', 'utf8');

log('');
log('  Añadido. El catálogo queda en ' + doc.books.length + ' libros.');
log('  Ahora: npm run validar, npm run covers, npm run build');
log('');
