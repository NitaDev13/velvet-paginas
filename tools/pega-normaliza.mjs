/*
 * pega-normaliza.mjs — sustituye en un fichero los metacomentos combinantes por
 * su forma escrita con escapes.
 *
 *   node tools/pega-normaliza.mjs src/app.js
 *
 * POR QUE
 * -------
 * La expresion que quita las tildes al normalizar texto es /[\u0300-\u036f]/g:
 * un rango de caracteres combinantes Unicode, del 0300 al 036F. Escritos con
 * escapes, que es como estaban.
 *
 * Al escribir el fichero de otra forma, esos caracteres se copiaron tal cual, y
 * en el fichero quedan como combining marks sueltos. No es lo mismo: un editor
 * que no los espera, un filtro de grep o un guardado con otra codificacion los
 * mueven, y un dia la busqueda "cafe" deja de encontrar "café" sin que nadie sepa
 * por que. Se escribe siempre con escapes.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const fichero = process.argv[2] || 'src/app.js';
const log = (s) => process.stdout.write(s + '\n');

const COMB = /[̀-ͯ]/g;
const ESC = '[\\u0300-\\u036f]';

const antes = readFileSync(fichero, 'utf8');
const cuantos = (antes.match(COMB) || []).length;

if (!cuantos) {
  log('  ' + fichero + ': no hay metacomentos combinantes sueltos.');
  process.exit(0);
}

const despues = antes.replace(COMB, ESC);
writeFileSync(fichero, despues, 'utf8');
log('  ' + fichero + ': ' + cuantos + ' metacomentos combinantes cambiados por su escape.');
log('  Queda: ' + despues.match(/\\u0300/g)?.length + ' apariciones de la forma con escape.');
log('');
