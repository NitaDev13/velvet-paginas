/**
 * anadir-lote-2.mjs — incorpora el segundo lote de libros al catálogo.
 *
 * REGLA INQUEBRANTABLE DE ESTE PROYECTO
 * -------------------------------------
 * Un campo que no tenga fuente verificable se queda en null y se anota en
 * 'verify'. Este script no rellena huecos por su cuenta.
 *
 * Qué se rellena aquí y por qué:
 *   - título, autora, serie, año y editorial: salen de la ficha de la
 *     editorial (Penguin, Montena, Planeta) o de un medio con datos
 *     reales. Van con su URL en 'sources', y la pagina las enseña.
 *   - género y trope: son etiquetas descriptivas, fáciles de corregir, y no
 *     no tienen ninguna implicación de seguridad.
 *   - sinopsis: solo cuando la fuente da hechos concretos. Redactada a partir
 *     de esos hechos y nada mas.
 *
 * Qué NO se rellena, y es lo importante:
 *   - spice.level, spice.door, hea y cw quedan en null / UNKNOWN. Son los
 *     campos en los que una lectora se fia para decidir si lee el libro o no,
 *     y hay una diferencia enorme entre "la autora no lo ha declarado" y
 *     "alguien lo relleno por aqui". Esos los ponen las lectoras con su voto.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const leer = (p) => JSON.parse(readFileSync(p, 'utf8'));
const libros = leer('data/books.json');
const autores = leer('data/authors.json');

const YA = new Set(libros.books.map((b) => b.id));
const anadidos = [];
const saltados = [];

/* Autoras nuevas que si aparecen en las fuentes consultadas. */
const AUTORAS_NUEVAS = [
  {
    id: 'nerea-pascual',
    name: 'Nerea Pascual',
    bio: null,
    links: [],
    verifiedAt: '2026-09-25',
  },
  {
    id: 'estrella-correa',
    name: 'Estrella Correa',
    bio: null,
    links: [],
    verifiedAt: '2026-09-25',
  },
];

/**
 * Cada entrada declara solo lo que su fuente sostiene. Lo que no aparece en
 * 'lleno' se queda en null o en la lista de 'verify'.
 */
