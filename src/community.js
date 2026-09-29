/**
 * community.js — la parte social de Velvet Pages.
 *
 * Decisiones que no se negocian:
 *
 *  1. Sin SDK. Supabase se habla por REST con fetch. El SDK son unos 50 kB que
 *     aquí no aportan nada, y este proyecto no lleva ninguna dependencia en el
 *     navegador.
 *  2. Nunca bloquea la página. La ficha se pinta desde el HTML del servidor; si
 *     Supabase está caído, lento o apagado, la ficha se sigue leyendo igual.
 *  3. Nada de innerHTML con datos que vienen de fuera. Todo con createElement y
 *     textContent.
 *  4. La sesión anónima se pide SOLO al escribir, nunca al leer. Cada sesión
 *     crea una fila en auth.users, así que pedirla al cargar la página
 *     convertiría cada visita en una fila nueva: exactamente el abuso que
 *     avisa la documentación de Supabase. Leer no necesita sesión porque la
 *     política deja ver lo publicado sin estar identificada.
 *  5. Los spoilers están ocultos de verdad, no tapados. El caso de uso es leer
 *     en el móvil sin ir a comprobar nada antes.
 */
(() => {
  'use strict';

  const CFG = window.VP_SUPABASE || {};
  const KEY = CFG.anonKey;
  const BASE = (CFG.url || '').replace(/\/$/, '');

  /* 'off' = no configurado · 'idle' = listo · 'disabled' = proyecto sin sesión
     anónima · 'error' = no se pudo contactar · 'on' = funcionando. */
  let status = BASE && KEY ? 'idle' : 'off';
  let session = null;
  let nickname = '';
  let inflight = null;

  const KEYSTORE = 'velvet.v2';
  const store = () => {
    try {
      return JSON.parse(localStorage.getItem(KEYSTORE) || 'null') || {};
    } catch {
      return {};
    }
  };
  const saveStore = (patch) => {
    try {
      localStorage.setItem(KEYSTORE, JSON.stringify({ ...store(), ...patch }));
    } catch {
      /* almacenamiento lleno: no es motivo para romper la web */
    }
  };

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  };
  const button = (label, className, onClick) => {
    const node = el('button', className, label);
    node.type = 'button';
    if (onClick) node.addEventListener('click', onClick);
    return node;
  };
  const CHIP = 'chip min-h-8 rounded-full px-2.5 text-[10px] transition text-stone-400 hover:border-velvet-500';
  const CHIP_ON = 'chip chip-on min-h-8 rounded-full px-2.5 text-[10px] transition';

  /* ═════════════════════════════════════════════════════════ red ═══ */

  async function api(path, { method = 'GET', body = null, auth = true } = {}) {
    const headers = { apikey: KEY };
    if (body) headers['Content-Type'] = 'application/json';
    if (auth && session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;
    const res = await fetch(`${BASE}/rest/v1/${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 204) return null;
    const text = await res.text();
    if (!res.ok) {
      let message = text;
      try {
        message = JSON.parse(text).message || text;
      } catch {
        /* respuesta no JSON */
      }
      const error = new Error(message);
      error.status = res.status;
      throw error;
    }
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }

  async function authApi(path, body) {
    const res = await fetch(`${BASE}/auth/v1/${path}`, {
      method: 'POST',
      headers: { apikey: KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    let data = null;
    try {
      data = JSON.parse(text);
    } catch {
      /* sin cuerpo JSON */
    }
    if (!res.ok) {
      const error = new Error(data?.msg || data?.error_description || data?.message || text);
      error.code = data?.error_code || '';
      error.status = res.status;
      throw error;
    }
    return data;
  }

  /* ════════════════════════════════════════════════════ sesión ═══ */

  const isExpired = (s) => !s || !s.expires_at || new Date(s.expires_at).getTime() - Date.now() < 60_000;
  const uid = () => session?.user_id || session?.user?.id || null;

  async function ensureSession() {
    if (status === 'off' || status === 'disabled') return null;
    if (session && !isExpired(session)) return session;

    const saved = store().session;
    if (saved && !isExpired(saved)) {
      session = saved;
      return session;
    }
    if (saved?.refresh_token) {
      try {
        const fresh = await authApi('token?grant_type=refresh_token', { refresh_token: saved.refresh_token });
        session = makeSession(fresh);
        saveStore({ session });
        return session;
      } catch {
        /* sesión caducada e irrecuperable: se pide una nueva */
      }
    }

    if (inflight) return inflight;
    inflight = (async () => {
      try {
        const fresh = await authApi('signup', { data: {} });
        session = makeSession(fresh);
        saveStore({ session });
        status = 'on';
        return session;
      } catch (error) {
        status = error.code === 'anonymous_provider_disabled' ? 'disabled' : 'error';
        return null;
      } finally {
        inflight = null;
      }
    })();
    return inflight;
  }

  const makeSession = (fresh) => ({
    access_token: fresh.access_token,
    refresh_token: fresh.refresh_token,
    user_id: fresh.user?.id,
    expires_at: new Date(Date.now() + (fresh.expires_in || 3600) * 1000).toISOString(),
  });

  const waitNickname = () => {
    const stored = store().nickname;
    if (stored) return Promise.resolve(stored);
    return new Promise((resolve) => {
      const box = el('div', 'fixed inset-0 z-[60] grid place-items-center bg-black/70 p-4');
      const form = el('form', 'w-full max-w-sm rounded-2xl border border-white/10 bg-ink-2 p-6');
      form.append(
        el('h2', 'font-display text-2xl', '¿Cómo te llamas?'),
        el('p', 'mt-2 text-xs leading-5 text-stone-400', 'Es el único nombre que verán las demás lectoras. No hace falta que sea el tuyo.'),
      );
      const input = document.createElement('input');
      input.maxLength = 24;
      input.required = true;
      input.className = 'mt-4 min-h-11 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-stone-100 outline-none focus:border-velvet-500';
      input.placeholder = 'Tu apodo';
      form.append(input);

      const close = (value) => {
        document.removeEventListener('keydown', onKey);
        box.remove();
        resolve(value);
      };
      const onKey = (event) => {
        if (event.key === 'Escape') close(null);
      };
      document.addEventListener('keydown', onKey);

      const row = el('div', 'mt-4 flex gap-2');
      row.append(
        button('Guardar', 'btn btn-primary flex-1', () => {
          const value = input.value.trim().replace(/[<>]/g, '').slice(0, 24);
          if (value.length < 2) return;
          nickname = value;
          saveStore({ nickname: value });
          close(value);
        }),
      );
      form.append(row);
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        form.querySelector('button').click();
      });
      box.append(form);
      document.body.append(box);
      input.focus();
    });
  };

  /* ══════════════════════════════════════════════════ comentarios ═══ */

  const REACTIONS = [
    { id: 'llorar', label: 'Me hizo llorar' },
    { id: 'choro', label: 'Lloré horas' },
    { id: 'vibes', label: 'Vibing' },
    { id: 'spoiler', label: 'Cuidado, spoilera' },
    { id: 'tercerizada', label: 'Tercera persona' },
  ];

  const timeAgo = (iso) => {
    const then = new Date(iso).getTime();
    if (!Number.isFinite(then)) return '';
    const mins = Math.round((Date.now() - then) / 60000);
    if (mins < 1) return 'ahora';
    if (mins < 60) return `hace ${mins} min`;
    const hours = Math.round(mins / 60);
    if (hours < 24) return `hace ${hours} h`;
    const days = Math.round(hours / 24);
    if (days < 30) return `hace ${days} d`;
    return new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  function commentNode(c, { onReact, onReport, myReactions }) {
    const item = el('article', 'rounded-xl border border-white/10 bg-white/[.03] p-4');

    const head = el('div', 'flex flex-wrap items-center justify-between gap-2');
    head.append(el('span', 'text-xs text-stone-300', c.nickname));
    head.append(el('time', 'text-[10px] text-stone-600', timeAgo(c.created_at)));
    item.append(head);

    if (c.is_spoiler) {
      // El texto no existe en el DOM hasta que alguien pulsa: un fondo
      // semitransparente lo dejaría intuir, que es justo lo que no vale.
      const body = el('p', 'mt-2 whitespace-pre-line text-sm leading-6 text-stone-300', c.body);
      const veil = el('div', 'mt-2 rounded-lg border border-velvet-700/40 bg-velvet-800/10 p-3 text-center');
      veil.append(
        el('p', 'text-xs text-velvet-300', 'Esto es un spoiler'),
        button('Enséñamelo', 'btn btn-ghost mt-2 min-h-9 text-xs', () => veil.replaceWith(body)),
      );
      item.append(veil);
    } else {
      item.append(el('p', 'mt-2 whitespace-pre-line text-sm leading-6 text-stone-300', c.body));
    }

    const row = el('div', 'mt-3 flex flex-wrap items-center gap-1.5');
    for (const r of REACTIONS) {
      const on = myReactions.includes(r.id);
      row.append(button(on ? `${r.label} ·` : r.label, on ? CHIP_ON : CHIP, () => onReact(c.id, r.id, on)));
    }
    row.append(
      button(
        'Reportar',
        'chip ml-auto min-h-8 rounded-full px-2.5 text-[10px] text-stone-600 transition hover:border-velvet-700 hover:text-velvet-300',
        () => onReport(c.id),
      ),
    );
    item.append(row);
    return item;
  }

  function reportDialog() {
    const REASONS = [
      'Es un spoiler sin marcar',
      'Insulto o acoso',
      'No tiene que ver con el libro',
      'Contenido que no corresponde',
      'Otra cosa',
    ];
    return new Promise((resolve) => {
      const box = el('div', 'fixed inset-0 z-[60] grid place-items-center bg-black/70 p-4');
      const form = el('form', 'w-full max-w-sm rounded-2xl border border-white/10 bg-ink-2 p-6');
      form.append(el('h2', 'font-display text-2xl', '¿Por qué lo reportas?'));
      const list = el('div', 'mt-4 space-y-2');
      for (const reason of REASONS) {
        const label = el('label', 'flex cursor-pointer items-center gap-3 rounded-xl border border-white/10 px-3 py-2.5 text-sm text-stone-300');
        const radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = 'motivo';
        radio.value = reason;
        label.append(radio, document.createTextNode(reason));
        list.append(label);
      }
      form.append(list);
      const close = (value) => {
        document.removeEventListener('keydown', onKey);
        box.remove();
        resolve(value);
      };
      const onKey = (event) => {
        if (event.key === 'Escape') close(null);
      };
      document.addEventListener('keydown', onKey);
      const row = el('div', 'mt-5 flex gap-2');
      row.append(
        button('Enviar', 'btn btn-primary flex-1', () => {
          const chosen = form.querySelector('input:checked');
          if (chosen) close(chosen.value);
        }),
        button('Cancelar', 'btn btn-ghost', () => close(null)),
      );
      form.append(row);
      box.append(form);
      document.body.append(box);
    });
  }

  async function mountComments(host) {
    const bookId = host.dataset.comments;
    host.replaceChildren();

    const note = (text) => {
      host.append(el('p', 'rounded-xl border border-dashed border-white/15 p-4 text-sm leading-6 text-stone-400', text));
    };

    if (status === 'off') {
      note('Los comentarios se activan al conectar la base de datos. Mientras tanto, esta ficha guarda tus notas privadas.');
      return;
    }

    const loading = el('p', 'text-sm text-stone-500', 'Cargando lo que dicen las lectoras…');
    host.append(loading);

    /* Lectura sin sesión: la política deja ver lo publicado sin estar
       identificada, y así una visita no crea una fila nueva en la base. */
    let rows = [];
    let mine = [];
    try {
      rows =
        (await api(
          `comments?book_id=eq.${encodeURIComponent(bookId)}&status=eq.published&order=created_at.desc&limit=60&select=id,nickname,body,is_spoiler,created_at`,
          { auth: false },
        )) || [];
      const ids = rows.map((r) => r.id).join(',');
      mine = ids && session?.access_token ? (await api(`reactions?comment_id=in.(${ids})&select=comment_id,kind`)) || [] : [];
    } catch {
      host.replaceChildren();
      note('No hemos podido cargar los comentarios ahora mismo.');
      return;
    }

    const myKinds = new Set(mine.map((m) => `${m.comment_id}:${m.kind}`));
    const reactionsFor = (id) => REACTIONS.filter((r) => myKinds.has(`${id}:${r.id}`)).map((r) => r.id);

    const reload = async () => {
      host.replaceChildren(loading);
      try {
        rows =
          (await api(
            `comments?book_id=eq.${encodeURIComponent(bookId)}&status=eq.published&order=created_at.desc&limit=60&select=id,nickname,body,is_spoiler,created_at`,
            { auth: false },
          )) || [];
      } catch {
        rows = [];
      }
      render();
    };

    const onReact = async (commentId, kind, wasOn) => {
      const s = await ensureSession();
      if (!s) return;
      try {
        if (wasOn) {
          await api(`reactions?comment_id=eq.${commentId}&kind=eq.${kind}&user_id=eq.${uid()}`, { method: 'DELETE' });
        } else {
          await api('reactions', { method: 'POST', body: { comment_id: commentId, kind, user_id: uid() } });
        }
        await reload();
      } catch {
        note('No se ha podido guardar la reacción.');
      }
    };

    const onReport = async (commentId) => {
      const reason = await reportDialog();
      if (!reason) return;
      const s = await ensureSession();
      if (!s) return;
      try {
        await api('reports', { method: 'POST', body: { target_type: 'comment', target_id: commentId, reason, user_id: uid() } });
        const toast = el('p', 'mt-3 text-xs text-gold', 'Gracias. Lo miramos.');
        host.append(toast);
        setTimeout(() => toast.remove(), 4000);
      } catch {
        note('No se ha podido enviar el reporte.');
      }
    };

    /* ---- formulario ---- */
    const form = el('form', 'rounded-2xl border border-white/10 bg-white/[.03] p-4');
    const area = document.createElement('textarea');
    area.rows = 3;
    area.maxLength = 2000;
    area.className =
      'mt-3 w-full rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-stone-100 outline-none placeholder:text-stone-600 focus:border-velvet-500';
    area.placeholder = 'Cuéntanos lo que quieras del libro. Si hay spoiler márcalo abajo.';
    form.append(area);

    const opts = el('div', 'mt-2 flex flex-wrap items-center gap-3');
    const spoiler = document.createElement('input');
    spoiler.type = 'checkbox';
    spoiler.id = `sp-${bookId}`;
    spoiler.className = 'h-4 w-4 accent-velvet-500';
    const spoilerLabel = el('label', 'cursor-pointer text-xs text-stone-400', 'Es spoiler: quedará oculto y se podrá ver si quieres saberlo');
    spoilerLabel.htmlFor = spoiler.id;
    opts.append(spoiler, spoilerLabel);
    form.append(opts);

    const statusLine = el('p', 'mt-2 text-xs text-stone-600');
    const send = button('Publicar', 'btn btn-primary mt-3 min-h-10 text-xs', async () => {
      const body = area.value.trim();
      if (body.length < 1) {
        statusLine.textContent = 'Escribe algo antes de publicar.';
        return;
      }
      // La sesión se pide aquí, al publicar, y no antes.
      const s = await ensureSession();
      if (!s) {
        statusLine.textContent =
          status === 'disabled'
            ? 'El acceso anónimo está apagado en la base de datos.'
            : 'No hemos podido conectar. Inténtalo en un rato.';
        return;
      }
      const name = nickname || store().nickname || (await waitNickname());
      if (!name) return;
      send.disabled = true;
      statusLine.textContent = 'Publicando…';
      try {
        await api('comments', {
          method: 'POST',
          body: { book_id: bookId, user_id: uid(), nickname: name, body, is_spoiler: spoiler.checked },
        });
        area.value = '';
        spoiler.checked = false;
        statusLine.textContent = '';
        await reload();
      } catch (error) {
        statusLine.textContent =
          error.status === 429 || /limit/i.test(error.message)
            ? 'Has publicado mucho últimamente. Pruébalo dentro de un rato.'
            : 'No se ha podido publicar. Inténtalo más tarde.';
      } finally {
        send.disabled = false;
      }
    });
    form.append(send, statusLine);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      send.click();
    });

    const render = () => {
      host.replaceChildren(form);
      host.append(
        el('h3', 'mt-6 text-xs font-semibold uppercase tracking-widest text-gold', `${rows.length} ${rows.length === 1 ? 'comentario' : 'comentarios'}`),
      );
      if (!rows.length) {
        host.append(el('p', 'mt-3 text-sm text-stone-500', 'Todavía no ha escrito nadie. Si lo has leído, tú eres la primera.'));
        return;
      }
      const list = el('div', 'mt-3 space-y-3');
      for (const c of rows) list.append(commentNode(c, { onReact, onReport, myReactions: reactionsFor(c.id) }));
      host.append(list);
    };

    render();
  }

  /* ═══════════════════════════════════════════════ voto de nivel ═══ */

  /**
   * Rótulos de los tres grupos. Van en mayúsculas porque el CSS los lleva con
   * `uppercase`, y así el HTML y lo que se ve son lo mismo.
   *
   * Lo de «tipo de final» en vez de «final» no es un capricho: con «Final» la
   * lectora lee un encabezado de la ficha, no una pregunta. Lo mismo con
   * «nivel de spicy» y «escena erótica».
   */
  const ROTULOS = {
    nivel: 'Nivel de spicy',
    escena: 'Escena erótica',
    final: 'Tipo de final',
  };

  /** Qué significa la escala de 1 a 5, que en ningún otro sitio está escrito. */
  const GLOSA_NIVEL =
    'De 1 (un roce, nada explícito) a 5 (se describe de forma explícita). Ojo: el 5 a puerta cerrada no es lo mismo que el 2 en página, por eso la escena va aparte.';

  /**
   * Una lectora que no sabe qué es HFN no puede votarlo. Con el nombre dentro del
   * botón se vota sin saber lo que se está votando, que es peor que no votar.
   * Cada opción enseña su frase, que es la del glosario, y debajo el término, que
   * es el que se usa al filtrar y hay que reconocer.
   */
  function opcionVoto({ id, plain, es, gloss }) {
    const b = el('button', 'tag2 text-left');
    b.type = 'button';
    b.setAttribute('aria-pressed', 'false');
    if (gloss) b.title = gloss;
    b.append(el('span', 'tag2-plain', plain));
    if (es) b.append(el('span', 'tag2-term', es));
    b.dataset.opcion = String(id);
    b.dataset.gloss = gloss || '';
    return b;
  }

  /**
   * Agrupa los votos de los otros para poder contarlos.
   *
   * Se deduplica por user_id igual que hace contar() en tools/consenso.mjs. Si
   * aquí no se deduplicara, la página podría decir «5 lectoras de acuerdo» y
   * sacar un consenso con 4, y el mismo número en dos sitios distintos según
   * cuándo se mire.
   */
  function contarVotos(filas, campo) {
    const porValor = new Map();
    const vistas = new Set();
    let total = 0;
    for (const f of filas) {
      const valor = f[campo];
      if (valor == null || valor === 'UNKNOWN' || valor === '') continue;
      /* Solo se deduplica si hay user_id. Si viniera vacío, todas las filas
         colapsarían en una sola y el recuento saldría siempre 1. Peor que
         contar de más: sería una cifra falsa. */
      if (f.user_id != null) {
        if (vistas.has(f.user_id)) continue;
        vistas.add(f.user_id);
      }
      porValor.set(valor, (porValor.get(valor) || 0) + 1);
      total += 1;
    }
    let ganador = null;
    let votosGanador = 0;
    for (const [valor, n] of porValor) {
      if (n > votosGanador) {
        ganador = valor;
        votosGanador = n;
      }
    }
    return { total, ganador, votosGanador, proporcion: total ? votosGanador / total : 0 };
  }

  function mountSpiceVote(host) {
    const bookId = host.dataset.spiceVote;
    if (status === 'off') return;
    host.replaceChildren();

    const V = window.VP_VOTOS || {};
    const grupos = V.grupos || {};
    const ficha = V.ficha || {};
    const UMB = V.umbrales || {};

    const wrap = el('div', 'mt-6 rounded-xl border border-white/10 bg-white/[.04] p-4');
    wrap.append(el('h3', 'text-xs font-semibold uppercase tracking-widest text-gold', '¿Lo confirmas?'));
    wrap.append(
      el('p', 'mt-2 text-xs leading-5 text-stone-400', 'Marca lo que sepas de este libro, las cosas que quieras, y guarda. El nivel lo puso la editorial o la autora hasta que haya consenso entre lectoras.'),
    );

    /* Lo que esta lectora ya tiene voted de antes. Se lee de localStorage y no de
       la base de datos a propósito: pedir la sesión anónima al abrir la ficha
       crearía una fila en auth.users por cada visita (principio 4 de la
       cabecera), y la fila es lo que se lleva el voto cuando Supabase limpia los
       usuarios anónimos (tools/arreglar-votos.sql). El voto que hay en la base
       sigue contando; esto solo es para que los botones no salgan en blanco y
       no se borre lo que ya estaba voted. */
    const guardados = (store().votos || {})[bookId] || {};
    const state = { level: guardados.level ?? null, door: guardados.door ?? null, hea: guardados.hea ?? null };
    let guardado = { ...state };
    let guardando = false;

    const line = el('p', 'mt-2 text-xs text-stone-600');

    /** Los recuentos, si han llegado. Se rellenan después; no bloquean el bloque. */
    const recuentos = { nivel: null, puerta: null, final: null };

    /* ── un grupo de opciones ──────────────────────────────────────────────
       Cada grupo es un <fieldset> de verdad porque son botones de selección y
       quien use lector de pantalla tiene que saber dónde acaba un grupo y
       empieza el siguiente. No es decoración del HTML. */
    function grupo(clave, nota) {
      const box = el('fieldset', 'mt-4 border-0 p-0');
      const legend = el('legend', 'mb-1.5 text-[10px] uppercase tracking-widest text-stone-500', ROTULOS[clave] || clave);
      box.append(legend);
      const lineEl = el('div', 'flex flex-wrap gap-1.5');
      const opciones = (grupos[clave] || []).map((o) => opcionVoto(o));
      for (const b of opciones) {
        b.addEventListener('click', () => {
          if (guardando) return;
          const v = b.dataset.opcion;
          const campo = campoDe(clave);
          /* Se compara como texto porque dataset siempre da cadena y el nivel
             es un número. Si no, al pulsar el guiso que ya estaba pulsed no se
             deseleccionaba: 3 === '3' es false. Y el valor que se guarda se
             saca de la opción original, no del dataset, para que el nivel
             siga siendo número y no una cadena. */
          const op = (grupos[clave] || []).find((o) => String(o.id) === v);
          state[campo] = state[campo] != null && String(state[campo]) === v ? null : op ? op.id : null;
          pintarGrupo(clave, opciones);
          pintarEstado();
        });
        lineEl.append(b);
      }
      box.append(lineEl);
      if (nota) box.append(el('p', 'mt-1.5 text-[10px] leading-4 text-stone-600', nota));
      const glosa = el('p', 'mt-1.5 min-h-[1.25rem] text-xs leading-5 text-stone-400');
      box.append(glosa);
      const resumen = el('p', 'mt-0.5 text-[10px] leading-4 text-stone-600');
      box.append(resumen);
      return { box, opciones, glosa, resumen, clave };
    }

    const CAMPOS = { nivel: 'level', escena: 'door', final: 'hea' };
    const campoDe = (clave) => CAMPOS[clave];

    const G = {
      nivel: grupo('nivel', null),
      escena: grupo('escena', null),
      final: grupo('final', null),
    };

    function pintarGrupo(clave, opciones) {
      const campo = campoDe(clave);
      for (const b of opciones) {
        const on = state[campo] != null && String(state[campo]) === b.dataset.opcion;
        b.classList.toggle('tag2-on', on);
        b.setAttribute('aria-pressed', String(on));
      }
    }

    function pintarTodo() {
      for (const clave of Object.keys(G)) pintarGrupo(clave, G[clave].opciones);
    }

    /**
     * Lo que hay debajo de los botones: qué significa lo elegido y por qué la
     * página no enseña el recuento.
     *
     * Si un valor lo puso la autora de esta web, el consenso no lo va a pisar
     * (tools/consenso.mjs), así que decir «faltan 3 lectoras» sería mentira.
     */
    function textoResumen(clave) {
      const r = recuentos[clave];
      const cfg = UMB[clave === 'escena' ? 'puerta' : clave] || {};
      const necesario = cfg.votos || 0;
      const fuente = clave === 'final' ? ficha.finalSource : clave === 'nivel' ? ficha.nivelSource : null;

      if (fuente === 'user') {
        const actual = String(state[campoDe(clave)]);
        const declarado = String(clave === 'final' ? ficha.final : ficha.nivel);
        return actual === declarado
          ? 'Es lo que puso la autora de esta web, y con eso se queda.'
          : 'Ahora mismo manda lo que puso la autora de esta web.';
      }

      if (!r) return 'Faltan ' + necesario + ' lectoras para que salga en la ficha.';
      if (r.total === 0) return 'Todavía nadie lo ha voted.';

      if (r.ganador != null && r.votosGanador >= necesario) {
        const parte = cfg.porcentaje == null || r.proporcion >= cfg.porcentaje;
        if (parte) {
          const como = fuente === 'consensus' ? 'Ya sale en la ficha' : 'Saldría en la ficha con';
          return como + ': ' + r.total + (r.total === 1 ? ' lectora' : ' lectoras') + (cfg.porcentaje == null ? ' y su media.' : ' de acuerdo.');
        }
      }

      if (r.votosGanador < necesario) {
        return (r.total === 1 ? '1 lectora. Faltan ' : r.total + ' lectoras. Faltan ') + (necesario - r.votosGanador) + ' para que salga en la ficha.';
      }

      const pct = Math.round(r.proporcion * 100);
      const objetivo = Math.round((cfg.porcentaje || 0) * 100);
      return (r.total === 1 ? '1 lectora, y es el ' : r.total + ' lectoras, el ') + pct + '%. Hace falta un ' + objetivo + '% de acuerdo.';
    }

    function pintarEstado() {
      /* La glosa de lo elegido. En móvil no hay title: esto es lo único que
         sale al tocar un botón, y por eso tiene que estar escrito. */
      for (const clave of Object.keys(G)) {
        const c = G[clave];
        const campo = campoDe(clave);
        const id = state[campo];
        const op = (grupos[clave] || []).find((o) => String(o.id) === String(id));
        c.glosa.textContent = op ? op.gloss || (clave === 'nivel' ? GLOSA_NIVEL : '') : (clave === 'nivel' ? GLOSA_NIVEL : '');
        c.resumen.textContent = textoResumen(clave);
      }

      const algo = state.level != null || state.door != null || state.hea != null;
      const cambia = state.level !== guardado.level || state.door !== guardado.door || state.hea !== guardado.hea;
      if (cambia) {
        line.textContent = 'Tienes cambios sin guardar.';
        line.className = 'mt-2 text-xs text-gold';
      } else {
        line.textContent = algo ? 'Guardado.' : 'No has votado nada todavía.';
        line.className = 'mt-2 text-xs text-stone-600';
      }
      /* Se apaga cuando no hay nada nuevo, no cuando no hay nada marcado. Si
         se apagara con la seleccion vacia, no se podria retirar un voto: seria
         deseleccionar los tres y encontrarse el boton muerto. Con esto, quien
         ya voto y lo quiere quitar si puede guardarlo. */
      guardarBtn.disabled = !cambia || guardando;
    }

    /* ── guardar ───────────────────────────────────────────────────────────
       Un solo DELETE y un solo POST, y solo cuando se pulse. Antes cada chip
       llamaba a save() al pulsarse, lo que hacía dos cosas malas: salía
       «Guardado» en cada clic, y como state arrancaba vacía en cada visita,
       corregir el final mandaba {nivel: null, puerta: null, hea: 'OPEN'} y
       borraba de paso el nivel y la escena que esa lectora ya había voted. Ese
       borrado era en silencio: los tres grupos salían en blanco al volver. */
    const guardarBtn = button('Guardar voto', 'btn btn-primary mt-4 min-h-10 text-xs', async () => {
      if (guardando) return;
      /* Aqui no se rechaza la seleccion vacia a proposito: deseleccionar los
         tres y guardar es justamente como se retira un voto, y tools/consenso.mjs
         no cuenta los vacios, asi que el voto sale del recuento solo. */
      const s = await ensureSession();
      if (!s) {
        line.textContent = status === 'disabled' ? 'Acceso anónimo apagado en la base de datos.' : 'Necesitamos conexión para guardar el voto.';
        return;
      }
      guardando = true;
      guardarBtn.disabled = true;
      line.textContent = 'Guardando…';
      line.className = 'mt-2 text-xs text-stone-600';
      try {
        await api(`spice_votes?book_id=eq.${encodeURIComponent(bookId)}&user_id=eq.${uid()}`, { method: 'DELETE' });
        await api('spice_votes', { method: 'POST', body: { book_id: bookId, user_id: uid(), ...state } });
        /* Solo cuando ha ido bien. Si falla, lo anterior sigue en la base y el
           botón se queda habilitado para reintentar. */
        guardado = { ...state };
        saveStore({ votos: { ...(store().votos || {}), [bookId]: { ...state } } });
        line.textContent = 'Voto guardado. Gracias por dejarlo más claro.';
        line.className = 'mt-2 text-xs text-velvet-300';
      } catch {
        line.textContent = 'No se ha podido guardar.';
        line.className = 'mt-2 text-xs text-stone-600';
      } finally {
        guardando = false;
        pintarEstado();
      }
    });
    /* Deseleccionar los tres es retirar el voto, y tiene que poder hacerse sin
       tener que pulsar un botón que no existe. Por eso el botón solo se apaga
       cuando no hay nada marcado, no cuando no hay nada nuevo. */

    wrap.append(G.nivel.box, G.escena.box, G.final.box, guardarBtn, line);
    host.append(wrap);

    pintarTodo();
    pintarEstado();

    /* ── recuentos ──────────────────────────────────────────────────────────
       Se piden al montar, sin sesión. Si Supabase está caído o el proyecto no
       tiene comunidad, el bloque de voto sigue funcionando igual: lo único que
       se pierde es el recuento (principio 2 de la cabecera). */
    if (BASE && KEY) {
      api(`spice_votes?book_id=eq.${encodeURIComponent(bookId)}&select=user_id,level,door,hea`)
        .then((filas) => {
          if (!Array.isArray(filas)) return;
          recuentos.nivel = contarVotos(filas, 'level');
          recuentos.puerta = contarVotos(filas, 'door');
          recuentos.final = contarVotos(filas, 'hea');
          pintarEstado();
        })
        .catch(() => {
          /* Sin recuentos el bloque sigue sirviendo para votar. No se avisa de
             nada: la lectora no puede arreglar que Supabase esté caído, y un
             aviso de error aquí solo la haría pensar que su voto no cuenta. */
        });
    }
  }


  /* ═══════════════════════════════════════════════ proponer libro ═══ */

  const truncUrl = (u) => (u.length > 60 ? `${u.slice(0, 58)}…` : u);

  /**
   * Un solo campo, y es a propósito. Pedir título, autora, ISBN, sinopsis,
   * nivel y final convierte una sugerencia en un formulario de corrección, y eso
   * no lo rellena nadie. Aquí se pega un ISBN o un enlace y el resto lo pone la
   * editorial al revisarlo.
   */
  function mountPropose(host) {
    host.replaceChildren();
    const box = el('form', 'rounded-2xl border border-white/10 bg-white/[.03] p-4');
    box.append(el('h3', 'text-xs font-semibold uppercase tracking-widest text-gold', '¿Falta un libro?'));
    box.append(
      el('p', 'mt-2 text-xs leading-5 text-stone-400', 'Pega el ISBN o el enlace de Amazon. Con eso ya. Lo miramos, lo comprobamos y aparece en cuanto esté revisado.'),
    );

    const input = document.createElement('input');
    input.className =
      'mt-3 min-h-11 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-stone-100 outline-none placeholder:text-stone-600 focus:border-velvet-500';
    input.placeholder = '9788419357373  o  el enlace del libro';
    const line = el('p', 'mt-2 text-xs text-stone-600');

    const send = button('Enviar', 'btn btn-primary mt-3 min-h-10 text-xs', async () => {
      const raw = input.value.trim();
      if (raw.length < 5) {
        line.textContent = 'Pon un ISBN de 13 cifras o un enlace.';
        return;
      }
      const digits = raw.replace(/[\s-]/g, '');
      const looksIsbn = /^(?:97[89])?\d{9}[\dxX]$/.test(digits);
      const looksUrl = /^https?:\/\//i.test(raw);
      if (!looksIsbn && !looksUrl) {
        line.textContent = 'Eso no parece un ISBN ni un enlace. Si es el título, mándalo con el enlace de la editorial.';
        return;
      }
      const s = await ensureSession();
      if (!s) {
        line.textContent = status === 'disabled'
          ? 'El acceso anónimo está apagado en la base de datos.'
          : 'No hemos podido conectar. Inténtalo en un rato.';
        return;
      }
      const name = nickname || store().nickname || (await waitNickname());
      if (!name) return;
      send.disabled = true;
      line.textContent = 'Enviando…';
      try {
        await api('submissions', {
          method: 'POST',
          body: looksIsbn
            ? { title: `Pendiente de identificar (${digits})`, author: 'Pendiente', isbn13: digits.length === 13 ? digits : null, user_id: uid(), nickname: name }
            : { title: `Pendiente de revisar (${truncUrl(raw)})`, author: 'Pendiente', source_url: raw, user_id: uid(), nickname: name },
        });
        line.className = 'mt-2 text-xs text-gold';
        line.textContent = 'Gracias. Aparece en cuanto se revise.';
        input.value = '';
      } catch (error) {
        line.className = 'mt-2 text-xs text-stone-400';
        line.textContent = /limit|429/i.test(error.message || '')
          ? 'Has enviado muchas propuestas seguidas. Pruébalo dentro de un rato.'
          : 'No se ha podido enviar. Inténtalo más tarde.';
      } finally {
        send.disabled = false;
      }
    });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        send.click();
      }
    });
    box.append(input, send, line);
    host.append(box);
  }

  /* ════════════════════════════════════════════════ etiquetas ═══ */

  function mountTags(host) {
    const bookId = host.dataset.tags;
    if (status === 'off') return;
    host.replaceChildren();

    const wrap = el('div', 'mt-4 rounded-xl border border-white/10 bg-white/[.04] p-4');
    wrap.append(el('h3', 'text-xs font-semibold uppercase tracking-widest text-gold', 'Etiquetas de las lectoras'));
    const list = el('div', 'mt-3 flex flex-wrap gap-1.5');
    /* Antes decía «Pulsa para sumar tu voto», que no explicaba lo de las 10
       últimas: se leía como si las etiquetas fueran por orden de votos, y no lo
       son. Y el voto tampoco se anuncia: de momento no hay ninguno, así que
       decir «pulsa una» sería una llamada a la acción sin nada detrás. */
    const line = el('p', 'mt-2 text-xs text-stone-600', 'Las etiquetas se mostrarán las 10 últimas que pongan las lectoras.');

    const input = document.createElement('input');
    input.maxLength = 24;
    input.className =
      'mt-3 min-h-9 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-xs text-stone-100 outline-none placeholder:text-stone-600 focus:border-velvet-500';
    /* Los ejemplos del placeholder caben en maxLength. «Me enamoró del personaje
       principal» son 30 letras y se cortaría al copiarlo, así que no se pone. */
    input.placeholder = 'Añade una: «me hizo llorar», «me encantó»…';

    const load = async () => {
      try {
        /* Las 10 más recientes, de la más nueva a la más vieja.
           Antes pedía order=created_at&limit=24, o sea las 24 MÁS ANTIGUAS, y
           luego las reordenaba por votos. Salía una lista que no era ni lo más
           nuevo ni lo más votado, y el bloque no decía cuál de las dos cosas
           era. Ahora el orden es de creación y se dice. */
        const rows = (await api(`tags?book_id=eq.${encodeURIComponent(bookId)}&select=id,label&order=created_at.desc&limit=10`, { auth: false })) || [];
        const ids = rows.map((r) => r.id).join(',');
        const votes = ids && session?.access_token ? (await api(`tag_votes?tag_id=in.(${ids})&select=tag_id`)) || [] : [];
        const counts = new Map();
        const mine = new Set();
        for (const v of votes) {
          counts.set(v.tag_id, (counts.get(v.tag_id) || 0) + 1);
          mine.add(v.tag_id);
        }
        list.replaceChildren();
        if (!rows.length) {
          list.append(el('p', 'text-xs text-stone-500', 'Ninguna todavía. Sé la primera.'));
          return;
        }
        for (const t of rows) {
          const n = counts.get(t.id) || 0;
          const b = button(`#${t.label}${n ? ` ${n}` : ''}`, mine.has(t.id) ? CHIP_ON : CHIP, async () => {
            const s = await ensureSession();
            if (!s) return;
            try {
              if (mine.has(t.id)) {
                await api(`tag_votes?tag_id=eq.${t.id}&user_id=eq.${uid()}`, { method: 'DELETE' });
              } else {
                await api('tag_votes', { method: 'POST', body: { tag_id: t.id, user_id: uid() } });
              }
              await load();
            } catch {
              line.textContent = 'No se ha podido guardar.';
            }
          });
          list.append(b);
        }
      } catch {
        list.replaceChildren(el('p', 'text-xs text-stone-500', 'No hemos podido cargar las etiquetas.'));
      }
    };

    const add = button('Añadir', 'btn btn-ghost mt-2 min-h-9 text-xs', async () => {
      const label = input.value.trim().replace(/^#/, '').replace(/[<>]/g, '').slice(0, 24);
      if (label.length < 2) return;
      const s = await ensureSession();
      if (!s) return;
      try {
        await api('tags', { method: 'POST', body: { book_id: bookId, label, user_id: uid() } });
        input.value = '';
        await load();
      } catch {
        line.textContent = 'No se ha podido añadir. Espera un poco y vuelve a intentarlo.';
      }
    });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        add.click();
      }
    });

    wrap.append(list, input, add, line);
    host.append(wrap);
    load();
  }

  /* ═════════════════════════════════════════════ carga perezosa ═══ */

  function lazyMount() {
    const targets = document.querySelectorAll('[data-comments], [data-spice-vote], [data-tags], [data-propose]');
    if (!targets.length) return;
    const mount = (node) => {
      if (node.dataset.comments) mountComments(node);
      else if (node.dataset.spiceVote) mountSpiceVote(node);
      else if (node.dataset.tags) mountTags(node);
      else if (node.dataset.propose !== undefined) mountPropose(node);
    };
    if (!('IntersectionObserver' in window)) {
      for (const t of targets) mount(t);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          observer.unobserve(entry.target);
          mount(entry.target);
        }
      },
      { rootMargin: '300px' },
    );
    for (const t of targets) observer.observe(t);
  }

  function start() {
    lazyMount();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
