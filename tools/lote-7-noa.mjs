/**
 * lote-7-noa.mjs — los dos libros de Noa Xireau que faltaban.
 *
 *   node tools/lote-7-noa.mjs            dice qué haría
 *   node tools/lote-7-noa.mjs --escribir lo aplica
 *
 * EL HUECO
 * --------
 * De la saga Cuentos y secretos, de cuatro libros, estaban el 3 y el 4. Faltaban
 * el 1, El cuento de la bestia, y el 2, El cuento del Lobo. Con los cuatro
 * puesto, la saga se puede leer entera y la página de la saga sirve de algo.
 *
 * Buscar el 2 fue dificil por un motivo tonto: hay una película española de 2024
 * llamada El cuento del lobo, thriller con Daniel Grao, y todos los buscadores
 * la devolvian. Tuve que ir a la ficha del libro en una libreria para que
 * saliera la sinopsis buena. Anotado aqui para no volver a perder el rato.
 *
 * LAS PORTADAS
 * ------------
 * Los dos son autopublicados, asi que no estan ni en Google Books ni en Open
 * Library. La portada sale del servidor de imagenes de Amazon, y como el
 * identificador se ha comprobado antes, la imagen que devuelve es la del libro.
 * Aun asi, se guardan y se miran antes de darlas por buenas.
 *
 * EL NIVEL DE SPICY
 * -----------------
 * Lo ha puesto la autora de la web, no una medicion hecha aqui. Es su decision y
 * su responsabilidad, y queda en la lista de pendientes para que las lectoras lo
 * puedan corregir.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';

const ESCRIBIR = process.argv.includes('--escribir');
const HOY = new Date().toISOString().slice(0, 10);
const log = (s) => process.stdout.write(`${s}\n`);

const UA = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
};

const pendiente = JSON.parse(readFileSync('data/lote-7-noa.json', 'utf8'));
const librosDoc = JSON.parse(readFileSync('data/books.json', 'utf8'));
const libros = librosDoc.books;

const nuevos = pendiente.books.filter((b) => !libros.some((x) => x.id === b.id));

log('');
log('  Velvet Páginas · lote 7, Noa Xireau');
log('  ------------------------------------');
log('  ' + nuevos.length + ' libro(s) nuevos de ' + pendiente.books.length + ' en el fichero');

if (!ESCRIBIR) {
  log('');
  log('  Esto es un simulacro. Para aplicarlo:  node tools/lote-7-noa.mjs --escribir');
  log('');
  process.exit(0);
}

/* --- portadas -------------------------------------------------------------- */

if (!existsSync('assets/covers')) mkdirSync('assets/covers', { recursive: true });
const mirrors = [];
for (const b of nuevos) {
  const destino = 'assets/covers/' + b.id + '.jpg';
  if (existsSync(destino)) {
    mirrors.push({ ...b, portada: destino });
    continue;
  }
  let guardada = false;
  for (const forma of [
    'https://m.media-amazon.com/images/P/' + b.asin + '.01._SCLZZZZZZZ_.jpg',
    'https://m.media-amazon.com/images/P/' + b.asin + '.jpg',
  ]) {
    try {
      const r = await fetch(forma, { headers: UA });
      const buf = r.ok ? Buffer.from(await r.arrayBuffer()) : Buffer.alloc(0);
      if (buf[0] === 0xff && buf[1] === 0xd8 && buf.length > 8000) {
        writeFileSync(destino, buf);
        guardada = true;
        mirrors.push({ ...b, portada: destino, bytes: buf.length });
        break;
      }
    } catch {
      /* siguiente */
    }
  }
  if (!guardada) {
    mirrors.push({ ...b, portada: null });
    log('  ! ' + b.title + ': no se ha podido bajar la portada, se quedara con la de reserva');
  }
}
log('  portadas bajadas: ' + mirrors.filter((m) => m.bytes).length + ' de ' + nuevos.length);

/* --- al catálogo ----------------------------------------------------------- */

for (const b of nuevos) {
  const espejo = mirrors.find((m) => m.id === b.id);
  libros.push({
    id: b.id,
    title: b.title,
    author: b.author,
    coAuthors: b.coAuthors || [],
    status: b.status || 'published',
    series: b.series,
    publication: b.publication,
    genres: b.genres,
    tropes: b.tropes,
    hea: b.hea,
    cw: b.cw,
    spice: b.spice,
    synopsis: b.sinopsis,
    protagonists: b.protagonists,
    setting: b.setting,
    themes: b.themes,
    cover: espejo?.portada
      ? {
          src: null,
          from: { type: 'local', path: espejo.portada },
          sourceUrl: 'https://m.media-amazon.com/images/P/' + b.asin + '.01._SCLZZZZZZZ_.jpg',
          credited: 'portada de la ficha del libro',
          sizes: null,
          width: null,
          height: null,
        }
      : { src: null, from: null, sourceUrl: null, credited: null, sizes: null, width: null, height: null },
    buy: [{ label: 'Ver en Amazon', url: 'https://www.amazon.es/dp/' + b.asin }],
    sources: [
      { field: 'sinopsis oficial', type: 'web', url: 'https://www.elrinconromantico.com/romantica-paranormal/el-cuento-del-lobo/' },
    ],
    verify: ['spice', 'door', 'hea', 'cw', 'isbn13', 'pages', 'year', 'cover'],
    updatedAt: HOY,
  });
  log('  + ' + b.title + '  (Cuentos y secretos ' + b.series.order + ')');
}

librosDoc.generatedAt = HOY;
writeFileSync('data/books.json', JSON.stringify(librosDoc, null, 1) + '\n', 'utf8');
log('');
log('  El catálogo queda en ' + libros.length + ' libros.');
log('  Ahora: npm run validar, npm run covers, npm run build');
log('');
