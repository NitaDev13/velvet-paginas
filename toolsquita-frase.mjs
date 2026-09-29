/*
 * quita-frase.mjs — quita una frase concreta de un fichero JSON, por linea.
 *
 *   node tools/quita-frase.mjs data/taxonomy.json 315 "Es un trope con aviso:"
 *
 * POR QUE NO SE USA edit NI REPARAR
 * ---------------------------------
 * edit no encuentra la linea porque el fichero lleva comillas y espacios que no
 * se ven bien al copiarlas de la lectura, y fallar a medias es peor que no
 * intentarlo. reparar.mjs pillo dos veces la linea equivocada en una sola sesion
 * y dejo ficheros con llaves sin cerrar. Este comprueba que la linea es la que
 * cree, quita el trozo y vuelve a comprobar que el JSON sigue valido.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const [fichero, numero, trozo] = process.argv.slice(2);
const log = (s) => process.stdout.write(s + '\n');

if (!fichero || !numero || !trozo) {
  log('  uso: node tools/quita-frase.mjs <fichero> <linea> "<frase>"');
  process.exit(1);
}

const lineas = readFileSync(fichero, 'utf8').split('\n');
const i = Number(numero) - 1;

if (i < 0 || i >= lineas.length) {
  log('  la linea ' + numero + ' no existe. El fichero tiene ' + lineas.length);
  process.exit(1);
}

const antes = lineas[i];
if (!antes.includes(trozo)) {
  log('  L' + numero + ' no contiene: ' + trozo);
  log('    lo que hay: ' + antes.trim().slice(0, 90));
  process.exit(1);
}

const despues = antes.replace(trozo, '').replace(/\s{2,}$/, '').replace(/\s+,/, ',');
lineas[i] = despues;

if (despues === antes) {
  log('  no ha cambiado nada. No se escribe.');
  process.exit(1);
}

if (fichero.endsWith('.json')) {
  try {
    JSON.parse(lineas.join('\n'));
  } catch (e) {
    log('  el JSON dejaria de ser valido: ' + e.message);
    log('    No se escribe.');
    process.exit(1);
  }
}

writeFileSync(fichero, lineas.join('\n'), 'utf8');
log('  L' + numero);
log('    antes:  ' + antes.trim().slice(0, 96));
log('    ahora:  ' + despues.trim().slice(0, 96));
