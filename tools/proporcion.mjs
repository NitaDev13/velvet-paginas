/*
 * proporcion.mjs — compara la forma de dos portadas.
 *
 *   node tools/proporcion.mjs
 *
 * POR QUE LA FORMA Y NO EL CONTENIDO
 * ---------------------------------
 * Cuando el modelo de lenguaje da un ASIN, este existe o no. Si existe, la
 * pregunta es si es el libro que creemos. La unica forma de saberlo con
 * certeza es mirar las dos portadas una al lado de la otra, y eso son quince
 * lecturas de imagen, una por cada libro.
 *
 * Pero antes de mirarlas hay un filtro barato: la relacion entre ancho y alto.
 * La misma portada, venga de donde venga, tiene siempre la misma proporcion.
 * Dos libros distintos casi nunca la comparten, porque cada diseno mide lo que
 * quiere. No es una prueba: un filtro. Sirve para dejar fuera de la lista corta
 * lo que de seguro esta mal, y mirar solo lo que queda.
 *
 * Se leen las medidas de la cabecera del JPEG, que esta al principio del
 * archivo, sin descomprimir la imagen. Por eso no hace falta ninguna libreria
 * de imagenes, que es justo lo que este proyecto no usa.
 *
 * LO QUE NO ES
 * ------------
 * proportions IGUALES no quiere decir mismo libro. Solo quiere decir que no se
 * puede descartar por la forma. Como mucho, dos libros distintos con la misma
 * proporcion son la excepcion, no la regla.
 */
import { readFileSync, existsSync, mkdirSync } from 'node:fs';

const UA = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
};
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (s) => process.stdout.write(s + '\n');

/* Ancho y alto de un JPEG, leyendo los marcadores del principio del archivo. */
function medidasJpeg(buf) {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2;
  while (i < buf.length - 9) {
    if (buf[i] !== 0xff) {
      i++;
      continue;
    }
    const m = buf[i + 1];
    /* SOF0, SOF1, SOF2: los tres empiezan por la misma estructura. */
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      return { alto: buf.readUInt16BE(i + 5), ancho: buf.readUInt16BE(i + 7) };
    }
    if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) {
      i += 2;
      continue;
    }
    const largo = buf.readUInt16BE(i + 2);
    i += 2 + largo;
  }
  return null;
}

async function medidasDe(url) {
  try {
    const r = await fetch(url, { headers: UA });
    if (!r.ok) return null;
    const b = Buffer.from(await r.arrayBuffer());
    return medidasJpeg(b);
  } catch {
    return null;
  }
}

const libros = JSON.parse(readFileSync('data/books.json', 'utf8')).books;
const porNorm = new Map(
  libros.map((b) => [
    String(b.title).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(),
    b,
  ]),
);

const entradas = readFileSync('ENLACES-REVISADOS-ENTRADA.txt', 'utf8')
  .split('\n')
  .filter(Boolean);

const asinDeUrl = (u) => {
  const m = String(u).match(/\/(?:dp|gp\/product|d)\/([A-Z0-9]{10})|[?&]asin=([A-Z0-9]{10})/i);
  return m ? (m[1] || m[2]).toUpperCase() : null;
};

if (!existsSync('assets/amazon-candidatas')) mkdirSync('assets/amazon-candidatas', { recursive: true });

log('');
log('  Proporción de las portadas');
log('  ---------------------------');
log('  ' + entradas.length + ' enlace(s) de entrada\n');

const misma = [];
const distinta = [];
const sinLocal = [];

for (const linea of entradas) {
  const [titulo, url] = linea.split('|').map((x) => x.trim());
  const asin = asinDeUrl(url);
  if (!asin) continue;

  const norm = titulo.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const libro = porNorm.get(norm);
  if (!libro) continue;

  const rutaLocal = 'assets/covers/' + libro.id + '.jpg';
  const local = existsSync(rutaLocal) ? medidasJpeg(readFileSync(rutaLocal)) : null;
  const remota = await medidasDe('https://m.media-amazon.com/images/P/' + asin + '.01._SCLZZZZZZZ_.jpg');

  const et = '  ' + String(titulo).slice(0, 34).padEnd(36) + asin.padEnd(12);

  if (!remota) {
    log(et + 'la direccion no devuelve imagen');
    continue;
  }
  /* Se guarda la portada candidata, para poder mirarla si hace falta. */
  try {
    const r = await fetch('https://m.media-amazon.com/images/P/' + asin + '.01._SCLZZZZZZZ_.jpg', { headers: UA });
    const b = Buffer.from(await r.arrayBuffer());
    if (b.length > 4000) require('node:fs').writeFileSync('assets/amazon-candidatas/' + asin + '.jpg', b);
  } catch {
    /* si no se guarda, tampoco pasa nada */
  }

  if (!local) {
    sinLocal.push(titulo + '  ' + asin);
    log(et + 'sin portada local con que comparar  ' + remota.ancho + 'x' + remota.alto);
    await pausa(250);
    continue;
  }

  const r1 = local.ancho / local.alto;
  const r2 = remota.ancho / remota.alto;
  const dif = Math.abs(r1 - r2) / r1;
  const ok = dif < 0.02;

  log(
    et +
      (local.ancho + 'x' + local.alto).padEnd(11) +
      (remota.ancho + 'x' + remota.alto).padEnd(11) +
      (ok ? 'proporcion igual' : 'PROPORCION DISTINTA, de fijo no es este'),
  );
  (ok ? misma : distinta).push(titulo + '  ' + asin + '   ' + asin);
  await pausa(250);
}

log('');
log('  Con la misma proporción, que no prueba nada pero no lo descarta: ' + misma.length);
log('  Con proporción distinta, que de fijo no es ese libro:            ' + distinta.length);
if (sinLocal.length) log('  Sin portada local con que comparar:                              ' + sinLocal.length);

if (distinta.length) {
  log('');
  log('  Descartados por la forma:');
  for (const d of distinta) log('    · ' + d);
}

log('');
log('  Las portadas candidatas se han guardado en assets/amazon-candidatas/');
log('  para poder mirarlas. Los que quedan por encima son los que hay que ver.\n');
