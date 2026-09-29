/*
 * lee-gemini.mjs — lee el fichero de enlaces que ha dado un modelo de lenguaje.
 *
 *   node tools/lee-gemini.mjs <fichero.json>
 *
 * LO QUE VIENE MAL Y POR QUE ESTE SCRIPT EXISTE
 * ----------------------------------------------
 * El primer fichero que nos dio tenia dos fallos de sintaxis a la vez:
 *
 *   1. Comas sueltas antes de cerrar un objeto, que en JSON no se permiten.
 *   2. Lineas de comentario con doble barra. JSON no admite comentarios, pero
 *      muchos modelos los echan igual porque tienen toda la pinta de un
 *      fichero de configuracion.
 *
 * Con cualquiera de los dos, el fichero no se abre en ningun visor de JSON.
 *
 * Lo que no se hace es arreglar el fichero. El fichero es suyo, y lo que se le
 * devuelve no es lo que nos ha dado. Lo que se hace es limpiarlo al leer, con
 * dos reglas:
 *
 *   - Las lineas que empiezan por doble barra se apartan y se enseñan aparte.
 *     No se tiran, porque en las dos que traia habia enlaces que interesan: una
 *     decia "Anade Ebano, segunda parte de Marfil", que es un libro que no
 *     tenemos en el catalogo, y la otra traia un enlace para El cuento de la
 *     bestia, que si tenemos. Si se limpian sin mirar, esa informacion se
 *     pierde sin que nadie se entere.
 *
 *   - La doble barra solo cuenta como comentario si NO va detras de dos puntos,
 *     porque si no cualquier direccion de Amazon, que empieza por https://,
 *     se comeria la mitad de la linea.
 *
 * QUE HACE CON LO DEMAS
 * ---------------------
 * Cada entrada produce una linea "titulo | direccion". El campo `asin` a veces
 * no coincide con el identificador que va dentro de la direccion, y cuando no
 * coinciden gana el de la direccion, que es el que se va a pulsar. Se avisa de
 * los que no coinciden, porque eso es sintoma de que algo se ha copied mal.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const entrada = process.argv[2] || 'C:/Users/Tania/Downloads/gemini-code-1790370826355.json';
const SALIDA = 'ENLACES-REVISADOS-ENTRADA.txt';
const log = (s) => process.stdout.write(s + '\n');

const crudo = readFileSync(entrada, 'utf8');
const lineas = crudo.split('\n');

/* Las lineas de comentario se apartan antes de limpiar nada. */
const comentarios = [];
const cuerpo = lineas
  .map((l) => {
    if (/^\s*\/\//.test(l)) {
      comentarios.push(l.replace(/^\s*\/\/\s?/, ''));
      return '';
    }
    return l;
  })
  .join('\n');

/* Comas sueltas antes de cerrar llave o corchete. */
let comas = 0;
const limpio = cuerpo.replace(/,(\s*[}\]])/g, (_, p1) => {
  comas++;
  return p1;
});

let datos;
try {
  datos = JSON.parse(limpio);
} catch (e) {
  log('');
  log('  El fichero no se lee ni limpiando comentarios y comas:');
  log('  ' + e.message);
  log('');
  log('  Habría que rehacerlo. Si el modelo lo ha vuelto a dar con el mismo fallo,');
  log('  se le puede pedir que lo devuelva en CSV, que se acierta más fácil.');
  log('');
  process.exit(1);
}

log('');
log('  Lectura del fichero de enlaces');
log('  -------------------------------');
log('  ' + entrada);

if (comas || comentarios.length) {
  log('');
  log('  **El fichero no era un JSON válido.**');
  if (comas) log('  - ' + comas + ' coma(s) sueltas antes de cerrar un objeto');
  if (comentarios.length) log('  - ' + comentarios.length + ' línea(s) de comentario, que JSON no admite');
  log('  Aquí se ha leído igual. Si hay que volver a pedirlo, mejor en CSV.');
}

if (comentarios.length) {
  log('');
  log('  Y en los comentarios había esto, que no es un dato del listado:');
  for (const c of comentarios) log('    · ' + c.slice(0, 130));
}

/* El ASIN puede venir en el campo o dentro de la direccion. A veces no son el
   mismo, y el que importa es el de la direccion: es el que se pulsa. */
const asinDeUrl = (u) => {
  const m = String(u || '').match(/\/(?:dp|gp\/product|d)\/([A-Z0-9]{10})|[?&]asin=([A-Z0-9]{10})/i);
  return m ? (m[1] || m[2]).toUpperCase() : null;
};

const salida = [];
const busquedas = [];
const sinNada = [];
let conAsin = 0;
let discordantes = 0;

log('');
for (const x of datos) {
  const titulo = (x.title || '').trim();
  if (!titulo) continue;

  if (x.asin && x.amazonDirect && asinDeUrl(x.amazonDirect) !== x.asin) {
    discordantes++;
    log('  ! ' + titulo.slice(0, 38).padEnd(40) + 'el campo dice ' + x.asin + ', la direccion dice ' + asinDeUrl(x.amazonDirect));
  }

  if (x.amazonDirect && asinDeUrl(x.amazonDirect)) {
    conAsin++;
    salida.push(titulo + ' | ' + x.amazonDirect);
  } else if (x.amazonSearch) {
    busquedas.push(titulo);
    salida.push(titulo + ' | ' + x.amazonSearch);
  } else {
    sinNada.push(titulo);
  }
}

log('');
log('  ' + datos.length + ' entradas en el fichero');
log('  ' + conAsin + ' con enlace al libro en concreto, que se puede comprobar');
log('  ' + busquedas.length + ' solo con una búsqueda, que no se puede comprobar');
if (sinNada.length) log('  ' + sinNada.length + ' sin ninguno de los dos');
if (discordantes) log('  ' + discordantes + ' con el ASIN del campo distinto del de la dirección');

if (busquedas.length) {
  log('');
  log('  Las que solo traen búsqueda:');
  for (const b of busquedas.slice(0, 12)) log('    · ' + b);
  if (busquedas.length > 12) log('    y ' + (busquedas.length - 12) + ' más');
}

if (!salida.length) {
  log('\n  No ha quedado ningún enlace.\n');
  process.exit(0);
}

writeFileSync(SALIDA, salida.join('\n') + '\n', 'utf8');
log('');
log('  ' + salida.length + ' enlace(s) pasados a ' + SALIDA);
log('  Ahora:  node tools/comprobar-enlaces.mjs ' + SALIDA);
log('');
