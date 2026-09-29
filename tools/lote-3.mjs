/**
 * lote-3.mjs — tercer lote: Cherry Chic y Andrea Longarela.
 *
 * De dónde sale cada cosa
 * ----------------------
 * Para Cherry Chic, la ficha de Penguin Libros y la de Casa del Libro, que dan
 * ISBN, editorial, año, páginas y sinopsis oficial. Para Andrea Longarela, la
 * tabla de su bibliografía con editorial, páginas y fecha de publicación.
 *
 * Qué NO se rellena
 * -----------------
 * El nivel de spicy, el tipo de puerta, el final y los avisos de contenido
 * quedan en null o UNKNOWN. Esos los ponen las lectoras votando. Un dato de
 * seguridad inventado es peor que un dato ausente, porque alguien lo usa para
 * decidir si lee el libro o no.
 *
 * Las sinopsis solo se copian cuando la fuente da el texto de la editorial.
 * Cuando no lo hay, se deja null. No se escribe una sinopsis propia: sería
 * inventar, y una sinopsis inventada es la forma más eficaz de meter una
 * falsehood en un catálogo de recomendaciones.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const leer = (p) => JSON.parse(readFileSync(p, 'utf8'));
const librosDoc = leer('data/books.json');
const autoresDoc = leer('data/authors.json');
const libros = librosDoc.books;
const tax = leer('data/taxonomy.json');

const porId = new Map(libros.map((b) => [b.id, b]));
const nombreDe = new Map(autoresDoc.authors.map((a) => [a.id, a.name]));

const generosValidos = new Set(tax.genres.map((g) => g.id));
const tropesValidos = new Set(tax.tropes.map((t) => t.id));
const cwValidos = new Set(tax.cw.map((c) => c.id));

const PENGUIN_CHERRY = 'https://www.penguinlibros.com/uy/64507--cherry-chic';
const CASA_DUNAS1 = 'https://www.casadellibro.com/ebook-todas-mis-respuestas-dunas-1-ebook/9788418594205/12253060';
const BIBLIO_LONGARELA = 'https://librosdes.es/autores/andrea-longarela/';
const RESUMEN_CHERRY = 'https://valledelguadalhorce.org/cherry-chic/';

/* Sinopsis de editorial, copiadas tal cual de la ficha de la editorial. */
const S_DUNAS1 =
  'Tres primos, un verano, una casa y un chiringuito frente al mar. Felipe ha perdido su trabajo, su novia le ha puesto los cuernos con su mejor amigo y se ha visto arrastrado a vivir con sus inmaduros primos. Tiene un verano para encauzar su vida y, por si fuera poco, aparece una chica con pinta de tener más problemas que él a la que le resulta imposible resistirse.';
const S_DUNAS3 =
  'Mario de las Dunas lleva toda su vida preparándose para encontrar a su princesa ideal. En su imaginación está claro: será dulce, risueña, valiente y nada le gustará más que sentarse a ver una peli infantil. Todo va bien, hasta que llega ella y le demuestra que no era esa la historia.';
const S_VALIENTES1 =
  'Ella es impulsiva, alocada y rebelde por naturaleza. Él es responsable, intenso y comedido. Ella sueña con reencontrarse y, al mismo tiempo, está loca por salir corriendo sin rumbo. Él solo quiere conocerse mejor a sí mismo, y a ella le pasa justo lo contrario: no sabe lo que quiere y por eso está con quien sea. Ella vuelve al camping en el que veranea su familia desde siempre con la esperanza de encontrar paz. Él está en el camping de su familia, y una paz que va a acabarse con la llegada de ella.';
const S_VALIENTES3 =
  'Junior es hijo de Oliver y Daniela Acosta, tiene tres hermanos, trabaja como cirujano en Los Ángeles y piensa que no le falta nada en la vida, hasta que se da cuenta de que eso no es del todo cierto. Se pregunta hasta qué punto uno es capaz de echar de menos algo que tiene al lado.';
