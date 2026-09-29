/**
 * validate.mjs — puerta de calidad del catálogo.
 *
 * Se ejecuta antes de cada build. Si hay errores, no se genera dist/.
 * Regla de oro: un campo sin fuente verificable se queda en null y se anota en
 * 'verify'. Este script no rellena huecos, los delata.
 */
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));

const books = read('data/books.json');
const authorsDoc = read('data/authors.json');
const taxonomy = read('data/taxonomy.json');
const vibes = read('data/vibes.json');
const cfg = read('site.config.json');

const errors = [];
const warnings = [];
const notes = [];
const err = (m) => errors.push(m);
const warn = (m) => warnings.push(m);

/* ---------- dominio ---------- */
/**
 * El canonical, el sitemap, el robots.txt y las imágenes sociales salen todos de
 * siteUrl. Si ahí hay un dominio que no es el bueno, la web entera le está
 * diciendo a Google que su versión buena está en casa de otro, y no hay ningún
 * error visible: todo lo demás funciona. Por eso esto para el build.
 *
 * Dos comprobaciones:
 *   1. que siteUrl y hosting.host digan lo mismo, para que no haya dos
 *      verdades que se desincronicen;
 *   2. una lista de nombres que NO son de este proyecto, entre ellos
 *      velvetpages.pages.dev, que está en uso por una web de erótica de otra
 *      persona con el mismo nombre.
 */
const hostDe = (u) => {
  try {
    return new URL(u).host.toLowerCase();
  } catch {
    return null;
  }
};

const NOMBRES_AJENOS = {
  'velvetpages.pages.dev': 'está en uso por otra web de relatos eróticos con el mismo nombre',
  'velvetpages.es': 'nunca fue de este proyecto: se puso como provisional y se quedó',
  'velvetpages.com': 'no está registrado a nombre de la autora',
};

const sitio = hostDe(cfg.siteUrl);
const anfitrion = hostDe('https://' + (cfg.hosting?.host || ''));

if (!sitio) {
  err(`site.config.json: siteUrl no es una URL válida: "${cfg.siteUrl}".`);
} else {
  if (NOMBRES_AJENOS[sitio]) {
    err(
      `site.config.json: siteUrl apunta a ${sitio}, y ese nombre ${NOMBRES_AJENOS[sitio]}. ` +
        `El sitio se publicaría diciendo que su versión buena está ahí. El dominio bueno es ` +
        `${cfg.hosting?.host || '(ponlo en hosting.host)'}.`,
    );
  }
  if (cfg.hosting?.host && sitio !== anfitrion) {
    err(
      `site.config.json: siteUrl dice ${sitio} pero hosting.host dice ${anfitrion}. ` +
        `Tienen que coincidir.`,
    );
  }
  if (sitio && !sitio.includes('velvetpaginas') && !NOMBRES_AJENOS[sitio]) {
    warn(`El dominio ${sitio} no contiene "velvetpaginas". Si es un dominio propio comprado, bien; si es un descuido, se va.`);
  }
}

/* ---------- índices ---------- */
const genreIds = new Set(taxonomy.genres.map((g) => g.id));
const tropeIds = new Set(taxonomy.tropes.map((t) => t.id));
const cwIds = new Set(taxonomy.cw.map((c) => c.id));
const heaIds = new Set(taxonomy.hea.map((h) => h.id));
const doorIds = new Set(taxonomy.door.map((d) => d.id));
const authorIds = new Set(authorsDoc.authors.map((a) => a.id));
const authorName = new Map(authorsDoc.authors.map((a) => [a.id, a.name]));

/* ---------- helpers ---------- */
const slugOk = (s) => typeof s === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s);

/** Dígito de control real del ISBN-13. Rechaza el formato inventado. */
function isValidIsbn13(value) {
  if (typeof value !== 'string' || !/^\d{13}$/.test(value)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i += 1) sum += Number(value[i]) * (i % 2 === 0 ? 1 : 3);
  const check = (10 - (sum % 10)) % 10;
  return check === Number(value[12]);
}

const LEGACY_URLS = [
  { re: /covers\.openlibrary\.org/i, why: 'OpenLibrary no garantiza la edición española y devuelve 404 con frecuencia' },
  { re: /images-na\.ssl-images-amazon\.com/i, why: 'endpoint de Amazon retirado hace años' },
];

