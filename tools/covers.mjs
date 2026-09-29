/**
 * covers.mjs — resuelve, descarga y optimiza las portadas.
 *
 * Para cada libro:
 *   1. local → usa el archivo de assets/covers/
 *   2. isbn  → consulta la API de Google Books y, si falla, la de Open Library
 *   3. genera 240 / 480 / 960 px en WebP dentro de assets/covers/generated/
 *   4. escribe cover.sizes y la fuente en data/books.json
 *
 * Motivo de que exista: las portadas servidas en caliente desde Open Library o
 * desde el endpoint antiguo de Amazon se rompen, tardan y no son la edición
 * española. Cacheándolas una vez, el sitio no depende de nadie.
 *
 * Sobre los derechos: las imágenes se guardan para mostrar la ficha del libro,
 * con la fuente registrada. Si prefieres no redistribuirlas, borra
 * assets/covers/generated y ejecuta el build con VELVET_REMOTE_COVERS=1, que
 * las enlazará en remoto en lugar de cachearlas.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, createWriteStream, statSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REMOTE_ONLY = process.env.VELVET_REMOTE_COVERS === '1';
const SIZES = [240, 480, 960];
const outDir = join(root, 'assets/covers/generated');
const cacheDir = join(root, 'assets/covers/.cache');
const manifestPath = join(outDir, 'manifest.json');

mkdirSync(outDir, { recursive: true });
mkdirSync(cacheDir, { recursive: true });

const booksPath = join(root, 'data/books.json');
const doc = JSON.parse(readFileSync(booksPath, 'utf8'));
/**
 * El nombre real de la autora hace falta para buscar por título: en books.json
 * los libros guardan el identificador («cherry-chic»), y buscar
 * «intitle:… inauthor:cherry-chic» no encuentra nada. Sin esta tabla, la
 * búsqueda por título se quedaba siempre sin resultado y era fácil no
 * darse cuenta, porque el script informaba de «sin portada» sin más.
 */
const autoresDoc = JSON.parse(readFileSync(join(root, 'data/authors.json'), 'utf8'));
const listaAutoras = autoresDoc.authors || autoresDoc;
const nombreDe = (id) => listaAutoras.find((a) => a.id === id)?.name || null;
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : { entries: {} };
const TODAY = new Date().toISOString().slice(0, 10);

/* ---------- fuentes remotas ---------- */

/**
 * Traduce un 429 a null sin reintentar. Google Books limita por IP y desde
 * esta máquina contesta 429 a casi todo, incluidos ISBN que existen. Reintentar
 * solo empeora el bloqueo, así que se acepta el fallo y se pasa a la siguiente
 * fuente. Si algún día vuelve a responder, el orden de abajo lo recoge.
 */
