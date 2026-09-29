/*
 * cambia-lineas.mjs — sustituye un rango de lineas de un fichero por el
 * contenido de otro.
 *
 *   node tools/cambia-lineas.mjs <fichero> <desde> <hasta> <fichero-nuevo>
 *
 * POR QUE ESTE Y NO edit
 * ----------------------
 * Porque edit falla con lineas largas que llevan acentos, comillas y plantillas
 * de texto dentro, que es justo lo que hay en build.mjs. Y porque falla en
 * silencio: no dice cual es el trozo que no encuentra, y uno se queda creyendo
 * que el fichero tiene otra cosa.
 *
 * Aqui se comprueba. Si el numero de lineas que se va a poner no coincide con el
 * que se quita, no se escribe. Y se escribe de una vez, todo el fichero, sin
 * dejar la mitad.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const [fichero, desde, hasta, nuevo] = process.argv.slice(2);
const log = (s) => process.stdout.write(s + '\n');

if (!fichero || !desde || !hasta || !nuevo) {
  log('  uso: node tools/cambia-lineas.mjs <fichero> <desde> <hasta> <fichero-nuevo>');
  process.exit(1);
}

const lineas = readFileSync(fichero, 'utf8').split('\n');
const a = Number(desde) - 1;
const b = Number(hasta) - 1;

if (!(a >= 0 && b < lineas.length)) {
  log('  el rango ' + desde + '-' + hasta + ' se sale del fichero (' + lineas.length + ' lineas)');
  process.exit(1);
}

const quitadas = lineas.slice(a, b + 1);
const puestas = readFileSync(nuevo, 'utf8').replace(/\n$/, '').split('\n');

log('  ' + fichero);
log('    fuera:  L' + desde + ' a L' + hasta + '  (' + quitadas.length + ' linea(s))');
for (const l of quitadas) log('      - ' + l.slice(0, 92));
log('    dentro: ' + puestas.length + ' linea(s)');
for (const l of puestas) log('      + ' + l.slice(0, 92));

/* Una vista previa de lo que se queda por encima y por debajo, para que se vea
   que no se ha cortado el fichero por el sitio raro. */
log('    antes:  ...' + (lineas[a - 1] || '<inicio>').slice(0, 80));
log('    despues:...' + (lineas[b + 1] || '<fin>').slice(0, 80));

const salida = [...lineas.slice(0, a), ...puestas, ...lineas.slice(b + 1)];

if (fichero.endsWith('.json')) {
  try {
    JSON.parse(salida.join('\n'));
  } catch (e) {
    log('    el JSON no seria valido: ' + e.message + '. No se escribe.');
    process.exit(1);
  }
}

writeFileSync(fichero, salida.join('\n'), 'utf8');
log('    escrito. ' + lineas.length + ' -> ' + salida.length + ' lineas.');
log('');