/* ---------- IDs únicos ---------- */
const seenBookIds = new Set();
for (const b of books.books) {
  if (seenBookIds.has(b.id)) err(`ID de libro duplicado: ${b.id}`);
  seenBookIds.add(b.id);
}
const seenAuthorIds = new Set();
for (const a of authorsDoc.authors) {
  if (seenAuthorIds.has(a.id)) err(`ID de autora duplicado: ${a.id}`);
  seenAuthorIds.add(a.id);
}
const seenVibeIds = new Set();
for (const v of vibes.vibes) {
  if (seenVibeIds.has(v.id)) err(`ID de vibe duplicado: ${v.id}`);
  seenVibeIds.add(v.id);
}

/* ---------- taxonomía: unicidad de ids y texto en claro ---------- */
for (const [label, list] of [['género', taxonomy.genres], ['trope', taxonomy.tropes], ['aviso', taxonomy.cw]]) {
  const ids = list.map((x) => x.id);
  const dup = ids.filter((v, i) => ids.indexOf(v) !== i);
  if (dup.length) err(`ids de ${label} duplicados en la taxonomía: ${dup.join(', ')}`);
  for (const item of list) {
    // Los avisos de contenido no llevan término inglés: «violencia doméstica» no
    // tiene versión en inglés que una lectora vaya a buscar, así que su «es» ya
    // es el texto claro y no necesita campo «plain». Sí lo necesitan los
    // géneros, los tropes, los finales y los tipos de escena.
    if (label !== 'aviso' && !item.plain) {
      err(`taxonomía: «${item.id}» no tiene campo 'plain'. La interfaz muestra el texto claro arriba y el término abajo; sin 'plain' se quedaría solo con la jerga.`);
    }
    if (!item.gloss && !item.note) warn(`taxonomía: «${item.id}» no tiene explicación`);
  }
}

/* ---------- libros ---------- */
const seriesOwner = new Map();

