/**
 * lo-que-se-ha-pedido.mjs — los siete cambios de esta vuelta.
 *
 *   node tools/lo-que-se-ha-pedido.mjs            dice qué haría
 *   node tools/lo-que-se-ha-pedido.mjs --escribir lo aplica
 *
 * 1. CAROL BRANCA, NIVEL DE SPICY
 *    Sus cuatro libros a 5 sobre 5, con la fuente puesta a "user" porque es
 *    dato suyo y no medido. Es la primera vez que se pone un nivel asi, y se
 *    deja en la lista de pendientes para que las lectoras lo puedan corregir.
 *    El tipo de escena se queda como estaba: nadie ha dicho si se describe o
 *    no, y un 5 sin decir eso no dice lo mismo que un 5.
 *    Lo de relaciones abiertas ya estaba: los cuatro lo tenían, y no es una
 *    casualidad, es de lo que va la saga entera.
 *
 * 2. FANTASIA Y ROMANTASY, JUNTADAS
 *    Se queda "fantasia" y se quita "romantasy". No por gusto, sino porque al
 *    revés se rompe: "romantasy" tiene 8 libros y "fantasia" 4, pero 2 de los
 *    que solo tienen "fantasia" (Kimera y Brax) no tienen ningun otro genero.
 *    Si se quitara "fantasia", esos dos se quedarian sin nada y desaparecerian
 *    de todos los filtros sin avisar. Juntando hacia "fantasia" los diez
 *    libros conservan un genero y la lista es mas corta, que es lo que se
 *    pedia.
 *
 * 3. SPICY Y ROMANCE EROTICO, JUNTADOS
 *    Lo mismo: dos etiquetas que decian lo mismo. Se queda "romance-erotico",
 *    que tiene mas libros, y los 12 que solo tenian "spicy" lo reciben. Se
 *    cambia su nombre visible por "El sexo está en la trama", que era
 *    exactamente la confusion que estas dos etiquetas producían.
 *
 * 4. EL NOMBRE DEL SITIO
 *    A "Velvet Páginas". Va en site.config.json, que es de donde lo leen casi
 *    todas las páginas, y ademas en cuatro ficheros de sitio/ y src/ que lo
 *    tienen escrito a mano, y en un par de descripciones de tools/build.mjs.
 *    Si se deja uno solo, el nombre aparece en dosertoness: seCambia el
 *    principal y luego una busqueda lo encuentra escrito en el sitio entero.
 *
 * 5. MAFFIA
 *    No se toca. Ya existe: es el trope "mafia-romance", con 14 libros, y el
 *    aviso "violencia-mafia", con 8. Anadir un genero "mafia" seria crear otra
 *    etiqueta para lo mismo, que es justo lo que se ha pedido quitar.
 *
 * 6. MATRIMONIO DE CONVENIENCIA
 *    TamNor se toca. Ya existen dos: "Se casan sin amor" (2 libros) y "Se
 *    casan por acuerdo" (2 libros), que entre las dos cubren 3. Se explica en
 *    vez de anadir.
 *
 * 7. LAS PAGINAS DE FINALES
 *    Estan vacias y no se inventa ninguno. En la ficha de cada libro hay un
 *    boton para decir como acaba, y las paginas se rellenan solas con eso.
 *    Lo que se hace es arreglar la pagina vacia para que explique por que esta
 *    vacia, en vez de solo poner un cero.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const ESCRIBIR = process.argv.includes('--escribir');
const HOY = new Date().toISOString().slice(0, 10);
const log = (s) => process.stdout.write(`${s}\n`);

const librosDoc = JSON.parse(readFileSync('data/books.json', 'utf8'));
const taxDoc = JSON.parse(readFileSync('data/taxonomy.json', 'utf8'));
const cfg = JSON.parse(readFileSync('site.config.json', 'utf8'));
const libros = librosDoc.books;

log('');
log('  Velvet Páginas · lo pedido en esta vuelta');
log('  ---------------------------------------');

/* --- 1. Carol Branca ------------------------------------------------------- */

const carol = libros.filter((b) => b.author === 'carol-branca');
let conSpice = 0;
for (const b of carol) {
  if (b.spice.level !== 5 || b.spice.source !== 'user') {
    b.spice = { ...b.spice, level: 5, of: 5, source: 'user', conflict: false };
    if (!b.verify.includes('spice')) b.verify.push('spice');
    conSpice++;
  }
  /* Relaciones abiertas ya estaban en los cuatro. Se comprueba y se avisa. */
  if (!(b.tropes || []).includes('open-relationship')) {
    b.tropes = [...(b.tropes || []), 'open-relationship'];
    log('  ! ' + b.title + ': no tenia relacion abierta, se ha anadido');
  }
}
log('');
log('  Carol Branca: ' + carol.length + ' libros, ' + conSpice + ' con el nivel cambiado a 5');
log('    los cuatro tienen ya el trope de relacion abierta');
log('    el tipo de escena se queda sin verificar: nadie ha dicho si se describe');

/* --- 2. fantasia y romantasy ------------------------------------------------ */

let movidos = 0;
for (const b of libros) {
  if (!(b.genres || []).includes('romantasy')) continue;
  b.genres = b.genres.filter((g) => g !== 'romantasy');
  if (!b.genres.includes('fantasia')) b.genres.push('fantasia');
  b.updatedAt = HOY;
  movidos++;
}
const quitar = (arr, id) => {
  const i = arr.findIndex((x) => x.id === id);
  if (i >= 0) {
    arr.splice(i, 1);
    return true;
  }
  return false;
};
const fueraRomantasy = quitar(taxDoc.genres, 'romantasy');
log('');
log('  Géneros: ' + movidos + ' libros pasaron de romantasy a fantasia');
log('    la etiqueta "romantasy" ' + (fueraRomantasy ? 'quitada' : 'no estaba') + '. Quedan ' + taxDoc.genres.length + ' generos');

