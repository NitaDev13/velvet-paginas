/**
 * brand.mjs — genera la iconografía desde la marca original.
 *
 * Origen: assets/icons/velvet.png (1254x1254, monograma VP con perfil, libro y
 * corazón, en un círculo vino). Es arte raster, así que aquí no se redibuja
 * nada: se recorta y se reduce. Lo único que se dibuja desde cero es el fondo
 * macizo del icono maskable, que por definición es un color plano.
 *
 * Salidas, todas en dist/assets/icons/:
 *   emblem-*.png   emblema con el libro, sin el texto «VELVET PAGES»
 *   letter-*.png   solo las letras VP, para tamaños diminutos
 *   apple-touch-icon.png / icon-192 / icon-512 / icon-maskable-512
 *   favicon-32.png
 *
 * El texto del lockup no se incluye en ningún icono pequeño porque a 32 px es
 * ilegible y solo añade ruido. La versión completa sí se usa en la imagen social.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = join(root, 'assets/icons/velvet.png');
const PERSONAL = join(root, 'assets/icons/favicon.png'); // emblema TA de la autora, solo para /quien-soy/
const MARK_BG = '#100c12';
const CIRCLE_BG = '#511c28'; // tono medio del circulo, medido sobre la imagen

if (!existsSync(SOURCE)) {
  process.stdout.write('  Falta assets/icons/velvet.png. No se pueden generar los iconos.\n');
  process.exit(1);
}

const outDir = process.argv[2] || join(root, 'assets/icons/generated');
mkdirSync(outDir, { recursive: true });

/* ---------- deteccion de las regiones de la marca ---------- */

const { data: raw, info } = await sharp(SOURCE).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: W, height: H, channels: C } = info;

/** El círculo es vino oscuro; el emblema es crema y magenta. Con umbral nos basta. */
const isMark = (x, y) => {
  const i = (y * W + x) * C;
  if (raw[i + 3] < 24) return false; // fuera del círculo no cuenta
  const r = raw[i];
  const g = raw[i + 1];
  const b = raw[i + 2];
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 150 || (r > 150 && b > 90 && g < 110);
};

/**
 * Recuadro robusto. Buscar el primer y el último píxel marcado no vale: la
 * marca tiene un par de píxeles sueltos por el ruido del PNG que estiraban el
 * recorte hasta el borde de la imagen. Se cuentan los píxeles por fila y por
 * columna, y se descartan las que no llegan al mínimo. Eso elimina los sueltos
 * sin perder nada del dibujo.
 */
function boundingBox(yFrom, yTo, { minRatio = 0.01 } = {}) {
  const minRow = Math.max(6, Math.round(W * minRatio));
  const rows = [];
  for (let y = yFrom; y < yTo; y += 1) {
    let count = 0;
    for (let x = 0; x < W; x += 1) if (isMark(x, y)) count += 1;
    rows.push({ y, count, solid: count >= minRow });
  }
  const solidRows = rows.filter((r) => r.solid);
  if (!solidRows.length) return null;
  const top = solidRows[0].y;
  const bottom = solidRows[solidRows.length - 1].y;

  const minCol = Math.max(4, Math.round((bottom - top) * minRatio * 2));
  let left = Infinity;
  let right = -1;
  for (let x = 0; x < W; x += 1) {
    let count = 0;
    for (let y = top; y <= bottom; y += 1) if (isMark(x, y)) count += 1;
    if (count >= minCol) {
      if (x < left) left = x;
      if (x > right) right = x;
    }
  }
  if (right < 0) return null;
  return { left, top, width: right - left + 1, height: bottom - top + 1 };
}

/* La marca tiene tres bandas: las letras con el perfil, el libro con el
   corazón, y el texto «VELVET PAGES». Los cortes se toman en los huecos que
   deja el recuento de filas, no en fracciones inventadas. */
const bands = (() => {
  const minRow = Math.max(6, Math.round(W * 0.01));
  const solid = [];
  for (let y = 0; y < H; y += 1) {
    let count = 0;
    for (let x = 0; x < W; x += 1) if (isMark(x, y)) count += 1;
    solid.push({ y, on: count >= minRow });
  }
  const runs = [];
  let start = null;
  for (let y = 0; y < H; y += 1) {
    if (solid[y].on && start === null) start = y;
    if (!solid[y].on && start !== null) {
      if (y - start > H * 0.02) runs.push([start, y - 1]);
      start = null;
    }
  }
  if (start !== null) runs.push([start, H - 1]);
  return runs;
})();

/** Emblema con libro: desde el principio hasta donde empieza el texto. */
const emblemBox = boundingBox(0, bands.length ? bands[bands.length - 1][0] : Math.round(H * 0.7));
/** Solo las letras: hasta donde arranca el libro. */
const letterBox = boundingBox(0, bands.length > 2 ? bands[2][0] : Math.round(H * 0.47));

if (!emblemBox || !letterBox) {
  process.stdout.write('  No se ha podido localizar el emblema en velvet.png.\n');
  process.exit(1);
}

/* ---------- recortes ---------- */

/**
 * Recorta una región y la devuelve cuadrada, centrada, con un margen en
 * porcentaje. Todo lienzo cuadrado para que al reducirlo no se deforme nada.
 */
