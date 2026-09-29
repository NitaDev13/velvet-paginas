/**
 * prueba-cubiertas.mjs — busca portadas donde las APIs normales no llegan.
 *
 *   node tools/prueba-cubiertas.mjs
 *
 * OCHO LIBROS SIN PORTADA Y POR QUE
 * ---------------------------------
 * Los cuatro de Arpias (Ayer, Hoy, Manana, Nunca) y los cuatro de Vibrating
 * Love son autopublicados. No estan en Google Books ni en Open Library, asi que
 * las dos vias que funcionan con el resto del catalogo aqui no devuelven nada.
 *
 * Quedan dos sitios de donde si sale la imagen:
 *
 *   1. La CDN de imagenes de Amazon. Los cuatro de Vibrating Love tienen ASIN
 *      publico, y la imagen de la ficha se puede pedir directamente por el.
 *      No es la pagina de producto, que devuelve 404 a una peticion automatica:
 *      es el servidor de imagenes, que sirve el archivo y ya esta.
 *
 *   2. La web de la autora, jessgr.net, que es de donde salen las portadas del
 *      Clan Z que ya estan en el catalogo.
 *
 * Esto es un intento, no un metodo. Si no sale, los libros se quedan con la
 * portada de reserva y no pasa nada: la portada de reserva no es un error, es
 * lo que ya se hace con los quince libros que no la tienen.
 */
const UA = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
  'Accept-Language': 'es-ES,es;q=0.9',
};

const PESO_MINIMO = 12000;

/* 1. Vibrating Love, por ASIN */
const ASIN = {
  'despertando-el-deseo': 'B07TW6TSY7',
  'deseo-compartido': 'B07YBND93T',
  'deseo-liberado': 'B081QW5GWW',
  'mas-alla-del-deseo': 'B08B37HNL3',
};

console.log('\n  1. CDN de imagenes de Amazon, por ASIN\n');
for (const [id, asin] of Object.entries(ASIN)) {
  const urls = [
    `https://m.media-amazon.com/images/P/${asin}.01._SCLZZZZZZZ_.jpg`,
    `https://m.media-amazon.com/images/P/${asin}.jpg`,
    `https://m.media-amazon.com/images/I/${asin}.jpg`,
  ];
  for (const u of urls) {
    try {
      const r = await fetch(u, { headers: UA });
      if (!r.ok) {
        console.log(`    ${id.padEnd(22)} ${r.status}  ${u.split('/').pop()}`);
        continue;
      }
      const b = Buffer.from(await r.arrayBuffer());
      const esJpg = b[0] === 0xff && b[1] === 0xd8;
      const ok = esJpg && b.length >= PESO_MINIMO;
      console.log(
        `    ${id.padEnd(22)} ${r.status}  ${(b.length / 1024).toFixed(0).padStart(4)} kB  ${esJpg ? 'jpg' : 'no jpg'}  ${ok ? 'VALE' : 'descartada'}`,
      );
      if (ok) break;
    } catch (e) {
      console.log(`    ${id.padEnd(22)} ERROR ${e.message.slice(0, 40)}`);
    }
  }
}

/* 2. Arpias, en la web de la autora */
console.log('\n  2. jessgr.net, buscando la saga Arpias\n');
try {
  const r = await fetch('https://jessgr.net', { headers: UA, redirect: 'follow' });
  const t = await r.text();
  console.log(`    la web responde ${r.status}, ${(t.length / 1024).toFixed(0)} kB`);
  const menciones = [...new Set((t.match(/arp[ií]as/gi) || []))];
  console.log(`    menciona Arpias: ${menciones.length ? 'si' : 'no'}`);

  const enlaces = [...t.matchAll(/href="([^"]+)"/g)]
    .map((m) => m[1])
    .filter((h) => /arp|ayer|hoy|manana|mañana|nunca/i.test(h));
  console.log(`    enlaces que suenan a Arpias: ${enlaces.length}`);
  for (const e of [...new Set(enlaces)].slice(0, 10)) console.log(`      ${e}`);

  const imagenes = [...t.matchAll(/<img[^>]+src="([^"]+)"/g)]
    .map((m) => m[1])
    .filter((s) => /\.(jpg|jpeg|png|webp)/i.test(s));
  console.log(`    imagenes en la portada: ${imagenes.length}`);
  for (const i of [...new Set(imagenes)].slice(0, 8)) console.log(`      ${i.slice(0, 96)}`);
} catch (e) {
  console.log(`    ERROR ${e.message.slice(0, 60)}`);
}
console.log('');
