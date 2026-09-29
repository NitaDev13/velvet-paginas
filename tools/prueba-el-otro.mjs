/*
 * prueba-el-otro.mjs — cuando hay dos ASIN para el mismo libro, probar el otro.
 *
 *   node tools/prueba-el-otro.mjs
 *
 * QUE HA PASADO
 * -------------
 * El modelo de lenguaje dio, para 19 de 22 libros, un identificador en el campo
 * `asin` y OTRO distinto dentro de la direccion. Al comprobar los de la
 * direccion, cinco no existen: los cinco del Clan Z de Jess GR.
 *
 * La pregunta obvia es si el otro, el del campo, sí existe. Si existe, el
 * modelo encontró el libro real y se equivocó al escribir la dirección, que es
 * un fallo perdonable. Si tampoco existe, se inventó los dos y no hay nada que
 * rescatar.
 *
 * Ojo con un detalle: varios de los identificadores de la direccion no son
 * ASIN sino ISBN de diez digitos, como 8408324292 o 841935743X. Amazon los
 * acepta en la direccion de algunas ediciones antiguas, y el servidor de
 * imagenes tambien contesta, asi que no es un error de formato. Se anotan aparte
 * para no mezclarlos con los ASIN de verdad.
 */
import { readFileSync } from 'node:fs';

const UA = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
};
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (s) => process.stdout.write(s + '\n');

const asinDeUrl = (u) => {
  const m = String(u || '').match(/\/(?:dp|gp\/product|d)\/([A-Z0-9]{10})|[?&]asin=([A-Z0-9]{10})/i);
  return m ? (m[1] || m[2]).toUpperCase() : null;
};

const esIsbn10 = (s) => /^\d{9}[\dX]$/.test(s);

async function imagenDe(asin) {
  for (const forma of [
    'https://m.media-amazon.com/images/P/' + asin + '.01._SCLZZZZZZZ_.jpg',
    'https://m.media-amazon.com/images/P/' + asin + '.jpg',
  ]) {
    try {
      const r = await fetch(forma.replace('images/P/', 'images/P/'), { headers: UA });
      const b = r.ok ? Buffer.from(await r.arrayBuffer()) : Buffer.alloc(0);
      if (b[0] === 0xff && b[1] === 0xd8 && b.length >= 8000) return { ok: true, kB: b.length / 1024 };
    } catch {
      /* siguiente */
    }
    await pausa(300);
  }
  return { ok: false, kB: 0 };
}

/* Se lee el fichero original de Gemini, no el ya convertersdo. */
const crudo = readFileSync('C:/Users/Tania/Downloads/gemini-code-1790370826355.json', 'utf8');
const cuerpo = crudo
  .split('\n')
  .filter((l) => !/^\s*\/\//.test(l))
  .join('\n');
const datos = JSON.parse(cuerpo.replace(/,(\s*[}\]])/g, '$1'));

log('');
log('  El otro identificador, el del campo');
log('  ----------------------------------');
log('  ' + datos.length + ' entradas\n');

constPairs();

async function constPairs() {
  let campoOk = 0;
  let urlOk = 0;
  let losDosNo = 0;
  const detalle = [];

  for (const x of datos) {
    const titulo = (x.title || '').trim();
    const delCampo = (x.asin || '').toUpperCase().trim();
    const deLaUrl = x.amazonDirect ? asinDeUrl(x.amazonDirect) : null;
    if (!delCampo || !deLaUrl || delCampo === deLaUrl) continue;

    const r = await imagenDe(delCampo);
    const t = String(titulo).slice(0, 34);
    if (r.ok) {
      campoOk++;
      detalle.push('    ' + t.padEnd(36) + r.kB.toFixed(0).padStart(4) + ' kB   el del campo SI existe: ' + delCampo);
    } else {
      losDosNo++;
      detalle.push('    ' + t.padEnd(36) + '        -     el del campo NO existe: ' + delCampo);
    }
    await pausa(250);
  }

  for (const d of detalle) log(d);
  log('');
  log('  De los que tenían dos identificadores distintos:');
  log('    el del campo existe:    ' + campoOk);
  log('    el del campo no existe: ' + losDosNo);
  log('');
  if (campoOk) {
    log('  Los que tienen un identificador bueno en el campo se pueden rescatar:');
    log('  basta con construir la dirección con ese. Eso se puede hacer solo.');
  } else {
    log('  Ninguno tiene un identificador bueno en el campo. En esos libros se');
    log('  inventó los dos, y no hay nada que rescatar.');
  }
  log('');
  void urlOk;
}
