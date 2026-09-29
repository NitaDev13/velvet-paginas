/*
 * pon-hea.mjs — apunta el final de un libro que ha dicho quien lleva la web.
 *
 *   node tools/pon-hea.mjs clausula-de-convivencia HFN "acaba bien"
 *   node tools/pon-hea.mjs culpa-nuestra OPEN "se queda abierto"
 *
 * POR QUÉ EXISTE Y POR QUÉ ES TAN BORRADOR
 * ----------------------------------------
 * Decir cómo acaba un libro es el dato que más seDamn de este. Si está mal, la
 * que buscaba final feliz se lleva un final abierto y no vuelve a fiarse. Por eso
 * no se deduce: se escribe lo que dice alguien.
 *
 * Aqui solo se escribe lo que ha dicho la autora de esta web, que es la unica
 * fuente que hay. Y por eso se marca con heaBy.source = "user", que no es lo
 * mismo que "lo declaró la editorial" ni que "lo confirmaron 20 lectoras". La
 * ficha lo dice con esas palabras, para que quien lo lee sepa de donde sale.
 *
 * Y el "hea" se queda en verify, aunque el libro ya tenga final. Motivo: que el
 * dato venga de la dueña de la web no lo vuelve cierto, solo lo vuelve dicho por
 * alguien. Lo que lo confirma es que lo lean las lectoras. En la ficha hay un
 * boton para el final, y la pagina /hea/ lo rellena sola.
 *
 * QUE NO SE ROMPA NADA
 * -------------------
 * Antes de escribir comprueba que el id existe, que el final es uno de los cuatro
 * que hay en el taxonomia, y despues comprueba que el JSON sigue valido. Si algo
 * no cuadra no se toca el fichero.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const FICHERO = 'data/books.json';
const [id, final, ...resto] = process.argv.slice(2);
const nota = resto.join(' ');
const log = (s) => process.stdout.write(s + '\n');

if (!id || !final) {
  log('  uso: node tools/pon-hea.mjs <id> <HEA|HFN|OPEN> "<nota>"');
  process.exit(1);
}

const texto = readFileSync(FICHERO, 'utf8');
const datos = JSON.parse(texto);
const taxonomia = JSON.parse(readFileSync('data/taxonomy.json', 'utf8'));

const validos = taxonomia.hea.map((h) => h.id);
if (!validos.includes(final)) {
  log('  "' + final + '" no es un final de este sitio.');
  log('  Los que hay: ' + validos.join(', '));
  process.exit(1);
}

const libro = datos.books.find((b) => b.id === id);
if (!libro) {
  log('  no hay ningun libro con el id ' + id);
  process.exit(1);
}

const antes = libro.hea;
libro.hea = final;
libro.heaBy = { source: 'user' };
if (nota) libro.heaNote = nota;

/* El hea se queda en verify a proposito. Ver la nota de arriba. */
if (!Array.isArray(libro.verify)) libro.verify = [];
if (!libro.verify.includes('hea')) libro.verify.unshift('hea');

const salida = JSON.stringify(datos, null, 2) + '\n';
try {
  JSON.parse(salida);
} catch (e) {
  log('  el JSON no seria valido: ' + e.message + '. No se escribe.');
  process.exit(1);
}

writeFileSync(FICHERO, salida, 'utf8');
log('  ' + libro.title);
log('    final:  ' + antes + '  ->  ' + final + (nota ? '  (' + nota + ')' : ''));
log('    quien:  lo dice la autora de esta web, no la editorial');
log('    verify: ' + libro.verify.join(', '));
log('');
