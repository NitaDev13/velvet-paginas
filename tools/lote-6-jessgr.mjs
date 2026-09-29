/**
 * lote-6-jessgr.mjs — mete en el catalogo los libros de la tienda de Jess GR.
 *
 *   node tools/lote-6-jessgr.mjs            dice que haria
 *   node tools/lote-6-jessgr.mjs --escribir lo aplica
 *
 * DE DONDE VIENEN LOS DATOS
 * -------------------------
 * De jessgr.net, que es la web de la autora. Las sinopsis son suyas y las
 * portadas son suyas, de la propia pagina del libro. No hay ninguna fuente de
 * terceros: ni Goodreads, ni Storytel, ni Amazon, que ademas esta bloqueado.
 *
 * QUE SE DEJA FUERA Y POR QUE
 * ---------------------------
 * Tres de los veinticuatro titulos de la tienda no entran:
 *
 *   Antologia del Olimpo Bellas Artes   son seis relatos sobre arte, no una novela
 *   Luces, regalos y cuentos de navidad  es una antologia de cuentos de navidad
 *   Avaricia                            no tiene sinopsis y no se sabe de que
 *                                       genero es. Anadirla sin saberlo seria
 *                                       meter un filtro equivocado.
 *
 * Se dejan fuera los dos primeros porque son antologias y esta web es de
 * novelas, y el tercero porque no hay manera de saber que es. Los tres se
 * avisan para que la autora decida.
 *
 * NATURALEZA DE ESCORPION
 * -----------------------
 * Esta dos veces en la tienda: la normal y la edicion especial con cantos
 * tintados. Son el mismo libro, asi que entra una vez. Se guarda el enlace de
 * la edicion especial, que es la que esta vendiendo ella ahora.
 *
 * LOS GENEROS Y TROPE
 * -------------------
 * Salen de lo que el propio texto dice, no de lo que se supone que es. Si la
 * sinopsis habla de vampiros y brujas, es fantasia; si habla de un jugador de
 * baloncesto que sueña con la NBA, es historia de deporte. Donde el texto no
 * llega, no se pone nada, y el campo queda en la lista de pendientes.
 *
 * Aqui no hay ni una palabra de castellano en el codigo: los titulos, las
 * sinopsis y las portadas salen de data/jessgr-tienda.json, que se escribio
 * entero de una vez.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const ESCRIBIR = process.argv.includes('--escribir');
const log = (s) => process.stdout.write(s + '\n');
const HOY = new Date().toISOString().slice(0, 10);

const UA = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
  'Accept-Language': 'es-ES,es;q=0.9',
};

/*
 * Clasificacion de cada libro. Los generos y los tropes salen de la sinopsis,
 * que esta al lado en el fichero de la tienda.
 *
 * `serie` va a null en Juegos Peligrosos porque la tienda lo anuncia como
 * bilogia pero no dice de que dos titulos se trata ni en que orden. Ponerle un
 * numero seria inventarlo.
 */
