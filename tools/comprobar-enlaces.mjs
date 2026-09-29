/**
 * comprobar-enlaces.mjs — dice qué enlaces de Amazon son ciertos.
 *
 *   node tools/comprobar-enlaces.mjs              comprueba ENLACES-AMAZON.md
 *   node tools/comprobar-enlaces.mjs otro.md      comprueba otro fichero
 *   node tools/comprobar-enlaces.mjs --aplicar    mete los confirmados
 *
 * POR QUE HACE FALTA
 * -----------------
 * Los enlaces de Amazon los va a poner una persona, y esa persona se los va a
 * pedir a un modelo de lenguaje. Un modelo se inventa un ASIN con mucha
 * naturalidad: el formato es el correcto, el identificador parece real y el
 * enlace esta bien escrito. Solo que no lleva a ningun libro.
 *
 * Y un enlace a un ASIN inventado no lleva a un aviso de error. Lleva a la
 * portada, o a un producto cualquiera. Eso es peor que no poner nada, porque la
 * lectora pulsa, no encuentra el libro y se va.
 *
 * LA TRAMPA DE ESTA MISMA COMPROBACION
 * -----------------------------------
 * Un ASIN que no existe devuelve HTTP 200 igual que uno que si existe. Lo que
 * cambia es que el inventado devuelve cero bytes. Se comprobo el 25 de
 * septiembre de 2026 con tres identificadores inventados, y los tres
 * contestaron 200 con 0 kB.
 *
 * O sea: si esta comprobacion mirara solo el codigo de respuesta, daria por
 * buenos todos los enlaces inventados. Mira el tamano y que sea una imagen de
 * verdad. Se deja escrito porque es el tipo de comprobacion que pasa sin que
 * nadie se entere.
 *
 * LAS TRES RESPUESTAS
 * -------------------
 *   Descartado      el ASIN no devuelve imagen, o el enlace es una busqueda.
 *                   Un modelo que se inventa un identificador cae aqui, y es
 *                   el caso mas frecuente.
 *
 *   Confirmado      el ASIN existe y su imagen es, byte a byte, la portada que
 *                   ya teniamos de ese libro. El servidor de Amazon sirve el
 *                   mismo archivo para el mismo ASIN, asi que el hash coincide
 *                   y no hay duda de nada.
 *
 *   Sin comparar    el ASIN existe, pero nuestra portada vino de Google Books o
 *                   de Open Library y no de Amazon, asi que los hashes no son
 *                   comparables. El ASIN es real, pero podria ser de otra
 *                   edicion o de otro libro. Estos no se publican hasta que se
 *                   miran.
 *
 * LO QUE NO HACE
 * --------------
 * No puede saber si un libro esta en Kindle Unlimited. Amazon no lo publica en
 * ningun sitio que se pueda consultar, y el programa cambia sin avisar. De ahi
 * que esa columna sea aparte y la rellene quien sabe.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';

const argv = process.argv.slice(2);
const APLICAR = argv.includes('--aplicar');
const FICHERO = argv.find((a) => !a.startsWith('--')) || 'ENLACES-AMAZON.md';
const INFORME = 'ENLACES-REVISADOS.md';

const UA = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
  'Accept-Language': 'es-ES,es;q=0.9',
};

/* Una imagen de menos de esto es un icono o un hueco, no una portada. */
const PESO_MINIMO = 8000;

/* Amazon castiga el que va rapido. */
const PAUSA = 350;

const log = (s) => process.stdout.write(s + '\n');
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

/* ------------------------------------------------------------------ datos */

const libros = JSON.parse(readFileSync('data/books.json', 'utf8')).books;
const autoresDoc = JSON.parse(readFileSync('data/authors.json', 'utf8'));
const autores = autoresDoc.authors || autoresDoc;
const nombreDe = (id) => (autores.find((a) => a.id === id) || {}).name || id;

/*
 * Los enlaces que alguien ya ha mirado.
 *
 * Un ASIN se puede comprobar que existe, pero no se puede saber de quien es con
 * ninguna consulta. Open Library tiene identificadores de Amazon en 2 libros de
 * 114. Nuestra portada vino de Google Books o de la web de la autora, no del
 * servidor de Amazon, asi que los hashes no son comparables. Y la proporcion
 * de la imagen no sirve, porque entre fuentes distintas un 6% de diferencia es
 * normal en el mismo libro.
 *
 * Al final hay que mirar la portada. Y este fichero es el rastro de que se ha
 * mirado: sin el, cada vez que pase el mismo fichero habria que volver a mirar
 * quince imagenes.
 */
