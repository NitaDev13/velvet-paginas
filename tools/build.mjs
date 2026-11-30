/**
 * build.mjs — genera el sitio estático en dist/.
 *
 * Nada de esto es un framework: son funciones que devuelven HTML.
 * La idea es que Google lea libros de verdad en el HTML, no un <div> vacío que
 * se rellena después con fetch. Por eso las tarjetas se renderizan aquí y el
 * JS del cliente solo recoge el relevo para filtrar.
 *
 * El orden importa: se limpia dist/, se calculan los hashes de CSS y JS, y solo
 * entonces se renderizan las páginas, porque el nombre con hash va en el HTML.
 */
import {
  readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync, readdirSync,
} from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const cache = join(root, '.cache');
const read = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
const readText = (p) => readFileSync(join(root, p), 'utf8');
const hash = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, 8);
const log = (s) => process.stdout.write(`${s}\n`);

/* ═══════════════════════════════════════════════════════════ datos ═══ */

const cfg = read('site.config.json');
const booksDoc = read('data/books.json');
const authorsDoc = read('data/authors.json');
const taxonomy = read('data/taxonomy.json');
const vibesDoc = read('data/vibes.json');

const SITE = (process.env.SITE_URL || cfg.siteUrl).replace(/\/$/, '');
const TODAY = process.env.BUILD_DATE || new Date().toISOString().slice(0, 10);

/**
 * Absolute una URL interna. Se le perdona que le pasen una ruta sin barra
 * inicial, porque en data/books.json las portadas se escriben así y es más
 * legible. Antes, un descuido producía https://velvetpages.esassets/... y
 * ningún enlace roto delataba el origen: se quedaba en un 404 mudo.
 */
const url = (path) => `${SITE}${path === '/' ? '/' : path.startsWith('/') ? path : `/${path}`}`;
const byId = (list) => new Map(list.map((x) => [x.id, x]));
const genreById = byId(taxonomy.genres);
const tropeById = byId(taxonomy.tropes);
const cwById = byId(taxonomy.cw);
const heaById = byId(taxonomy.hea);
const doorById = byId(taxonomy.door);
const authorById = byId(authorsDoc.authors);

/* ═══════════════════════════════════════════════════════════ índices ═══ */

const books = booksDoc.books.map((b) => {
  const names = [authorById.get(b.author), ...(b.coAuthors || []).map((id) => authorById.get(id))]
    .filter(Boolean)
    .map((a) => a.name);
  return { ...b, authorNames: names, authorLine: names.join(' & ') };
});

const authorIds = new Set();
for (const b of books) {
  authorIds.add(b.author);
  for (const co of b.coAuthors || []) authorIds.add(co);
}
const authors = [...authorIds]
  .map((id) => {
    const a = authorById.get(id);
    const own = books.filter((b) => b.author === id || (b.coAuthors || []).includes(id));
    return { ...a, books: own, count: own.length };
  })
  .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'es'));

const genreCounts = new Map();
const tropeCounts = new Map();
for (const b of books) {
  for (const g of b.genres) genreCounts.set(g, (genreCounts.get(g) || 0) + 1);
  for (const t of b.tropes) tropeCounts.set(t, (tropeCounts.get(t) || 0) + 1);
}

const SERIES = (() => {
  const map = new Map();
  for (const b of books) {
    if (!b.series?.name) continue;
    if (!map.has(b.series.name)) map.set(b.series.name, { name: b.series.name, books: [] });
    map.get(b.series.name).books.push(b);
  }
  for (const s of map.values()) s.books.sort((a, b) => (a.series.order || 99) - (b.series.order || 99));
  return map;
})();

const RECENT = [...books].sort(
  (a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '') || a.title.localeCompare(b.title, 'es'),
);

const usedTropes = taxonomy.tropes.filter((t) => tropeCounts.get(t.id));
const usedGenres = taxonomy.genres.filter((g) => genreCounts.get(g.id));

/* ═══════════════════════════════════════════════════════════ html ═══ */

const esc = (v) =>
  String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const alt = (v) => (v.length > 90 ? `${v.slice(0, 88)}…` : v);
