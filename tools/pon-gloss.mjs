/*
 * pon-gloss.mjs — cambia la definición de un trope o de un género.
 *
 *   node tools/pon-gloss.mjs opposites-attract "Dos personas lo más opuestas..."
 *   node tools/pon-gloss.mjs enemies-to-lovers "Se detestan o desconfían..."
 *
 * POR QUÉ NO SE ESCRIBE EL JSON A MANO
 * ------------------------------------
 * Porque en data/taxonomy.json hay una entrada que dice "seETIMEructu". Texto
 * corrupto, de los que no rompen el JSON ni dan error de sintaxis: simplemente
 * quedan escritos, y salen en la página de trope como si fueran palabras. Pasó
 * al escribir el fichero; por eso aquí el texto va como argumento, en UTF-8, y no
 * pasando por la consola de PowerShell.
 *
 * Lo que se escribe se lee y se enseña. Un argumento mal escrito se ve en la
 * línea de abajo antes de tocar nada.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const [id, ...resto] = process.argv.slice(2);
const texto = resto.join(' ').trim();
const log = (s) => process.stdout.write(s + '\n');
const FICHERO = 'data/taxonomy.json';

if (!id || !texto) {
  log('  uso: node tools/pon-gloss.mjs <id-de-trope> "<texto>"');
  log('  para verlo todo:  node tools/ver-tropes.mjs');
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

const trope = datos.tropes.find((t) => t.id === id);
if (!trope) {
  log('  no hay ningun trope con el id ' + id);
  process.exit(1);
}

const antes = trope.gloss;
if (antes === texto) {
  log('  ' + id + ' ya decia: ' + texto);
  process.exit(0);
}

trope.gloss = texto;
const salida = JSON.stringify(datos, null, 2) + '\n';

try {
  JSON.parse(salida);
} catch (e) {
  log('  el JSON no seria valido: ' + e.message + '. No se escribe.');
  process.exit(1);
}

writeFileSync(FICHERO, salida, 'utf8');
log('  ' + id + '  (' + (trope.plain || trope.es) + ')');
log('    antes: ' + antes);
log('    ahora: ' + texto);
log('');
