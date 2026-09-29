/**
 * app.js — todo lo que pasa en el navegador.
 *
 * Reglas que se respetan aquí a propósito:
 *  - nada de innerHTML con datos: el catálogo viene de un JSON y se pinta con
 *    createElement y textContent, que es lo que hace que subir libros por la
 *    web no sea un problema de seguridad;
 *  - el estado vive en localStorage y se puede exportar a un fichero;
 *  - si el catálogo no carga, la página sigue siendo legible porque el HTML
 *    ya viene renderizado: el JS solo lo sustituye cuando puede.
 */
(() => {
  'use strict';

  /* ═══════════════════════════════════════════════════ almacenamiento ═══ */

  const KEY = 'velvet.v2';
  const EMPTY = { shelf: {}, notes: {}, tags: {}, lists: {} };

  function readState() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!raw || typeof raw !== 'object') return { ...EMPTY };
      return {
        shelf: raw.shelf && typeof raw.shelf === 'object' ? raw.shelf : {},
        notes: raw.notes && typeof raw.notes === 'object' ? raw.notes : {},
        tags: raw.tags && typeof raw.tags === 'object' ? raw.tags : {},
        lists: raw.lists && typeof raw.lists === 'object' ? raw.lists : {},
      };
    } catch {
      return { ...EMPTY };
    }
  }

  let state = readState();

  function saveState() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (error) {
      // Cuota llena: casi siempre es una nota larguísima. No perder el resto.
      console.warn('No se ha podido guardar en este navegador:', error?.name);
      flash('No he podido guardar. Puede que el almacenamiento esté lleno.');
    }
  }

  const SHELVES = ['want', 'reading', 'read', 'favorites', 'dnf'];
  const SHELF_LABEL = { want: 'Por leer', reading: 'Leyendo', read: 'Leídos', favorites: 'Favoritos', dnf: 'Lo dejé' };

  const shelfIds = (shelf) => Object.keys(state.shelf[shelf] || {});
  const countShelf = (shelf) => shelfIds(shelf).length;

  /*
   * Las cuatro primeras estanterías son estados excluyentes: un libro está en
   * una o en ninguna. "Por leer", "Lo estoy leyendo", "Lo he leído" y "Lo dejé"
   * son respuestas distintas a la misma pregunta, y un libro no puede estar en
   * dos a la vez.
   *
   * Antes solo se quitaba de "leyendo" en algunos casos, y no de "por leer", así
   * que se acababa con el mismo libro en "por leer" y "lo he leído", que es lo
   * que se quejó quien lo usa. Al revés también: marcar "por leer" después de
   * haberlo leído lo dejaba en las dos.
   *
   * "Favorito" es la excepción: eso no dice en qué punto va la lectura, solo que
   * te gustó, y convive con cualquiera de los otros cuatro.
   */
  const ESTADOS = ['want', 'reading', 'read', 'dnf'];

  function toggleShelf(id, shelf) {
    const current = state.shelf[shelf] || {};
    if (current[id]) {
      delete current[id];
    } else {
      current[id] = { at: new Date().toISOString().slice(0, 10) };
      if (ESTADOS.includes(shelf)) {
        for (const otro of ESTADOS) {
          if (otro === shelf) continue;
          const c = state.shelf[otro];
          if (c && c[id]) delete c[id];
          if (c && Object.keys(c).length === 0) delete state.shelf[otro];
        }
      }
    }
    if (Object.keys(current).length === 0) delete state.shelf[shelf];
    else state.shelf[shelf] = current;
    saveState();
    paintAll();
  }

  const isIn = (id, shelf) => Boolean(state.shelf[shelf]?.[id]);

  /* ═══════════════════════════════════════════════════════════ avisos ═══ */

  let flashTimer = null;
  function flash(message) {
    let node = document.getElementById('vp-flash');
    if (!node) {
      node = document.createElement('div');
      node.id = 'vp-flash';
      node.setAttribute('role', 'status');
      node.setAttribute('aria-live', 'polite');
      node.className =
        'pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full border border-velvet-500/50 bg-[#21131d]/95 px-5 py-2.5 text-sm text-stone-100 opacity-0 shadow-2xl transition-opacity duration-300';
      document.body.append(node);
    }
    node.textContent = message;
    requestAnimationFrame(() => node.classList.remove('opacity-0'));
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => node.classList.add('opacity-0'), 2600);
  }

  /* ═══════════════════════════════════════════════════════ helpers DOM ═══ */

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  };

  const PEPPERS = ['🌶️', '🌶️🌶️', '🌶️🌶️🌶️', '🌶️🌶️🌶️🌶️', '🌶️🌶️🌶️🌶️🌶️'];
  const GRID_CLASSES = 'grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4';

  /* ═══════════════════════════════════════════════════════ catálogo ═══ */

  let catalog = null;
  let terms = {};
  let heaTerms = {};
  let catalogPromise = null;

  function loadCatalog() {
    if (catalogPromise) return catalogPromise;
    catalogPromise = fetch('/data/catalog.json', { credentials: 'omit' })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((data) => {
        catalog = data.books || [];
        terms = data.terms || {};
        heaTerms = data.hea || {};
        genreIds = new Set(data.genreIds || []);
        return catalog;
      })
      .catch((error) => {
        console.warn('Catálogo no disponible, se mantiene el HTML del servidor:', error.message);
        catalog = null;
        return null;
      });
    return catalogPromise;
  }

  /* Etiqueta de dos niveles: la frase en castellano arriba y el término en
     inglés debajo. Es el mismo criterio que el HTML del servidor, para que al
     filtrar no cambie el aspecto de nada. */
  function tagNode(id, href) {
    const info = terms[id] || { plain: id, es: '' };
    const node = el(href ? 'a' : 'span', 'tag2 tag2-sm');
    if (href) node.href = href;
    node.append(el('span', 'tag2-plain', info.plain));
    if (info.es && info.es.toLowerCase() !== String(info.plain).toLowerCase()) {
      node.append(el('span', 'tag2-term', info.es));
    }
    return node;
  }

  /**
   * Un id puede ser de género o de trope, y el cliente no lo sabe por sí solo.
   * El build manda la lista de géneros; lo que no esté en ella, es trope.
   */
  let genreIds = new Set();
  const baseFor = (id) => `/${genreIds.has(id) ? 'genero' : 'trope'}/${id}/`;

  /* ---------- tarjeta de libro (cliente) ---------- */

  function bookCard(book) {
    const article = el('article', 'card overflow-hidden rounded-2xl border border-white/10 bg-white/[.035] p-2');

    const wrap = el('div', 'relative overflow-hidden rounded-xl');
    const link = el('a', 'block');
    link.href = book.href;
    link.setAttribute('aria-hidden', 'true');
    link.tabIndex = -1;

    if (book.cover) {
      const img = document.createElement('img');
      img.className = 'cover';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.width = 2;
      img.height = 3;
      img.src = book.cover['480'] || book.cover['240'];
      img.srcset = `${book.cover['240']} 240w, ${book.cover['480']} 480w, ${book.cover['960']} 960w`;
      img.sizes = '(min-width:1024px) 21vw, (min-width:640px) 30vw, 45vw';
      img.alt = `Portada de ${book.title}`;
      link.append(img);
    } else {
      const ph = el('div', 'cover grid place-items-center overflow-hidden p-3');
      const inner = el('div', 'text-center');
      const title = el('p', 'font-display text-[0.95rem] leading-[1.15] text-stone-300', book.title);
      // El título va entero hasta tres líneas: una lectora que no sabe qué
      // libro es no puede ni buscarlo si está cortado.
      title.style.overflowWrap = 'anywhere';
      title.style.display = '-webkit-box';
      title.style.webkitBoxOrient = 'vertical';
      title.style.webkitLineClamp = '3';
      inner.append(title, el('p', 'mt-1.5 text-[9px] uppercase tracking-[0.18em] text-stone-600', 'portada pendiente'));
      ph.append(inner);
      link.append(ph);
    }
    wrap.append(link);

    if (book.status === 'upcoming') {
      const badge = el('span', 'absolute left-2 top-2 rounded-full bg-gold px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-ink', 'Próximamente');
      wrap.append(badge);
    }
    const spice = el('span', 'absolute right-2 top-2 rounded-full bg-ink/85 px-2 py-1 text-[11px] backdrop-blur');
    spice.className += book.spicy == null ? ' text-stone-500' : ' text-gold';
    spice.textContent = book.spicy == null ? 'sin consensusar' : `${PEPPERS[book.spicy - 1]} ${book.spicy}/5`;
    if (book.spicy == null) spice.title = 'Nadie ha confirmado el nivel todavía';
    wrap.append(spice);
    article.append(wrap);

    const body = el('div', 'px-1 pb-1 pt-3');
    const author = el('p', 'line-clamp-1 text-[11px] uppercase tracking-wider text-velvet-400');
    book.authorNames.forEach((name, i) => {
      if (i > 0) author.append(el('span', 'text-stone-600', ' & '));
      const a = el('a', 'transition hover:text-velvet-300', name);
      a.href = `/autora/${book.authorIds[i]}/`;
      author.append(a);
    });
    body.append(author);

    const h3 = el('h3', 'mt-1 line-clamp-2 min-h-[2.7rem] font-display text-lg leading-tight text-stone-100');
    const titleLink = el('a', 'transition hover:text-velvet-300', book.title);
    titleLink.href = book.href;
    h3.append(titleLink);
    body.append(h3);

    const heaRow = el('div', 'mt-2 flex min-h-5 flex-wrap items-center gap-1');
    const hea = book.hea && heaTerms[book.hea];
    if (hea) {
      const badge = el('span', `chip rounded-full px-2 py-0.5 text-[10px] ${book.hea === 'HEA' ? 'text-velvet-300' : book.hea === 'UNKNOWN' ? 'text-stone-500' : 'text-stone-300'}`, hea.plain);
      if (book.hea === 'UNKNOWN') badge.textContent = `${hea.plain} por confirmar`;
      heaRow.append(badge);
    }
    body.append(heaRow);

    const tagRow = el('div', 'mt-2 flex min-h-10 flex-col items-start gap-1');
    [...book.tropes, ...book.genres].slice(0, 3).forEach((t) => {
      tagRow.append(tagNode(t, baseFor(t)));
    });
    body.append(tagRow);
    article.append(body);
    return article;
  }

  function renderGrid(container, list) {
    container.replaceChildren();
    const grid = el('div', GRID_CLASSES);
    list.forEach((b, i) => {
      const card = bookCard(b);
      card.style.animationDelay = `${Math.min(i * 35, 300)}ms`;
      grid.append(card);
    });
    container.append(grid);
  }