const trunc = (v, n) => (v.length > n ? `${v.slice(0, n - 1)}…` : v);
const jsonLd = (obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;

const PEPPERS = ['🌶️', '🌶️🌶️', '🌶️🌶️🌶️', '🌶️🌶️🌶️🌶️', '🌶️🌶️🌶️🌶️🌶️'];

const ICON = {
  search: '<svg class="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  chevron: '<svg class="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
  download: '<svg class="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0 4-4m-4 4-4-4M4 19h16"/></svg>',
  plus: '<svg class="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  heart: '<svg class="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20s-7-4.4-7-9a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 4.6-7 9-7 9Z"/></svg>',
  book: '<svg class="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v15H6.5A2.5 2.5 0 0 0 4 20.5V5.5Z"/><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H19v3H6.5A2.5 2.5 0 0 1 4 20.5Z"/></svg>',
};

/* ═══════════════════════════════════════════════════ presentación ═══ */

/**
 * Medidor de spicy con tres estados que significan cosas distintas:
 *   nivel conocido     → el número
 *   nivel en disputa   → el número + aviso (las fuentes no coinciden)
 *   nivel sin confirmar→ lo dice, no rellena un 3 por su cuenta
 */
function spiceMeter(book, { size = 'md' } = {}) {
  const s = book.spice;
  const cls = size === 'sm' ? 'text-[11px]' : 'text-sm';
  if (s.level == null) {
    return `<span class="${cls} text-stone-500" title="Nadie ha confirmado el nivel todavía">nivel sin consensusar</span>`;
  }
  const door = s.door === 'UNKNOWN' ? '' : ` <span class="text-stone-500">· ${esc(doorById.get(s.door)?.es || '')}</span>`;
  if (s.conflict) {
    return `<span class="${cls} text-gold" title="Las fuentes disponibles no coinciden en el nivel">${PEPPERS[s.level - 1]} ${s.level}/5 <span class="text-stone-500">en disputa</span></span>${door}`;
  }
  const votes = s.votes > 4 ? ` <span class="text-stone-500">· media ${s.mean ?? s.level}</span>` : '';
  return `<span class="${cls} text-gold">${PEPPERS[s.level - 1]} ${s.level}/5</span>${door}${votes}`;
}

function heaBadge(book) {
  const h = heaById.get(book.hea);
  if (!h) return '';
  if (book.hea === 'UNKNOWN') {
    /* El "por confirmar" estaba dos veces, porque el propio final ya se llama
       "Por confirmar": salia "Por confirmar por confirmar" en las 117 tarjetas
       del catálogo, que es donde se lee más. */
    const texto = String(h.plain || h.es).toLowerCase().includes('confirmar') ? esc(h.plain || h.es) : `${esc(h.plain || h.es)} por confirmar`;
    return `<span class="chip rounded-full px-2 py-0.5 text-[10px] text-stone-500" title="${esc(h.gloss)}">${texto}</span>`;
  }
  return `<span class="chip rounded-full px-2 py-0.5 text-[10px] ${book.hea === 'HEA' ? 'text-velvet-300' : 'text-stone-300'}" title="${esc(h.gloss)}">${esc(h.plain || h.es)}</span>`;
}

/**
 * Etiqueta de dos niveles. La frase en castellano es lo que se ve grande y lo
 * que se lee; el término en inglés queda debajo, pequeño y apagado.
 *
 * El criterio: si la persona que lee no sabe qué es «fade to black», tiene que
 * entender la etiqueta igual. Y si sí lo sabe, lo encuentra, porque sigue ahí.
 */
function tag2(id, { href = null, size = 'md', on = false } = {}) {
  const item = tropeById.get(id) || genreById.get(id);
  if (!item) return '';
  const plain = item.plain || item.es;
  const term = item.es;
  const same = String(plain).toLowerCase() === String(term).toLowerCase();
  const cls = `tag2 ${size === 'sm' ? 'tag2-sm' : ''} ${on ? 'tag2-on' : ''}`;
/*
 * Lo que la portada promete y lo que hay. Cada cosa que se nombra aquí tiene
 * que existir de verdad, y tools/revisar-promesas.mjs lo comprueba.
 *
 *   nivel de spicy   sí, cinco páginas, de 1 a 5
 *   trope            sí, una página por trope
 *   cómo acaba       sí, aunque de momento no tiene libros: se rellena con los
 *                    votos de las lectoras, que es el mecanismo previsto
 *
 * QUÉ SE QUITÓ Y POR QUÉ NO VUELVE TODAVÍA
 * -----------------------------------------
 * Aquí decía también "y los avisos que prefieres evitar". Se quitó el 26 de
 * septiembre de 2026 porque no era verdad: no había forma de evitar avisos. No
 * existían las páginas de avisos, el parámetro de evitar no hacía nada y ninguna
 * de las vibras filtraba por ellos.
 *
 * Y no solo faltaba el filtro: faltaba el dato. De 117 libros, 26 tenían
 * algún aviso y 91 no tenían ninguno, que no es lo mismo que no tener avisos,
 * es no saberlo. Con eso, un filtro de "evitar violencia de mafia" habría
 * devuelto cien libros que igual la traen, y quien lo usara para eso se habría
 * llevar el justo contrario de lo que pedía. Un filtro que no funciona es peor
 * que no tener filtro, porque tiene toda la pinta de ser la solución.
 *
 * LA PROMESA VUELVE CUANDO
 * -----------------------
 *   1. Los avisos estén rellenos en los libros, con fuente, no deducidos.
 *   2. Existan las paginas de aviso, una por tipo.
 *   3. El filtro de evitar exista y devuelva solo libros con el dato comprobado.
 *
 * Hasta entonces, aquí no se nombra. Que no se prometa es más honesto que
 * prometerlo a medias.
 */
  const body = `<span class="tag2-plain">${esc(plain)}</span>${same ? '' : `<span class="tag2-term">${esc(term)}</span>`}`;
  if (href) return `<a class="${cls}" href="${href}">${body}</a>`;
  return `<span class="${cls}">${body}</span>`;
}

/**
 * El texto que explica de dónde sale el final, uno por fuente.
 *
 * TRES FUENTES, TRES TEXTOS DISTINTOS
 * ----------------------------------
 *   consensus  lo confirman varias lectoras que lo leyeron
 *   user       lo dice la autora de esta web
 *   (ninguna)   lo declara la editorial
 *
 * Antes solo había dos, y el caso «la editorial» cubría cualquier libro con
 * final puesto. Con tres libros con el final puesto por la dueña de la web, eso
 * significaba decir que lo había dicho Penguin. Que es mentira, y de las que no
 * se ven: el texto es pequeño y gris, y quien lo lee ya ha visto el final.
 *
 * El «user» dice su nombre. Es lo que hace el proyecto entero: lo que está cerca
 * del dato lleva nombre, y lo que no, no. Un dato sin dueño es una opinión de
 * nadie.
 */
/**
 * El texto que explica de dónde sale el nivel de spicy, uno por fuente.
 *
 * CUATRO TEXTOS, NO UNO
 * ----------------------
 * El texto bueno era el que decía «Nadie ha fijado el nivel todavía», y salía
 * siempre que no hubiera votos. Con 30 libros de nivel puesto por una persona y
 * cero votos, esos treinta libros decían que nadie había fijado su nivel, que es
 * falso y se lee justo debajo del número que sí está.
 *
 *   consensus  lo consensusaron las lectoras que lo leyeron y lo votaron
 *   catalog    lo dice la sinopsis oficial o la ficha de la editorial
 *   user       lo dice la autora de esta web
 *   (ninguna)   no hay nivel
 *
 * Que el número esté y el texto diga que no hay nada, es el peor sitio posible
 * para una contradicción: uno se lo cree o no se lo cree, pero no puede
 * arreglarlo, porque no hay ningún sitio donde corregirlo.
 */
function deDondeElSpice(b) {
  const s = b.spice || {};
  const nivel = s.level != null;

  if (s.votes > 0) {
    return `Nivel consensusado por ${s.votes} lector${s.votes === 1 ? '' : 'as'}, media ${s.mean ?? s.level}.`;
  }

  if (nivel && s.source === 'user') {
    return 'El nivel lo puso la autora de esta web, no la editorial. Si lo has leído y te parece otro, <a class="link" href="#lector">vótalo</a> y pasa a ser consensusado.';
  }

  /* Cuando el nivel lo puso la editorial no se dice nada, porque el bloque de
     voto de más abajo ya dice cuántas lectoras hacen falta y cuál va ganando.
     Antes aquí iba «Nivel de la editorial. Si lo has leído y te parece otro,
     vótalo…»: era el mismo texto dos veces en la misma pantalla.

     Ojo con no invertirlo al revés: lo de «nadie ha fijado el nivel» es solo
     para cuando no hay nivel. Si lo puso la editorial SÍ hay nivel, y decir
     eso ahí sería mentir. Por eso el `!nivel` está delante y no después. */
  if (!nivel) {
    return 'Nadie ha fijado el nivel todavía. Si lo has leído, <a class="link" href="#lector">vótalo</a> y aparece con la media.';
  }

  return '';
}
function deDondeElFinal(b) {
  if (b.heaBy?.source === 'consensus') {
    const n = b.heaBy.votes;
    return `<p class="mt-1.5 text-xs leading-5 text-stone-500">El final lo confirmaron ${n} de ${b.heaBy.of} lectoras que lo leyeron, no la editorial. Si a ti te${n === 1 ? ' parece' : ' parecen'} distinto, <a class="link" href="#lector">corrígelo</a>.</p>`;
  }

  if (b.heaBy?.source === 'user') {
    return '<p class="mt-1.5 text-xs leading-5 text-stone-500">El final me lo dijo la autora de esta web, no la editorial. Si lo has leído y te parece otro, <a class="link" href="#lector">corrígelo</a>.</p>';
  }

  if (b.hea && b.hea !== 'UNKNOWN') {
    return '<p class="mt-1.5 text-xs leading-5 text-stone-500">El final lo declaró la editorial.</p>';
  }

  /* Cuando nadie ha dicho cómo acaba no se dice nada. Antes aquí iba «Nadie ha
     dicho todavía cómo acaba. Si lo has leído, dilo», y el bloque de voto de
     más abajo ya enseña el recuento y cuánto falta para que el dato se
     confirme. Decirlo dos veces en la misma pantalla solo hacía que la ficha
     pareciera más vacía de lo que está. */
  return '';
}

function plainWithTerm(item) {
  if (!item) return 'por confirmar';
  const plain = item.plain || item.es;
  const same = String(plain).toLowerCase() === String(item.es).toLowerCase();
  return same ? esc(plain) : `${esc(plain)} <span class="text-xs text-stone-500">${esc(item.es)}</span>`;
}

/**
 * Portada de reserva. El título va entero en tres líneas como máximo y con
 * salto de palabra, porque antes se recortaba y una lectora que no sabe qué
 * libro es no puede ni buscarlo. Va en letra algo menor para que quepa.
 */
function coverPlaceholder(book, className = 'cover') {
  return `<div class="${className} grid place-items-center overflow-hidden p-3" role="img" aria-label="Portada de ${alt(book.title)}: todavía no disponible en esta edición">
  <div class="text-center">
    <p class="font-display text-[0.95rem] leading-[1.15] text-stone-300 [overflow-wrap:anywhere] [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:3]">${esc(book.title)}</p>
    <p class="mt-1.5 text-[9px] uppercase tracking-[0.18em] text-stone-600">portada pendiente</p>
  </div>
</div>`;
}

/**
 * Toda ruta de portada sale de data/books.json y se escribe sin la barra
 * inicial, porque ahí es más cómodo de leer. Pero en una ficha, que vive en
 * /libro/<id>/, una ruta sin barra se pide a /libro/<id>/assets/... y no
 * existe. El navegador acaba probando los tres candidatos del srcset más el
 * src, cuatro 404 por imagen, y la página parece lentísima.
 *
 * Aquí se normaliza una vez. Mejor normalizar que corregir el JSON a mano:
 * así ningún libro futuro puede volver a traerla mal.
 */
const assetUrl = (p) => (!p ? p : p.startsWith('/') ? p : `/${p}`);

/* ══════════════════════════════════════ enlaces de compra ═══ */

const AFF = cfg.affiliate || {};

/*
 * Qué enlaces cuentan como de Amazon, y cuáles no.
 *
 * Amazon España no paga por las páginas de amazon.com, así que el enlace de
 * compra tiene que ser de .es y el identificador va ahí. Si la ficha solo tiene
 * un enlace de .com, no se toca: prefiero que una lectora vaya a la página
 * neutral sin comisión a que se le mande a un sitio que no paga.
 *
 * LO QUE NO LLEVA ETIQUETA, Y POR QUÉ
 * ------------------------------------
 * Las fuentes. En el bloque "De dónde salen estos datos" hay cuatro enlaces a
 * amazon.com que son la sinopsis oficial, y ahí no se pone el tag.
 *
 * Se puso una vez por error, al pensar que era un enlace de compra que se
 * había quedado fuera, y estuvo a punto de quedarse: cuatro enlaces con
 * comisión que no son de compra. El bloque de fuentes es donde la lectora va a
 * mirar de dónde ha salido lo que le estás contando. Cobrar por eso es cobrar
 * por citar, y la diferencia entre un enlace de recomendación y un enlace de
 * fuente es justo la diferencia entre esto y una tienda.
 *
 * El identificador va solo en buyBlock, y buyBlock va al final de la ficha.
 * Ni una cosa ni otra.
 */
const esDeAmazon = (u) => /amazon\.(es|com)/i.test(u);

/**
 * El origen de la función de contacto, para la política de seguridad.
 *
 * POR QUÉ ESTÁ EN connect-src Y NO EN DEFAULT-SRC
 * ------------------------------------------------
 * Porque `connect-src` es lo que decide si el navegador deja hacer un `fetch`. Y
 * el 26 de septiembre de 2026 pasó justo eso: la política llevaba
 *
 *     connect-src 'self' https://*.supabase.co wss://*.supabase.co
 *
 * sin la función de contacto, así que el navegador bloqueaba el envío antes de
 * que saliera. Lo que se veía en la página era un «Failed to fetch» sin más, y
 * el plan B se abría sin decir por qué. Dos cosas lo escondían: que con curl y
 * con node la llamada funcionaba a la primera —las políticas son del navegador,
 * no de la red— y que la función sí se podía abrir en una pestaña, porque
 * connect-src no gobierna la navegación, solo el fetch.
 *
 * El fallo de fondo era que la dirección de la función vivía escrita en un solo
 * sitio, src/contacto.js, y la política no se enteraba. Por eso ahora sale de las
 * dos: el sitio la usa para el fetch y el generador la usa para la cabecera. Si
 * algún día cambia, se cambian las dos, y donde se escribe la dirección en
 * src/contacto.js hay un comentario que lo dice.
 */
const CONTACT_ORIGIN = 'https://velvet-contacto.taniaalgcuenc.workers.dev';

/** Le pone el identificador de afiliado a un enlace de Amazon, y solo a ese. */
function tagged(url) {
  if (!AFF.enabled || !AFF.tag) return url;
  if (!esDeAmazon(url)) return url;
  return url + (url.includes('?') ? '&' : '?') + 'tag=' + encodeURIComponent(AFF.tag);
}

/**
 * El bloque de compra, al final de la ficha y nunca dentro de la sinopsis.
 *
 * Por qué al final y por qué separado: si el enlace aparece entre el texto que
 * recomienda el libro, la recomendación se lee como compra disfrazada. Al
 * final, separado, con lo que se sabe de la historia antes de llegar, la
 * diferencia se nota.
 *
 * Con affiliate.enabled en false no se pinta nada. Así se puede dejar el
 * mecanismo montado sin que haya ni un enlace a Amazon en la web.
 */
function buyBlock(b) {
  const enlaces = (b.buy || []).map((l) => ({ ...l, href: tagged(l.url) }));

  /*
   * Amazon admite búsquedas por título y autora, y no hace falta ISBN. Antes
   * solo ponía enlace a los libros con ISBN, y eso dejaba fuera a 51 de 80: la
   * mayoría del catálogo se quedaba sin una forma de comprar, que es
   * justo lo contrario de lo que sirve.
   *
   * Con el ISBN es una búsqueda exacta, así que va primero. Sin ISBN se busca
   * por título y autora, que es lo bastante específico para no meter un libro
   * equivocado en medio de otros cuatro.
   */
  if (AFF.enabled && AFF.tag) {
    const etiqueta = `tag=${encodeURIComponent(AFF.tag)}`;
    const isbn = b.publication?.isbn13;
    // La condición es «no hay enlace a Amazon», no «no hay enlaces». Cinco
    // libros ya tenían un enlace a la web de la autora, y con la otra condición
    // se quedaban sin Amazon: bastaba con que la lista no estuviera vacía.
    if (!enlaces.some((l) => esDeAmazon(l.href))) {
      const donde = isbn ? isbn : `${b.title} ${b.authorNames.join(' ')}`.trim();
      enlaces.push({ label: 'Buscar en Amazon', href: `https://www.amazon.es/s?k=${encodeURIComponent(donde)}&${etiqueta}` });
    }
  }
  if (!enlaces.length) return '';

  /* El aviso de que hay comisión se quitó de aquí el 26 de septiembre de 2026.
     El identificador de afiliado sigue puesto en los enlaces y los botones
     siguen con rel="sponsored", que es lo que leen los buscadores; lo que se
     quitó fue el párrafo que lo explicaba. La parte de buyBlock que se queda
     es deliberadamente muda: si algún día hay que volver a decirlo, se
     devuelve aquí un <p> con el texto, y solo si hay comisión. */
  return `<section class="mt-10" aria-labelledby="comprar-title">
  <h2 id="comprar-title" class="text-xs font-semibold uppercase tracking-[.25em] text-gold">Si te apetece tenerlo</h2>
  <div class="mt-3 flex flex-wrap gap-2">${enlaces
    .map((l) => `<a class="btn${esDeAmazon(l.href) ? ' btn-amazon' : ''}" href="${esc(l.href)}" rel="nofollow noopener sponsored" target="_blank">${esc(l.label)}</a>`)
    .join('')}</div>
</section>`;
}

/**
 * Lo que todavía no sabemos de un libro, dicho como se lo dirías a una persona.
 *
 * Antes esto imprimía los nombres de los campos de la base de datos: «Pendiente:
 * publication, synopsis, hea, cw, door, protagonists, setting». Eso son nombres
 * internos, en inglés, a la vista de quien lee, y encima parece un fallo. Es
 * justo lo contrario de lo que hace esta web: aquí la jerga no manda, y cuando
 * una lectora ve «door» no sabe qué es ni le sirve de nada.
 *
 * Después se quitó el mapa de campos, que ya era un avance, pero seguía siendo
 * una lista: «De este libro aún no tenemos el número de páginas, cómo acaba, si
 * las escenas se describen, los avisos de contenido y dónde transcurre». Cinco
 * cosas, y solo una puede ser la que le interesa a quien está mirando. Las
 * otras cuatro son ruido, y el ruido hace que la quinta no se lea.
 *
 * Así que no se enumera nada. El título ya dice que no lo sabemos todo, y lo
 * único que hace falta es el sitio donde dejarlo. Una frase.
 */
function frasePendiente(b) {
  const faltan = (b.verify || []).length;
  if (!faltan) return '';

  return `<section class="mt-10" aria-labelledby="pendiente-title">
  <h2 id="pendiente-title" class="text-xs font-semibold uppercase tracking-[.25em] text-gold">Lo que todavía no sabemos</h2>
  <p class="mt-2 text-xs leading-5 text-stone-500">Si lo has leído, <a class="link" href="#lector">déjalo aquí</a> y lo ponemos.</p>
</section>`;
}

/**
 * El nombre de un sitio para ponerlo como enlace, en vez de la dirección entera.
 *
 * Antes el enlace era la URL cruda, y una línea de cuarenta caracteres de
 * casadellibro.com no le dice nada a quien lee. Ahora es «Ficha en Casa del
 * Libro», que dice lo mismo y se lee. La dirección sigue estando ahí, en el
 * enlace, para quien quiera copiarla.
 */
const NOMBRES_FUENTE = [
  [/casadellibro/i, 'Ficha en Casa del Libro'],
  [/penglibr|penguinlibros/i, 'Ficha en Penguin Libros'],
  [/penguin/i, 'Ficha en Penguin Libros'],
  [/openlibrary/i, 'Ficha en Open Library'],
  [/google.*books|books\.google/i, 'Ficha en Google Books'],
  [/infobae/i, 'Prensa: Infobae'],
  [/abc\.es/i, 'Prensa: ABC'],
  [/elespanol/i, 'Prensa: El Español'],
  [/audible/i, 'Ficha en Audible'],
  [/valledelguadalhorce/i, 'Biblioteca del Valle del Guadalhorce'],
  [/librorecomendable|kmeleono|librosdes/i, 'Guía de lectura'],
  [/benjaminfranklin/i, 'Ficha de la librería'],
  [/wikipedia/i, 'Wikipedia'],
  [/editorial/i, 'Ficha de la editorial'],
  [/^https?:\/\//i, 'Enlace'],
];

function nombreDeFuente(url, campo) {
  for (const [re, nombre] of NOMBRES_FUENTE) if (re.test(url)) return nombre;
  // Sin nombre conocido, se intenta con el dominio sin el «www».
  const dominio = url.replace(/^https?:\/\//, '').split('/')[0].replace(/^www\./, '');
  return dominio || campo;
}

function fuentesYPendientes(b, sources) {
  const pendiente = frasePendiente(b);
  if (!sources.length) return pendiente;
  return `<section class="mt-10" aria-labelledby="fuentes-title">
  <h2 id="fuentes-title" class="text-xs font-semibold uppercase tracking-[.25em] text-gold">De dónde salen estos datos</h2>
  <ul class="mt-2 space-y-1.5 text-xs leading-5 text-stone-500">${sources
    .map(
      (s) =>
        `<li>${esc(s.field)}: <a class="link" href="${esc(s.url)}" rel="noopener nofollow" target="_blank">${esc(
          nombreDeFuente(s.url, s.field),
        )}</a></li>`,
    )
    .join('')}</ul>
</section>${pendiente}`;
}

function coverImg(book, { sizes, eager = false, className = 'cover' } = {}) {
  const raw = book.cover?.sizes;
  if (!raw) return coverPlaceholder(book, className);
  const s = Object.fromEntries(Object.entries(raw).map(([w, p]) => [w, assetUrl(p)]));
  const candidatos = [s['240'], s['480'], s['960']].filter(Boolean);
  const srcset = candidatos.map((f) => `${f} ${f.match(/-(\d+)\.webp$/)?.[1]}w`).join(', ');
  return `<img class="${className}" src="${s['480'] || s['240']}" srcset="${srcset}" sizes="${sizes}" width="${book.cover.width || 2}" height="${book.cover.height || 3}" alt="Portada de ${alt(book.title)}" ${eager ? 'loading="eager" fetchpriority="high"' : 'loading="lazy" decoding="async"'}>`;
}

/**
 * La etiqueta de Kindle Unlimited.
 *
 * Es un dato que caduca: los libros entran y salen del programa de Amazon, y
 * por eso lleva al lado la fecha de la última revisión. Ponerla sin fecha sería
 * una afirmación con aire de permanente sobre algo que cambia solo, que es
 * justo como se cuelan las cosas que un día ya no son verdad.
 */
function kuBadge(b, { small = false } = {}) {
  if (!b.kindleUnlimited) return '';
  const cuando = b.kindleUnlimitedCheckedAt ? ` Revisado el ${b.kindleUnlimitedCheckedAt}.` : '';
  const tam = small ? 'text-[10px]' : 'text-[11px]';
  return `<span class="inline-flex items-center rounded-full border border-velvet-500/40 bg-velvet-800/20 px-2 py-0.5 ${tam} text-velvet-200" title="Incluido en el programa Kindle Unlimited de Amazon.${esc(cuando)} Amazon lo cambia por su cuenta, así que esta lista se revisa a mano.">Incluido en Kindle Unlimited</span>`;
}

function bookCard(book, { eager = false, delay = 0 } = {}) {
  const href = `/libro/${book.id}/`;
  const tags = [...book.tropes, ...book.genres].slice(0, 3);
  return `<article class="card rise overflow-hidden rounded-2xl border border-white/10 bg-white/[.035] p-2" style="animation-delay:${delay}ms">
<div class="relative overflow-hidden rounded-xl">
<a class="block" href="${href}" tabindex="-1" aria-hidden="true">${coverImg(book, { sizes: '(min-width:1024px) 21vw, (min-width:640px) 30vw, 45vw', eager })}</a>
${book.status === 'upcoming' ? '<span class="absolute left-2 top-2 rounded-full bg-gold px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-ink">Próximamente</span>' : ''}
<span class="absolute right-2 top-2 rounded-full bg-ink/85 px-2 py-1 backdrop-blur">${spiceMeter(book, { size: 'sm' })}</span>
</div>
<div class="px-1 pb-1 pt-3">
<p class="line-clamp-1 text-[11px] uppercase tracking-wider text-velvet-400">${book.authorNames
    .map((n, i) => `<a class="transition hover:text-velvet-300" href="/autora/${i === 0 ? book.author : book.coAuthors[i - 1]}/">${esc(n)}</a>`)
    .join('<span class="text-stone-600"> &amp; </span>')}</p>
<h3 class="mt-1 line-clamp-2 min-h-[2.7rem] font-display text-lg leading-tight text-stone-100"><a class="transition hover:text-velvet-300" href="${href}">${esc(book.title)}</a></h3>
<div class="mt-2 flex min-h-5 flex-wrap items-center gap-1">${heaBadge(book)}${kuBadge(book, { small: true })}</div>
<div class="mt-2 flex min-h-10 flex-col items-start gap-1">${tags
    .map((t) => tag2(t, { size: 'sm', href: `/${tropeById.has(t) ? 'trope' : 'genero'}/${t}/` }))
    .join('')}</div>
</div>
</article>`;
}

function grid(list, { eagerFirst = false } = {}) {
  if (!list.length) {
    return `<div class="rounded-2xl border border-dashed border-white/15 py-16 text-center"><p class="text-stone-400">Aquí todavía no hay nada.</p></div>`;
  }
  return `<div class="grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">${list
    .map((b, i) => bookCard(b, { eager: eagerFirst && i < 4, delay: Math.min(i * 35, 300) }))
    .join('')}</div>`;
}

/* ═══════════════════════════════════════════════════════════ layout ═══ */

function layout({ title, description, path, body, schema = null, ogImage, noindex = false, head = '' }) {
  const canonical = url(path);
  const og = ogImage || '/assets/og/velvet-pages.jpg';
  return `<!DOCTYPE html>
<html lang="${cfg.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${canonical}">
<meta name="robots" content="${noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'}">
<meta name="theme-color" content="${cfg.themeColor}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(cfg.siteName)}">
<meta property="og:locale" content="${cfg.locale}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${url(og)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${url(og)}">
<link rel="icon" href="/favicon.png" type="image/png" sizes="64x64">
<link rel="alternate icon" href="/assets/icons/favicon-32.png" sizes="32x32">
<link rel="apple-touch-icon" href="/assets/icons/apple-touch-icon.png">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="sitemap" type="application/xml" href="/sitemap.xml">
<link rel="stylesheet" href="/assets/${ASSETS.css}">
${cfg.supabase?.enabled && cfg.supabase.url ? `<script>window.VP_SUPABASE=${JSON.stringify({ url: cfg.supabase.url, anonKey: cfg.supabase.anonKey })}</script>` : ''}
${schema ? jsonLd(schema) : ''}${head}
</head>
<body class="min-h-screen text-stone-100 grain">
<a href="#contenido" class="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-velvet-600 focus:px-4 focus:py-2">Saltar al contenido</a>

<header class="site-header sticky top-0 z-40 border-b border-white/10 bg-ink/85 backdrop-blur-xl">
<div class="mx-auto flex max-w-7xl items-center justify-between gap-0.5 px-2 py-1.5 sm:gap-3 sm:px-6 sm:py-3 lg:px-8">
<a href="/" class="flex shrink-0 items-center gap-2" aria-label="${esc(cfg.siteName)}, inicio">
<img src="/assets/icons/mark-128.png" alt="" width="36" height="36" class="h-8 w-8 sm:h-9 sm:w-9">
<span class="hidden font-display text-lg tracking-wide sm:inline">${esc(cfg.siteName)}</span>
</a>
<nav class="hidden items-center gap-6 text-sm text-stone-400 md:flex" aria-label="Navegación principal">
${cfg.nav.map((n) => `<a class="transition hover:text-stone-100" href="${n.href}">${esc(n.label)}</a>`).join('')}
</nav>
<div class="flex items-center gap-0.5 sm:gap-2">
<a href="/#estanteria" class="btn btn-ghost !px-2 sm:!px-3.5" aria-label="Mi estantería" title="Mi estantería">${ICON.book}<span class="hidden sm:inline">Mi estantería</span></a>
<button id="menu-toggle" class="btn btn-primary !px-3 sm:!px-3.5 md:hidden" aria-label="Abrir menú" aria-expanded="false" aria-controls="mobile-menu">
<svg class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" d="M4 6h16M4 12h16M4 18h16"/></svg>
<span class="ml-1.5 text-sm">Menú</span>
</button>
</div>
</div>
<nav id="mobile-menu" class="hidden border-t border-white/10 bg-ink/95 md:hidden" aria-label="Navegación móvil">
<div class="mx-auto max-w-md px-3 py-2 sm:px-6">
${cfg.nav.map((n) => `<a class="block py-2.5 text-sm text-stone-300 transition hover:text-white" href="${n.href}">${esc(n.label)}</a>`).join('')}
</div>
</nav>
</header>

<main id="contenido">
${body}
</main>

<footer class="mt-24 border-t border-white/10 bg-ink-2/50">
<div class="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
<div class="grid gap-10 md:grid-cols-[1.5fr_1fr_1fr]">
<div>
<div class="flex items-center gap-2.5">
<img src="/assets/icons/mark-128.png" alt="" width="32" height="32" class="h-8 w-8">
<span class="font-display text-lg">${esc(cfg.siteName)}</span>
</div>
<p class="mt-3 max-w-sm text-sm leading-6 text-stone-400">${esc(cfg.shortDescription)}</p>
<p class="mt-4 text-xs text-stone-500">${esc(cfg.credit)} <a class="link" href="/quien-soy/">Quién soy</a></p>
</div>
<nav aria-label="Catálogo">
<h2 class="text-xs font-semibold uppercase tracking-widest text-gold">Catálogo</h2>
<ul class="mt-3 space-y-2 text-sm">
<li><a class="text-stone-400 transition hover:text-white" href="/libros/">Todos los libros</a></li>
<li><a class="text-stone-400 transition hover:text-white" href="/autoras/">Autoras</a></li>
<li><a class="text-stone-400 transition hover:text-white" href="/generos/">Géneros</a></li>
<li><a class="text-stone-400 transition hover:text-white" href="/spicy/">Niveles de spicy</a></li>
<li><a class="text-stone-400 transition hover:text-white" href="/glosario/">Qué es cada trope</a></li>
</ul>
</nav>
<nav aria-label="La web">
<h2 class="text-xs font-semibold uppercase tracking-widest text-gold">La web</h2>
<ul class="mt-3 space-y-2 text-sm">
<li><a class="text-stone-400 transition hover:text-white" href="/privacidad/">Privacidad</a></li>
<li><a class="text-stone-400 transition hover:text-white" href="/cookies/">Cookies</a></li>
<li><a class="text-stone-400 transition hover:text-white" href="/terminos/">Condiciones</a></li>
<li><a class="text-stone-400 transition hover:text-white" href="/portadas/">De dónde salen las portadas</a></li>
<li><a class="text-stone-400 transition hover:text-white" href="/contacto/">Contacto y propuesta de libro</a></li>
</ul>
</nav>
</div>
<p class="mt-10 border-t border-white/10 pt-6 text-xs text-stone-600">${books.length} libros · ${authors.length} autoras · revisado el ${TODAY}</p>
<p class="mt-2 text-xs text-stone-700">Participamos en el Programa de Afiliados de Amazon. Si compras desde nuestros enlaces, podemos recibir una comisión sin coste adicional para ti.</p>
</div>
</footer>

<script src="/assets/${ASSETS.js}" defer></script>
${cfg.supabase?.enabled ? '<script src="/assets/community.js" defer></script>' : ''}
</body>
</html>`;
}

const CRUMBS = (items) => `
<nav aria-label="Migas de pan" class="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
<ol class="flex flex-wrap items-center gap-2 text-xs text-stone-500">
<li><a class="transition hover:text-stone-300" href="/">Inicio</a></li>
${items.map((it, i) => `<li aria-hidden="true" class="text-stone-700">/</li><li${i === items.length - 1 ? ' aria-current="page"' : ''}><span class="${i === items.length - 1 ? 'text-stone-300' : ''}">${esc(it.label)}</span></li>`).join('')}
</ol>
</nav>`;

const cardGrid = (list, title) => `<section class="mt-16">
<p class="text-xs uppercase tracking-[.25em] text-velvet-400">${esc(title.eyebrow)}</p>
<h2 class="mt-2 font-display text-3xl">${esc(title.heading)}</h2>
${title.intro ? `<p class="mt-2 max-w-2xl text-sm text-stone-400">${title.intro}</p>` : ''}
<div class="mt-6">${grid(list)}</div>
</section>`;

/* ═════════════════════════════════════════════════════════ portada ═══ */

function homePage() {
  /*
   * Solo se muestran los atajos que tienen libros. Las páginas de índice solo
   * se generan a partir de un mínimo, y sin este filtro la portada ofrecía
   * atajos que no llevaban a ninguna parte: un enlace a un 404. Peor todavía
   * con reglas nuevas: mientras no haya niveles votados, los atajos que dependen
   * del nivel se quedan vacíos, y es mejor que no aparezcan.
   */
  const vibeCards = vibesDoc.vibes
    .filter((v) => applyVibeFilters(books, v.filters).length >= cfg.minBooksForIndex)
    .map(
      (v) => `<a class="card flex min-h-[5rem] flex-col justify-center rounded-2xl border border-white/10 bg-white/[.035] px-4 py-3" href="/vibe/${v.id}/"><span class="text-sm text-stone-100">${esc(v.es)}</span><span class="mt-1 line-clamp-2 text-xs leading-5 text-stone-500">${esc(v.prompt)}</span></a>`,
    )
    .join('');

  /* Los tres grupos de filtros son excluyentes entre si: solo uno puede estar
     puesto a la vez. Antes los generos eran enlaces a su pagina y el de "como
     acaba" tambien, de modo que cada clic se llevaba por delante lo que hubiera
     delante. Ella lo pidio el 26 de septiembre de 2026: pulsar una cosa y luego
     otra tiene que vaciar la anterior, porque lo que quiere es mirar una cosa,
     no tres a la vez.

     Los de arriba son botones y no enlaces por eso. Sin JavaScript no hay
     filtro, pero tampoco hay combinacion que deshacer: se ve el catalogo entero
     y estan las paginas de cada genero, que para eso estan. */
  const genreChips = usedGenres
    .map(
      (g) =>
        `<button type="button" class="tag2" data-genero="${g.id}" aria-pressed="false" title="${esc(genreById.get(g.id)?.gloss || '')}"><span class="tag2-plain">${esc(genreById.get(g.id)?.plain || g.es)}</span><span class="tag2-term">${esc(g.es)}</span><span class="ml-1 text-stone-600">${genreCounts.get(g.id)}</span></button>`,
    )
    .join('');

  /* El botón lleva h.id y no h.es, que es lo que va en el catálogo. Con
     h.es, el de "final abierto" salía data-hea="Abierto" y el de "por
     confirmar" data-hea="Por confirmar", y ninguno de los dos coincidía con el
     OPEN y el UNKNOWN del catálogo: se pulsaban y no filtraban nada, en
     silencio, porque un botón que no hace nada no da error. Lo pilló
     tools/prueba-filtros.mjs. */
  const heaChips = taxonomy.hea
    .map(
      (h) =>
        `<button type="button" class="tag2" data-hea="${esc(h.id)}" aria-pressed="false" title="${esc(h.gloss)}"><span class="tag2-plain">${esc(h.plain || h.es)}</span>${String(h.plain || h.es).toLowerCase() === h.es.toLowerCase() ? '' : `<span class="tag2-term">${esc(h.es)}</span>`}</button>`,
    )
    .join('');

  const spicyFilters = [
    `<button type="button" class="chip chip-on min-h-10 rounded-full px-3 text-xs" data-spicy="all" aria-pressed="true">Todos <span data-spicy-count="all" class="text-stone-600"></span></button>`,
    ...[1, 2, 3, 4, 5].map(
      (n) => `<button type="button" class="chip min-h-10 shrink-0 rounded-full px-3 text-xs transition hover:border-velvet-400" data-spicy="${n}" aria-pressed="false" aria-label="Nivel ${n} de 5">${PEPPERS[n - 1]} <span data-spicy-count="${n}" class="text-stone-600"></span></button>`,
    ),
    `<button type="button" class="chip min-h-10 shrink-0 rounded-full px-3 text-xs transition hover:border-velvet-400" data-spicy="unknown" aria-pressed="false">Sin consensusar <span data-spicy-count="unknown" class="text-stone-600"></span></button>`,
  ].join('');

  const body = `
<section class="mx-auto max-w-7xl px-4 pt-12 sm:px-6 lg:px-14 lg:pt-20">
<div class="grid items-end gap-8 lg:grid-cols-[1fr_auto]">
<div class="rise max-w-2xl">
<p class="mb-4 text-xs font-semibold uppercase tracking-[.3em] text-gold">${esc(cfg.tagline)}</p>
<h1 class="font-display text-4xl leading-[1.03] text-stone-50 sm:text-6xl">¿Qué te apetece<br><em class="text-velvet-400">leer ahora?</em></h1>
<p class="mt-5 max-w-lg text-sm leading-6 text-stone-400">Filtra por nivel de spicy, trope, género o por qué te apetece. Organiza tu estantería como quieras y aporta lo que te apetezca.</p>
<div class="mt-7 flex flex-wrap gap-3">
<a href="#catalogo" class="btn btn-primary">${ICON.search}Buscar libro</a>
<a href="/glosario/" class="btn btn-ghost">No sé qué es un trope</a>
</div>
</div>
<dl class="grid grid-cols-3 gap-3 border-y border-white/10 py-4 text-center lg:min-w-[21rem]">
<div><dd class="font-display text-2xl text-stone-100">${books.length}</dd><dt class="text-[10px] uppercase tracking-widest text-stone-500">libros</dt></div>
<div><dd class="font-display text-2xl text-stone-100">${authors.length}</dd><dt class="text-[10px] uppercase tracking-widest text-stone-500">autoras</dt></div>
<div><dd class="font-display text-2xl text-stone-100">${usedTropes.length}</dd><dt class="text-[10px] uppercase tracking-widest text-stone-500">tropes</dt></div>
</dl>
</div>
</section>

<section class="mx-auto mt-16 max-w-7xl px-4 sm:px-6 lg:px-8" aria-labelledby="vibes-title">
<div class="flex flex-wrap items-end justify-between gap-3">
<div><p class="text-xs uppercase tracking-[.25em] text-velvet-400">Atajos</p><h2 id="vibes-title" class="mt-2 font-display text-3xl">Lo que me apetece hoy</h2></div>
<p class="max-w-sm text-xs leading-5 text-stone-500">Para cuando sabes qué quieres pero no sabrías escribirlo en un filtro.</p>
</div>
<div class="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">${vibeCards}</div>
</section>

<section id="catalogo" class="mx-auto mt-16 max-w-7xl scroll-mt-20 px-4 sm:px-6 lg:px-8" aria-labelledby="catalogo-title">
<div class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
<div><p class="text-xs uppercase tracking-[.25em] text-velvet-400">El catálogo</p><h2 id="catalogo-title" class="mt-2 font-display text-3xl">Filtra a tu gusto</h2></div>
<div class="relative w-full sm:w-72">
<span class="pointer-events-none absolute left-3 top-3.5 text-stone-500">${ICON.search}</span>
<label for="q" class="sr-only">Buscar por título, autora, trope o ISBN</label>
<input id="q" type="search" autocomplete="off" placeholder="Título, autora, trope…" class="min-h-11 w-full rounded-xl border border-white/10 bg-white/5 pl-10 pr-4 text-sm text-stone-100 outline-none transition placeholder:text-stone-600 focus:border-velvet-500">
</div>
</div>

<div class="mt-6 space-y-4">
    <p class="text-xs leading-5 text-stone-500">Elige uno. Al pulsar otro, este se apaga.</p>
    <div>
      <p class="mb-2 text-xs uppercase tracking-widest text-stone-500">Nivel de spicy</p>
      <div class="flex flex-wrap gap-2" role="group" aria-label="Filtrar por nivel de spicy">${spicyFilters}</div>
    </div>
    <div>
      <p class="mb-2 text-xs uppercase tracking-widest text-stone-500">Género</p>
      <div class="flex flex-wrap gap-2" role="group" aria-label="Filtrar por género">${genreChips}</div>
    </div>
    <div>
      <p class="mb-2 text-xs uppercase tracking-widest text-stone-500">Cómo acaba</p>
      <div class="flex flex-wrap gap-2" role="group" aria-label="Filtrar por cómo acaba">${heaChips}</div>
    </div>
    </div>

<div class="mt-6 flex flex-wrap items-center justify-between gap-3">
<p id="result-count" class="text-xs text-stone-500" role="status" aria-live="polite">${books.length} libros</p>
<p id="filtro-activo" class="hidden text-xs text-velvet-300"></p>
<button type="button" id="clear-filters" class="hidden min-h-9 rounded-full border border-white/15 px-3 text-xs text-stone-400 transition hover:border-velvet-400 hover:text-white">Quitar filtros</button>
</div>

<div id="grid" data-catalog>${grid(books, { eagerFirst: true })}</div>
<div id="grid-empty" class="hidden rounded-2xl border border-dashed border-white/15 py-16 text-center">
<p class="text-stone-400">Aquí no hay nada todavía.</p>
<p class="mt-2 text-xs text-stone-500">Es lo que pasa con los finales: de momento no hay ningún libro confirmado. Si has leído alguno y sabes cómo acaba, <a class="link" href="/contacto/">dínoslo</a>.</p>
</div>
<noscript><p class="mt-6 text-sm text-stone-500">El buscador necesita JavaScript. Tienes <a class="link" href="/libros/">la lista completa aquí</a>.</p></noscript>
</section>

<section class="mx-auto mt-20 max-w-7xl px-4 sm:px-6 lg:px-8" aria-labelledby="recientes-title">
<div class="flex flex-wrap items-end justify-between gap-3">
<div><p class="text-xs uppercase tracking-[.25em] text-velvet-400">Recién llegados</p><h2 id="recientes-title" class="mt-2 font-display text-3xl">Añadidos hace poco</h2></div>
<a class="inline-flex items-center gap-1 text-xs text-stone-400 transition hover:text-white" href="/libros/">Ver los ${books.length} libros ${ICON.chevron}</a>
</div>
<div class="mt-6">${grid(RECENT.slice(0, 4))}</div>
</section>

<section class="mx-auto mt-20 max-w-7xl px-4 sm:px-6 lg:px-8" aria-labelledby="glosario-title">
<div class="rounded-3xl border border-white/10 bg-white/[.03] p-6 sm:p-10">
<p class="text-xs uppercase tracking-[.25em] text-velvet-400">Glosario</p>
<h2 id="glosario-title" class="mt-2 font-display text-3xl">Qué significa cada trope</h2>
<p class="mt-3 max-w-2xl text-sm leading-6 text-stone-400">No todas las autoras usan los términos igual, así que aquí va lo que significan en general. Cuando un libro usa uno, su ficha lo enlaza.</p>
<div class="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
${usedTropes.slice(0, 6).map((t) => `<a class="card rounded-2xl border border-white/10 p-4" href="/trope/${t.id}/"><h3 class="text-sm font-semibold text-stone-100">${esc(t.plain || t.es)} <span class="text-[10px] font-normal text-stone-500">${esc(t.es)}</span></h3><p class="mt-1.5 line-clamp-3 text-xs leading-5 text-stone-500">${esc(t.gloss)}</p><p class="mt-2 text-[10px] text-velvet-400">${tropeCounts.get(t.id)} libros</p></a>`).join('')}
</div>
<a href="/glosario/" class="btn btn-ghost mt-6">Ver el glosario entero</a>
</div>
</section>

<section class="mx-auto mt-20 max-w-7xl px-4 sm:px-6 lg:px-8" aria-labelledby="autoras-title">
<div class="flex flex-wrap items-end justify-between gap-3">
<div><p class="text-xs uppercase tracking-[.25em] text-velvet-400">Autoras</p><h2 id="autoras-title" class="mt-2 font-display text-3xl">Quién escribe lo que lees</h2></div>
<a class="inline-flex items-center gap-1 text-xs text-stone-400 transition hover:text-white" href="/autoras/">Todas ${ICON.chevron}</a>
</div>
<div class="mt-6 flex flex-wrap gap-2">
${authors.map((a) => `<a class="chip min-h-10 rounded-full px-4 text-xs text-stone-300 transition hover:border-velvet-500" href="/autora/${a.id}/">${esc(a.name)} <span class="text-stone-600">${a.count}</span></a>`).join('')}
</div>
</section>

<section id="estanteria" class="mx-auto mt-20 max-w-7xl scroll-mt-20 px-4 sm:px-6 lg:px-8" aria-labelledby="estanteria-title">
<div class="flex flex-wrap items-end justify-between gap-3">
<div>
<p class="text-xs uppercase tracking-[.25em] text-velvet-400">Tu espacio</p>
<h2 id="estanteria-title" class="mt-2 font-display text-3xl">Mi estantería</h2>
<p class="mt-2 max-w-xl text-sm leading-6 text-stone-500">Se guarda en este navegador. Sin cuentas, sin registro, y nada sale de tu dispositivo.</p>
</div>
<button type="button" id="export-shelf" class="btn btn-ghost">${ICON.download}<span class="hidden sm:inline">Exportar</span></button>
</div>
<div class="mt-6 flex gap-5 overflow-x-auto border-b border-white/10 no-scrollbar" role="tablist" aria-label="Estado de lectura">
${[['want', 'Por leer'], ['reading', 'Leyendo'], ['read', 'Leídos'], ['favorites', 'Favoritos'], ['dnf', 'Lo dejé']]
  .map(([id, label], i) => `<button type="button" role="tab" class="shelf-tab shrink-0 border-b-2 pb-3 text-sm transition ${i === 0 ? 'border-velvet-500 text-stone-100' : 'border-transparent text-stone-500 hover:text-stone-300'}" data-shelf="${id}" aria-selected="${i === 0}">${label} <span class="shelf-count ml-1 text-stone-500" data-count="${id}">0</span></button>`)
  .join('')}
</div>
<div id="shelf-panel" class="mt-6" role="tabpanel" aria-live="polite"></div>
</section>

<section class="mx-auto mt-20 max-w-7xl px-4 sm:px-6 lg:px-8">
<div class="rounded-3xl border border-gold/25 bg-gradient-to-br from-[#2a1520] to-[#150f16] p-6 sm:p-10">
<h2 class="font-display text-3xl">¿Conoces más títulos interesantes?</h2>
<p class="mt-3 max-w-2xl text-sm leading-6 text-stone-300">Se decide por lo que lee la gente. Dime título y ISBN y, en cuanto pueda, lo miro para añadirlo.</p>
<a class="btn btn-primary mt-6" href="/contacto/">Proponer un libro</a>
</div>
</section>`;

  return layout({
    title: `${cfg.siteName} — ${cfg.tagline}`,
    description: cfg.description,
    path: '/',
    schema: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebSite',
          name: cfg.siteName,
          url: `${SITE}/`,
          description: cfg.description,
          inLanguage: 'es-ES',
          potentialAction: {
            '@type': 'SearchAction',
            target: { '@type': 'EntryPoint', urlTemplate: `${SITE}/libros/?q={search_term_string}` },
            'query-input': 'required name=search_term_string',
          },
        },
        {
          '@type': 'ItemList',
          name: 'Catálogo de libros',
          numberOfItems: books.length,
          itemListElement: books.map((b, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            url: url(`/libro/${b.id}/`),
            name: b.title,
          })),
        },
      ],
    },
    body,
  });
}

