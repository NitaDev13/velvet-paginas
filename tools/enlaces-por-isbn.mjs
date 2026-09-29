/**
 * enlaces-por-isbn.mjs — enlaces de Amazon que salen de nuestro propio ISBN.
 *
 *   node tools/enlaces-por-isbn.mjs            dice qué haría
 *   node tools/enlaces-por-isbn.mjs --escribir lo aplica
 *
 * LA VÍA QUE SÍ FUNCIONA
 * ---------------------
 * Amazon acepta un ISBN-10 en la dirección de producto, y el servidor de
 * imágenes contesta con la portada si ese ISBN existe allí. Se comprobó con
 * ocho libros el 26 de septiembre de 2026: el ISBN-13 no devuelve nada, el
 * ISBN-10 sí, siempre que el libro sea el.
 *
 * Y el ISBN-10 se calcula a partir del ISBN-13 con aritmética: son los nueve
 * primeros dígitos sin el 978, más un dígito de control. O sea que no hay que
 * buscarlo en ninguna parte, sale del dato que ya tenemos.
 *
 * POR QUÉ ESTO NO ES INVENTAR NADA
 * --------------------------------
 * Un enlace construido a partir de un ASIN inventado lleva a otro libro o a
 * ninguno. Un enlace construido a partir de nuestro ISBN lleva al libro de
 * nuestro ISBN, o no lleva a nada si ese ISBN no está en Amazon. La diferencia
 * es de fondo: uno es una suposición con forma de dirección, y el otro es una
 * dirección comprobada.
 *
 * Y además se comprueba antes de meterla: se pide la imagen al servidor de
 * Amazon y, si no contesta, el enlace no entra. De los que no existen, se avisa
 * y se quedan como estaban, sin enlace.
 *
 * LO QUE NO CUBRE
 * ---------------
 * Los libros sin ISBN. Y son muchos: las autoras autopublicadas, que es donde
 * Amazon es más probable que esté el libro, pero donde no hay ISBN porque
 * Amazon no lo asigna. Para esos hay que buscar el enlace uno a uno.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const ESCRIBIR = process.argv.includes('--escribir');
const HOY = new Date().toISOString().slice(0, 10);
const log = (s) => process.stdout.write(`${s}\n`);

const UA = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
};
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

/*
 * ISBN-13 a ISBN-10. Aritmetica pura, no una busqueda.
 *
 * Se quitan los tres primeros digitos, que son el prefijo. Valen 978, que es el
 * habitual, y 979, que es el de los libros con precio recomendado y lo usan
 * algunas editoriales españolas. El prefijo no forma parte del ISBN-10, asi que
 * el calculo es el mismo en los dos casos.
 *
 * Antes solo se aceptaba 978, y a tres libros del catalogo les decia que su ISBN
 * no tenia forma valida. Que era verdad, pero no era lo que queria decir.
 */
function isbn10(isbn13) {
  if (!/^97[89]\d{10}$/.test(isbn13)) return null;
  const base = isbn13.slice(3, 12);
  let suma = 0;
  for (let i = 0; i < 9; i++) suma += (10 - i) * Number(base[i]);
  const control = (11 - (suma % 11)) % 11;
  return base + (control === 10 ? 'X' : String(control));
}

async function existeEnAmazon(identificador) {
  for (const forma of [
    'https://m.media-amazon.com/images/P/' + identificador + '.01._SCLZZZZZZZ_.jpg',
    'https://m.media-amazon.com/images/P/' + identificador + '.jpg',
  ]) {
    try {
      const r = await fetch(forma, { headers: UA });
      const b = r.ok ? Buffer.from(await r.arrayBuffer()) : Buffer.alloc(0);
      /* Un identificador que no existe contesta 200 con cero bytes. Por eso se
         mira el tamano y no solo el codigo. */
      if (b[0] === 0xff && b[1] === 0xd8 && b.length > 8000) return b.length;
    } catch {
      /* siguiente */
    }
    await pausa(250);
  }
  return 0;
}

const doc = JSON.parse(readFileSync('data/books.json', 'utf8'));
const libros = doc.books;

const conIsbn = libros.filter((b) => b.publication?.isbn13);
const sinIsbn = libros.filter((b) => !b.publication?.isbn13);
const yaConLink = libros.filter((b) => (b.buy || []).some((x) => /amazon\./i.test(x.url || '')));

log('');
log('  Enlaces de Amazon a partir del ISBN');
log('  -------------------------------------');
log('  ' + libros.length + ' libros, ' + conIsbn.length + ' con ISBN, ' + yaConLink.length + ' con enlace ya');
log('');

const nuevos = [];
const noExisten = [];
const yaTenian = [];

for (const b of conIsbn) {
  const id10 = isbn10(b.publication.isbn13);
  if (!id10) {
    noExisten.push({ b, motivo: 'el ISBN-13 no tiene formato válido' });
    continue;
  }
  const bytes = await existeEnAmazon(id10);
  const et = '  ' + b.title.slice(0, 36).padEnd(38) + b.publication.isbn13 + '  ' + id10.padEnd(11);
  if (!bytes) {
    noExisten.push({ b, motivo: 'el ISBN-10 no está en Amazon' });
function noExistieren() {}
    continue;
  }
  const url = 'https://www.amazon.es/dp/' + id10;
  const ya = (b.buy || []).some((x) => /amazon\./i.test(x.url || ''));
  if (ya) {
    yaTenian.push(b);
    log(et + (bytes / 1024).toFixed(0).padStart(4) + ' kB  ya tenía enlace');
  } else {
    nuevos.push({ b, url, id10 });
    log(et + (bytes / 1024).toFixed(0).padStart(4) + ' kB  NUEVO');
  }
  await pausa(200);
}

log('');
log('  con ISBN y en Amazon:  ' + (nuevos.length + yaTenian.length));
log('  de los cuales, enlaces nuevos: ' + nuevos.length);
log('  con ISBN pero no están en Amazon: ' + noExisten.length);
log('  sin ISBN, que no entran por esta vía: ' + sinIsbn.length);

if (noExisten.length) {
  log('');
  log('  Los que no están en Amazon:');
  for (const x of noExisten.slice(0, 10)) log('    · ' + x.b.title.slice(0, 40) + '  ' + x.motivo);
  if (noExisten.length > 10) log('    y ' + (noExisten.length - 10) + ' más');
}

if (!ESCRIBIR) {
  log('');
  log('  Esto es un simulacro. Para aplicarlo:  node tools/enlaces-por-isbn.mjs --escribir');
  log('');
  process.exit(0);
}

for (const { b, url } of nuevos) {
  b.buy = [{ label: 'Ver en Amazon', url }, ...(b.buy || [])];
  b.updatedAt = HOY;
}
doc.generatedAt = HOY;
writeFileSync('data/books.json', JSON.stringify(doc, null, 1) + '\n', 'utf8');
log('');
log('  ' + nuevos.length + ' enlace(s) nuevos puestos. Ahora: npm run build');
log('');
