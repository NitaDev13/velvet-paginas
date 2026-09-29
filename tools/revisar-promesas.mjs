/**
 * revisar-promesas.mjs — comprueba que lo que la web promete exista de verdad.
 *
 *   node tools/revisar-promesas.mjs
 *
 * POR QUE ESTA HERRAMIENTA
 * -----------------------
 * Dos veces en tres días la portada ha prometido algo que el código no hacía.
 *
 *   La primera: decía que se podía filtrar por los avisos que una quiere
 *   evitar. No había ninguna página de avisos, el parámetro de evitar no hacía
 *   nada y ninguna vibra filtraba por ellos. Y lo peor no era que faltara el
 *   filtro, sino que de 117 libros solo 26 tenían algún aviso: los otros 91 no
 *   lo tenían porque no lo sabíamos. Así que el filtro, aunque se hubiera
 *   construido, habría devuelto cien libros que igual traían justo lo que la
 *   gente pedía evitar.
 *
 *   La segunda: la ficha de un libro sin datos decía que no había avisos
 *   documentados, en gris de doce píxeles. Cierto, porque no los había
 *   documentados, y prácticamente engañoso, porque quien busca un aviso para
 *   evitarlo lee que no hay ninguno.
 *
 * Las dos se Solve con leer el texto. Aquí no: se comprueba.
 *
 * QUE COMPRUEBA
 * -------------
 * Para cada cosa que la portada nombra, que exista la página donde se filtra y
 * que tenga libros dentro. Y además mira si la portada ha vuelto a prometer
 * algo sobre los avisos, que es justo la reincidencia que hay que vigilar.
 *
 * UNA ADVERTENCIA QUE NO ES UN FALLO
 * ---------------------------------
 * "cómo acaba" tiene sus páginas y ahora mismo no tiene ningún libro, porque
 * los rellenan los votos de las lectoras. Eso se avisa pero no rompe la
 * comprobación: el filtro existe y va a llenarse. Un filtro que existe y está
 * vacío es una promesa a medio hacer; uno que no existe es una mentira.
 *
 * POR QUÉ LEE dist Y NO PIDE LAS PÁGINAS A UN SERVIDOR
 * ----------------------------------------------------
 * Antes hacía fetch a http://localhost:4321. Encadenado en npm run build, eso
 * rompe: el build no arranca ningún servidor, así que el candado solo se
 * ejecutaba de verdad cuando ya había alguien mirando, que es justo cuando no
 * hace falta. El 26 de septiembre de 2026, al meterlo en el build, dio código 1
 * con "No se ha podido abrir la portada", y lo que enseña es que el propio candado
 * dependía de algo que no estaba.
 *
 * Ahora lee los ficheros de dist, que es justo lo que se sube. Lo que se
 * comprueba es lo que sale, no lo que contesta un servidor.
 */
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const log = (s) => process.stdout.write(`${s}\n`);

/*
 * Lo que la portada promete, y donde se cumple cada cosa.
 *
 * `vaciaOk` quiere decir que se admite sin libros por ahora, escribiendo por
 * qué. Lo que no se admite en ningún caso es que la página no exista.
 */
const PROMESAS = [
  { texto: 'nivel de spicy', pagina: '/spicy/1/', admitida: false },
  { texto: 'trope', pagina: '/trope/mafia-romance/', admitida: false },
  { texto: 'cómo acaba', pagina: '/hea/hea/', admitida: true },
];

function htmlDe(u) {
  const fichero = u.endsWith('/') ? join(dist, u.replace(/^\//, ''), 'index.html') : join(dist, u.replace(/^\//, ''));
  if (!existsSync(fichero)) return null;
  return readFileSync(fichero, 'utf8');
}

function librosDe(h) {
  const m = h.match(/([\d]+) libros?<\/p>/);
  return m ? Number(m[1]) : 0;
}

log('');
log('  Lo que la web promete, y si existe');
log('  ----------------------------------');

if (!existsSync(dist)) {
  log('  No hay dist/. Ejecuta npm run build.');
  log('');
  process.exit(1);
}

const portada = htmlDe('/');
if (!portada) {
  log('  No está dist/index.html. No se puede comprobar.');
  log('');
  process.exit(1);
}

const frases = portada.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ');
const mFiltra = frases.match(/Filtra por[^.]*\./);
log('');
log('  Lo que dice la portada:');
log('    ' + (mFiltra ? mFiltra[0].trim() : 'no se encuentra la frase de filtros'));

/*
 * La reincidencia: si vuelve a salir "avisos" o "evitar" en la frase de filtros,
 * salta. Y no salta un aviso, PARA EL PROCESO. La primera version lo imprimia y
 * salia con codigo 0, o sea que el candado se abria solo justo cuando tenía que
 * estar cerrado. Un candado que se abre solo no es un candado, es un cartel.
 */
const fallos = [];
const aMedias = [];

if (/Filtra[^.]*(avisos|evitar)/i.test(frases)) {
  fallos.push('la portada promete filtrar por los avisos, y ese filtro no existe');
  log('');
  log('  ! La portada vuelve a prometer algo sobre los avisos, y no hay filtro.');
  log('    O se construye el filtro y se llenan los datos, o la frase se quita.');
}

log('');
log('  Uno a uno:');
log('');

for (const p of PROMESAS) {
  const h = htmlDe(p.pagina);
  if (h === null) {
    fallos.push(p.texto + ': la pagina ' + p.pagina + ' no existe');
    log('    ' + '   ?'.padStart(6) + '  ' + p.texto.padEnd(16) + 'NO EXISTE ' + p.pagina);
    continue;
  }
  const n = librosDe(h);
  if (n === 0) {
    if (p.admitida) {
      aMedias.push(p.texto);
      log('    ' + String(n).padStart(6) + '  ' + p.texto.padEnd(16) + 'existe pero vacia, admitido por ahora');
    } else {
      fallos.push(p.texto + ': la pagina existe pero no tiene ningun libro, y no se admitia vacia');
      log('    ' + String(n).padStart(6) + '  ' + p.texto.padEnd(16) + 'VACIA, y no se admitia');
    }
    continue;
  }
  log('    ' + String(n).padStart(6) + '  ' + p.texto.padEnd(16) + 'ok, ' + n + ' libro(s)');
}

log('');
if (fallos.length) {
  log('  ' + fallos.length + ' PROMESA QUE NO SE CUMPLE:');
  for (const f of fallos) log('    · ' + f);
} else {
  log('  Todo lo que la portada nombra existe y tiene libros.');
}
if (aMedias.length) {
  log('');
  log('  A medio hacer: ' + aMedias.join(', ') + '. El filtro existe pero no tiene libros todavia.');
  log('  Es distinto de mentir, pero hay que acordarse.');
}
log('');
process.exit(fallos.length ? 1 : 0);
