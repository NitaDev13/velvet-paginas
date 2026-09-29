/**
 * que-vamos-a-depurar.mjs — cuenta lo que hay en cada genero que se ha
 * propuesto juntar, y mira las páginas que están vacías.
 *
 *   node tools/que-vamos-a-depurar.mjs
 *
 * POR QUÉ ESTO EXISTE
 * -------------------
 * Piden juntar dos géneros que se solapan, y meter libros en unas páginas que
 * están vacías. Las dos cosas se pueden hacer a ciegas en dos minutos, y las dos
 * pueden salir mal: si se junta un género que se lleva 23 libros y el otro que
 * se lleva 2, y resulta que el que se borra es el pequeño, se pierden 23 libros
 * de todos los filtros sin que nada avise.
 *
 * Así que primero se cuenta, y luego se decide con el número delante.
 */
import { readFileSync } from 'node:fs';

const log = (s) => process.stdout.write(s + '\n');
const libros = JSON.parse(readFileSync('data/books.json', 'utf8')).books;
const tax = JSON.parse(readFileSync('data/taxonomy.json', 'utf8'));
const autoresDoc = JSON.parse(readFileSync('data/authors.json', 'utf8'));
const autores = autoresDoc.authors || autoresDoc;
const nombreDe = (id) => (autores.find((a) => a.id === id) || {}).name || id;

log('');
log('  Lo que hay en cada cosa');
log('  -----------------------');

/* --- 1. los generos que se parecen entre si -------------------------------- */

log('');
log('  GENEROS');
for (const g of tax.genres) {
  const n = libros.filter((b) => (b.genres || []).includes(g.id)).length;
  log('    ' + String(n).padStart(3) + '  ' + g.id.padEnd(24) + (g.plain || g.es));
}

const fantasia = libros.filter((b) => (b.genres || []).includes('fantasia'));
const romantasy = libros.filter((b) => (b.genres || []).includes('romantasy'));
log('');
log('  Los dos que se parecen, y quien los tiene:');
for (const b of [...fantasia, ...romantasy].sort((x, y) => x.title.localeCompare(y.title))) {
  const marcas = [(b.genres || []).includes('fantasia') ? 'fantasia' : '', (b.genres || []).includes('romantasy') ? 'romantasy' : '']
    .filter(Boolean)
    .join(' + ');
  log('    ' + String(b.title).slice(0, 40).padEnd(42) + String(nombreDe(b.author)).slice(0, 18).padEnd(20) + marcas);
}

/* --- 2. spicy contra romance-erotico ---------------------------------------- */

const spicy = libros.filter((b) => (b.genres || []).includes('spicy'));
const erotico = libros.filter((b) => (b.genres || []).includes('romance-erotico'));
log('');
log('  Los otros dos que se parecen:');
log('    spicy:           ' + spicy.length + ' libros');
log('    romance-erotico: ' + erotico.length + ' libros');
log('    de los dos a la vez: ' + libros.filter((b) => (b.genres || []).includes('spicy') && (b.genres || []).includes('romance-erotico')).length);

/* --- 3. mafia y matrimonio de conveniencia --------------------------------- */

log('');
log('  MAFFIA Y MATRIMONIO');
const mafiaTrope = libros.filter((b) => (b.tropes || []).includes('mafia-romance'));
const matConven = libros.filter((b) => (b.tropes || []).includes('marriage-of-convenience'));
const matAcuerdo = libros.filter((b) => (b.tropes || []).includes('arranged-marriage'));
const cwMafia = libros.filter((b) => (b.cw || []).includes('violencia-mafia'));
log('    trope mafia-romance:        ' + mafiaTrope.length + ' libros');
log('    aviso violencia-mafia:      ' + cwMafia.length + ' libros');
log('    trope marriage-of-convenience: ' + matConven.length + ' libros');
log('    trope arranged-marriage:       ' + matAcuerdo.length + ' libros');
for (const b of [...new Set([...matConven, ...matAcuerdo])]) {
  log('      · ' + b.title.slice(0, 42).padEnd(44) + nombreDe(b.author).slice(0, 20));
}

/* --- 4. los finales --------------------------------------------------------- */

log('');
log('  FINALES');
const cuenta = {};
for (const b of libros) cuenta[b.hea] = (cuenta[b.hea] || 0) + 1;
for (const h of tax.hea) log('    ' + String(cuenta[h.id] || 0).padStart(3) + '  ' + h.id.padEnd(10) + h.plain || h.es);
log('    ' + String(cuenta['UNKNOWN'] || 0).padStart(3) + '  UNKNOWN   sin verificar');

/* --- 5. los libros de Carol Branca ------------------------------------------ */

log('');
log('  CAROL BRANCA');
const carol = libros.filter((b) => b.author === 'carol-branca');
for (const b of carol) {
  log(
    '    ' + b.title.slice(0, 32).padEnd(34) +
      'spice ' + String(b.spice.level) +
      '  door ' + String(b.spice.door).padEnd(11) +
      '  open-rel: ' + ((b.tropes || []).includes('open-relationship') ? 'si' : 'NO') +
      '  erotic: ' + ((b.genres || []).includes('romance-erotico') ? 'si' : 'NO'),
  );
}
log('');