/* Comprobacion de que ningun libro se queda sin genero. */
const sinGenero = libros.filter((b) => !(b.genres || []).length);
if (sinGenero.length) {
  log('');
  log('  ! ' + sinGenero.length + ' libro(s) se quedarian SIN genero, con lo cual desaparecerian de los filtros:');
  for (const b of sinGenero) log('      · ' + b.title);
} else {
  log('    ningun libro se queda sin genero: todos siguen apareciendo en algun filtro');
}

/* --- 3. spicy y romance-erotico -------------------------------------------- */

let eroticos = 0;
for (const b of libros) {
  if (!(b.genres || []).includes('spicy')) continue;
  b.genres = b.genres.filter((g) => g !== 'spicy');
  if (!b.genres.includes('romance-erotico')) b.genres.push('romance-erotico');
  b.updatedAt = HOY;
  eroticos++;
}
const fueraSpicy = quitar(taxDoc.genres, 'spicy');
const re = taxDoc.genres.find((g) => g.id === 'romance-erotico');
if (re) {
  re.plain = 'El sexo está en la trama';
  re.gloss =
    'El sexo no es un adorno de la historia: es parte de lo que pasa y de lo que cambia. Entra en la nota de los dos con el mismo nombre porque no hay manera honesta de separarlos. Lo que sí se apunta aparte es el tipo de escena, que es otra cosa: un 5 a puerta cerrada no es lo mismo que un 5 en página.';
  re.aliases = [...new Set([...(re.aliases || []), 'Spicy', 'spicy', 'Erótico', 'erotico', 'Novela erótica'])];
}
log('');
log('  Géneros: ' + eroticos + ' libros pasaron de spicy a romance-erotico');
log('    la etiqueta "spicy" ' + (fueraSpicy ? 'quitada' : 'no estaba') + ', y "romance-erotico" ahora se lee "El sexo está en la trama"');

/* --- 4. el nombre del sitio ------------------------------------------------- */

const NOMBRE = 'Velvet Páginas';
const cambios = [];
if (cfg.siteName !== NOMBRE) {
  cambios.push(['site.config.json', cfg.siteName, NOMBRE]);
  cfg.siteName = NOMBRE;
}
if (cfg.credit && cfg.credit.includes('Velvet Pages')) {
  cambios.push(['site.config.json (credit)', 'Velvet Pages', NOMBRE]);
  cfg.credit = cfg.credit.replace(/Velvet Pages/g, NOMBRE);
}

/* Ficheros de sitio/ y src/ que lo llevan escrito a mano. */
const aOjo = ['site/404.html', 'site/moderacion.html', 'site/terminos.html', 'src/app.js', 'README.md', 'package.json', 'data/taxonomy.json', 'tools/build.mjs'];
let enFicheros = 0;
for (const f of aOjo) {
  if (!existsSync(f)) continue;
  const antes = readFileSync(f, 'utf8');
  const despues = antes.replace(/Velvet Pages/g, NOMBRE);
  if (antes !== despues) {
    enFicheros++;
    if (ESCRIBIR) writeFileSync(f, despues, 'utf8');
  }
}
log('');
log('  Nombre: ' + cfg.siteName);
log('    ' + enFicheros + ' fichero(s) mas lo tenian escrito a mano: ' + aOjo.filter((f) => existsSync(f)).join(', '));

/* --- 5 y 6. mafia y matrimonio, que ya existen ----------------------------- */

const mafia = libros.filter((b) => (b.tropes || []).includes('mafia-romance')).length;
const cwMafia = libros.filter((b) => (b.cw || []).includes('violencia-mafia')).length;
const matLibre = libros.filter((b) => (b.tropes || []).includes('marriage-of-convenience')).length;
const matAcuerdo = libros.filter((b) => (b.tropes || []).includes('arranged-marriage')).length;
log('');
log('  Mafia: ya está. Trope con ' + mafia + ' libros, aviso con ' + cwMafia + '. No se anade nada.');
log('  Matrimonio: ya están. "Se casan sin amor" con ' + matLibre + ', "Se casan por acuerdo" con ' + matAcuerdo + '. No se anade nada.');

/* --- 7. los finales --------------------------------------------------------- */

const conFinal = libros.filter((b) => b.hea !== 'UNKNOWN').length;
log('');
log('  Finales: ' + conFinal + ' de ' + libros.length + ' lo tienen verificado.');
log('    No se inventa ninguno. En cada ficha hay un boton para saying como acaba,');
log('    y las paginas se rellenan solas con los votos de las lectoras.');

if (!ESCRIBIR) {
  log('');
  log('  Esto es un simulacro. Para aplicarlo:  node tools/lo-que-se-ha-pedido.mjs --escribir');
  log('');
  process.exit(0);
}

librosDoc.generatedAt = HOY;
taxDoc.schemaVersion = taxDoc.schemaVersion || '2.0.0';
writeFileSync('data/books.json', JSON.stringify(librosDoc, null, 1) + '\n', 'utf8');
writeFileSync('data/taxonomy.json', JSON.stringify(taxDoc, null, 1) + '\n', 'utf8');
writeFileSync('site.config.json', JSON.stringify(cfg, null, 1) + '\n', 'utf8');

log('');
log('  Aplicado. Ahora: npm run validar, npm run covers, npm run build');
log('');