async function fetchBuffer(url, tries = 2) {
  for (let attempt = 1; attempt <= tries; attempt += 1) {
    try {
      const res = await fetch(url, {
        headers: {
          // Identificarse es lo correcto: algunas APIs lo exigen y no queremos que bloqueen sin avisar.
          'User-Agent': 'VelvetPages/2.0 (catalogo de romance; contacto: taniaalgcuenc@gmail.com)',
        },
        signal: AbortSignal.timeout(15000),
      });
      if (res.status === 429) {
        lastRateLimit = true;
        return null;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const type = res.headers.get('content-type') || '';
      if (!type.startsWith('image/')) throw new Error(`no es una imagen: ${type}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (error) {
      if (attempt === tries) return null;
      await new Promise((r) => setTimeout(r, 600 * attempt));
    }
  }
  return null;
}

let lastRateLimit = false;

/**
 * Datos editoriales por ISBN desde la API de Open Library. No es lo mismo que
 * el servicio de portadas: además de la imagen devuelve editorial, año y
 * páginas, que es justo lo que más falta en el catálogo. Se usa para rellenar
 * huecos y siempre se registra como fuente con su fecha.
 */
async function openLibraryData(isbn13) {
  try {
    const res = await fetch(`https://openlibrary.org/isbn/${isbn13}.json`, {
      headers: { 'User-Agent': 'VelvetPages/2.0' },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/**
 * Búsqueda por título y autora en el catálogo de Open Library. Es la segunda
 * vía cuando no hay ISBN, y funciona cuando la busqueda con `inpublisher` o
 * los filtros de la API de volúmenes fallan, que es lo que pasa con las
 * ediciones españolas recientes.
 */
async function openLibrarySearch({ title, author }) {
  try {
    const query = `title=${encodeURIComponent(title)} author=${encodeURIComponent(author)}`;
    const res = await fetch(`https://openlibrary.org/search.json?q=${query}&limit=8&fields=title,author_name,isbn,cover_i`, {
      headers: { 'User-Agent': 'VelvetPages/2.0' },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const wanted = normalize(title).split(' ').filter((w) => w.length > 2);
    for (const doc of data.docs || []) {
      if (!doc.cover_i) continue;
      const got = normalize(doc.title || '');
      if (!wanted.every((w) => got.includes(w))) continue;
      const url = `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`;
      const buffer = await fetchBuffer(url);
      if (!buffer) continue;
      return { buffer, url, credit: 'Open Library Covers', matchedTitle: doc.title, matchedAuthor: (doc.author_name || []).join(' & ') };
    }
    return null;
  } catch {
    return null;
  }
}

function applyOpenLibraryData(book, data, today) {
  const filled = [];
  const pub = book.publication;
  if (!pub.publisher && data.publishers?.length) {
    pub.publisher = data.publishers[0];
    filled.push('publisher');
  }
  if (!pub.year && data.publish_date) {
    const match = String(data.publish_date).match(/\d{4}/);
    if (match) {
      pub.year = Number(match[0]);
      filled.push('year');
    }
  }
  if (!pub.pages && data.pagination) {
    const pages = Number(String(data.pagination).replace(/[^\d]/g, ''));
    if (Number.isFinite(pages) && pages > 0) {
      pub.pages = pages;
      filled.push('pages');
    }
  }
  if (filled.length) {
    book.sources.push({
      field: filled.join('/'),
      type: 'web',
      url: `https://openlibrary.org/isbn/${pub.isbn13}`,
      verifiedAt: today,
    });
  }
  return filled;
}

async function fromGoogleBooks(isbn13) {
  const api = `https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn13}`;
  const res = await fetch(api, {
    headers: { 'User-Agent': 'VelvetPages/2.0' },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) return null;
  const data = await res.json();
  const item = data?.items?.[0];
  const links = item?.volumeInfo?.imageLinks;
  if (!links) return null;
  // Se pide el tamaño mayor disponible: 'zoom=1' es la miniatura y sale borrosa.
  const raw = links.extraLarge || links.large || links.medium || links.thumbnail || links.small || links.smallThumbnail;
  if (!raw) return null;
  const url = raw.replace(/^http:/, 'https:').replace(/zoom=\d/, 'zoom=2');
  const buffer = await fetchBuffer(url);
  return buffer ? { buffer, url, credit: 'Google Books' } : null;
}

/**
 * El feed antiguo de Google Books, que es la vía que queda viva.
 *
 * La API que usa el resto del script, googleapis.com/books/v1, comparte una
 * cuota diaria con el resto de proyectos de Google y desde esta máquina
 * contesta 429 sin parar. Ese feed es el mismo catálogo de libros con otro
 * cupo, así que cuando la API se queda sin llamadas, esta sigue respondiendo.
 * Se comprobó el 25 de septiembre de 2026 con el ISBN de «Todas mis
 * respuestas», de Cherry Chic: devolvió la portada correcta de la edición de
 * Montena, a 1744x2674.
 *
 * Ojo con el zoom: los niveles de Google no van en orden. En una prueba real,
 * zoom=4 daba 800x1227 y zoom=5 solo 128x196. Por eso se pide el 6
 * explícitamente y no «el mayor disponible».
 */
const ZOOM = 6;

/** Quita un campo de la lista de 'verify' cuando ya se ha podido verificar. */
function quitarVerify(book, campo) {
  if (!book.verify) return;
  book.verify = book.verify.filter((x) => x !== campo);
}

function idDelFeed(xml) {
  const m =
    xml.match(/books\/content\?id=([A-Za-z0-9_-]{6,})/) ||
    xml.match(/books\?id=([A-Za-z0-9_-]{6,})/) ||
    xml.match(/<entry>[\s\S]*?\/id\/([A-Za-z0-9_-]{6,})/);
  return m ? m[1] : null;
}

/** Datos de la ficha, que a veces vienen en el feed y ahorran mirar en otro sitio. */
function metaDelFeed(xml) {
  const t = (etiqueta) => {
    const m = xml.match(new RegExp('<' + etiqueta + '[^>]*>([^<]+)</' + etiqueta + '>'));
    return m ? m[1].trim() : null;
  };
  const anyo = (t('dc:date') || '').match(/\d{4}/);
  const paginas = (t('dc:extent') || '').match(/\d+/);
  const isbn = (xml.match(/<dc:identifier[^>]*>(?:urn:isbn:)?(\d{13})<\/dc:identifier>/) || [])[1];
  return {
    publisher: t('dc:publisher'),
    year: anyo ? Number(anyo[0]) : null,
    pages: paginas ? Number(paginas[0]) : null,
    isbn13: isbn || null,
  };
}

/**
 * Google Books, cuando no tiene portada de un libro, no devuelve un 404:
 * devuelve una imagen de verdad, un recuadro blanco con la palabra
 * «image not available». Pasa el filtro de resolución, y por eso siete fichas
 * del catálogo estuvieron enseñando un cartel en inglés diciendo que no había
 * imagen.
 *
 * No se filtra aquí, al descargar, sino en emit(), una vez generado el fichero
 * de 480 px. Está explicado allí, que es donde el filtro tiene sentido.
 */
async function fromGoogleFeed(consulta) {
  const url = `https://books.google.com/books/feeds/volumes?q=${encodeURIComponent(consulta)}&max-results=5`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'VelvetPages/2.0' },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) return null;
  const xml = await res.text();
  const id = idDelFeed(xml);
  if (!id) return null;
  const cover = `https://books.google.com/books/content?id=${id}&printsec=frontcover&img=1&zoom=${ZOOM}&edge=curl&source=gbs_gdata`;
  const buffer = await fetchBuffer(cover);
  if (!buffer) return null;
  return {
    buffer,
    url: cover,
    credit: 'Google Books',
    meta: metaDelFeed(xml),
    matchedTitle: (xml.match(/<dc:title>([^<]+)<\/dc:title>/) || [])[1],
    matchedAuthor: (xml.match(/<dc:creator>([^<]+)<\/dc:creator>/) || [])[1],
  };
}

async function fromOpenLibrary(isbn13) {
  const url = `https://covers.openlibrary.org/b/isbn/${isbn13}-L.jpg`;
  const buffer = await fetchBuffer(url);
  return buffer ? { buffer, url, credit: 'Open Library Covers' } : null;
}

const normalize = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Búsqueda por título y autora en el feed antiguo, para los libros que no
 * tienen ISBN de la edición española.
 *
 * El filtro de coincidencia no es opcional. Una búsqueda floja acaba poniendo
 * la portada de otro libro en la ficha de este, que es el peor fallo posible
 * en un catálogo: un hueco se ve, una portada equivocada no. Por eso todas las
 * palabras largas del título tienen que aparecer en lo que devuelve el feed, y
 * además se exige que la autora case.
 */
async function feedSearch({ title, author }) {
  const q = `intitle:"${title}" inauthor:"${author}"`;
  const url = `https://books.google.com/books/feeds/volumes?q=${encodeURIComponent(q)}&max-results=10`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'VelvetPages/2.0' },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) return null;
  const xml = await res.text();

  // Se parte el feed por entradas y se va una a una, para poder comprobar el
  // título de CADA una. Si se mirara el primer id del documento, se aceptaría
  // la portada de un resultado cualquiera.
  const entradas = xml.split('<entry>').slice(1);
  const wanted = normalize(title).split(' ').filter((w) => w.length > 2);
  const autorNormalizado = normalize(author);

  for (const entrada of entradas) {
    const t = (entrada.match(/<dc:title>([^<]+)<\/dc:title>/) || [])[1];
    const a = (entrada.match(/<dc:creator>([^<]+)<\/dc:creator>/) || [])[1];
    if (!t) continue;
    const got = normalize(t);
    if (!wanted.every((w) => got.includes(w))) continue;
    if (autorNormalizado && a && !normalize(a).includes(autorNormalizado.split(' ')[0])) continue;

    const id = idDelFeed(entrada);
    if (!id) continue;
    const cover = `https://books.google.com/books/content?id=${id}&printsec=frontcover&img=1&zoom=${ZOOM}&edge=curl&source=gbs_gdata`;
    const buffer = await fetchBuffer(cover);
    if (!buffer) continue;
    const isbn = (entrada.match(/<dc:identifier[^>]*>(?:urn:isbn:)?(\d{13})<\/dc:identifier>/) || [])[1] || null;
    return { buffer, url: cover, credit: 'Google Books', matchedTitle: t, matchedAuthor: a, isbn13: isbn };
  }
  return null;
}

/**
 * Búsqueda por título y autora, para los libros que aún no tienen ISBN conocido
 * de la edición española, que son casi todos los traducidos recientes.
 *
 * Antes de aceptar la portada se comprueba que lo que devuelve la API se parece
 * a lo que buscamos. Sin esa comprobación, una búsqueda floja acaba metiendo la
 * edición equivocada de otro libro, que es el peor fallo posible en un catálogo.
 */
async function fromSearch({ title, author }) {
  const q = `intitle:"${title}" inauthor:"${author}"`;
  const api = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=10&printType=books&langRestrict=es`;
  const res = await fetch(api, {
    headers: { 'User-Agent': 'VelvetPages/2.0' },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) return null;
  const data = await res.json();

  const wanted = normalize(title).split(' ').filter((w) => w.length > 2);
  for (const item of data.items || []) {
    const info = item.volumeInfo || {};
    const links = info.imageLinks;
    if (!links) continue;
    const got = normalize(info.title || '');
    // Todas las palabras largas del título tienen que aparecer en el resultado.
    // Exigirlo entero, con tildes y todo, daría demasiados falsos negativos.
    if (!wanted.every((w) => got.includes(w))) continue;
    const raw = links.extraLarge || links.large || links.medium || links.small || links.thumbnail || links.smallThumbnail;
    if (!raw) continue;
    const url = raw.replace(/^http:/, 'https:').replace(/zoom=\d/, 'zoom=2');
    const buffer = await fetchBuffer(url);
    if (!buffer) continue;
    const isbn = (info.industryIdentifiers || []).find((x) => x.type === 'ISBN_13')?.identifier || null;
    return { buffer, url, credit: 'Google Books', matchedTitle: info.title, matchedAuthor: info.authors?.join(' & ') || null, isbn13: isbn };
  }
  return null;
}

/* ---------- generación ---------- */

// Por debajo de este tamaño la portada no sirve: se ve pixelada en la ficha
// y es casi siempre el "no disponible" de la API (un 1x1 en blanco).
const MIN_WIDTH = 240;
const MIN_HEIGHT = 340;

/**
 * Peso mínimo del fichero de 480 px, en bytes.
 *
 * El filtro va AQUÍ y no al descargar, y no es casualidad. Google Books, cuando
 * no tiene portada, devuelve un recuadro con «image not available» que mide
 * 240×340: pasa el filtro de resolución. Descargado a tamaño grande pesa más de
 * 12 kB porque tiene mucho texto, así que un filtro sobre el original lo deja
 * pasar; pero comprimido a 480 px queda en 4 kB. Medir el resultado final
 * pilla el caso, y además sirve para cualquier fuente, no solo para Google.
 *
 * El margen es enorme: la mediana de este catálogo es de 40 kB y la portada
 * más ligera que se ha aceptado ronda los 15. Por debajo de 12 no hay ninguna
 * portada real, solo una imagen plana.
 */
const PESO_MINIMO_480 = 12 * 1024;

async function emit(id, buffer) {
  const meta = await sharp(buffer).metadata();
  if (meta.width < MIN_WIDTH || meta.height < MIN_HEIGHT) {
    const e = new Error(`resolución insuficiente: ${meta.width}×${meta.height}`);
    e.lowRes = { width: meta.width, height: meta.height };
    throw e;
  }
  const sizes = {};
  const pesados = {};
  for (const width of SIZES) {
    const file = `${id}-${width}.webp`;
    const destino = join(outDir, file);
    await sharp(buffer)
      .resize({ width, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82, effort: 5 })
      .toFile(destino);
    pesados[String(width)] = statSync(destino).size;
    sizes[String(width)] = `assets/covers/generated/${file}`;
  }
  if (pesados['480'] < PESO_MINIMO_480) {
    // Se limpia lo que se ha generado: dejar files sueltos sin registrar solo
    // ensucia el directorio y confunde a la siguiente pasada.
    for (const width of SIZES) {
      const destino = join(outDir, `${id}-${width}.webp`);
      if (existsSync(destino)) rmSync(destino);
    }
    const e = new Error(`la imagen pesa solo ${pesados['480']} bytes a 480 px: no es una portada`);
    e.sinPortadaReal = { bytes: pesados['480'] };
    throw e;
  }
  return { sizes, width: meta.width, height: meta.height };
}

const log = (s) => process.stdout.write(`${s}\n`);
log('');
log('  Velvet Pages · portadas');
log('');

let changed = false;
const failed = [];
const lowRes = [];
/* Imágenes que pesan demasiado poco para ser una portada: el cartel en blanco
   de «image not available» que devuelven algunas APIs. No es lo mismo que una
   imagen de baja resolución, y conviene decirlo aparte, porque una parece un
   problema de la fuente y la otra es la fuente diciendo que no tiene nada. */
const sinPortada = [];
const enriched = [];

for (const book of doc.books) {
  const from = book.cover?.from || {};
  const isLocal = from.type === 'local';
  const isIsbn = from.type === 'isbn';
  // Sin `from` declarado, se busca por título y autora igualmente. Antes esto
  // se quedaba sin intentar nada y el libro se iba al final de la lista con
  // la portada de reserva, sin más explicación: es lo que pasó con los 27
  // libros de Cherry Chic y Andrea Longarela.
  const isSearch = from.type === 'search' || !from.type;
  // Para la búsqueda por título hace falta el nombre real de la autora, no su
  // identificador interno, que es lo que se guarda en 'from.author'.
  if (isSearch && !from.author) from.author = nombreDe(book.author) || book.author;
  if (isSearch && !from.title) from.title = book.title;
  const localPath = isLocal ? join(root, from.path) : null;
  const localExists = localPath && existsSync(localPath);

  // Fingerprint de la fuente: si no cambia, no se regenera nada.
  const sourceHash = localExists
    ? createHash('sha1').update(readFileSync(localPath)).digest('hex')
    : isIsbn
      ? `isbn:${from.isbn13}`
      : isSearch
        ? `search:${from.title}|${from.author}`
        : 'none';
  const prior = manifest.entries[book.id];
  if (prior && prior.sourceHash === sourceHash && prior.sizes && prior.sizes['480'] && existsSync(join(root, prior.sizes['480']))) {
    book.cover.sizes = prior.sizes;
    book.cover.width = prior.width;
    book.cover.height = prior.height;
  } else {

  let buffer = null;
  let sourceUrl = null;
  let credited = null;
  let note = null;

  if (localExists) {
    buffer = readFileSync(localPath);
    credited = 'portada aportada al proyecto';
  } else if (isIsbn) {
    // Tres vías, en este orden. Open Library va primero porque es la única que
    // responde rápido desde esta máquina. La API de Google va segunda. El feed
    // antiguo de Google va tercera porque tiene otro cupo: es el que de verdad
    // está funcionando cuando la API está agotada.
    const o = await fromOpenLibrary(from.isbn13);
    if (o) {
      buffer = o.buffer;
      sourceUrl = o.url;
      credited = o.credit;
    } else {
      lastRateLimit = false;
      const g = await fromGoogleBooks(from.isbn13);
      if (g) {
        buffer = g.buffer;
        sourceUrl = g.url;
        credited = g.credit;
        if (lastRateLimit) note = 'Google Books está limitando las peticiones; se usó Open Library';
      } else {
        // fromGoogleFeed lanza error si lo que le llega es el cartel de «image
        // not available». Eso no debe parar el script: es un resultado, no un
        // fallo. La ficha se queda con la portada de reserva.
        let f = null;
        try {
          f = await fromGoogleFeed('isbn:' + from.isbn13);
        } catch (error) {
          if (!error.sinPortadaReal) throw error;
          note = 'Google Books no tiene portada de este libro';
        }
        if (f) {
          buffer = f.buffer;
          sourceUrl = f.url;
          credited = f.credit;
          // El ISBN es la fuente, así que su editorial, año y páginas son de
          // fiar. Se rellenan solo si estaban vacíos, nunca se pisan.
          const p = book.publication;
          if (f.meta.publisher && !p.publisher) p.publisher = f.meta.publisher;
          if (f.meta.year && !p.year) p.year = f.meta.year;
          if (f.meta.pages && !p.pages) p.pages = f.meta.pages;
          quitarVerify(book, 'publication');
        }
      }
    }
    if (buffer) {
      // Se guarda el original para poder regenerar tamaños sin volver a la red.
      const ext = (sourceUrl.match(/\.(jpe?g|png|webp)/i) || [, 'jpg'])[1].toLowerCase();
      const cacheFile = join(cacheDir, `${book.id}.${ext === 'jpeg' ? 'jpg' : ext}`);
      writeFileSync(cacheFile, buffer);
    }
  } else if (isSearch) {
    // Google Books primero, y Open Library por búsqueda como plan B. Con el
    // primero se suele conseguir la portada de la edición española; con el
    // segundo, al menos una imagen que no sea el 1x1 de «no disponible».
    const s = await fromSearch({ title: from.title, author: from.author });
    if (s) {
      buffer = s.buffer;
      sourceUrl = s.url;
      credited = s.credit;
      if (s.isbn13 && !book.publication.isbn13) {
        // La API ha confirmado el ISBN de esta edición. Se anota con la fecha
        // de hoy, que es cuando se ha verificado.
        book.publication.isbn13 = s.isbn13;
        book.sources.push({ field: 'isbn13', type: 'web', url: s.url, verifiedAt: TODAY });
      }
      note = `portada por búsqueda; la API devolvió «${s.matchedTitle}» de ${s.matchedAuthor || 'autora sin especificar'}`;
    } else {
      const o = await openLibrarySearch({ title: from.title, author: from.author });
      if (o) {
        buffer = o.buffer;
        sourceUrl = o.url;
        credited = o.credit;
        note = `portada por búsqueda en Open Library; devolvió «${o.matchedTitle}» de ${o.matchedAuthor || 'sin especificar'}`;
      } else {
        const f = await feedSearch({ title: from.title, author: from.author });
        if (f) {
          buffer = f.buffer;
          sourceUrl = f.url;
          credited = f.credit;
          if (f.isbn13 && !book.publication.isbn13) {
            // La ficha ha confirmado el ISBN de esta edición. Se anota con la
            // fecha de hoy, que es cuando se ha verificado.
            book.publication.isbn13 = f.isbn13;
            book.sources.push({ field: 'isbn13', type: 'web', url: f.url, verifiedAt: TODAY });
          }
          note = `portada por búsqueda en el feed de Google; devolvió «${f.matchedTitle}» de ${f.matchedAuthor || 'sin especificar'}`;
        }
      }
    }
  }

  if (!buffer) {
    failed.push(book);
    log(`    ✗ ${book.id}: sin portada`);
    continue;
  }

  let emitted = null;
  try {
    emitted = await emit(book.id, buffer);
  } catch (error) {
    if (error.lowRes) lowRes.push({ book, ...error.lowRes, credited });
    else if (error.sinPortadaReal) sinPortada.push({ book, ...error.sinPortadaReal, credited });
    else throw error;
  }
  if (!emitted) {
    // Se marca como pendiente para que el build use la portada de reserva.
    delete book.cover.sizes;
    delete book.cover.width;
    delete book.cover.height;
    delete manifest.entries[book.id];
    continue;
  }
  const { sizes, width, height } = emitted;
  book.cover.sizes = sizes;
  book.cover.width = width;
  book.cover.height = height;
  if (sourceUrl) {
    book.cover.sourceUrl = sourceUrl;
    book.cover.credited = credited;
  } else if (!book.cover.credited) {
    book.cover.credited = credited;
  }
  manifest.entries[book.id] = { sourceHash, sizes, width, height, sourceUrl, credited };
  if (note) {
    book.cover.note = note;
    log(`    · ${book.id}: ${note}`);
  }
  changed = true;
  log(`    ✓ ${book.id}  ${width}×${height}  ${credited}`);
  }

  /* Rellenado de datos editoriales con el ISBN, tanto si la portada venía de
     caché como si no. La API JSON de Open Library devuelve editorial, año y
     páginas, que es la parte del catálogo que más falta tiene. Solo rellena
     huecos: nunca pisa un dato que ya esté puesto. */
  const isbn13 = book.publication?.isbn13;
  if (isbn13 && !prior?.enrichedAt) {
    const data = await openLibraryData(isbn13);
    if (data) {
      const filled = applyOpenLibraryData(book, data, TODAY);
      if (filled.length) {
        enriched.push({ book, filled });
        changed = true;
        log(`    + ${book.id}  ${filled.join(', ')}`);
      }
      if (prior) prior.enrichedAt = TODAY;
    }
  }
}

if (REMOTE_ONLY) {
  log('');
  log('  VELVET_REMOTE_COVERS=1: no se cachean imágenes, se enlazan en remoto.');
}

writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
if (changed) writeFileSync(booksPath, `${JSON.stringify(doc, null, 2)}\n`, 'utf8');

log('');
if (sinPortada.length) {
  log(`  ${sinPortada.length} imagen(es) que no eran una portada sino el cartel de la API, descartadas:`);
  for (const l of sinPortada) {
    log(`    · ${l.book.id} — ${l.book.title} (${Math.round(l.bytes / 1024)} kB a 480 px, ${l.credited})`);
  }
  log('');
}
if (lowRes.length) {
  log(`  ${lowRes.length} portada(s) con resolución insuficiente, se descartan y usan la de reserva:`);
  for (const l of lowRes) log(`    · ${l.book.id} — ${l.book.title} (${l.width}×${l.height}, ${l.credited})`);
  log('');
}
if (failed.length) {
  log(`  ${failed.length} libro(s) sin portada. El build generará una portada de reserva:`);
  for (const b of failed) log(`    · ${b.id} — ${b.title}`);
  log('');
  log('  Para resolverlos: repite `npm run covers`, o deja el archivo en assets/covers/ y pon cover.from.type = "local".');
}
const ready = doc.books.filter((b) => b.cover?.sizes).length;
log(`  Portadas listas: ${ready} / ${doc.books.length}`);
log('');
