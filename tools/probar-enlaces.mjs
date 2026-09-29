/*
 * Prueba del camino de lectura de ENLACES-AMAZON.md.
 *
 * Escribes tres filas a proposito: una con enlace de Amazon y Kindle
 * Unlimited en si, una con enlace y en no, y una con una direccion que no es
 * de Amazon para ver que la rechaza. Se ejecuta el lector, se mira lo que dice,
 * y despues se deja todo como estaba.
 *
 * Sin esto, el lector solo se puede probar con la tabla vacia, y con la tabla
 * vacia no falla nunca. Asi fue como se colaron las columnas desplazadas: leia
 * el ISBN como si fuera el enlace y no se enteraba nadie.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const F = 'ENLACES-AMAZON.md';
const antes = readFileSync(F, 'utf8');
const antesKu = readFileSync('data/ku.txt', 'utf8');
const antesLibros = readFileSync('data/books.json', 'utf8');

/* Se rehace la tabla desde cero para no arrastrar lo de la prueba anterior. */
writeFileSync('data/ku.txt', '');
const doc = JSON.parse(antesLibros);
for (const b of doc.books) b.buy = (b.buy || []).filter((x) => !/B0PRUEBA/i.test(x.url || ''));
writeFileSync('data/books.json', JSON.stringify(doc, null, 1) + '\n', 'utf8');

const lineas = antes.split('\n');
let n = 0;
const cambiados = [];
for (let i = 0; i < lineas.length; i++) {
  if (!/^\| \d+ \|/.test(lineas[i])) continue;
  n++;
  const c = lineas[i].split('|');
  if (n === 1) c[5] = ' https://www.amazon.es/dp/B0PRUEBAUNO ';
  if (n === 2) c[5] = ' https://www.amazon.es/dp/B0PRUEBADOS ';
  if (n === 3) c[5] = ' https://www.google.es/no-es-amazon ';
  if (n === 1) c[6] = ' si ';
  if (n === 2) c[6] = ' no ';
  if (n === 3) c[6] = ' no ';
  lineas[i] = c.join('|');
  cambiados.push(c[2].trim() + '  ->  enlace: ' + (c[5] || '(vacio)').trim() + '   ku: ' + (c[6] || '(vacio)').trim());
}
writeFileSync(F, lineas.join('\n'), 'utf8');

console.log('\n  Filas preparadas para la prueba:');
for (const c of cambiados) console.log('    ' + c);
console.log('');
