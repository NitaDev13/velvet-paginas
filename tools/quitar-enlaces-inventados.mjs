/**
 * quitar-enlaces-inventados.mjs — limpia enlaces de Amazon que no existen.
 *
 *   node tools/quitar-enlaces-inventados.mjs
 *
 * POR QUÉ
 * -------
 * El 25 de septiembre de 2026 se puso a Lupara Bianca un ASIN, B0FHTPPTS3, sin
 * comprobarlo. Estaba bien escrito y tenía la forma correcta, pero no
 * correspondía a ningún libro: se lo fortunescribió al añadir la portada.
 *
 * Se pilló después, cuando se probó el comprobador de enlaces con un ASIN
 * inventado a propósito y se vio que devolvía cero bytes. Ese B0FHTPPTS3 no
 * devolvía nada. Estaba en la ficha de Lupara Bianca desde ayer y habría
 * mandado a la lectora a la portada de Amazon.
 *
 * QUÉ HACE
 * --------
 * Mira todos los enlaces a Amazon del catálogo, les saca el ASIN y pregunta al
 * servidor de archivos de Amazon si existe. Los que no existen se quitan y se
 * avisan, para volver a ponerlos cuando haya el bueno.
 *
 * Los enlaces que no tienen ASIN, como una búsqueda, se dejan: no se pueden
 * comprobar y quitarlos sería tirar trabajo.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const UA = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
};
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

const f = 'data/books.json';
const doc = JSON.parse(readFileSync(f, 'utf8'));

const RE_ASIN = /\/(?:dp|gp\/product|d)\/([A-Z0-9]{10})|[?&]asin=([A-Z0-9]{10})/i;
const asinDe = (u) => {
  const m = String(u).match(RE_ASIN);
  return m ? (m[1] || m[2]).toUpperCase() : null;
};

async function existe(asin) {
  for (const forma of [`P/${asin}.01._SCLZZZZZZZ_.jpg`, `P/${asin}.jpg`]) {
    try {
      const r = await fetch(`https://m.media-amazon.com/images/${forma}`, { headers: UA });
      const b = r.ok ? Buffer.from(await r.arrayBuffer()) : Buffer.alloc(0);
      if (b[0] === 0xff && b[1] === 0xd8 && b.length >= 8000) return true;
    } catch {
      /* siguiente */
    }
    await pausa(300);
  }
  return false;
}

const sinAsin = [];
const conAsin = [];
for (const b of doc.books) {
  for (const l of b.buy || []) {
    if (!/amazon\./i.test(l.url || '')) continue;
    const a = asinDe(l.url);
    if (a) conAsin.push({ b, l, a });
    else sinAsin.push({ b, l });
  }
}

console.log(`\n  ${conAsin.length} enlace(s) con ASIN, ${sinAsin.length} sin ASIN (búsquedas, no se comprueban)`);
if (sinAsin.length) {
  for (const { b, l } of sinAsin) console.log(`    sin ASIN: ${b.title} — ${l.url.slice(0, 70)}`);
}

const malos = [];
const buenos = [];
for (const { b, l, a } of conAsin) {
  const ok = await existe(a);
  console.log(`  ${ok ? 'ok  ' : 'MAL '} ${b.title.slice(0, 38).padEnd(40)} ${a}`);
  (ok ? buenos : malos).push({ b, l, a });
}

for (const { b, l } of malos) {
  b.buy = (b.buy || []).filter((x) => x !== l);
  b.updatedAt = new Date().toISOString().slice(0, 10);
}

if (malos.length) {
  writeFileSync(f, JSON.stringify(doc, null, 1) + '\n', 'utf8');
  console.log(`\n  ${malos.length} enlace(s) quitados, no existian:`);
  for (const { b, a } of malos) console.log(`    ${b.title} — ${a}`);
  console.log('\n  Vuelve a ponerlos con el ASIN bueno y ejecuta:');
  console.log('    node tools/enlaces-amazon.mjs --leer\n');
} else {
  console.log('\n  Todos los ASIN existen.\n');
}