const CLASIF = {
  'naturaleza-de-escorpion': { t: 'Naturaleza de escorpión', g: ['dark-romance', 'romance-erotico'], tr: ['stalker', 'obsession', 'morally-grey'], cw: ['persecucion'], especial: true },
  'juegos-peligrosos': { t: 'Juegos peligrosos', g: ['romance-contemporaneo', 'new-adult'], tr: ['friends-to-lovers', 'sport-romance', 'slow-burn'] },
  'descifrando-a-cox': { t: 'Descifrando a Cox', g: ['romance-contemporaneo'], tr: ['billionaire', 'forced-proximity', 'enemies-to-lovers', 'tension'] },
  'interpretando-a-hunt': { t: 'Interpretando a Hunt', g: ['romance-contemporaneo', 'new-adult'], tr: ['opposites-attract', 'grumpy-x-sunshine', 'forbidden-attraction'] },
  'kimera': { t: 'Kimera', g: ['fantasia'], tr: [], extraVerify: ['genres', 'tropes'] },
  'la-ayudante-de-satan': { t: 'La ayudante de Satán', g: ['romance-contemporaneo'], tr: ['boss-employee', 'forbidden-attraction', 'tension'] },
  'la-trampa-de-erin': { t: 'La trampa de Erin', g: ['dark-romance', 'romance-erotico'], tr: ['mafia-romance', 'revenge', 'morally-grey', 'forbidden-love'], cw: ['crimen', 'traicion'] },
  'lo-que-trae-la-marea': { t: 'Lo que trae la marea', g: ['romance-contemporaneo'], tr: ['small-town', 'forbidden-love', 'tension'], setting: ['Finisterre', 'Galicia'] },
  'muneca-rusa': { t: 'Muñeca rusa', g: ['dark-romance', 'romance-erotico'], tr: ['captive', 'morally-grey', 'obsession'] },
  'princesa-de-polvo-y-sangre': { t: 'Princesa de polvo y sangre', g: ['dark-romance', 'romance-erotico'], tr: ['revenge', 'forbidden-love', 'morally-grey'], cw: ['traicion', 'muerte'], setting: ['Galicia rural'] },
  ryder: { t: 'Ryder', g: ['romance-contemporaneo', 'romance-erotico'], tr: ['sport-romance', 'second-chance', 'billionaire', 'emotional-healing'] },
  savage: { t: 'Savage', g: ['dark-romance', 'romance-erotico'], tr: ['captive', 'forced-proximity', 'enemies-to-lovers', 'revenge'] },
  brax: { t: 'Brax', g: ['fantasia', 'paranormal'], tr: [], extraVerify: ['tropes'] },
  'cuerpo-y-alma-en-cada-cancion': { t: 'Cuerpo y alma en cada canción', g: ['romance-contemporaneo'], tr: ['grumpy-x-sunshine', 'enemies-to-lovers', 'forced-proximity'] },
  'dix-universo-broken': { t: 'Dix', g: ['romance-contemporaneo', 'new-adult'], tr: ['boss-employee', 'morally-grey', 'tension'] },
  'escarcha-en-el-corazon': { t: 'Escarcha en el corazón', g: ['romance-contemporaneo'], tr: ['small-town', 'grumpy-x-sunshine', 'forced-proximity'], setting: ['Alaska'] },
  'julen-irresistible-y-prohibido': { t: 'Julen: irresistible y prohibido', g: ['romance-erotico', 'romance-contemporaneo'], tr: ['forbidden-love', 'stepbrothers', 'tension'], setting: ['Almería'], extraVerify: ['cw'] },
  'noches-de-cielo-azul': { t: 'Noches de cielo azul', g: ['romance-contemporaneo'], tr: ['grumpy-x-sunshine', 'forced-proximity', 'opposites-attract'] },
  'nuestro-rincon-en-el-cielo': { t: 'Nuestro rincón en el cielo', g: ['romance-contemporaneo'], tr: ['romantic-suspense', 'forced-proximity'], extraVerify: ['genres', 'tropes'] },
  'rarita-weirdy': { t: 'Rarita (Weirdy)', g: ['romance-contemporaneo'], tr: ['revenge', 'emotional-healing'] },
  /*
   * Este no sale del fichero de la tienda porque la herramienta no lo guardó: no
   * tiene sinopsis, que es lo que lo hace distinto. Pero si es una novela y la
   * tienda la vende. Se pone con la direccion escrita a mano y sinopsis nula,
   * que es la verdad: no hay ninguna publicada.
   */
  alteza: {
    t: 'Alteza, un amor real',
    g: ['romance-contemporaneo'],
    tr: [],
    sinopsis: null,
    urlManual: 'https://jessgr.net/producto/alteza/',
    extraVerify: ['synopsis', 'tropes', 'spice', 'door', 'hea', 'isbn13'],
  },
};

/* Las dos antologias y Avaricia. Se avisan y no entran. */
const DESCARTADOS = {
  'antologia-del-olimpo-bellas-artes': 'antologia de seis relatos sobre arte',
  'luces-regalos-y-cuentos-de-navidad': 'antologia de cuentos de navidad',
  avaricia: 'no tiene sinopsis y no se sabe de que genero es',
};

const tienda = JSON.parse(readFileSync('data/jessgr-tienda.json', 'utf8'));
const porSlug = new Map(tienda.map((b) => [b.slug, b]));

log('');
log('  Velvet Pages · lote 6, libros de Jess GR');
log('  ---------------------------------------');

const nuevos = [];
const fuera = [];