const CONFIRMADOS = new Map();
const FICHERO_CONFIRMADOS = 'data/enlaces-confirmados.txt';
if (existsSync(FICHERO_CONFIRMADOS)) {
  for (const linea of readFileSync(FICHERO_CONFIRMADOS, 'utf8').split('\n')) {
    const t = linea.trim();
    if (!t || t.startsWith('//') || t.startsWith('#')) continue;
    const c = t.split('|').map((x) => x.trim());
    if (c.length < 2) continue;
    CONFIRMADOS.set(c[1].toUpperCase(), { libro: c[0], nota: c[2] || 'la portada ya estaba mirada' });
  }
}


const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/*
 * Cuadra con un libro de la linea, sea cual sea el formato del fichero.
 *
 * Se ha preparado para tabla de markdown, CSV y texto suelto, porque no se sabe
 * de que forma vendra. En vez de partir por separadores, que cambian segun
 * quien escriba, se busca que titulo de catalogo aparezca en la linea y se
 * elige el mas largo que encaje. Asi funciona con cualquier cosa.
 */
/*
 * El mismo titulo con el numero de saga quitado.
 *
 * El catalogo pone "Zodiac Academy 1: El despertar" y quien escribe el enlace
 * pone "Zodiac Academy: El despertar". Con el emparejamiento tal cual, no
 * encuentra nada y el enlace se pierde sin avisar. Pasa en media saga: el
 * numero va delante, detras o en medio, y casi siempre se omite al escribir
 * el enlace.
 */
