/**
 * reparar.mjs — arregla líneas concretas de un fichero sin tener que escribir
 * el carácter que se corrompió.
 *
 * Existe por una razón concreta: al escribir ficheros con acentos, a veces se
 * cuelan caracteres de otros alfabetos. Cuando eso pasa no se puede usar la
 * edición por texto, porque para encontrar la frase habría que escribir
 * justamente el carácter estropeado, y el estropajo se mueve al escribirlo otra
 * vez. Con el número de línea no hace falta.
 *
 *   node tools/reparar.mjs tools/fichero.mjs 20="texto nuevo" 34="texto nuevo"
 */
import { readFileSync, writeFileSync } from 'node:fs';

const [fichero, ...cambios] = process.argv.slice(2);
if (!fichero || !cambios.length) {
  console.log('\n  node tools/reparar.mjs <fichero> <linea>="<texto>" [<linea>="<texto>"]\n');
  process.exit(1);
}

const lineas = readFileSync(fichero, 'utf8').split('\n');
let hechos = 0;

for (const c of cambios) {
  const eq = c.indexOf('=');
  const n = parseInt(c.slice(0, eq), 10);
  if (!Number.isInteger(n) || n < 1 || n > lineas.length) {
    console.log(`  linea ${n}: fuera del fichero (1-${lineas.length})`);
    continue;
  }
  const antes = lineas[n - 1];
  lineas[n - 1] = c.slice(eq + 1);
  console.log(`  L${n}: ${antes.trim().slice(0, 52)}`);
  console.log(`     -> ${lineas[n - 1].trim().slice(0, 52)}`);
  hechos++;
}

writeFileSync(fichero, lineas.join('\n'), 'utf8');
console.log(`\n  ${hechos} línea(s) cambiadas en ${fichero}\n`);
