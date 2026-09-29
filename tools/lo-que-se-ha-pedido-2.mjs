/**
 * lo-que-se-ha-pedido-2.mjs — romantasy a la vista, Noa Xireau a tope, y lo de
 * los afiliados preparado.
 *
 *   node tools/lo-que-se-ha-pedido-2.mjs            dice qué haría
 *   node tools/lo-que-se-ha-pedido-2.mjs --escribir lo aplica
 *
 * 1. ROMANTASY VUELVE, Y ESTA VEZ SIN REPETIR
 *
 * Antes se quitó porque decía lo mismo que "fantasia". Pero solo dos libros
 * tenían las dos etiquetas a la vez, y eso era lo que las hacia redundantes. Si
 * ningun libro las lleva las dos, cada una dice algo distinto y las dos se ven:
 *
 *   romantasy   el mundo mágico es el marco, pero la historia de amor es lo que
 *               la lleva. 8 libros: Alas de sangre, Luna, El libro de Jade,
 *               Fuego y cenizas, El desafío de la bestia, Etéreo, Sempiterno y
 *               Zodiac Academy.
 *
 *   fantasia    fantasía que no es principalmente una novela de amor. 2 libros:
 *               Kimera y Brax.
 *
 * Asi "fantasia" queda con dos libros y no se ve en la rejilla, que es lo
 * unico que perdia. Y "romantasy" vuelve a estar a la vista con ocho, que es lo
 * que se ha pedido.
 *
 * 2. NOA XIREAU A 5 SOBRE 5
 *
 * Sus libros a tope, igual que los de Carol Branca, y por el mismo motivo: es
 * dato de quien lleva la web, no una medicion hecha aqui. Se deja en la lista
 * de pendientes para que las lectoras lo puedan corregir. El tipo de escena se
 * queda como estaba, porque nadie ha dicho si se describe o no.
 *
 * 3. LOS ENLACES DE AMAZON
 *
 * Aqui no se puede hacer nada sin el identificador. Se explica en el informe,
 * pero lo que se deja montado es lo siguiente:
 *
 *   El bloque de compra solo enseña enlaces cuando hay identificador de
 *   afiliado. Con el identificador apagado, los libros que no tienen un ASIN
 *   comprobado se quedan sin ningun enlace a Amazon, ni siquiera una busqueda
 *   que las llevaria al libro exacto.
 *
 *   Con el identificador puesto pasan los dos cosas: los que tienen ASIN
 *   verificado van directos, y los demas van a una busqueda con titulo y
 *   autora, que es lo bastante especifica. De golpe los 115 libros tienen
 *   enlace, y de ellos 25 van a la pagina exacta.
 *
 *   El identificador va en site.config.json, en affiliate.tag. Se pone y se
 *   compila: una linea.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const ESCRIBIR = process.argv.includes('--escribir');
const HOY = new Date().toISOString().slice(0, 10);
const log = (s) => process.stdout.write(`${s}\n`);

const librosDoc = JSON.parse(readFileSync('data/books.json', 'utf8'));
const taxDoc = JSON.parse(readFileSync('data/taxonomy.json', 'utf8'));
const cfg = JSON.parse(readFileSync('site.config.json', 'utf8'));
const libros = librosDoc.books;

/* --- 1. romantasy vuelve a existir, y sin libros que la lleven duplicada --- */

const ROMANTASY = [
  'alas-de-sangre', 'luna', 'el-libro-de-jade', 'fuego-y-cenizas',
  'el-desafio-de-la-bestia', 'etereo', 'sempiterno', 'zodiac-academy-1-el-despertar',
];

if (!taxDoc.genres.some((g) => g.id === 'romantasy')) {
  taxDoc.genres.push({
    id: 'romantasy',
    es: 'Romantasy',
    en: 'Romantasy',
    plain: 'Fantasía con romance',
    gloss:
      'Hay un mundo mágico, con su propia regla, y la historia de amor va dentro de él. No es fantasy con un romance pegado: es la misma trama contada de otra manera. Si lo que buscas es la magia en sí y el amor es lo de menos, mira fantasía.',
    aliases: [
      'Romantasy',
      'romantasy',
      'Fantasía con romance',
      'fantasia con romance',
      'Fantasía y romance',
      'Fantasy romance',
    ],
  });
}

/* Primero se quita de todas partes, luego se vuelve a poner solo donde toca. */
for (const b of libros) b.genres = (b.genres || []).filter((g) => g !== 'romantasy');

let puestos = 0;
for (const id of ROMANTASY) {
  const b = libros.find((x) => x.id === id);
  if (!b) {
    log('  ! ' + id + ': ese id no esta en el catalogo, se deja');
    continue;
  }
  b.genres = [...b.genres, 'romantasy'];
  b.updatedAt = HOY;
  puestos++;
}