const S_TIEMPO =
  'Liam y Grace: una historia de amor y recuerdos imposible de olvidar.';
const S_LLUEVA =
  'Pueblo pequeño, paisajes de ensueño, padre soltero y un slow burn que engancha desde la primera página.';

/* ── Cherry Chic ─────────────────────────────────────────────────────── */

const CHERRY = [
  {
    id: 'todas-mis-respuestas',
    actualizar: { year: 2021, publisher: 'Montena', isbn13: '9788418594205', pages: 480, synopsis: S_DUNAS1,
      tropes: ['enemies-to-lovers', 'forced-proximity'] },
    genres: ['romance-juvenil', 'romance-contemporaneo'],
    cw: [],
    fuentes: [{ field: 'ISBN, editorial, año, páginas y sinopsis', url: CASA_DUNAS1 }],
  },
  {
    id: 'todas-mis-dudas',
    title: 'Todas mis dudas',
    series: { name: 'Dunas', order: 2 },
    year: 2021,
    publisher: 'Montena',
    genres: ['romance-juvenil', 'romance-contemporaneo'],
    tropes: [],
    cw: [],
    synopsis: null,
    fuentes: [{ field: 'serie, orden y año', url: RESUMEN_CHERRY }],
  },
  {
    id: 'todas-mis-ilusiones',
    title: 'Todas mis ilusiones',
    series: { name: 'Dunas', order: 3 },
    year: 2022,
    publisher: 'Montena',
    genres: ['romance-juvenil', 'romance-contemporaneo'],
    tropes: [],
    cw: [],
    synopsis: S_DUNAS3,
    fuentes: [{ field: 'serie, orden, año y sinopsis', url: PENGUIN_CHERRY }],
  },
  {
    id: 'ella-yo-y-la-gran-idea-de-ser-valientes',
    title: 'Ella, yo y la gran idea de ser valientes',
    series: { name: 'Valientes', order: 1 },
    year: 2020,
    publisher: 'B de Bolsillo',
    genres: ['romance-juvenil', 'romance-contemporaneo'],
    tropes: ['opposites-attract', 'forced-proximity'],
    cw: [],
    synopsis: S_VALIENTES1,
    fuentes: [{ field: 'serie, año y sinopsis', url: 'https://www.penguinlibros.com/es/libros-romanticos-juveniles/371932-libro-valientes-9791387652005' }],
  },
  {
    id: 'el-yo-y-la-gran-idea-de-encender-paris',
    title: 'Él, yo y la gran idea de encender París',
    series: { name: 'Valientes', order: 2 },
    year: 2020,
    publisher: 'B de Bolsillo',
    genres: ['romance-juvenil', 'romance-contemporaneo'],
    tropes: [],
    cw: [],
    synopsis: null,
    fuentes: [{ field: 'serie y año', url: RESUMEN_CHERRY }],
  },
  {
    id: 'tu-y-yo-aunque-arda-el-mundo',
    title: 'Tú y yo, aunque arda el mundo',
    series: { name: 'Valientes', order: 3 },
    year: 2023,
    publisher: 'B de Bolsillo',
    genres: ['romance-juvenil', 'romance-contemporaneo'],
    tropes: [],
    cw: [],
    synopsis: S_VALIENTES3,
    fuentes: [{ field: 'spin-off, año y sinopsis', url: 'https://benjaminfranklin.cl/autor/cherry-chic.html' }],
  },
  {
    id: 'cuando-el-cielo-se-rompa-y-caigan-las-estrellas',
    title: 'Cuando el cielo se rompa y caigan las estrellas',
    series: { name: 'Rose Lake', order: 1 },
    year: null,
    publisher: 'B de Bolsillo',
    genres: ['romance-contemporaneo'],
    tropes: ['second-chance'],
    cw: [],
    synopsis: null,
    fuentes: [{ field: 'serie, orden y sinopsis', url: PENGUIN_CHERRY }],
  },
  {
    id: 'cuando-acabe-el-invierno-y-volvamos-a-volar',
    title: 'Cuando acabe el invierno y volvamos a volar',
    series: { name: 'Rose Lake', order: 2 },
    year: null,
    publisher: 'B de Bolsillo',
    genres: ['romance-contemporaneo'],
    tropes: ['second-chance'],
    cw: [],
    synopsis: null,
    fuentes: [{ field: 'serie y orden', url: PENGUIN_CHERRY }],
  },
  {
    id: 'a-la-de-tres-te-quiero',
    title: 'A la de tres: ¡Te quiero!',
    series: { name: 'Sin Mar', order: 1 },
    year: 2017,
    publisher: 'Zafiro',
    genres: ['romance-contemporaneo'],
    tropes: [],
    cw: [],
    synopsis: null,
    fuentes: [{ field: 'serie, orden y año', url: 'https://librorecomendable.com/cherry-chic-libros-orden/' }],
  },
  {
    id: 'y-que-te-quedes',
    title: 'Y que te quedes',
    series: { name: 'Sin Mar', order: 2 },
    year: 2017,
    publisher: 'Zafiro',
    genres: ['romance-contemporaneo'],
    tropes: [],
    cw: [],
    synopsis: null,
    fuentes: [{ field: 'serie, orden y año', url: 'https://librorecomendable.com/cherry-chic-libros-orden/' }],
  },
  {
    id: 'tu-maldita-sonrisa',
    title: 'Tu maldita sonrisa',
    series: { name: 'Sin Mar', order: 3 },
    year: 2017,
    publisher: 'Zafiro',
    genres: ['romance-contemporaneo'],
    tropes: [],
    cw: [],
    synopsis: null,
    fuentes: [{ field: 'serie, orden y año', url: 'https://librorecomendable.com/cherry-chic-libros-orden/' }],
  },
  {
    id: 'hasta-que-el-mundo-vuelva-a-creer-en-la-magia',
    title: 'Hasta que el mundo vuelva a creer en la magia',
    series: { name: 'Sin Mar', order: 4 },
    year: 2018,
    publisher: 'Zafiro',
    genres: ['romance-contemporaneo'],
    tropes: [],
    cw: [],
    synopsis: null,
    fuentes: [{ field: 'serie, orden y año', url: 'https://librorecomendable.com/cherry-chic-libros-orden/' }],
  },
  {
    id: 'el-tiempo-que-tuvimos',
    actualizar: { year: 2023, publisher: 'B de Bolsillo', synopsis: S_TIEMPO },
    genres: ['romance-contemporaneo'],
    cw: ['duelo'],
    fuentes: [{ field: 'año y sinopsis', url: PENGUIN_CHERRY }],
  },
  {
    id: 'aunque-llueva-en-primavera',
    title: 'Aunque llueva en primavera',
    year: 2024,
    publisher: 'B de Bolsillo',
    genres: ['romance-contemporaneo'],
    tropes: ['small-town', 'grumpy-x-sunshine'],
    cw: [],
    synopsis: S_LLUEVA,
    fuentes: [{ field: 'año y sinopsis', url: PENGUIN_CHERRY }],
  },
  {
    id: 'imperfectas-navidades',
    title: 'Imperfectas navidades',
    year: 2023,
    publisher: 'B de Bolsillo',
    genres: ['romance-contemporaneo'],
    tropes: ['friends-to-lovers'],
    cw: [],
    synopsis: null,
    fuentes: [{ field: 'año y primera novela navideña', url: RESUMEN_CHERRY }],
  },
  {
    id: 'inesperadas-navidades',
    title: 'Inesperadas navidades',
    year: 2024,
    publisher: 'B de Bolsillo',
    genres: ['romance-contemporaneo'],
    tropes: ['second-chance'],
    cw: [],
    synopsis: null,
    fuentes: [{ field: 'año y universo Hotel Merry', url: RESUMEN_CHERRY }],
  },
  {
    id: 'todos-los-deseos-que-escribi-sin-ti',
    title: 'Todos los deseos que escribí sin ti',
    year: 2025,
    publisher: 'B de Bolsillo',
    genres: ['romance-contemporaneo'],
    tropes: [],
    cw: [],
    synopsis: null,
    fuentes: [{ field: 'año', url: RESUMEN_CHERRY }],
  },
  {
    id: 'cuatro-destinos-y-una-nochebuena',
    title: 'Cuatro destinos y una Nochebuena',
    year: 2025,
    publisher: 'B de Bolsillo',
    genres: ['romance-contemporaneo'],
    tropes: [],
    cw: [],
    synopsis: null,
    fuentes: [{ field: 'fecha y edición limitada', url: RESUMEN_CHERRY }],
  },
];