/* ═══════════════════════════════════════════════════ ficha de libro ═══ */

function overlapScore(a, b) {
  let score = 0;
  score += a.tropes.filter((t) => b.tropes.includes(t)).length * 3;
  score += a.genres.filter((g) => b.genres.includes(g)).length * 2;
  if (a.author === b.author) score += 5;
  if (a.series?.name && a.series.name === b.series?.name) score += 4;
  if (a.spice.level != null && b.spice.level != null) score -= Math.abs(a.spice.level - b.spice.level) * 2;
  if (a.hea !== 'UNKNOWN' && b.hea !== 'UNKNOWN' && a.hea === b.hea) score += 2;
  return score;
}

const spicePlain = (b) =>
  b.spice.level != null
    ? `Nivel spicy ${b.spice.level}/5, ${(doorById.get(b.spice.door)?.es || 'por confirmar').toLowerCase()}.`
    : 'Nivel de spicy sin consensusar todavía.';

/**
 * Enlaces de la autora, aparte de los de compra.
 *
 * No van en el bloque de comprar: ese lleva `rel="sponsored"`, que le dice a
 * Google que es un enlace pagado, y la web de una autora no es eso.
 *
 * Se puso primero como un botón fantasma debajo del nombre y no se veía: un
 * borde del 18% de blanco sobre fondo oscuro. Para quien lleva en la ficha la
 * web de sus libros, escondida no sirve. Ahora va con el color de marca.
 */
