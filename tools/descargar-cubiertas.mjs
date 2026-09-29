/**
 * descargar-cubiertas.mjs — baja las ocho portadas que las APIs no traen.
 *
 *   node tools/descargar-cubiertas.mjs           solo las descarga
 *   node tools/descargar-cubiertas.mjs --escribir   las anade al catalogo
 *
 * DE DONDE SALEN
 * --------------
 * Los cuatro de Arpias y los cuatro de Vibrating Love son autopublicados. Ni
 * Google Books ni Open Library los tienen, que son las dos vias que funcionan
 * con el resto del catalogo.
 *
 * Las ocho imagenes salen de un servidor de imagenes de Amazon. No es la pagina
 * de producto, que devuelve 404 a una peticion automatica y cuya propia pagina
 * dice que no se permite el acceso automatizado: es el servidor de archivos,
 * que solo sirve el jpg y no dice nada. Por el camino tambien aparecieron los
 * ASIN de tres de los cuatro de Arpias, que sirven para construir el enlace de
 * compra, que es lo que mas clicaba.
 *
 * POR QUE HAY QUE MIRARLAS
 * ------------------------
 * Un fichero que se descarga bien no es por eso la portada del libro. Una URL
 * de un servidor de imagenes puede ser cualquier cosa, y ya se ha visto que
 * motor de busqueda devuelve miniaturas de otros articulos. Por eso este script baja
 * las ocho, las deja a la vista, y anadirlas al catalogo es un paso aparte que
 * se ejecuta despues de mirarlas. Que una descarga de 235 kB significa que es
 * la portada correcta es justamente lo que no hay que suponer.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const ESCRIBIR = process.argv.includes('--escribir');
const CARPETA = 'assets/covers';
const UA = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
  'Accept-Language': 'es-ES,es;q=0.9',
};

/* ASIN: sirve para el enlace de compra y para pedir la imagen a la CDN. */
const CUBIERTAS = [
  { id: 'ayer-arpias', asin: 'B0H89R2H8R', titulo: 'Ayer', saga: 'Arpías', n: 1 },
  { id: 'hoy-arpias', asin: 'B0H96F14S7', titulo: 'Hoy', saga: 'Arpías', n: 2 },
  { id: 'manana-arpias', asin: 'B0HB7DS3DH', titulo: 'Mañana', saga: 'Arpías', n: 3 },
  { id: 'nunca-arpias', asin: null, titulo: 'Nunca', saga: 'Arpías', n: 4 },
  { id: 'despertando-el-deseo', asin: 'B07TW6TSY7', titulo: 'Despertando el deseo', saga: 'Vibrating Love', n: 1 },
  { id: 'deseo-compartido', asin: 'B07YBND93T', titulo: 'Deseo compartido', saga: 'Vibrating Love', n: 2 },
  { id: 'deseo-liberado', asin: 'B081QW5GWW', titulo: 'Deseo liberado', saga: 'Vibrating Love', n: 3 },
  { id: 'mas-alla-del-deseo', asin: 'B08B37HNL3', titulo: 'Más allá del deseo', saga: 'Vibrating Love', n: 4 },
];

/* Por ASIN, la CDN responde con la imagen grande. Para Nunca, que no tiene ASIN
   conocido, la URL vino de la ficha de la biblioteca. */