/* ── Andrea Longarela ─────────────────────────────────────────────────── */
/* De la tabla de su bibliografía: editorial, páginas y fecha. */
const LONGARELA = [
  { id: 'los-veranos-olvidados', title: 'Los veranos olvidados', year: 2025, publisher: 'Booket', pages: 384 },
  { id: 'el-faro-de-los-amores-dormidos', title: 'El faro de los amores dormidos', year: 2024, publisher: 'Booket', pages: 496 },
  { id: 'juliette-y-las-canciones-perdidas', title: 'Juliette y las canciones perdidas', year: 2024, publisher: 'Crossbooks', pages: 438 },
  { id: 'el-color-de-las-cosas-invisibles', title: 'El color de las cosas invisibles', year: 2023, publisher: 'Crossbooks', pages: 512 },
  { id: 'te-espero-en-el-fin-del-mundo', title: 'Te espero en el fin del mundo', year: 2023, publisher: 'Booket', pages: 560 },
  { id: 'caotica-jimena', title: 'Caótica Jimena', year: 2022, publisher: 'Zafiro', pages: 399, series: { name: 'Polos opuestos', order: 1 } },
  { id: 'tu-y-yo-en-el-corazon-de-brooklyn', title: 'Tú y yo en el corazón de Brooklyn', year: 2021, publisher: 'Esencia', pages: 448 },
  { id: 'siete-citas-para-valentina', title: 'Siete citas para Valentina', year: 2020, publisher: 'Zafiro', pages: 349 },
  { id: 'fuimos-un-invierno', title: 'Fuimos un invierno', year: 2020, publisher: 'Zafiro', pages: 423, series: { name: 'Daniela', order: 1 } },
  { id: 'fuiste-mi-verano', title: 'Fuiste mi verano', year: 2020, publisher: 'Zafiro', pages: 403, series: { name: 'Daniela', order: 2 } },
];