function autorLinks(b) {
  if (!b.links?.length) return '';
  return `<div class="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">${b.links
    .map((l) => {
      const nota = l.note ? `<span class="text-xs text-stone-400">${esc(l.note)}</span>` : '';
      return `<a class="inline-flex items-center text-sm font-medium text-velvet-300 underline decoration-velvet-500/50 underline-offset-4 transition hover:text-velvet-200" href="${esc(l.url)}" target="_blank">${esc(l.label)}</a>${nota}`;
    })
    .join('')}</div>`;
}

  /*
   * De dónde sale el final, dicho en la propia ficha.
   *
   * No es un detalle de maquetación. Una herramienta de recomendación vale
   * por lo que se puede fiar de ella, y «acaba bien» sin más parece igual que
   * si lo hubiera declarado la editorial. Ponerlo aquí es la diferencia entre
   * un dato con nombre y una opinión sin dueño.
   */

/*
 * Los avisos de contenido, y por qué ahora solo hay un estado.
 *
 * EL FALLO
 * --------
 * Antes solo había dos: el libro tenía avisos, o no los tenía. Con 117 libros
 * y 26 con aviso, eso quería decir que 91 libros no tenían ninguno. Y no es
 * verdad: no los tienen, o no lo sabemos, que es muy distinto.
 *
 * La diferencia importa más de lo que parece, porque el aviso de contenido se
 * busca justo para evitar algo. Una lectora que está buscando violencia de
 * mafia y lee que un libro "no tiene avisos" se lo lleva. Ese dato era el más
 * peligroso de la ficha, y estaba en gris de doce píxeles, que es lo más tenue
 * de la página.
 *
 * LO QUE SE PROBÓ Y NO FUNCIONÓ
 * ----------------------------
 * Se llegaron a tener tres estados: tiene avisos, no tiene y está comprobado, y
 * no lo sabemos. El tercero se separó con una marca aparte, cwCheckedAt, que
 * solo se escribe cuando alguien ha mirado la ficha del libro de verdad. Todo
 * eso era correcto, y aun así no era lo que había que poner en la página.
 *
 * Porque un recuadro que dice "no lo sabemos" en 91 de 117 fichas es un recuadro
 * que aparece en 77 por ciento de las fichas. A partir de ahí deja de ser una
 * advertencia y pasa a ser el ruido de fondo. Y encima tenía que explicar sus
 * tres estados: que si no tiene y está comprobado, que si no lo sabemos, y por
 * qué no se rellena a suposiciones. Media ficha de texto para decir que falta
 * un dato.
 *
 * Así que ahora solo hay un estado: el libro tiene avisos y se listan. Si no
 * tiene, no sale nada. El sitio donde dejarlo sigue siendo el bloque de
 * comentarios, y la página de contacto.
 *
 * LO QUE NO SE HA HECHO, Y POR QUÉ
 * ---------------------------------
 * No se ha puesto "aquí no sabemos si hay avisos". Sigue siendo verdad que no lo
 * sabemos, y no ponerlo evita el error contrario: que alguien lea el silencio
 * como una garantía. Lo que evita el error es que no haya un filtro de "evitar
 * violencia de mafia" hasta que el dato esté, y eso no lo pone esta web, lo
 * pone quien lee. Lo que no puede es un filtro que devuelva cien libros que
 * igual la traen.
 *
 * Sigue en pie lo mismo:cwCheckedAt no se da por comprobado, porque el
 * comprobador de avisos mira si "cw" está en la lista de pendientes, y esa lista
 * dice lo que falta, no lo que se ha hecho. De 117 libros, 23 salían como "lo
 * hemos mirado" sin que nadie los hubiera mirado, entre ellos Savage, que es un
 * dark romance con cautiverio y con una mujer que le destruyó la vida.
 */