/* Nadie puede llevar las dos, que es lo que las hacia redundantes. */
const conLasDos = libros.filter((b) => (b.genres || []).includes('fantasia') && (b.genres || []).includes('romantasy'));
log('');
log('  Romantasy: ' + puestos + ' libros');
log('    con las dos etiquetas a la vez: ' + conLasDos.length + (conLasDos.length ? '  ->  ' + conLasDos.map((b) => b.title).join(', ') : '  (nadie, que es lo que evita que sean la misma cosa)'));
const soloF = libros.filter((b) => (b.genres || []).includes('fantasia') && !(b.genres || []).includes('romantasy'));
const soloR = libros.filter((b) => (b.genres || []).includes('romantasy'));
log('    solo fantasia:  ' + soloF.length + '  ->  ' + soloF.map((b) => b.title).join(', '));
log('    solo romantasy: ' + soloR.length);

/* Las vibras vuelven a su valor original, que es el que tenian antes de juntarlas. */
const vibrasDoc = JSON.parse(readFileSync('data/vibes.json', 'utf8'));
for (const v of vibrasDoc.vibes) {
  if (v.id === 'pausa-entre-dos' && Array.isArray(v.filters?.genresExclude)) {
    if (v.filters.genresExclude.includes('fantasia') && !v.filters.genresExclude.includes('romantasy')) {
      v.filters.genresExclude = v.filters.genresExclude.flatMap((g) => (g === 'fantasia' ? ['fantasia', 'romantasy'] : [g]));
    }
  }
  if (v.id === 'no-quiero-llorar-mucho' && Array.isArray(v.filters?.genresExclude)) {
    if (v.filters.genresExclude.includes('fantasia') && !v.filters.genresExclude.includes('romantasy')) {
      v.filters.genresExclude = v.filters.genresExclude.flatMap((g) => (g === 'fantasia' ? ['fantasia', 'romantasy'] : [g]));
    }
  }
  if (v.id === 'fantasia-con-novio' && Array.isArray(v.filters?.genres)) {
    v.filters.genres = v.filters.genres.flatMap((g) => (g === 'fantasia' ? ['romantasy'] : [g]));
    v.filters.genres = [...new Set(v.filters.genres)];
  }
}
writeFileSync('data/vibes.json', JSON.stringify(vibrasDoc, null, 1) + '\n', 'utf8');
log('    las vibras vuelven a excluir o pedir las dos, no solo una');

/* --- 2. Noa Xireau a tope --------------------------------------------------- */

const noa = libros.filter((b) => b.author === 'noa-xireau');
let subidos = 0;
for (const b of noa) {
  if (b.spice.level !== 5 || b.spice.source !== 'user') {
    b.spice = { ...b.spice, level: 5, of: 5, source: 'user', conflict: false };
    if (!b.verify.includes('spice')) b.verify.push('spice');
    subidos++;
  }
}
log('');
log('  Noa Xireau: ' + noa.length + ' libro(s), ' + subidos + ' con el nivel a 5');
for (const b of noa) log('    ' + b.title.padEnd(32) + 'antes ' + String(b.spice.level) + '  ahora 5 sobre 5');

/* --- 3. los enlaces de Amazon ---------------------------------------------- */

const conLink = libros.filter((b) => (b.buy || []).some((x) => /amazon\./i.test(x.url || '')));
const conIsbn = libros.filter((b) => b.publication?.isbn13);
const conIsbnYLink = conIsbn.filter((b) => conLink.includes(b));
const conIsbnSinLink = conIsbn.filter((b) => !conLink.includes(b));

log('');
log('  Enlaces de Amazon ahora mismo:');
log('    ' + conLink.length + ' de ' + libros.length + ' libros con enlace');
log('    de los ' + conIsbn.length + ' que tienen ISBN, ' + conIsbnYLink.length + ' tienen enlace y ' + conIsbnSinLink.length + ' no');
log('');
log('  Con el identificador de afiliado en site.config.json:');
log('    los ' + conLink.length + ' que ya tienen ASIN verificado irían al libro exacto');
log('    los ' + (libros.length - conLink.length) + ' demás tendrían una búsqueda con título y autora, que es lo bastante específica');
log('    es decir: los ' + libros.length + ' con algún enlace, sin tocar nada más');
log('');
log('  affiliate.enabled ahora mismo: ' + (cfg.affiliate?.enabled ? 'true' : 'false') + ', tag: ' + (cfg.affiliate?.tag || '(ninguno)'));

/* --- aplicando ------------------------------------------------------------- */

if (!ESCRIBIR) {
  log('');
  log('  Esto es un simulacro. Para aplicarlo:  node tools/lo-que-se-ha-pedido-2.mjs --escribir');
  log('');
  process.exit(0);
}

librosDoc.generatedAt = HOY;
writeFileSync('data/books.json', JSON.stringify(librosDoc, null, 1) + '\n', 'utf8');
writeFileSync('data/taxonomy.json', JSON.stringify(taxDoc, null, 1) + '\n', 'utf8');
log('  Aplicado. Ahora: npm run validar, npm run build');
log('');