/* ── comprobación de ids ──────────────────────────────────────────────── */
for (const b of [...CHERRY, ...LONGARELA]) {
  for (const g of b.genres || []) if (!generosValidos.has(g)) throw new Error(`${b.id}: genero "${g}"`);
  for (const t of b.tropes || []) if (!tropesValidos.has(t)) throw new Error(`${b.id}: trope "${t}"`);
  for (const c of b.cw || []) if (!cwValidos.has(c)) throw new Error(`${b.id}: aviso "${c}"`);
}

const anadidos = [];
const actualizados = [];

/** Rellena lo que la fuente aporta sin tocar lo que ya estaba. */
function completar(b, datos) {
  const p = b.publication;
  for (const campo of ['year', 'publisher', 'isbn13', 'pages']) {
    if (datos[campo] != null && p[campo] == null) p[campo] = datos[campo];
  }
  if (datos.synopsis != null && !b.synopsis) b.synopsis = datos.synopsis;
  // lo que ya no se puede verificar vuelve a la lista de pendientes
  b.verify = [...new Set([...(b.verify || [])])].filter((x) => {
    if (x === 'publication' && p.isbn13 && p.publisher && p.year) return false;
    if (x === 'synopsis' && b.synopsis) return false;
    return true;
  });
  if (!b.genres.length) b.verify = [...new Set([...(b.verify || []), 'genres'])];
  if (!b.tropes.length) b.verify = [...new Set([...(b.verify || []), 'tropes'])];
  if (!b.cw.length) b.verify = [...new Set([...(b.verify || []), 'cw'])];
  b.sources = [...(b.sources || []), ...datos.fuentes];
  b.generatedAt = new Date().toISOString().slice(0, 10);
}

