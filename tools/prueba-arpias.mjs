/**
 * prueba-arpias.mjs — busca la portada de los cuatro libros de Arpias.
 *
 *   node tools/prueba-arpias.mjs
 *
 * Los cuatro son autopublicados y no estan ni en Google Books ni en Open Library
 * ni en la web de la autora, que no los menciona. Queda una via: los blogs que
 * los resenan suelen meter la portada como imagen, y la imagen esta en un
 * servidor de imagenes cualquiera, al que si se puede pedir.
 *
 * Se mira tambien el resultado de una busqueda en DuckDuckGo, que devuelve
 * miniaturas de las fichas de Amazon y no es la pagina de Amazon, sino el
 * buscador. Si de ahi sale un ASIN, con el ASIN se pide la imagen a la CDN, que
 * ya se ha visto que funciona.
 */
const UA = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
  'Accept-Language': 'es-ES,es;q=0.9',
};

const BLOG = [
  ['ayer-arpias', 'https://noelautnerstory.blogspot.com/2026/07/resena-ayer-arpias-de-jess-gr-anny.html'],
  ['hoy-arpias', 'https://noelautnerstory.blogspot.com/2026/07/resena-hoy-arpias-de-jess-gr-anny.html'],
  ['manana-arpias', 'https://noelautnerstory.blogspot.com/2026/07/resena-manana-arpias-de-jess-gr-anny.html'],
];

const BIBLIO = [
  ['ayer-arpias', 'https://biblioepublibre.com/ayer-arpias-01-jess-gr-anny-peterson-rachel-rp-noelia-frutos/'],
  ['hoy-arpias', 'https://biblioepublibre.com/hoy-arpias-02-jess-gr-anny-peterson-rachel-rp-noelia-frutos/'],
  ['manana-arpias', 'https://epublandia.com/manana-arpias-03-jess-gr-anny-peterson-rachel-rp-noelia-frutos/'],
  ['nunca-arpias', 'https://libronera.com/nunca-arpias-4-jess-gr-anny-peterson-rachel-rp-noelia-frutos/'],
];

/* Una imagen solo vale si pesa lo suficiente: por debajo de 12 kB a cualquier
   tamano suele ser el icono de la pagina, no la portada. */
const PESO_MINIMO = 12000;

async function imagenesDe(url) {
  try {
    const r = await fetch(url, { headers: UA, redirect: 'follow' });
    if (!r.ok) return { status: r.status, imgs: [], asins: [] };
    const t = await r.text();
    const imgs = [...t.matchAll(/<img[^>]+src=["']([^"']+)["']/gi)]
      .map((m) => m[1])
      .filter((s) => /\.(jpg|jpeg|png|webp)/i.test(s) && !/avatar|profile|logo|banner|comment|spinner|icon|emoji/i.test(s));
    const asins = [...new Set((t.match(/\b(B0[A-Z0-9]{8})\b/g) || []).map((x) => x.trim()))];
    return { status: r.status, imgs: [...new Set(imgs)], asins };
  } catch (e) {
    return { status: 'error ' + e.message.slice(0, 30), imgs: [], asins: [] };
  }
}

async function probar(u) {
  try {
    const r = await fetch(u, { headers: UA });
    if (!r.ok) return null;
    const b = Buffer.from(await r.arrayBuffer());
    if (b.length < PESO_MINIMO) return null;
    const esJpg = b[0] === 0xff && b[1] === 0xd8;
    return { bytes: b.length, jpg: esJpg, type: r.headers.get('content-type') };
  } catch {
    return null;
  }
}

for (const [donde, lista] of [['blogs', BLOG], ['fichas', BIBLIO]]) {
  console.log(`\n  ${donde}\n`);
  for (const [id, url] of lista) {
    const { status, imgs, asins } = await imagenesDe(url);
    console.log(`  ${id.padEnd(16)} HTTP ${status}  ${imgs.length} imagen(es)  ${asins.length} asin(s)`);
    if (asins.length) console.log(`      asin: ${asins.slice(0, 4).join(' ')}`);

    for (const im of imgs.slice(0, 4)) {
      const abs = im.startsWith('http') ? im : new URL(im, url).href;
      const info = await probar(abs);
      if (info) {
        console.log(`      VALE  ${(info.bytes / 1024).toFixed(0)} kB  ${info.jpg ? 'jpg' : info.type}  ${abs.slice(0, 78)}`);
      } else {
        console.log(`      no    ${abs.slice(0, 78)}`);
      }
    }
  }
}
console.log('');