/* ══════════════════════════════════════════════════════ filtros ═══ */

  /*
   * TRES GRUPOS, Y SOLO UNO PUEDE ESTAR PUESTO
   * --------------------------------------------
   * Nivel de spicy, género y cómo acaba son excluyentes entre sí. Pulsar uno
   * apaga los otros dos. Ella lo pidió el 26 de septiembre de 2026: cuando
   * eliges un nivel de spicy y luego un género, lo que quiere es mirar el
   * género, no las dos cosas a la vez. Con tres grupos y una casilla cada uno,
   * cualquier combinación es posible y casi ninguna es la que se quiere.
   *
   * Antes esto se acumulaba: los géneros eran enlaces a su propia página y el de
   * "cómo acaba" también, así que cada clic se llevaba por delante lo que hubiera
   * puesto antes. Y el resultado de pulsar spicy 5 y luego dark romance podía ser
   * cero libros, que parece un fallo y no lo es: es la combinación que no existe.
   *
   * La búsqueda de texto (q) NO cuenta. No es un botón, es escribir, y escribir
   * "mafia" mientras se mira un filtro es lo más normal del mundo.
   *
   * Sin JavaScript no hay filtros, pero tampoco es una pérdida: sin JS se ve el
   * catálogo entero y están las páginas de cada género y cada final, que es lo
   * que hay para el que no quiere JS.
   */

  const params = new URLSearchParams(location.search);
  const filters = {
    q: params.get('q') || '',
    spicy: params.get('spicy') || 'all',
    genre: params.get('g') || '',
    hea: params.get('hea') || '',
  };

  /* Los tres grupos. El orden es el de la página. */
  const GRUPOS = ['spicy', 'genre', 'hea'];

  function normalize(text) {
    return String(text || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[[\u0300-\u036f]-[\u0300-\u036f]]/g, '');
  }
  function match(book) {
    if (filters.spicy !== 'all') {
      if (filters.spicy === 'unknown') {
        if (book.spicy != null) return false;
      } else if (book.spicy !== Number(filters.spicy)) return false;
    }
    if (filters.genre && !book.genres.includes(filters.genre)) return false;
    if (filters.hea && book.hea !== filters.hea) return false;
    if (filters.q) {
      const hay = normalize([book.title, book.authorNames.join(' '), book.tropes.join(' '), book.genres.join(' '), book.series || ''].join(' '));
      const terms = normalize(filters.q).split(/\s+/).filter(Boolean);
      if (!terms.every((t) => hay.includes(t))) return false;
    }
    return true;
  }

  /* Poner un grupo apaga los otros dos. Volver a pulsar el mismo lo apaga.
     El "Todos" del nivel no se apaga a si mismo: es el estado de "sin filtro de
     nivel", y si se pulsara teniendo otro grupo puesto solo haria falta para
     dejarlo todo en blanco, que es lo que hace "Quitar filtros". */
  function activar(grupo, valor) {
    const vacio = grupo === 'spicy' ? 'all' : '';
    const apagando = filters[grupo] === valor && valor !== vacio;
    filters[grupo] = apagando ? vacio : valor;
    for (const otro of GRUPOS) if (otro !== grupo) filters[otro] = otro === 'spicy' ? 'all' : '';
  }

  function updateSpicyCounts() {
    if (!catalog) return;
    const counts = { all: catalog.length, unknown: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const b of catalog) {
      if (b.spicy == null) counts.unknown += 1;
      else if (b.spicy >= 1 && b.spicy <= 5) counts[b.spicy] += 1;
    }
    for (const [key, value] of Object.entries(counts)) {
      const node = document.querySelector(`[data-spicy-count="${key}"]`);
      if (node) node.textContent = `(${value})`;
    }
  }

  function syncUrl() {
    const next = new URLSearchParams();
    if (filters.q) next.set('q', filters.q);
    if (filters.spicy !== 'all') next.set('spicy', filters.spicy);
    if (filters.genre) next.set('g', filters.genre);
    if (filters.hea) next.set('hea', filters.hea);
    const qs = next.toString();
    history.replaceState(null, '', qs ? `?${qs}${location.hash}` : location.pathname + location.hash);
  }

  /* Pinta los tres grupos desde el estado. Una sola función para los tres, para
     que no se pueda pintar uno bien y otro mal: el fallo de siempre es tener el
     estado en un sitio y el dibujo en otro. */
  function pintarFiltros() {
    document.querySelectorAll('[data-spicy]').forEach((node) => {
      const on = node.dataset.spicy === filters.spicy;
      node.classList.toggle('chip-on', on);
      node.setAttribute('aria-pressed', String(on));
    });
    document.querySelectorAll('[data-genero]').forEach((node) => {
      const on = node.dataset.genero === filters.genre;
      node.classList.toggle('chip-on', on);
      node.setAttribute('aria-pressed', String(on));
    });
    document.querySelectorAll('[data-hea]').forEach((node) => {
      const on = node.dataset.hea === filters.hea;
      node.classList.toggle('chip-on', on);
      node.setAttribute('aria-pressed', String(on));
    });
  }

  function hayFiltro() {
    return filters.q !== '' || filters.spicy !== 'all' || filters.genre !== '' || filters.hea !== '';
  }

  /* Lo que está puesto ahora mismo, dicho como lo diría una persona. Para que no
     haya que adivinar por qué la lista es la que es. */
  function loQueHay() {
    const partes = [];
    if (filters.spicy !== 'all') {
      partes.push(
        filters.spicy === 'unknown'
          ? 'nivel sin consensusar'
          : `nivel de spicy ${filters.spicy} de 5`,
      );
    }
    if (filters.genre) partes.push(((terms[filters.genre] || {}).plain || filters.genre).toLowerCase());
    if (filters.hea) partes.push(`final ${((heaTerms[filters.hea] || {}).plain || filters.hea).toLowerCase()}`);
    if (filters.q) partes.push(`«${filters.q}»`);
    return partes;
  }

  function applyFilters() {
    const gridHost = document.getElementById('grid');
    if (!gridHost || !catalog) return;
    const list = catalog.filter(match);
    renderGrid(gridHost, list);
    const counter = document.getElementById('result-count');
    if (counter) counter.textContent = `${list.length} ${list.length === 1 ? 'libro' : 'libros'}`;
    const empty = document.getElementById('grid-empty');
    if (empty) empty.classList.toggle('hidden', list.length > 0);
    const clear = document.getElementById('clear-filters');
    if (clear) clear.classList.toggle('hidden', !hayFiltro());
    const nota = document.getElementById('filtro-activo');
    if (nota) {
      const partes = loQueHay();
      nota.textContent = partes.length ? `Filtrando por ${partes.join(' · ')}` : '';
      nota.classList.toggle('hidden', !partes.length);
    }
  }

  function initFilters() {
    const search = document.getElementById('q');
    const gridHost = document.getElementById('grid');
    if (!search || !gridHost) return;

    search.value = filters.q;

    let timer = null;
    search.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        filters.q = search.value.trim();
        syncUrl();
        applyFilters();
      }, 160);
    });

    const boton = (selector, grupo, leer) => {
      document.querySelectorAll(selector).forEach((node) => {
        node.addEventListener('click', (event) => {
          event.preventDefault();
          activar(grupo, leer(node));
          pintarFiltros();
          syncUrl();
          applyFilters();
        });
      });
    };

    boton('[data-spicy]', 'spicy', (n) => n.dataset.spicy);
    boton('[data-genero]', 'genre', (n) => n.dataset.genero);
    boton('[data-hea]', 'hea', (n) => n.dataset.hea);

    document.getElementById('clear-filters')?.addEventListener('click', () => {
      filters.q = '';
      filters.spicy = 'all';
      filters.genre = '';
      filters.hea = '';
      search.value = '';
      pintarFiltros();
      syncUrl();
      applyFilters();
    });

    updateSpicyCounts();
    pintarFiltros();
    applyFilters();
  }

  /* ═════════════════════════════════════════════════════ estantería ═══ */

  let activeShelf = 'want';

  function renderShelf() {
    const panel = document.getElementById('shelf-panel');
    if (!panel || !catalog) return;

    SHELVES.forEach((s) => {
      const node = document.querySelector(`[data-count="${s}"]`);
      if (node) node.textContent = String(countShelf(s));
      const tab = document.querySelector(`[data-shelf="${s}"]`);
      if (tab) {
        const on = s === activeShelf;
        tab.classList.toggle('border-velvet-500', on);
        tab.classList.toggle('text-stone-100', on);
        tab.classList.toggle('border-transparent', !on);
        tab.classList.toggle('text-stone-500', !on);
        tab.setAttribute('aria-selected', String(on));
      }
    });

    panel.replaceChildren();
    const ids = shelfIds(activeShelf);
    const books = ids.map((id) => catalog.find((b) => b.id === id)).filter(Boolean);

    if (!books.length) {
      const empty = el('div', 'rounded-2xl border border-dashed border-white/15 px-4 py-14 text-center');
      empty.append(
        el('p', 'text-stone-400', `Todavía no tienes nada en «${SHELF_LABEL[activeShelf]}».`),
        el('p', 'mt-2 text-xs text-stone-500', 'Abre cualquier ficha y pulsa el botón que corresponda.'),
      );
      panel.append(empty);
      return;
    }

    const list = el('ul', 'grid gap-3 sm:grid-cols-2 lg:grid-cols-3');
    for (const book of books) {
      const item = el('li', 'flex gap-3 rounded-xl border border-white/10 bg-white/[.035] p-2');

      const coverLink = el('a', 'shrink-0');
      coverLink.href = book.href;
      const cover = document.createElement('img');
      cover.className = 'h-28 w-[5.6rem] rounded-lg object-cover';
      cover.loading = 'lazy';
      cover.decoding = 'async';
      cover.alt = `Portada de ${book.title}`;
      cover.src = book.cover ? book.cover['240'] || book.cover['480'] : '/favicon.svg';
      coverLink.append(cover);
      item.append(coverLink);

      const text = el('div', 'min-w-0 flex-1 py-0.5');
      const a = el('a', 'line-clamp-1 text-[11px] uppercase tracking-wider text-velvet-400', book.authorNames[0]);
      a.href = `/autora/${book.authorIds[0]}/`;
      const t = el('a', 'mt-1 line-clamp-2 font-display text-base text-stone-100 transition hover:text-velvet-300', book.title);
      t.href = book.href;
      text.append(a, t, el('p', `mt-1.5 text-[11px] ${book.spicy == null ? 'text-stone-500' : 'text-gold'}`, book.spicy == null ? 'nivel sin consensusar' : `${PEPPERS[book.spicy - 1]} ${book.spicy}/5`));

      const note = state.notes[book.id];
      if (note?.text) {
        const preview = el('p', 'mt-1.5 line-clamp-2 text-xs leading-5 text-stone-500', note.text);
        if (note.spoiler) preview.classList.add('spoiler-hidden');
        text.append(preview);
      }

      const row = el('div', 'mt-2 flex flex-wrap gap-1.5');
      SHELVES.forEach((s) => {
        if (s === activeShelf) return;
        const b = el('button', 'chip min-h-8 rounded-full px-2.5 text-[10px] text-stone-400 transition hover:border-velvet-500', SHELF_LABEL[s]);
        b.type = 'button';
        b.addEventListener('click', () => toggleShelf(book.id, s));
        row.append(b);
      });
      const remove = el('button', 'chip min-h-8 rounded-full px-2.5 text-[10px] text-stone-500 transition hover:border-velvet-700 hover:text-velvet-300', 'Quitar');
      remove.type = 'button';
      remove.addEventListener('click', () => toggleShelf(book.id, activeShelf));
      row.append(remove);
      text.append(row);

      item.append(text);
      list.append(item);
    }
    panel.append(list);
  }

  function initShelf() {
    const panel = document.getElementById('shelf-panel');
    if (!panel) return;

    document.querySelectorAll('[data-shelf]').forEach((tab) => {
      tab.addEventListener('click', () => {
        activeShelf = tab.dataset.shelf;
        renderShelf();
      });
    });

    document.getElementById('export-shelf')?.addEventListener('click', () => {
      const payload = {
        exportedAt: new Date().toISOString(),
        app: 'Velvet Páginas',
        ...state,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `velvet-pages-mi-esteria-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      flash('Descargado. Guárdalo si quieres llevarlo a otro dispositivo.');
    });
  }

  /* ══════════════════════════════════════════ estado en la ficha ═══ */

  const STATE_BUTTONS = [
    ['want', 'Por leer'],
    ['reading', 'Lo estoy leyendo'],
    ['read', 'Lo he leído'],
    ['favorites', 'Favorito'],
    ['dnf', 'Lo dejé'],
  ];

  function renderBookState(host, bookId) {
    host.replaceChildren();

    const wrap = el('div', 'rounded-2xl border border-white/10 bg-white/[.03] p-4');
    wrap.append(el('h2', 'text-xs font-semibold uppercase tracking-widest text-gold', 'Mi estantería'));

    const row = el('div', 'mt-3 flex flex-wrap gap-1.5');
    for (const [shelf, label] of STATE_BUTTONS) {
      const on = isIn(bookId, shelf);
      const b = el('button', `chip min-h-9 rounded-full px-3 text-[11px] transition ${on ? 'chip-on' : 'text-stone-400 hover:border-velvet-500'}`, label);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(on));
      b.addEventListener('click', () => toggleShelf(bookId, shelf));
      row.append(b);
    }
    wrap.append(row);

    /*
     * Nota privada, solo para quien la escribe.
     *
     * La casilla de spoiler se quitó de aquí porque ya está en los comentarios,
     * y allí sí hace falta: los comentarios los lee otra gente, y cualquiera que
     * se lose con el final le arruina el libro a quien aún no lo ha leído. En tu
     * propia nota no hay a quién protegerte, y tener el mismo aviso en dos sitios
     * solo hacía que saltara el primero.
     *
     * Las notas que ya estaban guardadas con la marca se siguen ocultando, para
     * que al quitar la casilla no aparezca de golpe algo que se decidió
     * esconder. Al guardar otra vez, la marca se va sola.
     */
    const noteWrap = el('div', 'mt-4');
    noteWrap.append(el('label', 'text-[10px] uppercase tracking-widest text-stone-500', 'Mi nota (solo la veo yo)'));
    const area = document.createElement('textarea');
    area.rows = 4;
    area.className = 'mt-2 w-full rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-stone-100 outline-none transition placeholder:text-stone-600 focus:border-velvet-500';
    area.placeholder = 'Qué me gustó, qué me chirrió, la cita que me llevo…';
    const note = state.notes[bookId] || {};
    area.value = note.text || '';
    noteWrap.append(area);

    const noteActions = el('div', 'mt-3 flex flex-wrap items-center gap-2');
    const save = el('button', 'btn btn-primary min-h-9 text-xs', 'Guardar nota');
    save.type = 'button';
    save.addEventListener('click', () => {
      const text = area.value.trim();
      if (text) {
        state.notes[bookId] = { text, updated: new Date().toISOString() };
        saveState();
        flash('Nota guardada en este navegador.');
        renderBookState(host, bookId);
        return;
      }
      /*
       * Antes, guardar con la caja vacía borraba la nota y lo decia. Pero si
       * nunca habías escrito nada, no habías borrado nada, y el aviso sonaba a
       * que se había roto algo. Ahora solo se dice "borrada" cuando de verdad
       * había una nota, y si no la había, no se toca nada y se dice que no hay
       * nada escrito.
       */
      if (note.text) {
        delete state.notes[bookId];
        saveState();
        flash('Nota borrada.');
      } else {
        flash('No hay nada escrito. Si quieres quitarla, usa el botón de borrar.');
      }
      renderBookState(host, bookId);
    });
    noteActions.append(save);

    /* Borrar deja de ser el efecto secundario de guardar una caja vacía, y pasa
       a ser algo que se pide a propósito. */
    if (note.text) {
      const drop = el('button', 'btn btn-ghost min-h-9 text-xs', 'Borrar la nota');
      drop.type = 'button';
      drop.addEventListener('click', () => {
        delete state.notes[bookId];
        saveState();
        flash('Nota borrada.');
        renderBookState(host, bookId);
      });
      noteActions.append(drop);
    }

    if (note.text && note.spoiler) {
      const reveal = el('button', 'btn btn-ghost min-h-9 text-xs', 'Enséñame la nota');
      reveal.type = 'button';
      const revealed = el('p', 'mt-2 whitespace-pre-line rounded-xl border border-velvet-700/40 bg-velvet-800/10 p-3 text-sm leading-6 text-stone-200', note.text);
      revealed.classList.add('spoiler-hidden');
      reveal.addEventListener('click', () => {
        revealed.classList.toggle('spoiler-hidden');
        reveal.textContent = revealed.classList.contains('spoiler-hidden') ? 'Enséñame la nota' : 'Ocultar de nuevo';
      });
      noteActions.append(reveal);
      noteWrap.append(revealed);
    }

    noteWrap.append(noteActions);
    wrap.append(noteWrap);

    const tags = state.tags[bookId];
    if (tags?.length) {
      const tagRow = el('div', 'mt-3 flex flex-wrap gap-1.5');
      tags.forEach((tag) => {
        const chip = el('span', 'chip rounded-full px-2.5 py-1 text-[10px] text-stone-300', `#${tag}`);
        const x = el('button', 'ml-1 text-stone-500 hover:text-velvet-300', '×');
        x.type = 'button';
        x.setAttribute('aria-label', `Quitar la etiqueta ${tag}`);
        x.addEventListener('click', () => {
          state.tags[bookId] = tags.filter((t) => t !== tag);
          if (!state.tags[bookId].length) delete state.tags[bookId];
          saveState();
          renderBookState(host, bookId);
        });
        chip.append(x);
        tagRow.append(chip);
      });
      wrap.append(tagRow);
    }

    const tagForm = el('form', 'mt-3 flex gap-2');
    const tagInput = document.createElement('input');
    tagInput.type = 'text';
    tagInput.maxLength = 24;
    tagInput.placeholder = 'Añade una etiqueta';
    // El texto largo va en el title: en la barra lateral el campo es estrecho y
    // un texto largo se corta a media palabra, que es peor que no ponerlo.
    tagInput.title = 'Corta y para ti, como «no podía soltar el móvil»';
    tagInput.className = 'min-h-9 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-xs text-stone-100 outline-none placeholder:text-stone-600 focus:border-velvet-500';
    const tagSubmit = el('button', 'btn btn-ghost min-h-9 text-xs', 'Añadir');
    tagSubmit.type = 'submit';
    tagForm.append(tagInput, tagSubmit);
    tagForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const value = tagInput.value.trim().replace(/^#/, '').replace(/[<>]/g, '').slice(0, 24);
      if (!value) return;
      const list = state.tags[bookId] || [];
      if (!list.includes(value)) state.tags[bookId] = [...list, value];
      saveState();
      renderBookState(host, bookId);
    });
    wrap.append(tagForm);

    host.append(wrap);
  }

  function initBookState() {
    document.querySelectorAll('[data-book-state]').forEach((host) => {
      renderBookState(host, host.dataset.bookState);
    });
  }

  /* ══════════════════════════════════════════════════ instalable ═══ */

  /**
   * Si la lectora ya ha dicho que no, no se vuelve a preguntar.
   *
   * Estaba en sessionStorage, que se borra al cerrar el navegador: significa
   * que el aviso volvía en cada sesión, y encima en un bloque fijo pegado al
   * borde que se cruzaba con lo que estabas leyendo. Preguntar una vez y
   * respetar el no es lo normal en una app.
   */
  const CLAVE_NO_PREGUNTAR = 'velvet.install.no-preguntar';
  const noPreguntar = () => {
    try {
      return localStorage.getItem(CLAVE_NO_PREGUNTAR) === '1';
    } catch {
      return false;
    }
  };
  const dejarDePreguntar = () => {
    try {
      localStorage.setItem(CLAVE_NO_PREGUNTAR, '1');
    } catch {
      /* sin almacenamiento: se preguntara otra vez, que es lo de antes */
    }
  };

  function initInstall() {
    let deferred = null;
    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    if (standalone || noPreguntar()) return;

    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (isIos) {
      // No en cuanto se abre la página, que es justo cuando alguien está
      // leyendo. Un aviso que salta al entrar se lee como un anuncio.
      setTimeout(() => {
        if (!noPreguntar()) showIosHint();
      }, 12000);
    }

    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      deferred = event;
      if (noPreguntar()) return;
      showBanner(() => {
        deferred.prompt();
        deferred.userChoice.finally(() => {
          deferred = null;
          banner.remove();
        });
      });
    });

    window.addEventListener('appinstalled', () => {
      dejarDePreguntar();
      flash('Instalada. Ya tienes Velvet Páginas en la pantalla de inicio.');
    });
  }

  function showBanner(onAccept) {
    const banner = el('div', 'fixed inset-x-3 bottom-3 z-40 mx-auto max-w-sm rounded-2xl border border-velvet-500/40 bg-[#21131d]/95 p-4 shadow-2xl backdrop-blur sm:left-auto sm:right-6');
    banner.append(
      el('p', 'text-sm text-stone-100', '¿Te la llevas?'),
      el('p', 'mt-1 text-xs leading-5 text-stone-400', 'Velvet Páginas funciona sin conexión y se abre como una app. Gratis y sin instalar nada raro.'),
    );
    const row = el('div', 'mt-3 flex gap-2');
    const accept = el('button', 'btn btn-primary min-h-9 text-xs', 'Instalar');
    accept.type = 'button';
    accept.addEventListener('click', onAccept);
    const later = el('button', 'btn btn-ghost min-h-9 text-xs', 'Ahora no');
    later.type = 'button';
    const dismiss = () => {
      dejarDePreguntar();
      banner.remove();
    };
    later.addEventListener('click', dismiss);
    row.append(accept, later);
    banner.append(row);
    document.body.append(banner);
  }

  function showIosHint() {
    const banner = el('div', 'fixed inset-x-3 bottom-3 z-40 mx-auto max-w-sm rounded-2xl border border-gold/30 bg-[#21131d]/95 p-4 shadow-2xl backdrop-blur');
    banner.append(
      el('p', 'text-sm text-stone-100', 'Para tenerla como app'),
      el('p', 'mt-1 text-xs leading-5 text-stone-400', 'Toca Compartir y luego «Añadir a pantalla de inicio». Así la abres a pantalla completa y funciona sin cobertura.'),
    );
    const close = el('button', 'btn btn-ghost mt-3 min-h-9 text-xs', 'Entendido');
    close.type = 'button';
    close.addEventListener('click', () => {
      dejarDePreguntar();
      banner.remove();
    });
    banner.append(close);
    document.body.append(banner);
  }

  /* ═══════════════════════════════════════════════════ sincronía ═══ */

  function syncAcrossTabs() {
    window.addEventListener('storage', (event) => {
      if (event.key !== KEY) return;
      state = readState();
      paintAll();
    });
  }

  function paintAll() {
    renderShelf();
    document.querySelectorAll('[data-book-state]').forEach((host) => renderBookState(host, host.dataset.bookState));
  }

  /* ═══════════════════════════════════════════════════════ arranque ═══ */

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch((error) => console.warn('Sin service worker:', error.message));
    });
  }

  function start() {
    initFilters();
    initShelf();
    initBookState();
    initInstall();
    syncAcrossTabs();
    registerServiceWorker();
    loadCatalog().then((data) => {
      if (!data) return;
      updateSpicyCounts();
      applyFilters();
      renderShelf();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  /* ═══════════════════════════════════════════════════ menú móvil ═══ */

  const menuToggle = document.getElementById('menu-toggle');
  const mobileMenu = document.getElementById('mobile-menu');

  if (menuToggle && mobileMenu) {
    menuToggle.addEventListener('click', () => {
      const isOpen = !mobileMenu.classList.contains('hidden');
      mobileMenu.classList.toggle('hidden', isOpen);
      menuToggle.setAttribute('aria-expanded', String(!isOpen));
      menuToggle.setAttribute('aria-label', isOpen ? 'Abrir menú' : 'Cerrar menú');
    });

    // Cerrar menú al hacer clic en un enlace
    mobileMenu.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        mobileMenu.classList.add('hidden');
        menuToggle.setAttribute('aria-expanded', 'false');
        menuToggle.setAttribute('aria-label', 'Abrir menú');
      });
    });
  }
})();
