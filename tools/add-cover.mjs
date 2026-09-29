/**
 * add-cover.mjs — para los libros que las APIs no encuentran.
 *
 * Las ediciones españolas recientes (sagas de BookTok, dark romance recién
 * aterrizado) no están ni en Open Library ni en Google Books, y eso no es un
 * problema del script: es que nadie las ha indexado. Para esos casos la única
 * fuente fiable es la editorial o la autora, y aquí se puede pegar.
 *
 *   node tools/add-cover.mjs el-cazador https://.../portada.jpg
 *   node tools/add-cover.mjs el-cazador            (usa assets/covers/<id>.jpg)
 *
 * Después, `npm run covers` genera los tres tamaños.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve, extname } from 'node:path';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const booksFile = join(root, 'data/books.json');
const doc = JSON.parse(readFileSync(booksFile, 'utf8'));

const [id, source] = process.argv.slice(2);
if (!id) {
  process.stdout.write('\n  Uso: node tools/add-cover.mjs <id-del-libro> [url-de-la-imagen]\n\n');
  process.exit(1);
}

const book = doc.books.find((b) => b.id === id);
if (!book) {
  process.stdout.write(`\n  No existe el libro «${id}» en data/books.json.\n\n`);
  process.exit(1);
}

const coversDir = join(root, 'assets/covers');
mkdirSync(coversDir, { recursive: true });

let buffer = null;
let credited = null;
let sourceUrl = null;

if (source) {
  if (!/^https?:\/\//i.test(source)) {
    process.stdout.write('\n  La URL tiene que empezar por http:// o https://\n\n');
    process.exit(1);
  }
  const res = await fetch(source, {
    headers: { 'User-Agent': 'VelvetPages/2.0 (catalogo de romance)' },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) {
    process.stdout.write(`\n  No se ha podido descargar: HTTP ${res.status}\n\n`);
    process.exit(1);
  }
  const type = res.headers.get('content-type') || '';
  if (!type.startsWith('image/')) {
    process.stdout.write(`\n  Eso no es una imagen: ${type || 'tipo desconocido'}\n\n`);
    process.exit(1);
  }
  buffer = Buffer.from(await res.arrayBuffer());
  sourceUrl = source;
  credited = 'portada facilitada';
} else {
  const guess = ['jpg', 'jpeg', 'png', 'webp'].map((e) => join(coversDir, `${id}.${e}`)).find((p) => existsSync(p));
  if (!guess) {
    process.stdout.write(
      `\n  No encuentro assets/covers/${id}.jpg (ni .png ni .webp).\n` +
        `  Deja el archivo ahí con el nombre del id, o pásame la URL como segundo argumento.\n\n`,
    );
    process.exit(1);
  }
  buffer = readFileSync(guess);
  credited = 'portada aportada al proyecto';
}

const meta = await sharp(buffer).metadata();
process.stdout.write(`\n  ${book.title}\n  origen: ${credited}  ·  ${meta.width}x${meta.height}  ${(statSync(booksFile).size / 1).toFixed(0)}\n`);

if (meta.width < 240 || meta.height < 340) {
  process.stdout.write('  La imagen es demasiado pequeña. Se necesita al menos 240x340.\n\n');
  process.exit(1);
}

book.cover.from = { type: 'local', path: `assets/covers/${id}.${extname(source || `${id}.jpg`).replace('.', '') || 'jpg'}` };
if (!source) {
  const guess = ['jpg', 'jpeg', 'png', 'webp'].map((e) => join(coversDir, `${id}.${e}`)).find((p) => existsSync(p));
  book.cover.from.path = `assets/covers/${guess.split(/[\\/]/).pop()}`;
}
book.cover.credited = credited;
if (sourceUrl) book.cover.sourceUrl = sourceUrl;
delete book.cover.sizes;
delete book.cover.width;
delete book.cover.height;
book.verify = (book.verify || []).filter((v) => v !== 'cover');

writeFileSync(booksFile, `${JSON.stringify(doc, null, 2)}\n`, 'utf8');
process.stdout.write('  ✓ Guardado. Ahora ejecuta:  npm run covers\n\n');