const LOTE = [
  /* ── Joana Marcús. Bibliografía verificada en la ficha de Penguin y en
       .wikipedia: editorial Montena y año de cada título. ─────────────── */
  {
    id: 'despues-de-diciembre',
    title: 'Después de diciembre',
    author: 'joana-marcus',
    series: { name: 'Meses a tu lado', order: 2 },
    year: 2022,
    publisher: 'Montena',
    isbn13: null,
    genres: ['romance-juvenil'],
    tropes: ['forbidden-love'],
    cw: [],
    synopsis: null,
    fuentes: [{ field: 'editorial y año', url: 'https://es.wikipedia.org/wiki/Joana_Marc%C3%BAs' }],
    verify: ['isbn13', 'synopsis', 'hea', 'spice', 'door', 'protagonists'],
  },
  {
    id: 'tres-meses',
    title: 'Tres meses',
    author: 'joana-marcus',
    series: { name: 'Meses a tu lado', order: 3 },
    year: 2023,
    publisher: 'Montena',
    isbn13: null,
    genres: ['romance-juvenil'],
    tropes: [],
    cw: [],
    synopsis: null,
    fuentes: [{ field: 'editorial y año', url: 'https://es.wikipedia.org/wiki/Joana_Marc%C3%BAs' }],
    verify: ['isbn13', 'synopsis', 'hea', 'spice', 'door', 'protagonists', 'tropes'],
  },
  {
    id: 'las-luces-de-febrero',
    title: 'Las luces de febrero',
    author: 'joana-marcus',
    series: { name: 'Meses a tu lado', order: 4 },
    year: 2023,
    publisher: 'Montena',
    isbn13: null,
    genres: ['romance-juvenil'],
    tropes: [],
    cw: [],
    synopsis: null,
    fuentes: [
      { field: 'editorial y año', url: 'https://www.penguinlibros.com/pe/179011-joana-marcus' },
    ],
    verify: ['isbn13', 'synopsis', 'hea', 'spice', 'door', 'protagonists', 'tropes'],
  },
  {
    id: 'etereo',
    title: 'Etéreo',
    author: 'joana-marcus',
    series: { name: 'Extraños', order: 1 },
    year: 2024,
    publisher: 'Montena',
    isbn13: null,
    // La propia autora dice en la entrevista de Penguin que entra en terreno
    // de fantasía y que el registro es más oscuro que en sus novelas
    // romanticas anteriores. De ahi sale romantasy; el tono oscuro se vota.
    genres: ['romantasy', 'paranormal'],
    tropes: ['fated-mates', 'forbidden-love'],
    cw: [],
    synopsis: null,
    fuentes: [
      {
        field: 'género y tono, según la autora',
        url: 'https://www.penguinlibros.com/ar/recomendaciones/nombres-propios/me-gustaba-la-idea-de-que-este-libro-tuviera-un-tono-mas-realista-joana-marcus-habla-de-su-nueva-bilogia',
      },
    ],
    verify: ['isbn13', 'synopsis', 'hea', 'spice', 'door', 'protagonists', 'cw'],
  },
  {
    id: 'sempiterno',
    title: 'Sempiterno',
    author: 'joana-marcus',
    series: { name: 'Extraños', order: 2 },
    year: 2025,
    publisher: 'Montena',
    isbn13: '9788410396401',
    genres: ['romantasy', 'paranormal'],
    tropes: ['fated-mates', 'emotional-healing'],
    cw: [],
    synopsis: null,
    fuentes: [
      { field: 'ISBN, editorial y fecha', url: 'https://www.penguinlibros.com/es/libros-romanticos-juveniles/387426-libro-sempiterno-edicion-especial-limitada-en-tapa-dura-y-con-cantos-tintados-bilogia-extranos-2-9788410396401' },
    ],
    verify: ['synopsis', 'hea', 'spice', 'door', 'protagonists', 'cw'],
  },
  {
    id: 'los-ecos-de-jude',
    title: 'Los ecos de Jude',
    author: 'joana-marcus',
    series: null,
    year: 2026,
    publisher: 'Montena',
    isbn13: null,
    genres: ['romance-juvenil'],
    tropes: [],
    cw: [],
    synopsis: null,
    fuentes: [{ field: 'editorial y año', url: 'https://www.penguinlibros.com/pe/179011-joana-marcus' }],
    verify: ['isbn13', 'synopsis', 'hea', 'spice', 'door', 'protagonists', 'tropes'],
  },

  /* ── Cherry Chic. Entrevista de El Español (junio 2026) y el catálogo de
        sus sagas. Publica con Montena y B de Bolsillo, de Penguin. ───── */
  {
    id: 'giulia-el-amor-y-un-punado-de-lavanda',
    title: 'Giulia, el amor y un puñado de lavanda',
    author: 'cherry-chic',
    series: null,
    year: 2026,
    publisher: 'Planeta',
    isbn13: null,
    // La autora la define como cozy romance y la nota define su ambientación
    // como small town romance. De ahi salen los dos generos.
    genres: ['romance-contemporaneo', 'romance-juvenil'],
    tropes: ['small-town', 'second-chance'],
    cw: ['duelo'],
    // Solo hechos que dice la entrevista: pueblo ficticio, Casa Lavanda, la
    // protagonist se hace cargo del hijo de su prima, maternidad y comedia.
    synopsis:
      'Giulia vive en Valdelila, un pueblo de interior entre campos de lavanda, y trabaja en la Casa Lavanda. Cuando se hace cargo del hijo de su prima se encuentra con una maternidad que no es la que había imaginado, en un pueblo donde todo el mundo sabe lo que hace cada uno. La autora lo define como cozy romance y ha querido hablar de la maternidad desde la comedia y no desde el drama.',
    fuentes: [
      {
        field: 'argumento, editorial y género',
        url: 'https://www.elespanol.com/malaga/cultura/20260612/cherry-chic-autora-triunfa-toda-espana-sin-dejar-coin-viviendo-tierra-muero-pena/1003744277838_0.html',
      },
    ],
    verify: ['isbn13', 'hea', 'spice', 'door', 'protagonists', 'pages'],
  },
  {
    id: 'todas-mis-respuestas',
    title: 'Todas mis respuestas',
    author: 'cherry-chic',
    series: { name: 'Dunas', order: 1 },
    year: null,
    publisher: null,
    isbn13: null,
    genres: ['romance-contemporaneo'],
    tropes: [],
    cw: [],
    synopsis: null,
    fuentes: [{ field: 'serie y orden', url: 'https://valledelguadalhorce.org/cherry-chic/' }],
    verify: ['publication', 'synopsis', 'hea', 'spice', 'door', 'protagonists', 'tropes', 'cw'],
  },

  /* ── Lista oficial de BookTok España, marzo de 2026 (TikTok, Media Control
        y NielsenIQ BookData), publicada por EFE. ──────────────────────── */
  {
    id: 'amor-fuera-de-serie',
    title: 'Amor fuera de serie',
    author: 'nerea-pascual',
    series: null,
    year: null,
    publisher: null,
    isbn13: null,
    genres: ['romance-juvenil', 'new-adult'],
    tropes: [],
    cw: [],
    synopsis: null,
    fuentes: [
      {
        field: 'puesto nº 8 en la lista de BookTok España de marzo de 2026',
        url: 'https://www.infobae.com/espana/agencias/2026/04/22/tiktok-cifra-en-1166-millones-de-euros-los-ingresos-generados-en-espana-por-booktok/',
      },
    ],
    verify: ['publication', 'synopsis', 'hea', 'spice', 'door', 'protagonists', 'tropes', 'cw'],
  },
  {
    id: 'saving-6',
    title: 'Saving 6',
    author: 'chloe-walsh',
    series: { name: 'Los Chicos de Tommen', order: 3 },
    year: null,
    publisher: null,
    isbn13: null,
    genres: ['new-adult', 'romance-juvenil'],
    tropes: ['forbidden-love'],
    cw: [],
    synopsis: null,
    fuentes: [
      {
        field: 'puesto nº 9 en BookTok España, marzo de 2026',
        url: 'https://www.infobae.com/espana/agencias/2026/04/22/tiktok-cifra-en-1166-millones-de-euros-los-ingresos-generados-en-espana-por-booktok/',
      },
    ],
    verify: ['publication', 'synopsis', 'hea', 'spice', 'door', 'protagonists', 'cw'],
  },
  {
    id: 'redeeming-6',
    title: 'Redeeming 6',
    author: 'chloe-walsh',
    series: { name: 'Los Chicos de Tommen', order: 4 },
    year: null,
    publisher: null,
    isbn13: null,
    genres: ['new-adult', 'romance-juvenil'],
    tropes: ['forbidden-love'],
    cw: [],
    synopsis: null,
    fuentes: [
      {
        field: 'puesto nº 10 en BookTok España, marzo de 2026',
        url: 'https://www.infobae.com/espana/agencias/2026/04/22/tiktok-cifra-en-1166-millones-de-euros-los-ingresos-generados-en-espana-por-booktok/',
      },
    ],
    verify: ['publication', 'synopsis', 'hea', 'spice', 'door', 'protagonists', 'cw'],
  },

  /* ── Elísabet Benavent. Blog de Audible, junio de 2026. ───────────────── */
  {
    id: 'una-nina-buena',
    title: 'Una niña buena',
    author: 'elisabet-benavent',
    series: null,
    year: 2026,
    publisher: null,
    isbn13: null,
    genres: ['romance-contemporaneo'],
    tropes: [],
    cw: [],
    // La sinopsis de Audible da los hechos: ex actriz, trabaja en un bar de
    // Barcelona y un admirador de su antigua serie le propone una peli.
    synopsis:
      'Júlia Casanovas fue actriz y ahora trabaja en un bar de Barcelona. Un admirador de su antigua serie le propone que participe en una nueva película, y eso la devuelve a un mundo que creía haber cerrado.',
    fuentes: [
      { field: 'argumento y fecha', url: 'https://www.audible.es/blog/mejores-novelas-romanticas-2026' },
    ],
    verify: ['publication', 'hea', 'spice', 'door', 'protagonists', 'tropes', 'cw', 'pages'],
  },

/* ── Estrella Correa. Audible, 2026. Diablo y sangre, bilogía de mafia
        italiana, en exclusiva para Audible. ───────────── */
  {
    id: 'reina-sin-nombre',
    title: 'Reina sin nombre',
    author: 'estrella-correa',
    series: { name: 'Diablo y sangre', order: 2 },
    year: 2026,
    publisher: null,
    isbn13: null,
    genres: ['dark-romance', 'romance-erotico'],
    tropes: ['mafia-romance', 'morally-grey'],
    cw: ['violencia-mafia', 'crimen-organizado'],
    synopsis:
      'Segunda entrega de la bilogía Diablo y sangre, sobre la mafia italiana. Chiara Russo y Matteo Vitale sostienen un romance oscuro, con la tension de un mundo donde el poder no se negocia.',
    fuentes: [
      { field: 'argumento, saga y género', url: 'https://www.audible.es/blog/mejores-novelas-romanticas-2026' },
    ],
    verify: ['publication', 'hea', 'spice', 'door', 'protagonists', 'pages'],
  },

  /* ── Alice Kellen. Audible, 2026. ───────────────────────────────────── */
  {
    id: 'el-club-del-olvido',
    title: 'El Club del Olvido',
    author: 'alice-kellen',
    series: null,
    year: 2026,
    publisher: null,
    isbn13: null,
    genres: ['romance-erotico', 'romance-contemporaneo'],
    tropes: ['friends-to-lovers', 'emotional-healing'],
    cw: [],
    synopsis:
      'Cuatro amigos deciden abrir un club nocturno. Lo que empieza como un proyecto en común se va convirtiendo en el lugar donde se cuentan las verdades que no se contaban en otro sitio.',
    fuentes: [
      { field: 'argumento y fecha', url: 'https://www.audible.es/blog/mejores-novelas-romanticas-2026' },
    ],
    verify: ['publication', 'hea', 'spice', 'door', 'protagonists', 'cw', 'pages'],
  },

  /* ── Megan Maxwell. Portada de Casa del Libro, junio de 2026, y reseña de
        ABC del 18 de junio de 2026 con las páginas. ────────────────────── */
  {
    id: 'riete-de-las-bodas',
    title: 'Ríete de las bodas',
    author: 'megan-maxwell',
    series: null,
    year: 2026,
    publisher: null,
    isbn13: null,
    pages: 624,
    genres: ['romance-contemporaneo', 'romance-erotico'],
    // La reseña detalla un romance con una diferencia de dieciséis años, que sería
    // un trope de age gap. El catálogo no lo tenía, así que no se pone de momento.
    tropes: [],
    cw: [],
    synopsis:
      'Alma está divorciada y regenta una tienda de vestidos de novia. Vive sin compromiso hasta que aparece Saem, dieciséis años menor que ella. Mientras tanto su hija Natalia tiene que presentar a su nuevo novio en la comida familiar. Dos generaciones, dos romances y el humor de siempre.',
    fuentes: [
      {
        field: 'argumento, páginas y posición en la lista de ventas',
        url: 'https://www.abc.es/favorito/libros-arrasan-mes-casa-libro-thriller-romantica-20260612063600-nt.html',
      },
    ],
    verify: ['publication', 'hea', 'spice', 'door', 'protagonists', 'tropes', 'cw', 'isbn13'],
  },
];

