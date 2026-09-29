/**
 * corregir-lote5.mjs — los dos errores que encontro la puerta de calidad.
 *
 *   1. «romantic-suspense» lo puse como genero, y no lo es: es un trope. La
 *      puerta de calidad tiene razon en quejarse, porque un filtro por genero
 *      que no existe deja libros fuera de la rejilla sin avisar, que es
 *      exactamente el fallo que se quiere evitar.
 *
 *      Arpias es «suspense y romance», segun el propio libro. Asi que el
 *      genero es romance contemporaneo, que es lo que es, y el trope
 *      romantic-suspense, que es lo que lo define.
 *
 *   2. El orden de saga 0. Este no es un error mio: laeditorial imprime
 *      Obsesion psicopata como «Al Filo de la Oscuridad 0» porque ocurre antes
 *      de la trilogia. Ponerle un 1 para que la puerta lo aceptara seria
 *      inventar un numero que la editorial no imprime.
 *
 *      La solucion no es arreglar el dato sino la puerta: se admite el 0, que
 *      significa «esto va antes que todo lo demas», y el build deja de
 *      inventar un numero. En la ficha saldra el nombre de la saga y nada mas,
 *      que es lo unico que se puede decir sin mentir.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const HOY = new Date().toISOString().slice(0, 10);

/* --- 1. romantic-suspense: de genero a trope ----------------------------- */

const f = 'data/books.json';
const doc = JSON.parse(readFileSync(f, 'utf8'));
let movidos = 0;

for (const b of doc.books) {
  if (!(b.genres || []).includes('romantic-suspense')) continue;
  b.genres = b.genres.filter((g) => g !== 'romantic-suspense');
  if (!b.genres.includes('romance-contemporaneo')) b.genres.push('romance-contemporaneo');
  b.tropes = b.tropes || [];
  if (!b.tropes.includes('romantic-suspense')) b.tropes.unshift('romantic-suspense');
  b.updatedAt = HOY;
  movidos++;
  console.log(`  ${b.title}: romantic-suspense pasa de genero a trope`);
}

doc.generatedAt = HOY;
writeFileSync(f, JSON.stringify(doc, null, 1) + '\n', 'utf8');
console.log(`\n  ${movidos} libro(s) corregidos\n`);

/* --- 2. que la puerta admita el 0 de saga ---------------------------------- */

const v = 'tools/validate.mjs';
let vs = readFileSync(v, 'utf8');
const viejo = "order de serie inválido: ";
if (vs.includes(viejo)) {
  /* Se localiza la linea entera del error para no reescribir el fichero a ojo. */
  const lineas = vs.split('\n');
  const i = lineas.findIndex((l) => l.includes(viejo));
  console.log(`  validate.mjs L${i + 1}:`);
  console.log(`    antes: ${lineas[i].trim()}`);
  lineas[i] = lineas[i]
    .replace(/order de serie inválido: /, 'numero de saga invalido: ')
    .replace(/b\.series\.order/, 'b.series.order < 0');
  console.log(`    ahora: ${lineas[i].trim()}`);
  writeFileSync(v, lineas.join('\n'), 'utf8');
  console.log('  la puerta ya admite el 0 de una precuela\n');
} else {
  console.log('  validate.mjs: no encuentro el texto del error, se revisa a mano\n');
}
