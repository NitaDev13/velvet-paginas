/**
 * bajar-candidatas.mjs — guarda la portada que tiene cada identificador de
 * Amazon, para poder mirarla.
 *
 *   node tools/bajar-candidatas.mjs
 *
 * POR QUE HAY QUE MIRARLAS
 * -----------------------
 * Un ASIN existe o no. Cuando existe, la pregunta es si es el libro que creo, y
 * eso no lo contesta ningún dato: hay que ver la portada y leer el titulo.
 *
 * Se ha intentado automatizarlo por tres caminos y los tres se han quedado
 * cortos:
 *
 *   El hash de la imagen   solo funciona si nuestra portada salio del servidor
 *                          de Amazon, y casi ninguna salio: vino de Google Books
 *                          o de la web de la autora.
 *   La proporcion          no sirve. Nuestras portadas tienen recortes distintos
 *                          segun de donde vinieron, y una diferencia del 6%
 *                          entre fuentes es normal en el mismo libro.
 *   Open Library           solo tiene identificador de Amazon en 2 de 114.
 *
 * Asi que al final hay que mirar. Esto baja las imagenes y las deja en una
 * carpeta, una por identificador, con el nombre del ASIN. Luego se miran.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';

const UA = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
};
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (s) => process.stdout.write(s + '\n');

const CARPETA = 'assets/amazon-candidatas';
if (!existsSync(CARPETA)) mkdirSync(CARPETA, { recursive: true });

/* Un indice para saber de qué libro es cada ASIN, al mirar la imagen. */
const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const libros = JSON.parse(readFileSync('data/books.json', 'utf8')).books;
const asinDeUrl = (u) => {
  const m = String(u || '').match(/\/(?:dp|gp\/product|d)\/([A-Z0-9]{10})|[?&]asin=([A-Z0-9]{10})/i);
  return m ? (m[1] || m[2]).toUpperCase() : null;
};

const lineas = readFileSync('ENLACES-REVISADOS-ENTRADA.txt', 'utf8').split('\n').filter(Boolean);
const cola = [];

for (const linea of lineas) {
  const [titulo, url] = linea.split('|').map((x) => x.trim());
  const asin = asinDeUrl(url);
  if (!asin) continue;
  let mejor = null;
  let largo = 0;
  const n = norm(titulo);
  for (const b of libros) {
    const t = norm(b.title);
    if (t.length >= 3 && n.includes(t) && t.length > largo) {
      mejor = b;
      largo = t.length;
    }
  }
  cola.push({ titulo, asin, url, idLibro: mejor ? mejor.id : null });
}

log('');
log('  Bajando portadas candidatas');
log('  ---------------------------');
log('  ' + cola.length + ' identificador(es)\n');

const indice = [];
for (const [i, c] of cola.entries()) {
  const destino = CARPETA + '/' + c.asin + '.jpg';
  let bytes = 0;

  if (!existsSync(destino)) {
    for (const forma of [
      'https://m.media-amazon.com/images/P/' + c.asin + '.01._SCLZZZZZZZ_.jpg',
      'https://m.media-amazon.com/images/P/' + c.asin + '.jpg',
    ]) {
      try {
        const r = await fetch(forma, { headers: UA });
        const b = r.ok ? Buffer.from(await r.arrayBuffer()) : Buffer.alloc(0);
        if (b[0] === 0xff && b[1] === 0xd8 && b.length > 8000) {
          writeFileSync(destino, b);
          bytes = b.length;
          break;
        }
      } catch {
        /* siguiente */
      }
      await pausa(250);
    }
  } else {
    bytes = 1;
  }

  const et = '  ' + String(i + 1).padStart(2) + '/' + cola.length + '  ' + c.asin.padEnd(12);
  if (bytes) {
    log(et + (bytes === 1 ? 'ya estaba  ' : (bytes / 1024).toFixed(0).padStart(4) + ' kB  ') + c.titulo.slice(0, 36));
  } else {
    log(et + 'NO EXISTE        ' + c.titulo.slice(0, 36));
  }
  indice.push(c);
  await pausa(200);
}

writeFileSync(CARPETA + '/indice.json', JSON.stringify(indice, null, 1) + '\n', 'utf8');
log('');
log('  Guardadas en ' + CARPETA + '/ con indice.json al lado');
log('  Las que no existen ya no hay que mirarlas: se descartan.\n');