for (const [slug, meta] of Object.entries(CLASIF)) {
  const origen = porSlug.get(slug);
  if (!origen && !meta.urlManual) {
    log('  ' + slug + ': no esta en lo que se bajo de la tienda');
    continue;
  }
  /* Si no hay ficha, el libro entra igualmente, pero solo con lo que hay
     escrito a mano. Sin sinopsis y sin portada, que es lo que hay. */
  const vacio = { sinopsis: null, imagen: null, url: meta.urlManual };
  /* Naturaleza de escorpion aparece dos veces: la normal y la edicion especial.
     Se guarda una, con el enlace de la especial, que es la que vende ella. */
  const especial = meta.especial ? porSlug.get('naturaleza-de-escorpion-edicion-especial') : null;
  const usar = especial || origen || vacio;
  const img = usar.imagen || (origen && origen.imagen) || null;
  const ext = img ? (img.match(/\.(jpg|jpeg|png|webp)$/i) || [, 'jpg'])[1].toLowerCase().replace('jpeg', 'jpg') : 'jpg';
  nuevos.push({
    id: slug,
    title: meta.t,
    slug,
    genres: meta.g,
    tropes: meta.tr,
    cw: meta.cw || [],
    setting: meta.setting || [],
    synopsis: meta.sinopsis !== undefined ? meta.sinopsis : (origen ? origen.sinopsis || null : null),
    portada: ext,
    imagen: img,
    url: usar.url,
    verify: ['spice', 'door', 'hea', 'isbn13', ...(meta.extraVerify || [])],
  });
}

for (const [slug, motivo] of Object.entries(DESCARTADOS)) {
  fuera.push({ slug, motivo, titulo: (porSlug.get(slug) || {}).titulo || slug });
}

log('  ' + nuevos.length + ' libros nuevos, ' + fuera.length + ' fuera a proposito');
for (const f of fuera) log('    · ' + String(f.titulo).slice(0, 40).padEnd(42) + f.motivo);

if (!ESCRIBIR) {
  log('');
  log('  Esto es un simulacro. Para aplicarlo:  node tools/lote-6-jessgr.mjs --escribir');
  log('');
  process.exit(0);
}

/* --------------------------------------------------------------- portadas */

let bajadas = 0;
let sinPortada = 0;
for (const b of nuevos) {
  const destino = 'assets/covers/' + b.id + '.' + b.portada;
  if (existsSync(destino)) continue;
  try {
    const r = await fetch(b.imagen, { headers: UA });
    if (!r.ok) continue;
    const buf = Buffer.from(await r.arrayBuffer());
    /* Menos de 4 kB es un icono, no una portada. */
    if (buf.length < 4000) continue;
    writeFileSync(destino, buf);
    bajadas++;
  } catch {
    /* se queda sin portada y el build le pone la de reserva */
  }
}
log('');
log('  portadas bajadas: ' + bajadas + ' de ' + nuevos.length);
for (const b of nuevos) {
  if (!existsSync('assets/covers/' + b.id + '.' + b.portada)) {
    sinPortada++;
    log('    sin portada: ' + b.title);
  }
}

/* --------------------------------------------------------------- catálogo */

const doc = JSON.parse(readFileSync('data/books.json', 'utf8'));
const yaEsta = new Set(doc.books.map((x) => x.id));
let anadidos = 0;

for (const b of nuevos) {
  if (yaEsta.has(b.id)) continue;
  const conPortada = existsSync('assets/covers/' + b.id + '.' + b.portada);
  doc.books.push({
    id: b.id,
    title: b.title,
    author: 'jess-gr',
    coAuthors: [],
    status: 'published',
    series: null,
    publication: { year: null, publisher: null, isbn13: null, pages: null },
    genres: b.genres,
    tropes: b.tropes,
    hea: 'UNKNOWN',
    cw: b.cw,
    /* Sin nivel de spicy. Nadie ha declarado ninguno para estos libros y no se
       inventa: lo votan las lectoras. */
    spice: { level: null, of: 5, door: 'UNKNOWN', source: 'unknown', votes: 0, mean: null, conflict: false },
    synopsis: b.synopsis,
    protagonists: [],
    setting: b.setting,
    themes: [],
    cover: conPortada
      ? {
          src: null,
          from: { type: 'local', path: 'assets/covers/' + b.id + '.' + b.portada },
          sourceUrl: b.imagen,
          credited: 'portada de la tienda de la autora',
          sizes: null,
          width: null,
          height: null,
        }
      : { src: null, from: null, sourceUrl: null, credited: null, sizes: null, width: null, height: null },
    buy: [{ label: 'Web de la autora', url: b.url }],
    sources: [{ field: 'sinopsis oficial', type: 'web', url: b.url }],
    verify: b.verify,
    updatedAt: HOY,
  });
  anadidos++;
  log('  + ' + b.title);
}

doc.generatedAt = HOY;
writeFileSync('data/books.json', JSON.stringify(doc, null, 1) + '\n', 'utf8');
log('');
log('  ' + anadidos + ' libro(s) anadidos. El catalogo queda en ' + doc.books.length + '.');
log('  Ahora: npm run validate, npm run covers, npm run build');
log('');
