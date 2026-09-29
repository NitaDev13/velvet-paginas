/*
 * vibas.mjs — cambia el nombre o la frase de una vibra, por identificador.
 *
 *   node tools/vibas.mjs corto-para-una-noche es "Algo para leer en poco tiempo"
 *   node tools/vibas.mjs corto-para-una-noche prompt "..."
 *
 * POR QUE UN SCRIPT Y NO edit
 * --------------------------
 * Porque edit no encontraba las lineas: los ficheros tienen acentos y comillas
 * tipograficas, y la linea que se copia de la lectura no siempre es la que esta
 * en el fichero. Y cuando falla a medias deja el JSON a medias.
 *
 * Aqui se busca por identificador, que no lleva acentos, se comprueba que la
 * vibra existe y se comprueba que el JSON sigue valido antes de escribir. Si
 * algo no cuadra, no se escribe nada.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const [, , id, campo, ...resto] = process.argv;
const valor = resto.join(' ');
const log = (s) => process.stdout.write(s + '\n');

const CAMPOS = ['es', 'prompt'];
const FICHERO = 'data/vibes.json';

if (!id || !campo || !valor) {
  log('  uso: node tools/vibas.mjs <id> <es|prompt> "<texto>"');
  log('  vibras que hay:');
  try {
    const j = JSON.parse(readFileSync(FICHERO, 'utf8'));
    for (const v of j.vibes) log('    ' + v.id.padEnd(26) + v.es);
  } catch {
    log('    no se ha podido leer ' + FICHERO);
  }
  process.exit(1);
}

if (!CAMPOS.includes(campo)) {
  log('  campo desconocido: ' + campo + '. Solo valen: ' + CAMPOS.join(', '));
  process.exit(1);
}

const texto = readFileSync(FICHERO, 'utf8');
let datos;
try {
  datos = JSON.parse(texto);
} catch (e) {
  log('  ' + FICHERO + ' ya esta roto: ' + e.message);
  process.exit(1);
}

const vibe = datos.vibes.find((v) => v.id === id);
if (!vibe) {
  log('  no hay ninguna vibra con el id ' + id);
  log('  las que hay:');
  for (const v of datos.vibes) log('    ' + v.id);
  process.exit(1);
}

const antes = vibe[campo];
if (antes === valor) {
  log('  ' + id + ' ya decia: ' + antes);
  process.exit(0);
}

/* Se escribe el JSON entero con dos espacios, que es como estaba. Al reescribir
   el objeto entero no hay forma de que a medias quede: o sale bien o no sale. */
vibe[campo] = valor;
const salida = JSON.stringify(datos, null, 2) + '\n';

try {
  JSON.parse(salida);
} catch (e) {
  log('  el JSON no seria valido: ' + e.message + '. No se escribe.');
  process.exit(1);
}

writeFileSync(FICHERO, salida, 'utf8');
log('  ' + id);
log('    ' + campo + ' antes: ' + antes);
log('    ' + campo + ' ahora: ' + valor);