async function squareFrom(box, size, { padding = 0.06, background = null, file }) {
  const side = Math.max(box.width, box.height);
  const pad = Math.round(side * padding);
  const region = {
    left: Math.max(0, Math.round(box.left + box.width / 2 - side / 2 - pad)),
    top: Math.max(0, Math.round(box.top + box.height / 2 - side / 2 - pad)),
    width: side + pad * 2,
    height: side + pad * 2,
  };
  region.width = Math.min(region.width, W - region.left);
  region.height = Math.min(region.height, H - region.top);
  region.width = Math.min(region.width, region.height);

  let pipeline = sharp(SOURCE).extract(region).resize(size, size, { fit: 'fill', kernel: 'lanczos3' });
  if (background) pipeline = pipeline.flatten({ background });
  const buffer = await pipeline.png({ compressionLevel: 9, palette: true, quality: 92 }).toBuffer();
  writeFileSync(join(outDir, file), buffer);
  return buffer.length;
}

/**
 * El icono maskable necesita el elemento dentro de la zona segura: el sistema
 * puede recortar hasta un 20 % por cada lado. Se recorta con margen y se
/**
 * Icono maskable. El sistema puede recortar hasta un 20 % por cada lado, así que
 * el círculo va al 60 % sobre un plano del color del propio círculo. Como las
 * esquinas del original son transparentes, el plano no deja costura: queda un
 * cuadrado limpio con el círculo centrado dentro.
 */
async function maskable(size, { scale = 0.6 } = {}) {
  const inner = Math.round(size * scale);
  const circle = await sharp(SOURCE)
    .resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
  const canvas = await sharp({ create: { width: size, height: size, channels: 4, background: CIRCLE_BG } })
    .composite([{ input: circle, left: Math.round((size - inner) / 2), top: Math.round((size - inner) / 2) }])
    .png({ compressionLevel: 9, palette: true, quality: 95 })
    .toBuffer();
  writeFileSync(join(outDir, 'icon-maskable-512.png'), canvas);
  return canvas.length;
}

/* ---------- generación ---------- */

const results = [];
const kb = (n) => `${(n / 1024).toFixed(1)} kB`;

/** Reduce el original a un cuadrado con transparencia en las esquinas. */
const whole = async (size, file) => {
  const buffer = await sharp(SOURCE)
    .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png({ compressionLevel: 9, palette: true, quality: 95 })
    .toBuffer();
  writeFileSync(join(outDir, file), buffer);
  return buffer.length;
};

/* Toda la iconografía sale del círculo entero, sin recortes. Se probaron dos
   alternativas y las dos fallan: recortar el emblema a cuadrado mete el texto
   del lockup en la imagen (el texto va justo debajo y el emblema es más ancho
   que alto), y montar el emblema sobre un color plano deja una costura muy
   visible, porque el interior del círculo tiene su propio degradado. El
   círculo completo se lee bien incluso a 32 px, así que no hace falta tocar el
   dibujo original. */
for (const size of [32, 64, 128, 256]) results.push([`mark-${size}.png`, await whole(size, `mark-${size}.png`)]);

results.push(['apple-touch-icon.png', await whole(180, 'apple-touch-icon.png')]);
results.push(['icon-192.png', await whole(192, 'icon-192.png')]);
results.push(['icon-512.png', await whole(512, 'icon-512.png')]);
results.push(['icon-maskable-512.png', await maskable(512)]);

const faviconBytes = await whole(64, 'favicon.png');
await whole(32, 'favicon-32.png');

/* Versión con el lockup entero (círculo + «VELVET PAGES») para imágenes sociales. */
writeFileSync(
  join(outDir, 'mark-lockup-600.png'),
  await sharp(SOURCE).resize(600, 600, { fit: 'inside' }).png({ compressionLevel: 9 }).toBuffer(),
);

/* Emblema personal de la autora, para /quien-soy/. Se genera aparte a propósito:
   la marca de la web y la marca personal son cosas distintas, y usar la segunda
   como si fuera la primera es justo el error que se corrigió aquí. */
if (existsSync(PERSONAL)) {
  const personal = await sharp(PERSONAL).resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png({ compressionLevel: 9, palette: true, quality: 95 })
    .toBuffer();
  writeFileSync(join(outDir, 'personal-512.png'), personal);
  process.stdout.write(`  emblema personal de la autora       ${kb(personal.length).padStart(8)}\n`);
}

/* ---------- informe ---------- */


process.stdout.write('\n  Velvet Pages · iconos\n');
process.stdout.write(`  origen  ${W}x${H}  (${kb(readFileSync(SOURCE).length)})\n`);
process.stdout.write(`  bandas marcadas  ${bands.length}  ${bands.map(([a, b]) => `y${a}-${b}`).join('  ')}\n`);
process.stdout.write(`  emblema con libro  ${emblemBox.width}x${emblemBox.height} en (${emblemBox.left}, ${emblemBox.top})\n`);
process.stdout.write('\n');
for (const [file, bytes] of results) process.stdout.write(`    ${file.padEnd(24)} ${kb(bytes).padStart(8)}\n`);
process.stdout.write(`    ${'favicon.png'.padEnd(24)} ${kb(faviconBytes).padStart(8)}\n`);
process.stdout.write('\n  El original (1,5 MB) se queda como fuente; al navegador solo va lo de arriba.\n\n');

void letterBox;
void MARK_BG;