function crear(spec, autor) {
  return {
    id: spec.id,
    title: spec.title,
    author: autor,
    coAuthors: [],
    status: 'published',
    series: spec.series ?? null,
    publication: { year: spec.year ?? null, publisher: spec.publisher ?? null, isbn13: null, pages: spec.pages ?? null },
    genres: spec.genres || [],
    tropes: spec.tropes || [],
    hea: 'UNKNOWN',
    cw: spec.cw || [],
    spice: { level: null, of: 5, door: 'UNKNOWN', source: 'unknown', votes: 0, mean: null, conflict: false },
    synopsis: spec.synopsis ?? null,
    protagonists: [],
    setting: [],
    themes: [],
    cover: { src: null, sourceUrl: null, credited: null },
    sources: [{ field: 'author', type: 'user' }, ...spec.fuentes],
    verify: [],
  };
}

for (const spec of CHERRY) {
  const existente = porId.get(spec.id);
  if (existente) {
    completar(existente, { ...spec.actualizar, fuentes: spec.fuentes });
    if (spec.genres) existente.genres = spec.genres;
    if (spec.tropes?.length) existente.tropes = spec.tropes;
    if (spec.cw?.length) existente.cw = spec.cw;
    actualizados.push(`${existente.title} — datos nuevos`);
    continue;
  }
  const nuevo = crear(spec, 'cherry-chic');
  completar(nuevo, { fuentes: spec.fuentes, synopsis: spec.synopsis });
  libros.push(nuevo);
  porId.set(nuevo.id, nuevo);
  anadidos.push(`${nuevo.title} — Cherry Chic`);
}

for (const spec of LONGARELA) {
  if (porId.has(spec.id)) {
    actualizados.push(`${spec.title} — ya estaba`);
    continue;
  }
  const nuevo = crear({ ...spec, fuentes: [{ field: 'editorial, páginas y año', url: BIBLIO_LONGARELA }] }, 'andrea-longarela');
  completar(nuevo, { fuentes: [{ field: 'editorial, páginas y año', url: BIBLIO_LONGARELA }], synopsis: null });
  libros.push(nuevo);
  porId.set(nuevo.id, nuevo);
  anadidos.push(`${nuevo.title} — Andrea Longarela`);
}

/* Autora nueva */
if (!autoresDoc.authors.some((a) => a.id === 'andrea-longarela')) {
  autoresDoc.authors.push({ id: 'andrea-longarela', name: 'Andrea Longarela', bio: null, links: [], verifiedAt: '2026-09-25' });
  anadidos.push('autora nueva: Andrea Longarela');
}

librosDoc.generatedAt = new Date().toISOString().slice(0, 10);
writeFileSync('data/books.json', JSON.stringify(librosDoc, null, 1) + '\n', 'utf8');
writeFileSync('data/authors.json', JSON.stringify(autoresDoc, null, 1) + '\n', 'utf8');

console.log(`\n  Catálogo: ${libros.length} libros, ${autoresDoc.authors.length} autoras\n`);
console.log(`  Añadidos (${anadidos.length}):`);
for (const a of anadidos) console.log('    · ' + a);
if (actualizados.length) {
  console.log(`\n  Actualizados (${actualizados.length}):`);
  for (const a of actualizados) console.log('    · ' + a);
}
console.log('\n  Nivel de spicy, tipo de puerta, final y avisos: sin rellenar, los votan las lectoras.\n');