/**
 * Lo que el bloque de voto necesita saber de este libro, y solo de este libro.
 *
 * Sin esto, el bloque anunciaría «faltan 2 lectoras de acuerdo» en fichas donde
 * manda lo que dijo la autora de esta web, o donde el final ya está
 * consensusado. En esos libros el consenso no va a pasar nunca, porque
 * tools/consenso.mjs no pisa un valor declarado, y prometer algo que no ocurre es
 * peor que no prometer nada.
 *
 * Se manda en un atributo y no en un <script> aparte porque el HTML lo pinta
 * siempre y el bloque se monta con carga perezosa: si el atributo no está, el
 * bloque se dibuja igualmente, solo que sin recuentos.
 */
function fichaVoto(b) {
  const s = b.spice || {};
  return {
    nivel: s.level ?? null,
    nivelSource: s.source || null,
    nivelVotos: s.votes || 0,
    puerta: s.door && s.door !== 'UNKNOWN' ? s.door : null,
    final: b.hea && b.hea !== 'UNKNOWN' ? b.hea : null,
    finalSource: b.heaBy?.source || null,
    finalVotos: b.heaBy?.votes || 0,
    finalDe: b.heaBy?.of || 0,
  };
}

/**
 * Los umbrales y las etiquetas de los tres grupos, para el bloque de voto.
 *
 * Las etiquetas salen de data/taxonomy.json y no de community.js. La primera
 * versión del bloque llevaba su propia copia escrita a mano —«Feliz», «Bien»,
 * «Abierto»— y por eso una lectora no distinguía los finales: eran tres
 * palabras sueltas sin nada detrás. La glosa es la misma que sale en el
 * glosario y en la página de cada final, así que se puede tocar en un sitio.
 *
 * Solo se inyecta en las fichas, que son las únicas páginas con el bloque, y no
 * en las otras cien: para eso está el parámetro `head` de layout().
 */
function headVotos(b) {
  if (!cfg.supabase?.enabled) return '';
  const niveles = [1, 2, 3, 4, 5].map((n) => ({ id: n, plain: `${PEPPERS[n - 1]} ${n} de 5`, es: '' }));
  const scene = taxonomy.door
    .filter((d) => d.id !== 'UNKNOWN')
    .map((d) => ({ id: d.id, plain: d.plain || d.es, es: d.es, gloss: d.gloss }));
  const finales = taxonomy.hea
    .filter((h) => h.id !== 'UNKNOWN')
    .map((h) => ({ id: h.id, plain: h.plain || h.es, es: h.es, gloss: h.gloss }));
  return `<script>window.VP_VOTOS=${JSON.stringify({
    umbrales: cfg.consensus || { nivel: { votos: 4 }, puerta: { votos: 4, porcentaje: 0.5 }, final: { votos: 5, porcentaje: 0.75 } },
    grupos: { nivel: niveles, escena: scene, final: finales },
    ficha: fichaVoto(b),
  })}</script>`;
}

function bookPage(b) {
  const crumb = [
    { label: 'Libros', href: '/libros/' },
    ...(b.genres.length
      ? [{ label: genreById.get(b.genres[0])?.plain || genreById.get(b.genres[0])?.es || '', href: `/genero/${b.genres[0]}/` }]
      : []),
    { label: b.title },
  ];

  const metaRows = [
    ['Editorial', b.publication?.publisher],
    ['Año', b.publication?.year],
    ['Páginas', b.publication?.pages],
    ['ISBN', b.publication?.isbn13],
    ['Saga', b.series?.name ? `${b.series.name} · ${b.series.order}` : null],
    ['Ambientación', (b.setting || []).join(', ')],
    ['Personajes', (b.protagonists || []).join(', ')],
    ['Temas', (b.themes || []).join(', ')],
  ].filter(([, v]) => v);

  const saga = SERIES.get(b.series?.name);
  const related = books
    .filter((o) => o.id !== b.id)
    .map((o) => ({ o, s: overlapScore(b, o) }))
    .sort((x, y) => y.s - x.s)
    .slice(0, 4)
    .map((x) => x.o);

  const sources = (b.sources || []).filter((s) => s.url);

  const body = `
${CRUMBS(crumb)}
<article class="mx-auto max-w-7xl px-4 pb-8 pt-6 sm:px-6 lg:px-8">
<div class="grid gap-8 lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)]">

<div class="lg:sticky lg:top-24 lg:self-start">
<div class="mx-auto max-w-[12rem] overflow-hidden rounded-2xl border border-white/10 sm:max-w-[15rem] lg:mx-0 lg:max-w-none">${coverImg(b, { sizes: '(min-width:1024px) 19rem, (min-width:640px) 15rem, 12rem', eager: true })}</div>
${b.cover?.credited ? `<p class="mt-2 text-[10px] leading-4 text-stone-600">Imagen: ${esc(b.cover.credited)}. <a class="link" href="/portadas/">Detalles</a></p>` : ''}
<div class="mt-4" data-book-state="${b.id}"></div>
</div>

<div class="min-w-0">
<p class="text-xs uppercase tracking-widest text-velvet-400">${b.authorNames.map((n, i) => `<a class="transition hover:text-velvet-300" href="/autora/${i === 0 ? b.author : b.coAuthors[i - 1]}/">${esc(n)}</a>`).join('<span class="text-stone-600"> &amp; </span>')}</p>
${autorLinks(b)}
<h1 class="mt-2 font-display text-4xl leading-tight text-stone-50 sm:text-5xl">${esc(b.title)}</h1>
${b.series?.name ? `<p class="mt-2 text-sm text-stone-500">${esc(b.series.name)}, número ${b.series.order} en la saga</p>` : ''}
${b.status === 'upcoming' ? '<p class="mt-2 text-sm text-gold">Próximamente.</p>' : ''}

<div class="mt-5 flex flex-wrap gap-3">
${kuBadge(b)}
<div class="rounded-xl border border-gold/30 bg-gold/[.07] px-3 py-2"><p class="text-[10px] uppercase tracking-widest text-gold/80">Spicy</p><p class="mt-0.5">${spiceMeter(b)}</p></div>
<div class="rounded-xl border border-white/10 bg-white/[.04] px-3 py-2"><p class="text-[10px] uppercase tracking-widest text-stone-500">Final</p><p class="mt-0.5 text-sm text-stone-200">${plainWithTerm(heaById.get(b.hea))}</p></div>
<div class="rounded-xl border border-white/10 bg-white/[.04] px-3 py-2"><p class="text-[10px] uppercase tracking-widest text-stone-500">Escena</p><p class="mt-0.5 text-sm text-stone-200" title="${esc(doorById.get(b.spice.door)?.gloss || '')}">${plainWithTerm(doorById.get(b.spice.door))}</p></div>
</div>
${(() => {
  /* El <p> se envuelve solo si hay algo dentro. Con la rama de la editorial
     fuera, deDondeElSpice devuelve cadena vacía en muchos libros, y un <p>
     vacío no se ve pero sí ocupa sus 12 px de margen: empuja la sinopsis hacia
     abajo sin que se note por qué. */
  const spice = deDondeElSpice(b);
  return spice ? `<p class="mt-3 text-xs leading-5 text-stone-500">${spice}</p>` : '';
})()}

  ${deDondeElFinal(b)}

${b.synopsis
    ? `<section class="mt-8" aria-labelledby="sinopsis-title"><h2 id="sinopsis-title" class="text-xs font-semibold uppercase tracking-[.25em] text-gold">Sinopsis</h2>${b.synopsis.split(/\n{2,}/).map((paragraph, index) => `<p class="mt-3 text-base leading-8 text-stone-300">${index === 0 && b.synopsisLead === paragraph ? `<strong class="font-semibold text-stone-100">${esc(paragraph)}</strong>` : esc(paragraph)}</p>`).join('')}</section>`
    : `<p class="mt-8 rounded-xl border border-dashed border-white/15 p-4 text-sm leading-6 text-stone-400">La sinopsis todavía no está documentada. Si la tienes a mano, <a class="link" href="/contacto/">mándala</a> y la metemos con tu nombre si quieres.</p>`}

${(b.tropes || []).length
    ? `<section class="mt-8" aria-labelledby="tropes-title"><h2 id="tropes-title" class="text-xs font-semibold uppercase tracking-[.25em] text-gold">Tropes</h2><div class="mt-3 flex flex-wrap gap-2">${b.tropes.map((t) => tag2(t, { href: `/trope/${t}/` })).join('')}</div><ul class="mt-4 space-y-2">${b.tropes
        .map((t) => {
          const tr = tropeById.get(t);
          return tr?.gloss ? `<li class="rounded-xl border border-white/10 bg-white/[.03] p-3 text-xs leading-5 text-stone-400">${esc(tr.gloss)}</li>` : '';
        })
        .join('')}</ul></section>`
    : ''}

${(b.genres || []).length
    ? `<section class="mt-6" aria-labelledby="generos-title"><h2 id="generos-title" class="text-xs font-semibold uppercase tracking-[.25em] text-gold">Género</h2><div class="mt-3 flex flex-wrap gap-2">${b.genres.map((g) => tag2(g, { href: `/genero/${g}/` })).join('')}</div></section>`
    : ''}


${(b.cw || []).length
    ? `<details class="mt-6 rounded-xl border border-velvet-700/40 bg-velvet-800/10 p-4"><summary class="cursor-pointer text-sm text-velvet-300">Avisos de contenido (${(b.cw || []).length})</summary><ul class="mt-3 space-y-2 text-sm text-stone-300">${(b.cw || []).map((c) => `<li><span>${esc(cwById.get(c)?.es || c)}</span>${cwById.get(c)?.note ? `<span class="block text-xs text-stone-500">${esc(cwById.get(c).note)}</span>` : ''}</li>`).join('')}</ul></details>`
    : ''}

${metaRows.length
    ? `<section class="mt-8" aria-labelledby="ficha-title"><h2 id="ficha-title" class="text-xs font-semibold uppercase tracking-[.25em] text-gold">Ficha</h2><dl class="mt-3 grid gap-x-8 sm:grid-cols-2">${metaRows
        .map(([k, v]) => `<div class="flex items-baseline justify-between gap-4 border-b border-white/[.07] py-2 text-sm"><dt class="shrink-0 text-stone-500">${esc(k)}</dt><dd class="text-right text-stone-200">${esc(String(v))}</dd></div>`)
        .join('')}</dl></section>`
    : ''}

${saga && saga.books.length > 1
    ? `<section class="mt-10" aria-labelledby="saga-title"><h2 id="saga-title" class="font-display text-xl">Dónde encaja en la saga</h2><ol class="mt-3 grid gap-2 sm:grid-cols-2">${saga.books
        .map((s) => `<li><a class="card flex items-center gap-3 rounded-xl border p-2 ${s.id === b.id ? 'border-velvet-500 bg-velvet-600/10' : 'border-white/10'}" href="/libro/${s.id}/"><span class="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/5 text-xs text-stone-400">${s.series?.order ?? '·'}</span><span class="min-w-0"><span class="block truncate text-sm text-stone-200">${esc(s.title)}</span><span class="block truncate text-xs text-stone-500">${spiceMeter(s, { size: 'sm' })}</span></span></a></li>`)
        .join('')}</ol></section>`
    : ''}

<section class="mt-10" id="lector" aria-labelledby="comentarios-title">
<div class="rounded-2xl border border-velvet-500/30 bg-gradient-to-br from-[#2a1520] to-[#17101a] p-5 sm:p-6">
<h2 id="comentarios-title" class="font-display text-2xl">Lo que dicen las lectoras</h2>

<div class="mt-6" data-spice-vote="${b.id}"></div>

<div class="mt-6" data-tags="${b.id}"></div>

<div data-comments="${b.id}" class="mt-6"></div>
</div>
</section>

${fuentesYPendientes(b, sources)}
${buyBlock(b)}
</div>
</div>
</article>

${cardGrid(related, { eyebrow: 'Si te apetece más de esto', heading: 'Si te gusta este', intro: 'Elegidos por tropes, género y nivel parecidos a los tuyos.' })}

<section class="mx-auto mt-16 max-w-3xl px-4 sm:px-6 lg:px-8">
<h2 id="falta-title" class="sr-only">Falta un libro</h2>
<div data-propose></div>
</section>`;

  return layout({
    title: `${b.title} — ${b.authorLine} | ${cfg.siteName}`,
    description: b.kindleUnlimited && b.synopsis
      ? `${trunc(b.synopsis, 120)} Incluido en Kindle Unlimited.`
      : b.synopsis
      ? `${trunc(b.synopsis, 155)}`
      : `${b.title}, de ${b.authorLine}. ${spicePlain(b)}`,
    path: `/libro/${b.id}/`,
    ogImage: `/assets/og/${b.id}.jpg`,
    head: headVotos(b),
    schema: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Book',
          name: b.title,
          author: b.authorNames.map((n) => ({ '@type': 'Person', name: n })),
          inLanguage: 'es',
          url: url(`/libro/${b.id}/`),
          ...(b.synopsis ? { description: b.synopsis } : {}),
          ...(b.publication?.isbn13 ? { isbn: b.publication.isbn13 } : {}),
          ...(b.publication?.year ? { datePublished: String(b.publication.year) } : {}),
          ...(b.publication?.publisher ? { publisher: { '@type': 'Organization', name: b.publication.publisher } } : {}),
          ...(b.publication?.pages ? { numberOfPages: b.publication.pages } : {}),
          ...(b.series?.name ? { isPartOf: { '@type': 'BookSeries', name: b.series.name } } : {}),
          image: url(assetUrl(b.cover?.sizes?.['480']) || '/assets/og/velvet-pages.jpg'),
          ...(b.genres.length ? { genre: b.genres.map((g) => genreById.get(g)?.es || g) } : {}),
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: crumb
            .filter((x) => x.href)
            .map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.label, item: url(x.href) })),
        },
      ],
    },
    body,
  });
}