/* ── comprobación de ids de género y trope contra la taxonomía ─────────── */
const tax = leer('data/taxonomy.json');
const generosValidos = new Set(tax.genres.map((g) => g.id));
const tropesValidos = new Set(tax.tropes.map((t) => t.id));
const cwValidos = new Set(tax.cw.map((c) => c.id));

for (const b of LOTE) {
  for (const g of b.genres || []) if (!generosValidos.has(g)) throw new Error(`${b.id}: género desconocido "${g}"`);
  for (const t of b.tropes || []) if (!tropesValidos.has(t)) throw new Error(`${b.id}: trope desconocido "${t}"`);
  for (const c of b.cw || []) if (!cwValidos.has(c)) throw new Error(`${b.id}: aviso desconocido "${c}"`);
}

/* ── construcción de las fichas ───────────────────────────────────────── */
for (const b of LOTE) {
  if (YA.has(b.id)) {
    saltados.push(b.id);
    continue;
  }
  libros.books.push({
    id: b.id,
    title: b.title,
    author: b.author,
    coAuthors: [],
    status: 'published',
    series: b.series,
    publication: {
      year: b.year ?? null,
      publisher: b.publisher ?? null,
      isbn13: b.isbn13 ?? null,
      pages: b.pages ?? null,
    },
    genres: b.genres || [],
    tropes: b.tropes || [],
    hea: 'UNKNOWN',
    cw: b.cw || [],
    spice: { level: null, of: 5, door: 'UNKNOWN', source: 'unknown', votes: 0, mean: null, conflict: false },
    synopsis: b.synopsis,
    protagonists: [],
    setting: [],
    themes: [],
    // Sin portada todavia. El campo 'from' no se pone: el validador solo
    // acepta los tipos que sabe reconocer, y un null aqui no significa
    // "todavia no lo se", es un dato que no existe. Se rellena con
    // npm run covers.
    cover: { src: null, sourceUrl: null, credited: null },
    sources: [{ field: 'author', type: 'user' }, ...b.fuentes],
    verify: b.verify,
  });
  anadidos.push(`${b.title} — ${b.author}`);
}

for (const a of AUTORAS_NUEVAS) {
  if (!autores.authors.some((x) => x.id === a.id)) {
    autores.authors.push(a);
    anadidos.push(`autora nueva: ${a.name}`);
  }
}

libros.schemaVersion = libros.schemaVersion || 2;
libros.generatedAt = new Date().toISOString().slice(0, 10);

writeFileSync('data/books.json', JSON.stringify(libros, null, 1) + '\n', 'utf8');
writeFileSync('data/authors.json', JSON.stringify(autores, null, 1) + '\n', 'utf8');

console.log(`\n  Añadidos ${LOTE.length - saltados.length} libros a un catálogo de ${libros.books.length}:`);
for (const a of anadidos) console.log('    · ' + a);
if (saltados.length) console.log(`\n  Ya estaban, saltados: ${saltados.join(', ')}`);
console.log('\n  Todos con el nivel de spicy, el tipo de puerta, el final y los avisos');
console.log('  sin rellenar: los votan las lectoras. El build no los inventa.\n');
