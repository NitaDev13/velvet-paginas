/**
 * moderation.js — la bandeja de la autora.
 *
 * Es la única página con sesión con correo. Entra solo quien esté en la tabla
 * `admins` de la base de datos, y eso lo comprueba la función `is_admin()` que
 * definimos en el SQL. Aquí no hay ninguna clave especial: la misma clave
 * pública que ve todo el mundo, pero con las políticas de RLS decidiendo qué
 * se le deja leer y escribir.
 *
 * No es una página bonita. Es una herramienta de trabajo: listas, botones y lo
 * que hay que aprobar sin que quede nada a medias.
 */
(() => {
  'use strict';

  const CFG = window.VP_SUPABASE || {};
  const KEY = CFG.anonKey;
  const BASE = (CFG.url || '').replace(/\/$/, '');
  const STORAGE = 'velvet.moderation.session';

  let session = null;

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  };
  const button = (label, className, onClick) => {
    const node = el('button', className, label);
    node.type = 'button';
    node.addEventListener('click', onClick);
    return node;
  };

  async function api(path, { method = 'GET', body = null } = {}) {
    const headers = { apikey: KEY };
    if (body) headers['Content-Type'] = 'application/json';
    if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;
    const res = await fetch(`${BASE}/rest/v1/${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
    if (res.status === 204) return null;
    const text = await res.text();
    if (!res.ok) {
      const error = new Error(text.slice(0, 200));
      error.status = res.status;
      throw error;
    }
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }

  const saveSession = (s) => {
    session = s;
    try {
      sessionStorage.setItem(STORAGE, JSON.stringify(s));
    } catch {
      /* sin almacenamiento de sesión: se pierde al cerrar, que es aceptable */
    }
  };

  function loadSession() {
    try {
      const raw = JSON.parse(sessionStorage.getItem(STORAGE) || 'null');
      if (raw?.access_token) {
        session = raw;
        return true;
      }
    } catch {
      /* nada guardado */
    }
    return false;
  }

  const isExpired = (s) => !s?.expires_at || new Date(s.expires_at).getTime() - Date.now() < 60_000;

  /* ═══════════════════════════════════════════════════ acceso ═══ */

  /**
   * Explica en la propia pantalla cómo ponerse de administradora.
   *
   * Esto se puso porque la forma más fácil de atascarse aquí no es que falle el
   * acceso: es que se entra con el correo y la contraseña correctos y la lista
   * de administradores está vacía, sin que la página diga qué falta ni dónde
   * se arregla. Un mensaje de error que no dice el siguiente paso obliga a
   * buscarlo por otra parte.
   */
  function setupHelp() {
    const d = el('details', 'mt-4 rounded-xl border border-white/10 bg-white/[.03] p-3 text-xs leading-5 text-stone-400');
    const sum = el('summary', 'cursor-pointer text-stone-300', '¿Es la primera vez que entras? Esto es lo que falta');
    d.append(sum);
    const ol = el('ol', 'mt-2 list-decimal space-y-1.5 pl-4');
    for (const paso of [
      'En el panel de Supabase, abre Authentication → Users.',
      'Pincha en "Add user" y crea un usuario con tu correo y una contraseña. Marca "Auto Confirm User", si no luego te pedirá confirmar el correo.',
      'Abre Database → Tables → la tabla "admins".',
      'Pincha en "Insert row" y escribe tu correo en la columna "email".',
      'Vuelve aquí y entra con ese correo y esa contraseña.',
    ]) {
      ol.append(el('li', null, paso));
    }
    d.append(ol);
    d.append(
      el('p', 'mt-2 text-stone-500', 'Son cuatro clics y no hay que escribir código. Si prefieres pegar una línea de SQL, tools/activar-admin.sql la tiene.'),
    );
    return d;
  }

  function renderLogin(host, message) {
    host.replaceChildren();
    const box = el('form', 'mx-auto w-full max-w-sm rounded-2xl border border-white/10 bg-ink-2 p-6');
    box.append(el('h1', 'font-display text-2xl', 'Moderación'));
    box.append(
      el('p', 'mt-2 text-xs leading-5 text-stone-400', 'Solo para quien administre el proyecto.'),
    );
    if (message) box.append(el('p', 'mt-3 rounded-lg border border-velvet-700/50 bg-velvet-800/20 p-3 text-xs text-velvet-300', message));
    box.append(setupHelp());

    const email = document.createElement('input');
    email.type = 'email';
    email.required = true;
    email.autocomplete = 'username';
    email.className = 'mt-4 min-h-11 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-stone-100 outline-none focus:border-velvet-500';
    email.placeholder = 'tu correo';
    const pass = document.createElement('input');
    pass.type = 'password';
    pass.required = true;
    pass.autocomplete = 'current-password';
    pass.className = 'mt-2 min-h-11 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-stone-100 outline-none focus:border-velvet-500';
    pass.placeholder = 'tu contraseña';
    box.append(email, pass);

    const line = el('p', 'mt-2 text-xs text-stone-600');
    const send = button('Entrar', 'btn btn-primary mt-4 w-full', async () => {
      send.disabled = true;
      line.textContent = 'Comprobando…';
      try {
        const res = await fetch(`${BASE}/auth/v1/token?grant_type=password`, {
          method: 'POST',
          headers: { apikey: KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.value.trim(), password: pass.value }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error_description || data?.msg || 'No ha podido entrar');
        saveSession({
          access_token: data.access_token,
          refresh_token: data.refresh_token,
          expires_at: new Date(Date.now() + (data.expires_in || 3600) * 1000).toISOString(),
        });
        const isAdmin = await api('rpc/is_admin');
        if (!isAdmin) {
          session = null;
          sessionStorage.removeItem(STORAGE);
          renderLogin(
            host,
            `Has entrado bien como ${email.value.trim()}, pero ese correo no está en la lista de administradores. Es el paso 3 y 4 de la ayuda de abajo.`,
          );
          return;
        }
        renderPanel(host);
      } catch (error) {
        // Supabase contesta exactamente lo mismo si el correo no existe y si
        // la contraseña está mal. Decir "correo o contraseña incorrectos"
        // deja a medias al que entra por primera vez, que es el caso normal
        // aquí: la cuenta todavía no está creada.
        line.textContent = /invalid/i.test(error.message)
          ? 'Ese correo no está creado, o la contraseña no es la correcta. Si es la primera vez que entras, mira la ayuda de más abajo.'
          : error.message;
        send.disabled = false;
      }
    });
    box.append(send, line);
    host.append(box);
  }

  /* ══════════════════════════════════════════════════ bandeja ═══ */

  const TABS = [
    {
      id: 'comments',
      label: 'Comentarios reportados',
      table: 'comments',
      filter: { column: 'report_count', value: 'gt.0' },
      select: 'id,book_id,nickname,body,is_spoiler,report_count,status,created_at',
    },
    {
      id: 'submissions',
      label: 'Libros propuestos',
      table: 'submissions',
      filter: { column: 'status', value: 'eq.pending' },
      select: 'id,title,author,isbn13,source_url,note,nickname,created_at',
    },
    {
      id: 'suggestions',
      label: 'Sugerencias',
      table: 'suggestions',
      filter: { column: 'status', value: 'eq.pending' },
      select: 'id,book_id,nickname,field,current_value,proposed_value,reason,created_at',
    },
    { id: 'reports', label: 'Reportes', table: 'reports', select: 'id,target_type,target_id,reason,created_at' },
  ];

  let activeTab = 'comments';

  async function renderPanel(host) {
    host.replaceChildren();
    const shell = el('div', 'mx-auto w-full max-w-4xl');

    const head = el('div', 'flex flex-wrap items-center justify-between gap-3');
    head.append(el('h1', 'font-display text-3xl', 'Bandeja de moderación'));
    head.append(
      button('Salir', 'btn btn-ghost min-h-9 text-xs', () => {
        session = null;
        sessionStorage.removeItem(STORAGE);
        renderLogin(host);
      }),
    );
    shell.append(head);

    const tabs = el('div', 'mt-6 flex flex-wrap gap-2 border-b border-white/10 pb-3');
    const panel = el('div', 'mt-5');
    for (const t of TABS) {
      const b = button(t.label, `chip min-h-9 rounded-full px-3 text-xs transition ${t.id === activeTab ? 'chip-on' : 'text-stone-400 hover:border-velvet-500'}`, async () => {
        activeTab = t.id;
        await renderPanel(host);
      });
      tabs.append(b);
    }
    shell.append(tabs, panel);

    const tab = TABS.find((t) => t.id === activeTab);
    const loading = el('p', 'text-sm text-stone-500', 'Cargando…');
    panel.append(loading);

    let rows = [];
    try {
      const query = new URLSearchParams({ select: tab.select, order: 'created_at.desc', limit: '80' });
      if (tab.filter) query.set(tab.filter.column, tab.filter.value);
      rows = (await api(`${tab.table}?${query.toString()}`)) || [];
    } catch (error) {
      panel.replaceChildren(el('p', 'text-sm text-velvet-300', `No se ha podido cargar: ${error.message}`));
      return;
    }

    panel.replaceChildren();
    if (!rows.length) {
      panel.append(el('p', 'rounded-xl border border-dashed border-white/15 p-8 text-center text-sm text-stone-500', 'Nada pendiente aquí.'));
      return;
    }
    panel.append(el('p', 'mb-3 text-xs text-stone-500', `${rows.length} en la lista`));

    for (const row of rows) panel.append(card(tab, row, host));
    host.append(shell);
  }

  function card(tab, row, host) {
    const item = el('article', 'rounded-2xl border border-white/10 bg-white/[.03] p-4');
    const meta = el('p', 'text-[10px] uppercase tracking-widest text-stone-600');
    const body = el('p', 'mt-2 whitespace-pre-line text-sm leading-6 text-stone-200');
    const row1 = el('div', 'mt-2 flex flex-wrap gap-2 text-xs text-stone-500');

    if (tab.id === 'comments') {
      meta.textContent = `${row.nickname} · ${new Date(row.created_at).toLocaleString('es')}`;
      body.textContent = row.body;
      row1.append(
        el('span', '', `libro: ${row.book_id}`),
        el('span', '', row.is_spoiler ? 'marcado como spoiler' : 'sin spoiler'),
        el('span', '', `${row.report_count} reportes`),
        el('span', '', `estado: ${row.status}`),
      );
      if (row.book_id && books.get(row.book_id)) {
        const link = el('a', 'text-velvet-400 underline', 'ver ficha');
        link.href = `/libro/${row.book_id}/`;
        row1.append(link);
      }
    } else if (tab.id === 'submissions') {
      meta.textContent = `${row.nickname || 'sin apodo'} · ${new Date(row.created_at).toLocaleDateString('es')}`;
      body.textContent = row.title;
      row1.append(el('span', '', `autora: ${row.author}`));
      if (row.isbn13) row1.append(el('span', '', `ISBN ${row.isbn13}`));
      if (row.source_url) {
        const link = el('a', 'text-velvet-400 underline break-all', row.source_url);
        link.href = row.source_url;
        link.rel = 'noopener nofollow';
        link.target = '_blank';
        row1.append(link);
      }
    } else if (tab.id === 'suggestions') {
      meta.textContent = `${row.nickname || 'sin apodo'} · campo: ${row.field}`;
      body.textContent = `Propone: ${row.proposed_value}${row.current_value ? `\nAhora mismo: ${row.current_value}` : ''}${row.reason ? `\n\nMotivo: ${row.reason}` : ''}`;
      row1.append(el('span', '', `libro: ${row.book_id}`));
    } else {
      meta.textContent = new Date(row.created_at).toLocaleString('es');
      body.textContent = row.reason;
      row1.append(el('span', '', `${row.target_type} · ${row.target_id}`));
    }

    item.append(meta, body, row1);

    const actions = el('div', 'mt-4 flex flex-wrap gap-2');
    if (tab.id === 'comments') {
      actions.append(
        button('Ocultar', 'btn btn-ghost min-h-9 text-xs', async () => {
          await api(`comments?id=eq.${row.id}`, { method: 'PATCH', body: { status: 'hidden' } });
          renderPanel(host);
        }),
        button('Volver a publicar', 'btn btn-ghost min-h-9 text-xs', async () => {
          await api(`comments?id=eq.${row.id}`, { method: 'PATCH', body: { status: 'published' } });
          renderPanel(host);
        }),
        button('Borrar', 'btn btn-ghost min-h-9 text-xs', async () => {
          await api(`comments?id=eq.${row.id}`, { method: 'DELETE' });
          renderPanel(host);
        }),
      );
    } else if (tab.id === 'submissions') {
      actions.append(
        button('Aprobar', 'btn btn-primary min-h-9 text-xs', async () => {
          // Aprobar no publica el libro: lo deja en la bandeja para que el
          // siguiente build lo revise. Publicar sin revisar es justo el fallo
          // que este proyecto quiere evitar.
          await api('catalog_inbox', {
            method: 'POST',
            body: { book_id: row.isbn13 || row.title, payload: row },
          });
          await api(`submissions?id=eq.${row.id}`, { method: 'PATCH', body: { status: 'approved' } });
          renderPanel(host);
        }),
        button('Descartar', 'btn btn-ghost min-h-9 text-xs', async () => {
          await api(`submissions?id=eq.${row.id}`, { method: 'PATCH', body: { status: 'rejected' } });
          renderPanel(host);
        }),
      );
    } else if (tab.id === 'suggestions') {
      actions.append(
        button('Aceptar', 'btn btn-primary min-h-9 text-xs', async () => {
          await api(`suggestions?id=eq.${row.id}`, { method: 'PATCH', body: { status: 'accepted' } });
          renderPanel(host);
        }),
        button('Rechazar', 'btn btn-ghost min-h-9 text-xs', async () => {
          await api(`suggestions?id=eq.${row.id}`, { method: 'PATCH', body: { status: 'rejected' } });
          renderPanel(host);
        }),
      );
    }
    if (actions.children.length) item.append(actions);
    return item;
  }

  /* El catálogo estático, para poder poner un enlace a la ficha de un
     comentario reportado sin salir de la bandeja. */
  const books = new Map();
  async function loadCatalog() {
    try {
      const res = await fetch('/data/catalog.json', { credentials: 'omit' });
      const data = await res.json();
      for (const b of data.books || []) books.set(b.id, b);
    } catch {
      /* sin catálogo, los enlaces simplemente no salen */
    }
  }

  /* ══════════════════════════════════════════════════════ arranque ═══ */

  async function start() {
    const host = document.getElementById('moderacion');
    if (!host) return;
    if (!BASE || !KEY) {
      host.replaceChildren(el('p', 'text-sm text-stone-500', 'La base de datos no está configurada.'));
      return;
    }
    loadCatalog();
    if (loadSession() && !isExpired(session)) {
      try {
        const isAdmin = await api('rpc/is_admin');
        if (isAdmin) {
          renderPanel(host);
          return;
        }
      } catch {
        /* sesión caducada: al login */
      }
    }
    renderLogin(host);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
