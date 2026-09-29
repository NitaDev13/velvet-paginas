/*
 * pon-spicy.mjs — apunta el nivel de spicy que ha dicho la autora de la web.
 *
 *   node tools/pon-spicy.mjs lagos 4
 *   node tools/pon-spicy.mjs lagos 4 "que no me dejas tranquila"
 *
 * POR QUÉ SE MARCA COMO "user" Y NO COMO "catalog"
 * ------------------------------------------------
 * catalog es lo que dice la editorial o la sinopsis oficial. user es lo que dice
 * una persona. Aquí es ella, y es distinto: una editorial no se equivoca por
 * estilo, una persona sí.
 *
 * Por eso el nivel va con source "user" y por eso "spice" se queda en verify,
 * aunque el libro ya tenga nivel. El dato sale de alguien, y lo que lo confirma
 * es que lo lean otras lectoras. En la ficha sale el texto que lo dice y hay un
 * botón para cambiarlo, que es como la media pasa a ser de la comunidad.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const FICHERO = 'data/books.json';
const [id, nivel, ...resto] = process.argv.slice(2);
const nota = resto.join(' ');
const log = (s) => process.stdout.write(s + '\n');

if (!id || !nivel) {
  log('  uso: node tools/pon-spicy.mjs <id> <1-5> "[nota]"');
  process.exit(1);
}

const n = Number(nivel);
if (!(n >= 1 && n <= 5)) {
  log('  el nivel tiene que estar entre 1 y 5, y "' + nivel + '" no es un numero.');
  process.exit(1);
}

const original = readFileSync(FICHERO, 'utf8');
let datos;
try {
  datos = JSON.parse(original);
} catch (e) {
  log('  ' + FICHERO + ' ya esta roto: ' + e.message);
  process.exit(1);
}

const libro = datos.books.find((b) => b.id === id);
if (!libro) {
  log('  no hay ningun libro con el id ' + id);
  process.exit(1);
}

const antes = libro.spice.level;
libro.spice = {
  ...libro.spice,
  level: n,
  of: 5,
  source: 'user',
  votes: libro.spice.votes || 0,
  mean: libro.spice.mean ?? null,
  conflict: false,
};
if (nota) libro.spiceNote = nota;

/* "spice" se queda en verify a proposito. Ver la nota de arriba. */
if (!Array.isArray(libro.verify)) libro.verify = [];
if (!libro.verify.includes('spice')) libro.verify.unshift('spice');

const salida = JSON.stringify(datos, null, 2) + '\n';
try {
  JSON.parse(salida);
} catch (e) {
  log('  el JSON no seria valido: ' + e.message + '. No se escribe.');
  process.exit(1);
}

writeFileSync(FICHERO, salida, 'utf8');
log('  ' + libro.title);
log('    nivel:  ' + (antes ?? 'sin nivel') + '  ->  ' + n + '/5');
log('    fuente: lo dice la autora de esta web, queda por confirmar');
log('    verify: ' + libro.verify.join(', '));