/* ═════════════════════════════════════════════════════ páginas varias ═══ */

function listingPage({
  path,
  title,
  heading,
  eyebrow,
  description,
  intro,
  items,
  crumb = [],
  schema = null,
  noindex = false,
  // Un aviso al pie de la página, para los listados que necesitan explicar de
  // dónde salen los datos o de que caducan.
  nota = '',
}) {
  const body = `
${CRUMBS(crumb)}
<div class="mx-auto max-w-7xl px-4 pb-8 pt-6 sm:px-6 lg:px-8">
<header class="max-w-3xl">
${eyebrow ? `<p class="text-xs uppercase tracking-[.25em] text-velvet-400">${esc(eyebrow)}</p>` : ''}
<h1 class="mt-2 font-display text-4xl leading-tight text-stone-50 sm:text-5xl">${esc(heading)}</h1>
${intro ? `<div class="prose-vp mt-4 text-sm">${intro}</div>` : ''}
</header>
<p class="mt-6 text-xs text-stone-500">${items.length} ${items.length === 1 ? 'libro' : 'libros'}</p>
<div class="mt-4">${grid(items)}</div>
${nota ? `<div class="mx-auto mt-10 max-w-3xl px-4 pb-10 sm:px-6 lg:px-8">${nota}</div>` : ''}
</div>`;
  return layout({ title: `${title} | ${cfg.siteName}`, description, path, schema, body, noindex });
}

function linkIndexPage({ path, title, heading, eyebrow, description, intro, groups }) {
  const body = `
<div class="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
<header class="max-w-3xl">
${eyebrow ? `<p class="text-xs uppercase tracking-[.25em] text-velvet-400">${esc(eyebrow)}</p>` : ''}
<h1 class="mt-2 font-display text-4xl leading-tight text-stone-50 sm:text-5xl">${esc(heading)}</h1>
${intro ? `<div class="prose-vp mt-4 text-sm">${intro}</div>` : ''}
</header>
${groups
    .map(
      (g) => `<section class="mt-10"><h2 class="font-display text-2xl">${esc(g.title)}</h2>${g.intro ? `<p class="mt-2 max-w-2xl text-sm text-stone-400">${esc(g.intro)}</p>` : ''}<div class="mt-4 flex flex-wrap gap-2">${g.items
        .map((i) => {
          // Los elementos con `term` se pintan a dos niveles; los demás, como
          // enlace normal porque son nombres propios o cifras.
          if (i.term && i.term.toLowerCase() !== String(i.label).toLowerCase()) {
            return `<a class="tag2" href="${i.href}"><span class="tag2-plain">${esc(i.label)}</span><span class="tag2-term">${esc(i.term)}</span>${i.count != null ? `<span class="tag2-term text-stone-600">${i.count}</span>` : ''}</a>`;
          }
          return `<a class="chip min-h-10 rounded-full px-4 text-xs text-stone-300 transition hover:border-velvet-500" href="${i.href}">${esc(i.label)}${i.count != null ? ` <span class="text-stone-600">${i.count}</span>` : ''}</a>`;
        })
        .join('')}</div></section>`,
    )
    .join('')}
</div>`;
  return layout({ title: `${title} | ${cfg.siteName}`, description, path, body });
}

function applyVibeFilters(list, filters) {
  const f = filters || {};
  return list.filter((b) => {
    if (f.hea && !f.hea.includes(b.hea)) return false;
    if (f.genres && !f.genres.some((g) => b.genres.includes(g))) return false;
    if (f.genresExclude && f.genresExclude.some((g) => b.genres.includes(g))) return false;
    if (f.tropes && !f.tropes.some((t) => b.tropes.includes(t))) return false;
    if (f.tropesExclude && f.tropesExclude.some((t) => b.tropes.includes(t))) return false;
    if (f.spicyMin != null && (b.spice.level == null || b.spice.level < f.spicyMin)) return false;
    if (f.spicyMax != null && (b.spice.level == null || b.spice.level > f.spicyMax)) return false;
    if (f.series && !f.series.includes(b.series?.name)) return false;
    return true;
  });
}

/* ═══════════════════════════════════════════════════════════ salida ═══ */

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
mkdirSync(cache, { recursive: true });

const cssFile = join(cache, 'styles.css');
if (!existsSync(cssFile)) {
  log('');
  log('  No encuentro .cache/styles.css. Ejecuta primero:  npm run build:css');
  log('');
  process.exit(1);
}
const ASSETS = {
  css: `styles.${hash(readFileSync(cssFile))}.css`,
  js: `app.${hash(readFileSync(join(root, 'src/app.js')))}.js`,
  /* El script del formulario de contacto va aparte porque solo lo necesita una
     pagina, y cargarlo en todas seria pedir un fichero a cada visita que no
     sirve para nada. */
  contacto: `contacto.${hash(readFileSync(join(root, 'src/contacto.js')))}.js`,
};
mkdirSync(join(dist, 'assets'), { recursive: true });
cpSync(cssFile, join(dist, 'assets', ASSETS.css));
cpSync(join(root, 'src/app.js'), join(dist, 'assets', ASSETS.js));
cpSync(join(root, 'src/contacto.js'), join(dist, 'assets', ASSETS.contacto));
if (cfg.supabase?.enabled && existsSync(join(root, 'src/community.js'))) {
  cpSync(join(root, 'src/community.js'), join(dist, 'assets/community.js'));
}

/* Portadas, iconos y marca. Los .webp salen optimizados de tools/covers.mjs y
   los iconos de tools/brand.mjs; aquí solo se copian. */
const generated = join(root, 'assets/covers/generated');
if (existsSync(generated)) cpSync(generated, join(dist, 'assets/covers/generated'), { recursive: true });
else {
  log('  ! no hay assets/covers/generated. Ejecuta npm run covers para generar las portadas.');
  mkdirSync(join(dist, 'assets/covers/generated'), { recursive: true });
}
const brandDir = join(root, 'assets/icons/generated');
if (existsSync(brandDir)) {
  cpSync(brandDir, join(dist, 'assets/icons'), { recursive: true });
  writeFileSync(join(dist, 'favicon.png'), readFileSync(join(brandDir, 'favicon.png')));
} else {
  log('  ! no hay assets/icons/generated. Ejecuta npm run brand para generar los iconos.');
  mkdirSync(join(dist, 'assets/icons'), { recursive: true });
}

/* Catálogo reducido que consume el cliente para filtrar sin recargar. Va aparte
   a propósito: así las páginas pesan lo mismo y el JSON solo se pide una vez. */
mkdirSync(join(dist, 'data'), { recursive: true });
writeFileSync(
  join(dist, 'data/catalog.json'),
  `${JSON.stringify({
    generatedAt: TODAY,
    /* Los términos viajan con el catálogo para que el cliente pueda pintar la
       etiqueta de dos niveles sin volver a pedirlos. `plain` manda, `es` es el
       término en inglés que va debajo. */
    terms: Object.fromEntries(
      [...taxonomy.genres, ...taxonomy.tropes].map((t) => [t.id, { plain: t.plain || t.es, es: t.es }]),
    ),
    hea: Object.fromEntries(taxonomy.hea.map((h) => [h.id, { plain: h.plain || h.es, es: h.es }])),
    genreIds: taxonomy.genres.map((g) => g.id),
    books: books.map((b) => ({
      id: b.id,
      title: b.title,
      authorNames: b.authorNames,
      authorIds: [b.author, ...(b.coAuthors || [])],
      spicy: b.spice.level,
      door: b.spice.door,
      hea: b.hea,
      genres: b.genres,
      tropes: b.tropes,
      status: b.status,
      series: b.series?.name || null,
      cover: b.cover?.sizes ? Object.fromEntries(Object.entries(b.cover.sizes).map(([w, p]) => [w, assetUrl(p)])) : null,
      href: `/libro/${b.id}/`,
    })),
  })}\n`,
  'utf8',
);

const urls = [];
function emit(path, html) {
  const file = path.endsWith('.html') ? join(dist, path) : join(dist, path.replace(/^\/|\/$/g, ''), 'index.html');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html, 'utf8');
  if (!path.endsWith('.html')) urls.push(path);
}

/* ---------- páginas ---------- */
emit('/', homePage());
emit('/libros/', listingPage({
  path: '/libros/', title: 'Todos los libros', heading: 'Todos los libros',
  description: `Los ${books.length} libros de ${cfg.siteName}, de romance contemporáneo a dark romance, con nivel de spicy, tropes, final y avisos de contenido.`,
  items: books,
  schema: {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: books.map((b, i) => ({ '@type': 'ListItem', position: i + 1, url: url(`/libro/${b.id}/`), name: b.title })),
  },
}));

for (const b of books) emit(`/libro/${b.id}/`, bookPage(b));

for (const a of authors) {
  const titles = a.books.map((x) => x.title).join(', ');
  emit(`/autora/${a.id}/`, listingPage({
    path: `/autora/${a.id}/`, title: a.name, heading: a.name,
    eyebrow: a.count === 1 ? 'Un libro' : `${a.count} libros`,
    description: a.bio || `Libros de ${a.name} en ${cfg.siteName}: ${trunc(titles, 110)}.`,
    intro: a.bio
      ? `<p>${esc(a.bio)}</p>`
      : `<p>${a.count === 1 ? 'Un título' : `${a.count} títulos`} en el catálogo. Si tienes el resto de su saga y nos falta, <a href="/contacto/">dínoslo</a>.</p>${(a.links || []).length ? `<p><a class="link" href="${esc(a.links[0].url)}" rel="noopener" target="_blank">${esc(a.links[0].label)}</a></p>` : ''}`,
    items: a.books,
    crumb: [{ label: 'Autoras', href: '/autoras/' }, { label: a.name }],
    schema: { '@context': 'https://schema.org', '@type': 'Person', name: a.name, url: url(`/autora/${a.id}/`) },
  }));
}

emit('/autoras/', linkIndexPage({
  path: '/autoras/', title: 'Autoras', heading: 'Autoras',
  eyebrow: 'Catálogo',
  description: `Las ${authors.length} autoras del catálogo de ${cfg.siteName}: romance contemporáneo, spicy, dark romance, romantasy y paranormal en español.`,
  intro: '<p>Ordenadas por número de títulos. Ninguna está por encima de otra: aquí manda el catálogo, no la-promoción.</p>',
  groups: [{ title: 'Todas las autoras', items: authors.map((a) => ({ label: a.name, href: `/autora/${a.id}/`, count: a.count })) }],
}));

/* Páginas de taxonomía.
   Se generan siempre que haya al menos un libro, porque las tarjetas enlazan a
   ellas y un enlace roto en la home es peor que una página corta. Lo que cambia
   es el indexado: por debajo de minBooksForIndex la página lleva noindex, así
   que sigue sirviendo a quien llega por un enlace pero no se cuela en Google
   como contenido fino. */
for (const g of taxonomy.genres) {
  const items = books.filter((b) => b.genres.includes(g.id));
  emit(`/genero/${g.id}/`, listingPage({
    path: `/genero/${g.id}/`, title: ` ${g.plain || g.es} () `, heading: g.plain || g.es, eyebrow: g.es,
    description: `${items.length} ${items.length === 1 ? 'libro' : 'libros'} de ${g.es} con nivel de spicy, tropes, HEA o HFN y avisos de contenido. ${trunc(g.gloss, 110)}`,
    intro: `<p>${esc(g.gloss)}</p>${items.length ? '' : '<p>Ningún libro del catálogo es de este género todavía.</p>'}`,
    items, crumb: [{ label: 'Géneros', href: '/generos/' }, { label: g.es }],
    noindex: items.length < cfg.minBooksForIndex,
  }));
}

