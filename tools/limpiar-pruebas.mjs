/*
 * Deja el catalogo como estaba antes de las pruebas.
 *
 * Las pruebas escriben enlaces de mentira (B0PRUEBA...) y libros en
 * data/ku.txt para comprobar que el lector hace lo que debe. Al terminar hay
 * que deshacerlo, y cuanto mas automatico mejor: si se olvida, la web anuncia
 * enlaces de Amazon rotos y libros en Kindle Unlimited que no lo estan.
 *
 * Se ejecuta solo: comprueba si queda algo de prueba y, si no, no toca nada.
 */
import { readFileSync, writeFileSync } from 'node:fs';

let limpio = 0;

/* Enlaces de mentira en las fichas. */
const doc = JSON.parse(readFileSync('data/books.json', 'utf8'));
for (const b of doc.books) {
  const antes = (b.buy || []).length;
  b.buy = (b.buy || []).filter((x) => !/B0PRUEBA/i.test(x.url || ''));
  if ((b.buy || []).length !== antes) limpio++;
}
writeFileSync('data/books.json', JSON.stringify(doc, null, 1) + '\n', 'utf8');

/* La lista de Kindle Unlimited, que solo debe tener lo que se haya escrito a mano. */
const ku = readFileSync('data/ku.txt', 'utf8');
const limpioKu = ku
  .split('\n')
  .filter((x) => !/B0PRUEBA/i.test(x))
  .join('\n');
if (limpioKu !== ku) {
  writeFileSync('data/ku.txt', limpioKu, 'utf8');
}

/* La tabla, sin filas de prueba. */
const F = 'ENLACES-AMAZON.md';
const tabla = readFileSync(F, 'utf8');
const tablaLimpia = tabla.replace(/https?:\/\/(www\.)?(amazon|google)\.[^\s|]*B0PRUEBA[^\s|]*/g, '');
const sinKu = tablaLimpia.replace(/(\|)\s*(si|yes)\s*(\|)/g, '$1$3');
if (tablaLimpia !== tabla || sinKu !== tablaLimpia) {
  writeFileSync(F, sinKu, 'utf8');
  limpio++;
}

console.log(`\n  ${limpio} libro(s) y ${sinKu !== tablaLimpia ? 'filas' : 'sin filas'} de prueba quitadas.`);
if (!limpio) console.log('  No quedaba nada de prueba.');
console.log('');