function sinNumeroDeSaga(t) {
  return t
    .replace(/\b\d+\s*[:.\-]?\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function libroDe(linea) {
  const n = norm(linea);
  let mejor = null;
  let largo = 0;
  for (const b of libros) {
    const completo = norm(b.title);
    const sinNumero = sinNumeroDeSaga(completo);
    for (const t of [completo, sinNumero]) {
      if (t.length < 3) continue;
      if (n.includes(t) && t.length > largo) {
        mejor = b;
        largo = t.length;
      }
    }
  }
  if (mejor) return mejor;
  for (const m of linea.matchAll(/\b97[89]\d{10}\b|\b\d{9}[\dX]\b/g)) {
    const b = libros.find((x) => x.publication?.isbn13 === m[0]);
    if (b) return b;
  }
  return null;
}

/* Un ASIN son diez caracteres. */
const RE_ASIN = /\/(?:dp|gp\/product|d)\/([A-Z0-9]{10})|[?&]asin=([A-Z0-9]{10})/i;
function asinDe(url) {
  const m = String(url).match(RE_ASIN);
  return m ? (m[1] || m[2]).toUpperCase() : null;
}

/*
 * ISBN-10 a partir del ISBN-13. Los nueve primeros digitos sin el 978, y un
 * digito de control calculado. Es aritmetica pura: el mismo numero, escrito
 * mas corto.
 */
function isbn10Desde13(isbn13) {
  if (!/^978\d{10}$/.test(isbn13)) return null;
  const base = isbn13.slice(3, 12);
  let suma = 0;
  for (let i = 0; i < 9; i++) suma += (10 - i) * Number(base[i]);
  const control = (11 - (suma % 11)) % 11;
  return base + (control === 10 ? 'X' : String(control));
}

const hashDe = (b) => createHash('sha1').update(b).digest('hex').slice(0, 12);

/* Si nuestra portada salio del servidor de Amazon, los hashes son comparables. */
function portadaDeAmazon(b) {
  return /media-amazon/.test((b && b.cover && b.cover.sourceUrl) || '');
}

function hashLocal(b) {
  const ruta = 'assets/covers/' + b.id + '.jpg';
  if (!existsSync(ruta)) return null;
  try {
    return hashDe(readFileSync(ruta));
  } catch {
    return null;
  }
}

async function imagenDe(asin) {
  const urls = [
    'https://m.media-amazon.com/images/P/' + asin + '.01._SCLZZZZZZZ_.jpg',
    'https://m.media-amazon.com/images/P/' + asin + '.jpg',
  ];
  for (const u of urls) {
    try {
      const r = await fetch(u, { headers: UA });
      const buf = r.ok ? Buffer.from(await r.arrayBuffer()) : Buffer.alloc(0);
      const esJpg = buf[0] === 0xff && buf[1] === 0xd8;
      /* Ojo: hay que mirar el tamano, no solo el codigo. Un ASIN inventado
         contesta 200 con cero bytes. */
      if (esJpg && buf.length >= PESO_MINIMO) {
        return { existe: true, bytes: buf.length, hash: hashDe(buf) };
      }
    } catch {
      /* se prueba la siguiente */
    }
    await pausa(PAUSA);
  }
  return { existe: false, bytes: 0, hash: null };
}

/* --------------------------------------------------------------- lectura */

if (!existsSync(FICHERO)) {
  log('\n  No existe ' + FICHERO + '\n');
  process.exit(0);
}

const RE_URL = /https?:\/\/[^\s|)>,;"']+/g;
const vistos = new Set();
const conLibro = [];
const sinLibro = [];

for (const linea of readFileSync(FICHERO, 'utf8').split('\n')) {
  const urls = linea.match(RE_URL);
  if (!urls) continue;
  const b = libroDe(linea);
  for (const bruto of urls) {
    const url = bruto.replace(/[.,;)]+$/, '');
    if (!/amazon\.(es|com)/i.test(url)) continue;
    if (b) {
      if (vistos.has(b.id)) continue;
      vistos.add(b.id);
      conLibro.push({ libro: b, url });
    } else {
      sinLibro.push(url);
    }
  }
}

log('');
log('  Comprobación de enlaces de Amazon');
log('  --------------------------------');
log('  ' + FICHERO + ': ' + conLibro.length + ' enlace(s) con libro identificado');
if (sinLibro.length) {
  log('  ' + sinLibro.length + ' enlace(s) de Amazon sin libro reconocible:');
  for (const u of sinLibro.slice(0, 6)) log('    ' + u.slice(0, 84));
  if (sinLibro.length > 6) log('    y ' + (sinLibro.length - 6) + ' más');
}

/* ----------------------------------------------------------- comprobacion */

const confirmados = [];
const sinComparar = [];
const descartados = [];

for (const [i, e] of conLibro.entries()) {
  const et = '  ' + String(i + 1).padStart(3) + '/' + conLibro.length + '  ' + e.libro.title.slice(0, 38).padEnd(40);

  /* Una busqueda no se puede comprobar: Amazon devuelve lo que le parece. */
  if (/\/s\?|[?&]k=/i.test(e.url)) {
    log(et + ' es una búsqueda, no el libro');
    descartados.push({ libro: e.libro, url: e.url, motivo: 'es una búsqueda, no el libro' });
    continue;
  }

  const asin = asinDe(e.url);
  if (!asin) {
    log(et + ' no se ha podido leer el ASIN');
    descartados.push({ libro: e.libro, url: e.url, motivo: 'no se ha podido leer el ASIN' });
    continue;
  }

  const r = await imagenDe(asin);
  if (!r.existe) {
    log(et + ' EL ASIN NO EXISTE   ' + asin);
    descartados.push({ libro: e.libro, url: e.url, asin, motivo: 'el ASIN ' + asin + ' no devuelve ninguna imagen' });
    continue;
  }

  /*
   * Si alguien ya miró esta portada, se da por bueno y no se vuelve a mirar.
   *
   * Va antes que todo lo demas porque es lo mas fuerte que hay. El ISBN dice si
   * el identificador es nuestra edicion, que es poco. La portada mirada dice de
   * que libro es. Y hay un caso real de las dos cosas chocando: Zodiac Academy 1
   * tiene dos ediciones en circulacion con ISBN distinto, y la portada que se
   * miro es la buena. Con el otro orden, el ISBN la rechazaba antes de llegar
   * aqui.
   */
  const yaMirado = CONFIRMADOS.get(asin);
  if (yaMirado) {
    log(et + ' confirmado: ' + yaMirado.nota + '   ' + asin);
    confirmados.push({ libro: e.libro, url: e.url, asin });
    continue;
  }

  /*
   * Si el identificador es un ISBN-10, se compara con nuestro ISBN-13.
   *
   * Si CUADRA, el enlace es de este libro con certeza y sin mirar nada: sale del
   * nuestro dato, no de lo que haya dicho nadie.
   *
   * Si NO CUADRA no significa que sea otro libro. Puede ser otra edicion del
   * mismo, que tiene otro ISBN. Asi que no se descarta: se avisa y se manda a
   * revisar a ojo. Antes si se descartaba, y eso era decir mas de lo que el
   * dato dice.
   */
  const nuestro13 = e.libro.publication && e.libro.publication.isbn13;
  if (nuestro13 && /^\d{9}[\dX]$/.test(asin)) {
    if (isbn10Desde13(nuestro13) === asin) {
      log(et + ' confirmado: el ISBN-10 es el de este libro   ' + asin);
      confirmados.push({ libro: e.libro, url: e.url, asin });
      continue;
    }
    log(et + ' es un ISBN-10 de otra edicion, no se puede confirmar solo   ' + asin);
    sinComparar.push({ libro: e.libro, url: e.url, asin });
    continue;
  }

  const nuestra = portadaDeAmazon(e.libro) ? hashLocal(e.libro) : null;
  if (nuestra) {
    if (nuestra === r.hash) {
      log(et + ' confirmado, misma portada   ' + asin);
      confirmados.push({ libro: e.libro, url: e.url, asin });
      continue;
    }
    log(et + ' el ASIN existe pero lleva a OTRO libro   ' + asin);
    descartados.push({ libro: e.libro, url: e.url, asin, motivo: 'el ASIN existe, pero su portada no es la de este libro' });
    continue;
  }

  log(et + ' el ASIN existe, portada sin comparar   ' + asin);
  sinComparar.push({ libro: e.libro, url: e.url, asin });
}

log('');
log('  Confirmados:  ' + confirmados.length + '   el ASIN existe y la portada es la que ya teniamos');
log('  Sin comparar: ' + sinComparar.length + '   el ASIN existe, pero no se puede comprobar que sea este libro');
log('  Descartados:  ' + descartados.length + '   el ASIN no existe, o no se puede leer');

if (descartados.length) {
  log('');
  log('  Lo que no entra:');
  for (const d of descartados) log('    ' + d.libro.title.slice(0, 40).padEnd(42) + d.motivo);
}

/* --------------------------------------------------------------- informe */

const L = [];
L.push('# Enlaces de Amazon revisados');
L.push('');
L.push('Generado el ' + new Date().toISOString().slice(0, 10) + ' sobre `' + FICHERO + '`.');
L.push('');
L.push('## Cómo se comprueba');
L.push('');
L.push('Un ASIN que no existe devuelve también HTTP 200, pero con cero bytes. Por eso no basta con mirar el código de respuesta: se pide la imagen al servidor de archivos de Amazon y se exige que devuelva una imagen de más de 8 kB. Un ASIN inventado devuelve 0 kB.');
L.push('');
L.push('Cuando nuestra portada del libro ya venía de ese mismo servidor, el hash sha1 de la imagen coincide y eso confirma que el ASIN es el del libro. Cuando la nuestra venía de Google Books o de Open Library, los hashes no son comparables y el enlace queda sin comprobar.');
L.push('');
L.push('## Resultado');
L.push('');
L.push('- **Confirmados**: ' + confirmados.length);
L.push('- **Sin comparar**: ' + sinComparar.length);
L.push('- **Descartados**: ' + descartados.length);
L.push('');

L.push('## Confirmados, estos sí entran');
L.push('');
if (!confirmados.length) {
  L.push('Ninguno.');
} else {
  L.push('| Libro | Autora | Enlace |');
  L.push('|---|---|---|');
  for (const b of confirmados) L.push('| ' + b.libro.title + ' | ' + nombreDe(b.libro.author) + ' | ' + b.url + ' |');
}
L.push('');

L.push('## Sin comparar: el ASIN existe pero hay que mirar la portada');
L.push('');
if (!sinComparar.length) {
  L.push('Ninguno.');
} else {
  L.push('No entran en la web hasta que se miren. Puede ser otra edición del mismo libro, que no es un error grave, o puede ser otro libro, que sí lo es.');
  L.push('');
  L.push('| Libro | Autora | Enlace |');
  L.push('|---|---|---|');
  for (const b of sinComparar) L.push('| ' + b.libro.title + ' | ' + nombreDe(b.libro.author) + ' | ' + b.url + ' |');
}
L.push('');

L.push('## Descartados, no entran');
L.push('');
if (!descartados.length) {
  L.push('Ninguno.');
} else {
  L.push('| Libro | Enlace | Por qué |');
  L.push('|---|---|---|');
  for (const d of descartados) L.push('| ' + d.libro.title + ' | ' + d.url + ' | ' + d.motivo + ' |');
}
L.push('');

writeFileSync(INFORME, L.join('\n'), 'utf8');
log('');
log('  Informe en ' + INFORME);

/* --------------------------------------------------------------- aplicar */

if (APLICAR) {
  const doc = JSON.parse(readFileSync('data/books.json', 'utf8'));
  const porId = new Map(doc.books.map((b) => [b.id, b]));
  let n = 0;
  for (const b of confirmados) {
    const destino = porId.get(b.libro.id);
    if (!destino) continue;
    destino.buy = [
      { label: 'Ver en Amazon', url: b.url },
      ...(destino.buy || []).filter((x) => !/amazon\./i.test(x.url || '')),
    ];
    destino.updatedAt = new Date().toISOString().slice(0, 10);
    n++;
  }
  writeFileSync('data/books.json', JSON.stringify(doc, null, 1) + '\n', 'utf8');
  log('  ' + n + ' libro(s) con enlace de Amazon en la ficha.');
  if (sinComparar.length) log('  Los ' + sinComparar.length + ' sin comparar siguen fuera, a la espera de mirar sus portadas.');
  log('  Ahora: npm run build\n');
} else if (confirmados.length) {
  log('  Para meter los ' + confirmados.length + ' confirmados:  node tools/comprobar-enlaces.mjs --aplicar');
  log('');
}