const URLS = {
  'ayer-arpias': ['https://m.media-amazon.com/images/P/B0H89R2H8R.01._SCLZZZZZZZ_.jpg', 'https://m.media-amazon.com/images/I/91N4IcTWLUL._SL1500_.jpg'],
  'hoy-arpias': ['https://m.media-amazon.com/images/P/B0H96F14S7.01._SCLZZZZZZZ_.jpg', 'https://m.media-amazon.com/images/I/81PYSrp1RAL._SL1500_.jpg'],
  'manana-arpias': ['https://m.media-amazon.com/images/P/B0HB7DS3DH.01._SCLZZZZZZZ_.jpg', 'https://m.media-amazon.com/images/I/91+zd0WbOrL._SL1500_.jpg'],
  'nunca-arpias': ['https://libronera.com/wp-content/uploads/2026/07/91Z5TupjbbL._SY466_.jpg'],
  'despertando-el-deseo': ['https://m.media-amazon.com/images/P/B07TW6TSY7.01._SCLZZZZZZZ_.jpg'],
  'deseo-compartido': ['https://m.media-amazon.com/images/P/B07YBND93T.01._SCLZZZZZZZ_.jpg'],
  'deseo-liberado': ['https://m.media-amazon.com/images/P/B081QW5GWW.01._SCLZZZZZZZ_.jpg'],
  'mas-alla-del-deseo': ['https://m.media-amazon.com/images/P/B08B37HNL3.01._SCLZZZZZZZ_.jpg'],
};

if (!existsSync(CARPETA)) mkdirSync(CARPETA, { recursive: true });

console.log('\n  Portadas de los libros autopublicados\n');

const bajadas = [];
for (const c of CUBIERTAS) {
  const destino = join(CARPETA, `${c.id}.jpg`);
  let guardada = null;

  for (const u of URLS[c.id]) {
    try {
      const r = await fetch(u, { headers: UA });
      if (!r.ok) continue;
      const b = Buffer.from(await r.arrayBuffer());
      const esJpg = b[0] === 0xff && b[1] === 0xd8;
      if (!esJpg) {
        console.log(`  ${c.titulo.padEnd(24)} ${(b.length / 1024).toFixed(0).padStart(4)} kB  no es jpg, se pasa`);
        continue;
      }
      writeFileSync(destino, b);
      guardada = { bytes: b.length, url: u };
      break;
    } catch {
      /* se intenta la siguiente */
    }
  }

  if (guardada) {
    console.log(
      `  ${c.titulo.padEnd(24)} ${(guardada.bytes / 1024).toFixed(0).padStart(4)} kB  ->  ${destino}` +
        (c.asin ? `  asin ${c.asin}` : '  sin asin'),
    );
    bajadas.push({ ...c, ...guardada });
  } else {
    console.log(`  ${c.titulo.padEnd(24)} no se ha podido bajar`);
  }
}

console.log(`\n  ${bajadas.length} de ${CUBIERTAS.length} descargadas.`);

if (!ESCRIBIR) {
  console.log('  Míralas antes de darlas por buenas: están en ' + CARPETA + '/');
  console.log('  Cuando estén Miradas bien, ejecuta:  node tools/descargar-cubiertas.mjs --escribir\n');
} else {
  const f = 'data/books.json';
  const doc = JSON.parse(readFileSync(f, 'utf8'));
  const porId = new Map(doc.books.map((b) => [b.id, b]));
  const hoy = new Date().toISOString().slice(0, 10);
  let aplicadas = 0;

  for (const c of bajadas) {
    const b = porId.get(c.id);
    if (!b) continue;
    b.cover = {
      src: null,
      from: { type: 'local', path: `assets/covers/${c.id}.jpg` },
      sourceUrl: c.url,
      credited: 'portada de la ficha del libro',
      sizes: null,
      width: null,
      height: null,
    };
    if (c.asin && !(b.buy || []).some((x) => /amazon\./i.test(x.url || ''))) {
      b.buy = [
        { label: 'Ver en Amazon', url: `https://www.amazon.es/dp/${c.asin}` },
        ...(b.buy || []),
      ];
    }
    b.updatedAt = hoy;
    aplicadas++;
    console.log(`  ${c.titulo} portada apuntada${c.asin ? ` y enlace de Amazon ${c.asin}` : ''}`);
  }

  writeFileSync(f, JSON.stringify(doc, null, 1) + '\n', 'utf8');
  console.log(`\n  ${aplicadas} libro(s) actualizados. Ahora npm run covers y npm run build.\n`);
}