/*
 * Las páginas de cada trope.
 *
 * El título y el encabezado usan la forma clara en castellano, y el término
 * inglés se queda debajo, en pequeño y apagado. Estaba al revés: las cincuenta
 * y una páginas empezaban por «Stalker: qué es y qué libros lo tienen», con el
 * término inglés mandando en el sitio donde la lectora primero mira. La regla
 * del proyecto es que la jerga no puede mandar, y aquí mandaba.
 *
 * No es soloesthetics. De las 51, hay varias cuyo término inglés no significa
 * nada para quien no lee romance en inglés — «Threesome», «Voyeurism» — y esas
 * son justo las que más se confían a la primera lectura.
 */
for (const t of taxonomy.tropes) {
  const items = books.filter((b) => b.tropes.includes(t.id));
  const claro = t.plain || t.es;
  const enAbajo =
    t.es.toLowerCase() !== claro.toLowerCase()
      ? `<p class="mt-1 text-xs uppercase tracking-widest text-stone-600">${esc(t.es)}</p>`
      : '';
  emit(`/trope/${t.id}/`, listingPage({
    path: `/trope/${t.id}/`, title: `${claro}: qué es y qué libros lo tienen`, heading: claro, eyebrow: 'Trope',
    description: `${claro}: ${trunc(t.gloss, 120)} ${items.length} ${items.length === 1 ? 'libro' : 'libros'} de romance y erótico con esta característica.`,
    intro: `${enAbajo}<p>${esc(t.gloss)}</p>${items.length ? '<p>También está en el <a href="/glosario/">glosario</a>.</p>' : '<p>Ningún libro del catálogo lleva todavía esta característica. La definición sigue aquí para cuando la necesites.</p>'}`,
    items, crumb: [{ label: 'Glosario', href: '/glosario/' }, { label: claro }],
    noindex: items.length < cfg.minBooksForIndex,
    schema: {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: [{ '@type': 'Question', name: `¿Qué es ${claro}?`, acceptedAnswer: { '@type': 'Answer', text: t.gloss } }],
    },
  }));
}

for (const h of taxonomy.hea) {
  const items = books.filter((b) => b.hea === h.id);
  /*
   * Estas páginas están vacías, y no es un descuido que se pueda tapar con un
   * cero entre paréntesis. Saying cómo acaba un libro es justo el dato que
   * más seDamn de este: quien busca "final feliz" y lee "final abierto" ha
   * perdido la confianza para siempre, y no vuelve.
   *
   * No se rellena con suposiciones. Cada ficha tiene un botón para voting por
   * cómo acaba, y la página se llena sola con lo que digan las lectoras. Aquí
   * lo único que hace falta es decirlo, porque si no parece una página
   * Rota en vez de una página esperando.
   */
  const vacia = items.length === 0;
  const pendientes = books.filter((b) => b.hea === 'UNKNOWN').length;
  const confirmados = books.length - pendientes;
  /* "De momento 0 de 115 ya están confirmados" se lee mal. O no hay ninguno, o
     hay algunos, y son dos frases distintas. */
  const comoVan =
    confirmados === 0
      ? `Los ${books.length} están todavía sin confirmar.`
      : `${confirmados} de ${books.length} ya están confirmados.`;
  emit(`/hea/${h.id.toLowerCase()}/`, listingPage({
    path: `/hea/${h.id.toLowerCase()}/`,
    title: vacia ? h.plain || h.es : `${h.plain || h.es} (${items.length})`,
    heading: h.plain || h.es,
    eyebrow: h.es,
    description: vacia
      ? `Todavía no hay libros con ${(h.plain || h.es).toLowerCase()} verificado. Entra en cualquier ficha y di cómo acaba: esta página se llena sola. ${trunc(h.gloss, 100)}`
      : `${items.length} ${items.length === 1 ? 'libro verificado' : 'libros verificados'} con final ${h.es}. ${trunc(h.gloss, 110)}`,
    intro: vacia
      ? `<p>${esc(h.gloss)}</p>
         <p class="mt-4 rounded-xl border border-dashed border-white/15 p-4 text-sm leading-6 text-stone-300">
           Todavía no hay ninguno. ${comoVan} La página se llena sola con lo que digan las lectoras: en cada ficha hay un botón para el final.
         </p>`
      : `<p>${esc(h.gloss)}</p>`,
    items, crumb: [{ label: 'Glosario', href: '/glosario/' }, { label: h.es }],
    noindex: items.length < cfg.minBooksForIndex,
  }));
}

for (const n of [1, 2, 3, 4, 5]) {
  const items = books.filter((b) => b.spice.level === n);
  emit(`/spicy/${n}/`, listingPage({
    path: `/spicy/${n}/`, title: `Spicy ${n}/5`, heading: `${PEPPERS[n - 1]} Nivel ${n} de 5`, eyebrow: 'Nivel de spicy',
    description: `${items.length} ${items.length === 1 ? 'libro' : 'libros'} con nivel de spicy ${n} sobre 5, con el tipo de escena y los avisos de contenido.`,
    intro: '<p>El número solo significa algo con el tipo de escena. Un 3 a puerta cerrada y un 3 en página no se leen igual, por eso cada ficha dice las dos cosas.</p>',
    items, crumb: [{ label: 'Niveles', href: '/spicy/' }, { label: `${n}/5` }],
    noindex: items.length < cfg.minBooksForIndex,
  }));
}

for (const v of vibesDoc.vibes) {
  const items = applyVibeFilters(books, v.filters);
  emit(`/vibe/${v.id}/`, listingPage({
    path: `/vibe/${v.id}/`, title: v.es, heading: v.es, eyebrow: 'Atajo',
    description: `${v.prompt} ${items.length} ${items.length === 1 ? 'libro' : 'libros'} filtrados en ${cfg.siteName}.`,
    intro: `<p>${esc(v.prompt)}</p>${items.length ? '' : '<p>De momento no hay ningún libro que encaje. Cuando entre alguno, aparecerá aquí.</p>'}`,
    items, crumb: [{ label: 'Atajos', href: '/#vibes-title' }, { label: v.es }],
    noindex: items.length < cfg.minBooksForIndex,
  }));
}

/**
 * Tarjeta del glosario a dos columnas: la explicación en castellano y, al
 * lado, cómo se llama en inglés. Al revés de como estaba, porque quien no
 * conoce el término necesita la frase y quien sí lo conoce, el nombre.
 */
const glossCard = (t) => `<article class="rounded-2xl border border-white/10 bg-white/[.03] p-5">
<div class="flex flex-wrap items-baseline justify-between gap-2">
<h2 class="font-display text-xl"><a class="transition hover:text-velvet-300" href="/trope/${t.id}/">${esc(t.plain || t.es)}</a></h2>
${t.plain && t.plain.toLowerCase() !== t.es.toLowerCase() ? `<code class="rounded-md bg-white/5 px-1.5 py-0.5 text-[11px] text-stone-500">${esc(t.es)}</code>` : ''}
</div>
<p class="mt-2 text-sm leading-6 text-stone-400">${esc(t.gloss)}</p>
<p class="mt-3 text-xs text-velvet-400">${tropeCounts.get(t.id) || 0} ${tropeCounts.get(t.id) === 1 ? 'libro' : 'libros'}${tropeCounts.get(t.id) ? '' : ' todavía'}</p>
</article>`;

emit('/glosario/', linkIndexPage({
  path: '/glosario/', title: 'Glosario de tropes y finales', heading: 'Glosario de tropes y finales',
  eyebrow: 'Referencia',
  description: 'Qué significa slow burn, enemies to lovers, forced proximity, morally grey, closed door, fade to black, y la diferencia entre HEA y HFN.',
  intro: '<p>No todas las autoras usan los términos igual, así que esto es el significado general. Cuando un libro usa uno, su ficha lo enlaza.</p>',
  groups: [
    { title: 'Cómo acaba', intro: 'Lo primero que se mira y lo que más se usa para filtrar.', items: taxonomy.hea.map((h) => ({ label: h.es, href: `/hea/${h.id.toLowerCase()}/` })) },
    { title: 'La escena', intro: 'Lo que acompaña al número de spicy.', items: taxonomy.door.map((d) => ({ label: d.plain || d.es, term: d.es, href: '/spicy/' })) },
  ],
}) + '');

{
  // El glosario necesita tarjetas, no solo listas de enlaces, así que se
  // inyecta el bloque de tropes en la página ya generada.
  const file = join(dist, 'glosario', 'index.html');
  let html = readFileSync(file, 'utf8');
  const extra = `<section class="mx-auto max-w-5xl px-4 pb-10 sm:px-6 lg:px-8"><div class="grid gap-4 sm:grid-cols-2">${usedTropes.map(glossCard).join('')}</div><h2 class="mt-12 font-display text-2xl">Tropes que todavía no hay</h2><p class="mt-2 text-sm text-stone-400">De momento ningún libro del catálogo los usa. Aparecen aquí para que puedas consultar el significado.</p><div class="mt-4 grid gap-4 sm:grid-cols-2">${taxonomy.tropes.filter((t) => !tropeCounts.get(t.id)).map(glossCard).join('')}</div></section>`;
  html = html.replace('</main>', `${extra}\n</main>`);
  writeFileSync(file, html, 'utf8');
}

emit('/generos/', linkIndexPage({
  path: '/generos/', title: 'Géneros de romance', heading: 'Géneros',
  eyebrow: 'Catálogo',
  description: 'Romance contemporáneo, new adult, dark romance, spicy, erótico, romantasy, paranormal y juvenile con su glosa.',
  intro: '<p>Cada género con su definición, para saber qué buscas antes de filtrar.</p>',
  groups: [
    { title: 'Con libros en el catálogo', items: usedGenres.map((g) => ({ label: g.plain || g.es, term: g.es, href: `/genero/${g.id}/`, count: genreCounts.get(g.id) })) },
    { title: 'Todavía vacíos', items: taxonomy.genres.filter((g) => !usedGenres.includes(g)).map((g) => ({ label: g.plain || g.es, term: g.es, href: '/libros/' })) },
  ],
}));

/*
 * Página de los libros que están en Kindle Unlimited.
 *
 * Existe por una razón concreta: es una de las búsquedas que más gente hace y
 * que las editoriales cubren mal, porque lo que se busca no es una
 * recomendación sino «dime qué puedo leer con lo que ya pago».
 *
 * El aviso del final no es un descuido. Amazon mete y saca libros del programa
 * cuando quiere, así que esta lista es una foto de un día. Sin decir cuándo se
 * revisó, parecería un dato permanente, y no lo es.
 */
const conKu = books.filter((b) => b.kindleUnlimited);
const kuRevisado = conKu.map((b) => b.kindleUnlimitedCheckedAt).filter(Boolean).sort().pop();

if (conKu.length) {
  emit('/kindle-unlimited/', listingPage({
    path: '/kindle-unlimited/',
    title: 'Libros en Kindle Unlimited',
    heading: 'Incluidos en Kindle Unlimited',
    eyebrow: 'Amazon',
    description: conKu.length + ' ' + (conKu.length === 1 ? 'libro' : 'libros') + ' de romance incluidos en el programa Kindle Unlimited de Amazon, con su nivel de spicy y cómo acaba.',
    intro: '<p>Kindle Unlimited es la suscripción de lectura de Amazon: descargas lo que quieras de este catálogo sin pagar por cada libro. Esta lista la lleva alguien a mano, porque Amazon no tiene una API pública que diga qué está dentro del programa.</p>',
    items: conKu,
    crumb: [{ label: 'Libros', href: '/libros/' }, { label: 'Kindle Unlimited' }],
    nota: '<p class="mt-8 rounded-xl border border-dashed border-white/15 p-4 text-xs leading-6 text-stone-400">Amazon cambia este programa por su cuenta, sin avisar: un libro entra y sale. ' + (kuRevisado ? 'Esta lista se revisó por última vez el <strong>' + esc(kuRevisado) + '</strong>.' : '') + ' Si ves que un libro ya no está, no pasa nada: se actualiza. Y si tienes el tuyo y quieres que lo añadamos, <a class="link" href="/contacto/">dínoslo</a>.</p>',
  }));
}

emit('/spicy/', linkIndexPage({
  path: '/spicy/', title: 'Niveles de spicy', heading: 'Niveles de spicy',
  eyebrow: 'Referencia',
  description: 'Qué significa cada nivel de spicy y por qué el tipo de escena importa más que el número.',
  intro: '<p>El número por sí solo miente. Un 3 sobre 5 a puerta cerrada se siente muy distinto de un 3 sobre 5 en página. Por eso cada ficha dice las dos cosas.</p>',
  groups: [
    { title: 'Filtrar por nivel', items: [1, 2, 3, 4, 5].map((n) => ({ label: `${PEPPERS[n - 1]} ${n} sobre 5`, href: `/spicy/${n}/`, count: books.filter((b) => b.spice.level === n).length })) },
    { title: 'Y el tipo de escena', intro: 'Es el dato que hace que el número signifique algo.', items: taxonomy.door.map((d) => ({ label: d.plain || d.es, term: d.es, href: '/spicy/' })) },
  ],
}));

emit('/portadas/', listingPage({
  path: '/portadas/', title: 'De dónde salen las portadas', heading: 'De dónde salen las portadas',
  eyebrow: 'Transparencia',
  description: 'El origen de cada imagen de portada de Velvet Páginas y por qué están guardadas en el propio sitio.',
  intro: `<p>Cada portada se guarda una vez en el repositorio y se sirve desde ahí, en tres tamaños. No se le pide nada a ningún servidor externo al abrir la web, y por eso la ficha tarda lo mismo esté donde esté la conexión.</p>
<p>Las que no habían aportado vosotras se han descargado de la API de Google Books o, si no estaba, de Open Library Covers. Se guardan para identificar y describir la obra, y el registro de abajo dice de dónde viene cada una.</p>
<p>Si eres la autora o la editorial y prefieres que retiremos una imagen, o quieres que usemos el asset oficial que tienes, <a href="/contacto/">escríbeme</a> y lo cambio.</p>`,
  items: books.filter((b) => b.cover?.credited).map((b) => b),
  crumb: [],
}));