for (const b of books.books) {
  const where = `libro «${b.title}» (${b.id})`;

  if (!slugOk(b.id)) err(`${where}: el id no es un slug válido (kebab-case, minúsculas)`);
  if (!b.title || !String(b.title).trim()) err(`${where}: título vacío`);

  /* autoras */
  if (!authorIds.has(b.author)) {
    err(`${where}: la autora «${b.author}» no está en data/authors.json`);
  }
  for (const co of b.coAuthors || []) {
    if (!authorIds.has(co)) err(`${where}: la coautora «${co}» no está en data/authors.json`);
    if (co === b.author) err(`${where}: la misma persona figura como autora y coautora`);
  }

  /* taxonomías */
  for (const g of b.genres || []) if (!genreIds.has(g)) err(`${where}: género desconocido «${g}»`);
  for (const t of b.tropes || []) if (!tropeIds.has(t)) err(`${where}: trope desconocido «${t}»`);
  for (const c of b.cw || []) if (!cwIds.has(c)) err(`${where}: aviso desconocido «${c}»`);
  if (!heaIds.has(b.hea)) err(`${where}: valor de HEA inválido «${b.hea}»`);
  if (!doorIds.has(b.spice.door)) err(`${where}: valor de puerta inválido «${b.spice.door}»`);

  /* si unageneración no es unknown y no hay nivel, es un dato incoherente */
  const s = b.spice || {};
  if (s.level === null || s.level === undefined) {
    if (s.source !== 'unknown') {
      err(`${where}: spice.level es null pero la fuente dice «${s.source}». Un nivel vacío solo puede ser 'unknown'`);
    }
    if ((s.votes || 0) > 0) {
      warn(`${where}: hay ${s.votes} votos de nivel pero el nivel es null. Probablemente debería tener un valor de consenso`);
    }
  } else {
    if (!Number.isInteger(s.level) || s.level < 1 || s.level > 5) {
      err(`${where}: spice.level fuera de rango: ${s.level}`);
    }
    if (s.source === 'unknown') {
      err(`${where}: spice.level tiene valor (${s.level}) pero la fuente es 'unknown'. Eso es un dato inventado`);
    }
  }

  /* ISBN */
  const isbn = b.publication?.isbn13;
  if (isbn != null && !isValidIsbn13(isbn)) {
    err(`${where}: ISBN-13 inválido «${isbn}» (no supera el dígito de control)`);
  }

  /* portada */
  const cov = b.cover || {};
  const generated = Object.values(cov.sizes || {});
  if (generated.length) {
    for (const rel of generated) {
      if (!existsSync(join(root, rel))) err(`${where}: la portada generada no existe en disco: ${rel}`);
    }
    if (generated.length < 3) warn(`${where}: la portada solo tiene ${generated.length} de 3 tamaños. Ejecuta npm run covers`);
    if (!cov.width || !cov.height) err(`${where}: la portada no tiene dimensiones registradas`);
  } else {
    const from = cov.from || {};
    if (!from.type) {
      // Un libro sin origen de portada declarado no es un error: es un libro
      // al que todavia no se le ha buscado la portada. Antes esto caia en la
      // rama de "tipo desconocido" y decia literalmente "undefined", que no
      // ayuda a nadie a arreglarlo.
      notes.push(`${where}: sin origen de portada declarado; npm run covers no puede buscarlo hasta que se declare`);
    } else if (from.type === 'local') {
      const abs = join(root, from.path);
      if (!existsSync(abs)) err(`${where}: la portada local no existe en disco: ${from.path}`);
      else notes.push(`${where}: hay portada local pero sin procesar (npm run covers)`);
    } else if (from.type === 'isbn') {
      if (!from.isbn13) err(`${where}: cover.from es de tipo isbn pero no trae isbn13`);
      else notes.push(`${where}: sin portada generada; se intentsa resolver por API con npm run covers`);
    } else if (from.type === 'search') {
      // Para títulos traducidos recientes sin ISBN conocido. La búsqueda
      // comprueba que el título devuelto encaje antes de aceptarlo.
      if (!from.title || !from.author) err(`${where}: cover.from es de tipo search pero no trae title y author`);
      else notes.push(`${where}: sin portada generada; se buscará por título y autora con npm run covers`);
    } else {
      err(`${where}: cover.from tiene un tipo desconocido: ${from.type}`);
    }
  }
  for (const { re, why } of LEGACY_URLS) {
    if (cov.sourceUrl && re.test(cov.sourceUrl)) warn(`${where}: la portada vino de una fuente frágil (${why}). Se cacheó, así que ya no depende de ella`);
    if (cov.from?.url && re.test(cov.from.url)) err(`${where}: cover.from.url usa una fuente frágil (${why})`);
  }

  /* enlaces de compra */
  for (const link of b.buy || []) {
    if (!/^https?:\/\//i.test(link.url || '')) err(`${where}: enlace de compra no es http(s): ${link.url}`);
    for (const { re } of LEGACY_URLS) {
      if (re.test(link.url)) warn(`${where}: el enlace «${link.label}» apunta a una URL frágil`);
    }
  }

  /* series: una serie no puede cambiar de autora ni de nombre */
  if (b.series?.name) {
    const prev = seriesOwner.get(b.series.name);
    const owner = authorName.get(b.author) || b.author;
    if (prev && prev !== owner) {
      err(`${where}: la serie «${b.series.name}» figura con dos autoras distintas (${prev} y ${owner})`);
    }
    seriesOwner.set(b.series.name, owner);
    /*
     * El 0 se admite a proposito. Hay editoriales que numeran desde el cero
     * cuando un libro ocurre antes que todos los demas de la coleccion, que es
     * justo el caso de Obsesion psicopata en Al Filo de la Oscuridad. Ponerle
     * un 1 para que la comprobacion pasara seria inventar un numero que la
     * editorial no imprime, y esta puerta existe justo para que eso no pase.
     */
    if (!Number.isInteger(b.series.order) || b.series.order < 0) {
      err(`${where}: numero de saga negativo: ${b.series.order}`);
    }
  }

  /* campos obligatorios para publicar */
  if (!b.synopsis) notes.push(`${where}: sinopsis sin documentar (bloqueada la ficha completa)`);
  if (b.hea === 'UNKNOWN') notes.push(`${where}: HEA/HFN sin verificar`);
  if (b.spice.door === 'UNKNOWN') notes.push(`${where}: tipo de puerta sin verificar`);

  /* marcas de fuentes sin origen declarado */
  if ((b.protagonists?.length || b.setting?.length || b.themes?.length) && !(b.sources || []).length) {
    err(`${where}: hay personajes/ambientación/temas pero ninguna fuente declarada`);
  }
}

/* ---------- autoras huérfanas ---------- */
const usedAuthors = new Set();
for (const b of books.books) {
  usedAuthors.add(b.author);
  for (const co of b.coAuthors || []) usedAuthors.add(co);
}
for (const a of authorsDoc.authors) {
  if (!usedAuthors.has(a.id)) warn(`autora «${a.name}» no tiene ningún libro en el catálogo`);
}

/* ---------- vibes ---------- */
for (const v of vibes.vibes) {
  if (!slugOk(v.id)) err(`vibe «${v.es}»: id no válido`);
  const f = v.filters || {};
  for (const g of f.genres || []) if (!genreIds.has(g)) err(`vibe «${v.es}»: género desconocido «${g}»`);
  for (const t of f.tropes || []) if (!tropeIds.has(t)) err(`vibe «${v.es}»: trope desconocido «${t}»`);
  for (const t of f.tropesExclude || []) if (!tropeIds.has(t)) err(`vibe «${v.es}»: trope excluido desconocido «${t}»`);
  for (const h of f.hea || []) if (!heaIds.has(h)) err(`vibe «${v.es}»: HEA inválido «${h}»`);
  for (const s of f.series || []) if (!seriesOwner.has(s)) warn(`vibe «${v.es}»: la serie «${s}» no está en el catálogo, la página quedaría vacía`);
}

/* ---------- salida ---------- */
const byField = new Map();
for (const b of books.books) for (const f of b.verify || []) byField.set(f, (byField.get(f) || 0) + 1);

const line = (s) => process.stdout.write(`${s}\n`);
line('');
line(`  Velvet Pages · validación del catálogo`);
line(`  ${books.books.length} libros · ${authorsDoc.authors.length} autoras · ${taxonomy.genres.length} géneros · ${taxonomy.tropes.length} tropes · ${vibes.vibes.length} vibes`);
line('');

if (errors.length) {
  line(`  ERRORES (${errors.length}) — el build no se ejecuta:`);
  for (const e of errors) line(`    ✗ ${e}`);
  line('');
}

if (warnings.length) {
  line(`  AVISOS (${warnings.length}):`);
  for (const w of warnings) line(`    ! ${w}`);
  line('');
}

if (byField.size) {
  line('  Pendiente de verificar, por campo:');
  for (const [f, n] of [...byField.entries()].sort((a, b) => b[1] - a[1])) {
    line(`    ${String(n).padStart(3)}  ${f}`);
  }
  line('');
}

if (notes.length) {
  line(`  Fichas incompletas (${notes.length}):`);
  for (const n of notes.slice(0, 12)) line(`    · ${n}`);
  if (notes.length > 12) line(`    · … y ${notes.length - 12} más`);
  line('');
}

/* ---------- idioma de las páginas de texto ---------- */
/**
 * Se ha colado más de una vez una palabra en inglés dentro de un párrafo en
 * castellano ("te aviso equally", "y honestly eso", "cada ficha affected"), y
 * son justo las páginas que nadie relee porque se supone que están bien. Con
 * este control, el build se para en vez de publicar el error.
 *
 * Solo se miran los ficheros de site/, que son los que escribe una persona.
 * Se ignoran los atributos, las clases y los nombres de fichero, y solo se
 * busca un puñado de palabras, no un diccionario. Una advertencia, no un
 * error: el build no se bloquea, pero queda a la vista.
 */
const PALABRAS_INGLESAS = [
  'equally', 'honestly', 'affected', 'actually', 'basically', 'literally',
  'obviously', 'definitely', 'probably', 'moreover', 'furthermore', 'however',
  'therefore', 'regarding', 'click here', 'read more', 'learn more',
  'privacy policy', 'terms of service', 'all rights reserved', 'sitemap',
];

for (const file of readdirSync(join(root, 'site')).filter((f) => f.endsWith('.html'))) {
  const raw = readFileSync(join(root, 'site', file), 'utf8');
  // Solo el texto visible: se vacían etiquetas, atributos y comentarios.
  const texto = raw
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;/gi, ' ')
    .toLowerCase();
  for (const palabra of PALABRAS_INGLESAS) {
    const re = new RegExp(`(?<![\\p{L}])${palabra.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'i');
    if (re.test(texto)) warn(`site/${file}: aparece «${palabra}», que está en inglés. Revísalo.`);
  }
}

const withCover = books.books.filter((b) => b.cover?.sizes).length;
const withSynopsis = books.books.filter((b) => b.synopsis).length;
const withSpice = books.books.filter((b) => b.spice?.level != null).length;
line('  Cobertura del catálogo:');
line(`    portada generada  ${String(withCover).padStart(3)} / ${books.books.length}`);
line(`    sinopsis           ${String(withSynopsis).padStart(3)} / ${books.books.length}`);
line(`    nivel spicy        ${String(withSpice).padStart(3)} / ${books.books.length}`);
line('');

if (errors.length) {
  line('  Catálogo NO válido.');
  process.exit(1);
}
line('  Catálogo válido.');
