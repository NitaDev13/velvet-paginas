/**
 * prueba-audible.mjs — ¿sirve la ASIN de un audiolibro como ASIN del libro?
 *
 *   node tools/prueba-audible.mjs
 *
 * POR QUÉ AUDIBLE
 * --------------
 * Amazon no deja consultar nada de forma automática. Audible, que es de Amazon,
 * sí contesta: devuelve 200 con la página entera, con el ASIN de cada audiolibro
 * en la dirección. Y hay 44 audiolibros de Jess GR solo en la versión
 * inglesa, que se leen sin problema.
 *
 * LA PREGUNTA
 * -----------
 * ¿La ASIN del audiolibro es la misma que la del libro en papel?
 *
 * No tiene por qué serlo. Audible usa identificadores propios, y un audiolibro
 * puede tener uno que no exista en la tienda. Asi que no se supone: se prueba.
 *
 * LA PRUEBA
 * ---------
 * Se pide la imagen al servidor de Amazon con esa ASIN. Si contesta con una
 * imagen de verdad, la ASIN existe en el catalogo de Amazon. Y si ademas la
 * imagen es la misma que la portada que ya tenemos del libro, es que es el mismo
 * libro y no una filtracion de oido.
 *
 * Aqui es donde se nota si el camino sirve: si ninguna de las ASIN de audiolibro
 * devuelve imagen, hay que dejarlo y buscar por otra via.
 */
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const UA = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
  'Accept-Language': 'es-ES,es;q=0.9',
};
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (s) => process.stdout.write(`${s}\n`);
const hash = (b) => createHash('sha1').update(b).digest('hex').slice(0, 12);

/* La pagina de la autora en Audible. */
async function deAudible(autor) {
  const r = await fetch('https://www.audible.es/search?searchAuthor=' + encodeURIComponent(autor), {
    headers: UA,
    redirect: 'follow',
  });
  if (!r.ok) return [];
  const t = await r.text();
  /*
   * Cada producto es un <li> con el ASIN en el id y el titulo en el
   * aria-label, que va entre comillas simples. Se recorren con un patron global
   * en vez de partir el documento: partirlo habia dado cero porque la clase
   * tiene mas cosas detras y el corte no ocurria nunca.
   */
  const salida = [];
  const vistos = new Set();
  for (const m of t.matchAll(/id="product-list-item-([A-Z0-9]{10})"[^>]*aria-label='([^']{3,90})'/g)) {
    if (vistos.has(m[1])) continue;
    vistos.add(m[1]);
    salida.push({ asin: m[1], titulo: m[2] });
  }
  return salida;
}

async function imagenDe(asin) {
  for (const forma of [
    'https://m.media-amazon.com/images/P/' + asin + '.01._SCLZZZZZZZ_.jpg',
    'https://m.media-amazon.com/images/P/' + asin + '.jpg',
  ]) {
    try {
      const r = await fetch(forma, { headers: UA });
      const b = r.ok ? Buffer.from(await r.arrayBuffer()) : Buffer.alloc(0);
      if (b[0] === 0xff && b[1] === 0xd8 && b.length > 8000) return b;
    } catch {
      /* siguiente */
    }
    await pausa(250);
  }
  return null;
}

const libros = JSON.parse(readFileSync('data/books.json', 'utf8')).books;
const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

log('');
log('  ¿Sirve la ASIN de un audiolibro?');
log('  ---------------------------------');

const productos = await deAudible('Jess GR');
log('  audible.es devuelve ' + productos.length + ' producto(s) de Jess GR\n');

if (!productos.length) {
  log('  No sale ninguno. La vía no sirve.\n');
  process.exit(0);
}

let conImagen = 0;
let iguales = 0;
let revisados = 0;

for (const p of productos.slice(0, 10)) {
  revisados++;
  const img = await imagenDe(p.asin);
  const et = '  ' + p.asin.padEnd(12) + p.titulo.slice(0, 34).padEnd(36);
  if (!img) {
    log(et + 'no existe en el catalogo de Amazon');
    continue;
  }
  conImagen++;
  const h = hash(img);
  /* ¿Es la portada que ya tenemos de algun libro? */
  const nuestro = libros.find((b) => {
    try {
      return hash(readFileSync('assets/covers/' + b.id + '.jpg')) === h;
    } catch {
      return false;
    }
  });
  if (nuestro) {
    iguales++;
    log(et + (img.length / 1024).toFixed(0).padStart(4) + ' kB  ES NUESTRA: ' + nuestro.title);
  } else {
    log(et + (img.length / 1024).toFixed(0).padStart(4) + ' kB  existe, pero no es ninguna portada que tengamos');
  }
  await pausa(200);
}

log('');
log('  de ' + revisados + ' probadas:');
log('    la ASIN existe en Amazon:  ' + conImagen);
log('    y es la portada que ya teníamos: ' + iguales);
log('');
if (conImagen === 0) {
  log('  Las ASIN de audiolibro no sirven. Las de libro van aparte.');
  log('  Queda por probar si Audible da también la ficha del libro en papel, que');
  log('  a veces aparece como otro producto dentro de la misma serie.\n');
} else {
  log('  Sirve como vía. Ahora hay que emparejarlas bien con cada libro.\n');
}