/* ---------- moderación ---------- */
if (cfg.supabase?.enabled && cfg.supabase.url) {
  const moderationJs = hash(readFileSync(join(root, 'src/moderation.js')));
  const html = readText('site/moderacion.html')
    .replace('__CSS__', ASSETS.css)
    .replace('__JS__', `moderation.${moderationJs}.js`)
    .replace('__SUPABASE__', JSON.stringify({ url: cfg.supabase.url, anonKey: cfg.supabase.anonKey }));
  mkdirSync(join(dist, 'moderacion'), { recursive: true });
  writeFileSync(join(dist, 'moderacion', 'index.html'), html, 'utf8');
  cpSync(join(root, 'src/moderation.js'), join(dist, 'assets', `moderation.${moderationJs}.js`));
  urls.push('/moderacion/');
}

/* ---------- páginas fijas ---------- */
for (const [file, meta] of Object.entries({
  'privacidad': { title: 'Privacidad', description: 'Qué se guarda, dónde y por qué. Sin cookies de seguimiento y sin vender datos.', path: '/privacidad/' },
  'cookies': { title: 'Cookies', description: 'Política de cookies: propias y de terceros (Amazon Afiliados).', path: '/cookies/' },
  'terminos': { title: 'Condiciones', description: 'Las reglas de uso de Velvet Páginas.', path: '/terminos/' },
  'quien-soy': { title: 'Quién soy', description: 'Quién es Tania Algarra, programadora y autora de novela romántica y erótica, y por qué creó Velvet Páginas: un catálogo con filtros de verdad para organizar tu estantería.', path: '/quien-soy/' },
  'contacto': { title: 'Contacto y propuesta de libros', description: 'Proponer un libro, corregir un dato o sugerir algo que falta.', path: '/contacto/', script: ASSETS.contacto },
})) {
  emit(
    meta.path,
    layout({
      title: `${meta.title} | ${cfg.siteName}`,
      description: meta.description,
      path: meta.path,
      body: `<div class="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">${readText(`site/${file}.html`)}</div>`,
      /* El script va aqui y no dentro del HTML de site/, porque el HTML es texto
         para una persona y el nombre del fichero lleva dentro un hash que cambia
         en cada build. */
      head: meta.script ? `<script src="/assets/${meta.script}" defer></script>` : '',
    }),
  );
}
cpSync(join(root, 'site/404.html'), join(dist, '404.html'));

/* ═══════════════════════════════════════════════════ iconos y OG ═══ */

async function buildOg() {
  const out = join(dist, 'assets/og');
  mkdirSync(out, { recursive: true });

  const frame = (inner) =>
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a1520"/><stop offset="1" stop-color="#0d0a10"/></linearGradient></defs>
<rect width="1200" height="630" fill="url(#g)"/>
<rect width="10" height="630" fill="#e5486e"/>
${inner}
</svg>`);

  // El dominio se saca de la configuracion, nunca escrito a mano: estas
  // imagenes se comparten en redes, asi que un dominio equivocado aqui sale
  // fuera de la web y es el sitio donde nadie lo revisa hasta que ya se ha
  // compartido.
  const pieDeImagen = (() => {
    const h = url('/').replace(/^https?:\/\//, '').replace(/\/$/, '');
    return h.length <= 30 ? h : h.replace(/^www\./, '');
  })();

  const footer = `<text x="72" y="556" fill="#57534e" font-family="Arial, Helvetica, sans-serif" font-size="20">${esc(pieDeImagen)}</text>`;

  /* La portada se compone con sharp y no dentro del SVG: los rasterizadores de
     SVG no sabeen decodificar un data:image/webp, y el resultado era una
     imagen social sin portada. */
  const coverLayer = async (book) => {
    const file = book.cover?.sizes?.['480'];
    if (!file) return null;
    const height = 570;
    // Proporción real de la portada: anchura entre altura, no al revés.
    const width = Math.round(height * ((book.cover.width || 2) / (book.cover.height || 3)));
    if (width > 460) return null;
    const buffer = await sharp(join(root, file), { failOn: 'none' })
      .resize({ height, withoutEnlargement: true })
      .jpeg({ quality: 88 })
      .toBuffer();
    return { input: buffer, left: 1160 - width - 40, top: 30, blend: 'over' };
  };

  for (const b of books) {
    const inner = `
<text x="72" y="118" fill="#d9b878" font-family="Georgia, serif" font-size="24" letter-spacing="7">VELVET PAGES</text>
<text x="72" y="248" fill="#f7f1f0" font-family="Georgia, serif" font-size="56" font-weight="bold">${esc(trunc(b.title, 30))}</text>
<text x="72" y="312" fill="#fb7185" font-family="Arial, Helvetica, sans-serif" font-size="28">${esc(trunc(b.authorLine, 38))}</text>
<text x="72" y="392" fill="#d9b878" font-family="Arial, Helvetica, sans-serif" font-size="26">${b.spice.level != null ? `${PEPPERS[b.spice.level - 1]} ${b.spice.level}/5 · ${esc(doorById.get(b.spice.door)?.es || 'por confirmar')}` : 'nivel sin consensusar'}</text>
<text x="72" y="452" fill="#a8a29e" font-family="Arial, Helvetica, sans-serif" font-size="21">${esc(trunc(bookLabels(b).join(' · '), 50))}</text>
${footer}`;
    const layer = await coverLayer(b);
    let pipeline = sharp(frame(inner)).jpeg({ quality: 84, progressive: true });
    if (layer) pipeline = sharp(await pipeline.toBuffer()).composite([layer]);
    await pipeline.jpeg({ quality: 84, progressive: true }).toFile(join(out, `${b.id}.jpg`));
  }

  /* El logo va compuesto con sharp, no dibujado en el SVG: los rasterizadores
     de SVG no decodifican un data:image/webp, y además es mejor poner el logo
     real que escribir «VELVET PAGES» con una fuente cualquiera. */
  const logoData = await (async () => {
    const file = join(root, 'assets/icons/generated/mark-lockup-600.png');
    if (!existsSync(file)) return null;
    return sharp(file).resize(150, 150, { fit: 'contain' }).png().toBuffer();
  })();

  const homeInner = `
<text x="260" y="248" fill="#d9b878" font-family="Georgia, serif" font-size="26" letter-spacing="7">VELVET PAGES</text>
<text x="260" y="360" fill="#f7f1f0" font-family="Georgia, serif" font-size="60" font-weight="bold">¿Qué te apetece leer ahora?</text>
<text x="262" y="428" fill="#a8a29e" font-family="Arial, Helvetica, sans-serif" font-size="27">${books.length} libros · ${authors.length} autoras · spicy, tropes y avisos</text>
<text x="262" y="502" fill="#fb7185" font-family="Arial, Helvetica, sans-serif" font-size="23">${esc(pieDeImagen)}</text>`;
  let home = sharp(frame(homeInner)).jpeg({ quality: 84, progressive: true });
  if (logoData) {
    home = sharp(await home.toBuffer()).composite([{ input: logoData, left: 80, top: 200 }]);
  }
  await home.jpeg({ quality: 84, progressive: true }).toFile(join(out, 'velvet-pages.jpg'));
}

/**
 * Los rótulos que se pintan en la imagen que se comparte.
 *
 * En la web, un trope sale en castellano arriba y el término inglés debajo y
 * apagado. En la imagen social no hay sitio para las dos líneas, y además la
 * imagen viaja sola: quien la ve en Twitter no tiene la ficha delante para
 * deducir la traducción. Aquí gana el castellano sin más, que es lo mismo que
 * dice la regla del proyecto: la jerga no puede mandar.
 *
 * Para los géneros se deja la etiqueta de mercado ("Dark romance", "New
 * adult"), porque son los términos con los que busca la gente, no traducciones
 * literales que nadie usa para buscar.
 */
function bookLabels(b) {
  const salida = [];
  for (const g of b.genres.slice(0, 2)) salida.push((genreById.get(g) || { es: g }).es);
  for (const t of b.tropes.slice(0, 2)) {
    const item = tropeById.get(t);
    salida.push(item ? item.plain || item.es : t);
  }
  return salida;
}

await buildOg();

/* ═══════════════════════════════════════════ manifest, sw, robots, 404 ═══ */

writeFileSync(
  join(dist, 'manifest.webmanifest'),
  `${JSON.stringify(
    {
      name: cfg.siteName,
      short_name: cfg.siteName,
      description: cfg.shortDescription,
      start_url: '/?origen=pwa',
      scope: '/',
      display: 'standalone',
      orientation: 'portrait-primary',
      background_color: cfg.backgroundColor,
      theme_color: cfg.themeColor,
      lang: cfg.lang,
      categories: ['books', 'entertainment', 'lifestyle'],
      icons: [
        { src: '/assets/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/assets/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: '/assets/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
      shortcuts: [
        { name: 'Mi estantería', url: '/#estanteria' },
        { name: 'Buscar', url: '/#catalogo' },
        { name: 'Glosario', url: '/glosario/' },
      ],
    },
    null,
    2,
  )}\n`,
  'utf8',
);

const swVersion = hash(Buffer.from([...urls, ASSETS.css, ASSETS.js].join('|')));
const precache = [...new Set(['/', ...urls, '/data/catalog.json', `/assets/${ASSETS.css}`, `/assets/${ASSETS.js}`, '/manifest.webmanifest', '/favicon.png'])];
writeFileSync(
  join(dist, 'sw.js'),
  readText('src/sw.js').replace('__VERSION__', swVersion).replace('__PRECACHE__', JSON.stringify(precache, null, 2)),
  'utf8',
);

writeFileSync(
  join(dist, 'robots.txt'),
  `User-agent: *\nAllow: /\nDisallow: /moderacion/\nDisallow: /404.html\n\nSitemap: ${url('/sitemap.xml')}\n`,
  'utf8',
);

writeFileSync(
  join(dist, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[
  { loc: '/', p: '1.0', f: 'daily' },
  { loc: '/libros/', p: '0.9', f: 'weekly' },
  { loc: '/autoras/', p: '0.7', f: 'weekly' },
  { loc: '/glosario/', p: '0.8', f: 'monthly' },
  { loc: '/generos/', p: '0.7', f: 'monthly' },
  { loc: '/spicy/', p: '0.7', f: 'monthly' },
  { loc: '/portadas/', p: '0.4', f: 'yearly' },
  ...books.map((b) => ({ loc: `/libro/${b.id}/`, p: '0.8', f: 'monthly', lastmod: b.updatedAt })),
  ...authors.map((a) => ({ loc: `/autora/${a.id}/`, p: '0.6', f: 'monthly' })),
  ...usedGenres.filter((g) => genreCounts.get(g.id) >= cfg.minBooksForIndex).map((g) => ({ loc: `/genero/${g.id}/`, p: '0.7', f: 'monthly' })),
  ...usedTropes.filter((t) => tropeCounts.get(t.id) >= cfg.minBooksForIndex).map((t) => ({ loc: `/trope/${t.id}/`, p: '0.6', f: 'monthly' })),
  ...[1, 2, 3, 4, 5].filter((n) => books.filter((b) => b.spice.level === n).length >= cfg.minBooksForIndex).map((n) => ({ loc: `/spicy/${n}/`, p: '0.6', f: 'monthly' })),
  ...taxonomy.hea.filter((h) => books.filter((b) => b.hea === h.id).length >= cfg.minBooksForIndex).map((h) => ({ loc: `/hea/${h.id.toLowerCase()}/`, p: '0.5', f: 'monthly' })),
  ...vibesDoc.vibes.filter((v) => applyVibeFilters(books, v.filters).length >= cfg.minBooksForIndex).map((v) => ({ loc: `/vibe/${v.id}/`, p: '0.5', f: 'monthly' })),
]
  .map((e) => `  <url><loc>${url(e.loc)}</loc>${e.lastmod ? `<lastmod>${e.lastmod}</lastmod>` : ''}<changefreq>${e.f}</changefreq><priority>${e.p}</priority></url>`)
  .join('\n')}
</urlset>
`,
  'utf8',
);

writeFileSync(
  join(dist, '_headers'),
  `/assets/*
  Cache-Control: public, max-age=31536000, immutable

/sw.js
  Cache-Control: public, max-age=0, must-revalidate

/manifest.webmanifest
  Cache-Control: public, max-age=604800
/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: SAMEORIGIN
  Permissions-Policy: geolocation=(), microphone=(), camera=(), interest-cohort=()
  Content-Security-Policy: default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self' https://*.supabase.co wss://*.supabase.co ${CONTACT_ORIGIN}; font-src 'self' data:; base-uri 'self'; form-action 'self'; frame-ancestors 'self'
`,
  'utf8',
);

/* ---------- resumen ---------- */


const coverFiles = readdirSync(join(dist, 'assets/covers/generated')).filter((f) => f.endsWith('.webp'));
const distBytes = coverFiles.reduce((acc, f) => acc + readFileSync(join(dist, 'assets/covers/generated', f)).length, 0);

log('');
log('  Velvet Páginas · build');
log(`  ${urls.length} páginas · ${books.length} libros · ${authors.length} autoras`);
log(`  CSS  /assets/${ASSETS.css}`);
log(`  JS   /assets/${ASSETS.js}`);
log(`  SW   /sw.js v${swVersion.slice(0, 8)}`);
log(`  portadas  ${coverFiles.length} ficheros, ${(distBytes / 1024 / 1024).toFixed(2)} MB`);
log(`  OG  ${readdirSync(join(dist, 'assets/og')).length} imágenes sociales`);
log('');
