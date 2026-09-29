/**
 * catalogo-jessgr.mjs — lee la tienda de Jess GR y saca cada libro con su
 * sinopsis, que es el texto de la propia autora.
 *
 *   node tools/catalogo-jessgr.mjs            solo la lista
 *   node tools/catalogo-jessgr.mjs --textos   ademas baja las sinopsis
 *
 * POR QUE DE SU TIENDA Y NO DE OTRO SITIO
 * ---------------------------------------
 * Que es su web, es decir, la fuente de la autora. Goodreads y Storytel dan
 * titulos pero las sinopsis son de las tiendas, y Amazon esta bloqueado a las
 * peticiones automaticas. Aqui esta todo junto y es de ella.
 *
 * LO QUE NO SE HACE
 * -----------------
 * No se anade nada con esto. Solo se escribe un JSON con lo encontrado, y luego
 * eso lo revisa una persona antes de tocar el catalogo. Un titulo que aparece
 * en una tienda no siempre es una novela de romance y erotico: en la lista hay
 * antologias de cuentos de navidad y cosas asi.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const UA = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
  'Accept-Language': 'es-ES,es;q=0.9',
};
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (s) => process.stdout.write(s + '\n');

const existentes = new Set(
  JSON.parse(readFileSync('data/books.json', 'utf8')).books.map((b) => b.id),
);

const textoDe = (html) =>
  html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, '\n')
    .replace(/&amp;/g, '&')
    .replace(/&[a-z]+;/g, ' ')
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean)
    .join('\n');

/* Una pagina de producto de WooCommerce: la sinopsis suele estar en el
   contenedor de la descripcion corta y larga. */
function sinopsisDe(texto) {
  const parrafos = texto.split('\n');
  /* Se descartan las lineas de menu y de migas de pan, que son cortas y
     repetidas, y se quedan los parrafos de mas de 180 caracteres, que es lo
     que dura una sinopsis de verdad. */
  const largos = parrafos.filter((p) => p.length > 180 && !/^(Comprar|Añadir|Carrito|Envío|Detalles)/.test(p));
  return largos[0] || null;
}

async function htmlDe(u) {
  const r = await fetch(u, { headers: UA, redirect: 'follow' });
  if (!r.ok) return null;
  return r.text();
}

const tienda = (await htmlDe('https://jessgr.net/tienda/')) || '';
const rutas = [...new Set([...tienda.matchAll(/href="(https:\/\/jessgr\.net\/producto\/[^"]+)"/g)].map((m) => m[1]))];

log('');
log('  Jess GR · tienda');
log('  -----------------');
log('  ' + rutas.length + ' ficha(s) en https://jessgr.net/tienda/');

const CRF = process.argv.includes('--textos');
const salida = [];

for (const [i, u] of rutas.entries()) {
  const slug = u.split('/producto/')[1].replace(/\/$/, '');
  const linea = '  ' + String(i + 1).padStart(2) + '/' + rutas.length + '  ' + slug.padEnd(38);

  if (existentes.has(slug)) {
    log(linea + ' ya esta en el catalogo');
    continue;
  }
  if (!CRF) {
    log(linea);
    salida.push({ slug, url: u });
    continue;
  }

  const h = await htmlDe(u);
  if (!h) {
    log(linea + ' no se pudo leer');
    continue;
  }
  const t = textoDe(h);
  const sin = sinopsisDe(t);
  const titulo = (h.match(/<h1[^>]*>([\s\S]{0,200}?)<\/h1>/) || [])[1] || '';
  const nombre = titulo.replace(/<[^>]+>/g, '').trim();
  const img = (h.match(/<meta property="og:image" content="([^"]+)"/) || [])[1] || '';

  if (sin) {
    log(linea + nombre.slice(0, 40).padEnd(42) + (sin.length / 1000).toFixed(1) + ' kB');
    salida.push({ slug, url: u, titulo: nombre, sinopsis: sin, imagen: img });
  } else {
    log(linea + (nombre || '(sin titulo)').slice(0, 40).padEnd(42) + 'SIN SINOPSIS');
  }
  await pausa(400);
}

writeFileSync('data/jessgr-tienda.json', JSON.stringify(salida, null, 1) + '\n', 'utf8');
log('');
log('  ' + salida.length + ' libro(s) guardados en data/jessgr-tienda.json');
log('  Esto no toca el catalogo. Es un borrador para revisar.\n');
