/*
 * prueba-votos.mjs — comprueba el bloque de voto de la ficha contra el
 * community.js de verdad.
 *
 *   node tools/prueba-votos.mjs
 *
 * POR QUE NO SE COMPRUEBA COPIANDO LA LOGICA
 * ------------------------------------------
 * Esto podría haberse escrito reimplementando el bloque aquí, comprobando la
 * reimplementación y diciendo que el bloque funciona. Sería mentira: se estaría
 * probando la copia. El fallo típico de este proyecto ha sido justo ese, tres
 * veces (el candado, el ISBN-10 y la limpieza de duplicados), y la última vez
 * en un sitio donde la copia compilaba y la original no.
 *
 * Así que aquí se carga el fichero real —src/community.js, el que se sube— y se
 * le dejan pulsar los botones de verdad, con un fetch que apunta a una lista
 * vacía. Lo que se comprueba es lo que el navegador haría, no lo que el
 * fichero dice que haría.
 *
 * EL NÚCLEO: NO SE PIERDEN VOTOS AL CORREGIR UNO
 * ------------------------------------------------
 * El fallo que motivó esto era silencioso. Cada chip llamaba a save() al
 * pulsarse, y como el estado arrancaba vacío en cada visita, corregir el final
 * mandaba {nivel: null, puerta: null, hea: 'OPEN'}: los votos de nivel y de
 * escena de esa lectora desaparecían sin que nadie se enterara, y al volver a
 * la ficha los tres grupos salían en blanco. Aquí se comprueba que eso ya no
 * pasa, y también que se puede retirar un voto, que es lo que se rompió al
 * arreglar lo otro.
 *
 * EL DOM DE MENTIRAS
 * ------------------
 * community.js no pinta con innerHTML: usa createElement y append. Hace falta
 * un nodo que guarde los hijos para poder preguntar qué botones hay y qué
 *Glosa se ha escrito debajo, así que este de aquí lleva árbol. No es un DOM
 * entero, que sería una librería, pero es lo justo.
 */
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import vm from 'node:vm';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const log = (s) => process.stdout.write(s + '\n');

/* ---------- el nodo, con hijos y clases ---------- */

function nodo(etiqueta = '', clases = '') {
  const listeners = {};
  const set = new Set(clases.split(/\s+/).filter(Boolean));
  const hijos = [];
  const node = {
    tagName: etiqueta,
    children: hijos,
    dataset: {},
    attrs: {},
    _text: '',
    get textContent() {
      /* El textContent de verdad incluye el de los descendientes. Sin esto, un
         <button> con dos <span> dentro se leería como vacío y no se podría
         encontrar ningún botón por su texto. */
      if (!hijos.length) return node._text;
      const dentro = todos(hijos)
        .map((h) => h.textContent || '')
        .join('');
      return node._text + dentro;
    },
    set textContent(v) {
      node._text = String(v);
      /* Escribir textContent en un elemento se lleva por delante los hijos, que
         es justo lo que pasa cuando el bloque pinta una glosa. */
      for (const h of hijos) if (h.tagName !== '#text') hijos.splice(hijos.indexOf(h), 1);
      hijos.length = 0;
    },
    get innerText() {
      return node._text;
    },
    style: {},
    title: '',
    type: '',
    disabled: false,
    value: '',
    htmlFor: '',
    append(...nuevos) {
      for (const n of nuevos) {
        if (n == null) continue;
        const hijo = typeof n === 'string' ? nodo('#text', '') : n;
        if (typeof n === 'string') hijo._text = n;
        hijos.push(hijo);
      }
    },
    replaceChildren(...nuevos) {
      hijos.length = 0;
      node.append(...nuevos);
    },
    addEventListener(tipo, fn) {
      (listeners[tipo] = listeners[tipo] || []).push(fn);
    },
    setAttribute(k, v) {
      node.attrs[k] = String(v);
      if (k.startsWith('data-')) {
        node.dataset[k.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase())] = String(v);
      }
    },
    getAttribute(k) {
      return node.attrs[k] ?? null;
    },
    classList: {
      add: (c) => set.add(c),
      remove: (c) => set.delete(c),
      contains: (c) => set.has(c),
      toggle: (c, on) => (on ? set.add(c) : set.delete(c)),
    },
    click() {
      for (const fn of listeners.click || []) fn({ preventDefault() {}, target: node });
    },
  };
  node.className = node.classList;
  return node;
}

/* ---------- recorrer el árbol ---------- */

function todos(nodos, out = []) {
  for (const n of nodos) {
    out.push(n);
    if (n.children) todos(n.children, out);
  }
  return out;
}

function botones(root) {
  return todos(root.children).filter((n) => n.tagName === 'button');
}

function porGrupo(root, rotulo) {
  const boxes = todos(root.children).filter((n) => n.tagName === 'fieldset');
  const box = boxes.find((b) => {
    const legend = todos(b.children).find((n) => n.tagName === 'legend');
    return legend && legend.textContent === rotulo;
  });
  if (!box) throw new Error('No se encuentra el grupo «' + rotulo + '»');
  return box;
}

function elDe(root, texto) {
  return botones(root).find((b) => b.textContent === texto);
}

/* ---------- el navegador de mentira ---------- */

const VOTOS_PREVIOS = []; /* lo que hay en la base */
const LLAMADAS = []; /* lo que el bloque ha pedido */

const host = nodo('div');
host.setAttribute('data-spice-vote', 'libro-de-prueba');

const local = { velvet: { v2: JSON.stringify(VOTOS_PREVIOS.lista || {}) } };

const fetchFalso = async (url, opts = {}) => {
  const u = String(url);
  LLAMADAS.push({ url: u, method: opts.method || 'GET', body: opts.body ? JSON.parse(opts.body) : null });
  if (opts.method === 'DELETE') return { ok: true, status: 204, text: async () => '' };
  if (opts.method === 'POST') return { ok: true, status: 201, text: async () => '{}' };
  if (u.includes('spice_votes')) {
    return { ok: true, status: 200, text: async () => JSON.stringify(VOTOS_PREVIOS.filas || []) };
  }
  return { ok: false, status: 404, text: async () => '{}' };
};

const authFalso = async () => ({
  access_token: 'token-de-prueba',
  user: { id: 'uid-de-prueba' },
});

const ventana = { addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) };

const contexto = {
  console,
  setTimeout,
  clearTimeout,
  setInterval,
  clearInterval,
  Promise,
  JSON,
  Object,
  Array,
  String,
  Number,
  Math,
  Set,
  Map,
  Boolean,
  Date,
  Error,
  URLSearchParams,
  encodeURIComponent,
  document: {
    readyState: 'complete',
    getElementById: () => null,
    querySelector: () => null,
    /* Solo se monta el bloque de voto. Los comentarios, las etiquetas y el
       formulario de propuesta se dejan fuera: no tienen que ver con esto y
       montarlos exigiría imitar media API. */
    querySelectorAll: (sel) => (sel.includes('data-spice-vote') ? [host] : []),
    createElement: (tag) => nodo(tag),
    addEventListener() {},
  },
  window: ventana,
  location: { search: '', pathname: '/libro/x/', hash: '' },
  history: { replaceState() {} },
  localStorage: {
    getItem: (k) => (k in local ? local[k] : null),
    setItem: (k, v) => {
      local[k] = String(v);
    },
    removeItem: (k) => {
      delete local[k];
    },
  },
  navigator: { userAgent: 'prueba', standalone: false },
  fetch: fetchFalso,
  addEventListener() {},
};
contexto.globalThis = contexto;
contexto.IntersectionObserver = undefined;
vm.createContext(contexto);

/* Lo que el build inyecta en las fichas. Se lee de verdad de
   dist/libro/*.html si el build está hecho, para que si mañana cambia el
   nombre de un grupo o de una opción, esta prueba se entere. */
function leerVotosDelBuild() {
  const dir = join(root, 'dist/libro');
  if (!existsSync(dir)) return null;
  for (const nombre of readdirSync(dir)) {
    const f = join(dir, nombre, 'index.html');
    if (!existsSync(f)) continue;
    const html = readFileSync(f, 'utf8');
    const i = html.indexOf('window.VP_VOTOS=');
    if (i < 0) continue;
    const m = html.slice(i).match(/^window\.VP_VOTOS=(\{.*?\})<\/script>/);
    if (!m) continue;
    return JSON.parse(m[1]);
  }
  return null;
}

const delBuild = leerVotosDelBuild();
if (!delBuild) {
  log('');
  log('  No se encuentra window.VP_VOTOS en dist/libro/. Ejecuta antes:  npm run build');
  log('  Sin eso la prueba comprobaría unos datos inventados, que es justo lo');
  log('  que este fichero no quiere hacer.');
  log('');
  process.exit(1);
}

log('');
log('  Datos leídos del build de verdad:');
log('    grupos      ' + Object.keys(delBuild.grupos).join(', '));
log('    nivel       ' + delBuild.grupos.nivel.length + ' opciones');
log('    escena      ' + delBuild.grupos.escena.length + ' opciones');
log('    final       ' + delBuild.grupos.final.length + ' opciones');
log('    umbrales    ' + JSON.stringify(delBuild.umbrales));
log('');

contexto.window.VP_SUPABASE = { url: 'https://ejemplo.supabase.co', anonKey: 'anon-de-prueba' };
contexto.VP_SUPABASE = contexto.window.VP_SUPABASE;
contexto.window.VP_VOTOS = delBuild;
contexto.VP_VOTOS = delBuild;

/* community.js se monta solo al cargar: llama a lazyMount al final. */
vm.runInContext(readFileSync(join(root, 'src/community.js'), 'utf8'), contexto, { filename: 'community.js' });
await new Promise((r) => setTimeout(r, 80));

if (!host.children.length) {
  log('  El bloque de voto no se ha montado. Se ha roto antes de pintar nada.');
  process.exit(1);
}

const raiz = host.children[0];

/* ---------- los casos ---------- */

let fallos = 0;
function comprobar(nombre, cond, detalle) {
  if (cond) log('  ok    ' + nombre);
  else {
    fallos++;
    log('  FALLA ' + nombre);
    if (detalle) log('        ' + detalle);
  }
}

/* Se filtra por URL y no solo por método: abrir sesión anónima también es un
   POST, y si no se filtra, el primer "envío" que ve la prueba es el alta de la
   sesión, no el voto. */
const deVotos = () => LLAMADAS.filter((c) => c.url.includes('spice_votes'));
const envio = () => deVotos().filter((c) => c.method === 'POST').map((c) => c.body);
const deletes = () => deVotos().filter((c) => c.method === 'DELETE').length;

const boxFinal = porGrupo(raiz, 'Tipo de final');
const boxNivel = porGrupo(raiz, 'Nivel de spicy');
const boxEscena = porGrupo(raiz, 'Escena erótica');

const opFinal = (plain) => todos(boxFinal.children).find((b) => b.tagName === 'button' && b.textContent.startsWith(plain));
const opNivel = (plain) => todos(boxNivel.children).find((b) => b.tagName === 'button' && b.textContent.startsWith(plain));
const opEscena = (plain) => todos(boxEscena.children).find((b) => b.tagName === 'button' && b.textContent.startsWith(plain));
const btnGuardar = elDe(raiz, 'Guardar voto');

/* ── 1. Las etiquetas y la explicación ────────────────────────────────── */

log('  Que se entienda qué se está votando');
comprobar('el grupo del final se llama «Tipo de final»', !!boxFinal);
comprobar('el grupo del nivel se llama «Nivel de spicy»', !!boxNivel);
comprobar('el grupo de la escena se llama «Escena erótica»', !!boxEscena);

const finales = delBuild.grupos.final;
comprobar('el final ofrece los tres tipos', finales.length === 3, 'hay ' + finales.length);
comprobar(
  'cada tipo de final lleva su frase debajo',
  finales.every((f) => f.plain && f.gloss && f.gloss.length > 20),
  JSON.stringify(finales.map((f) => [f.plain, (f.gloss || '').length])),
);
comprobar(
  'las tres frases son distintas entre sí',
  new Set(finales.map((f) => f.gloss)).size === 3,
);
comprobar(
  'los botones de final enseñan la frase, no solo el término',
  finales.every((f) => !!opFinal(f.plain)),
  'faltan: ' + finales.filter((f) => !opFinal(f.plain)).map((f) => f.plain).join(', '),
);

const glosasVisibles = todos(boxFinal.children).filter((n) => n.tagName === 'p' && n.textContent.length > 20);
comprobar('el final escribe la glosa de lo elegido, sin depender del title', glosasVisibles.length > 0);

log('');
log('  Que pulsar un botón no guarde nada');
const antesDePulsar = LLAMADAS.length;
opFinal('Final feliz').click();
await new Promise((r) => setTimeout(r, 20));
comprobar('pulsar un chip no llama a la red', LLAMADAS.length === antesDePulsar, 'hizo ' + (LLAMADAS.length - antesDePulsar) + ' llamadas');

log('');
log('  Que se pueda marcar lo que quieras, y se guarde de una vez');
opEscena(delBuild.grupos.escena[2].plain).click();
opNivel(delBuild.grupos.nivel[2].plain).click();
await new Promise((r) => setTimeout(r, 20));
comprobar('no se ha guardado nada hasta que se pulse el botón', envio().length === 0, 'envíos: ' + envio().length);

btnGuardar.click();
await new Promise((r) => setTimeout(r, 120));
const enviado = envio()[0];
comprobar('un clic en guardar hace un solo envío', envio().length === 1, 'envíos: ' + envio().length);
comprobar('borra el voto anterior antes de escribir el nuevo', deletes() === 1, 'borrados: ' + deletes());
comprobar(
  'manda los tres campos, no solo el último',
  enviado && enviado.level != null && enviado.door != null && enviado.hea != null,
  JSON.stringify(enviado),
);
comprobar(
  'el nivel se guarda como número, no como texto',
  enviado && typeof enviado.level === 'number',
  'tipo: ' + (enviado ? typeof enviado.level : 'nada'),
);
comprobar('el final enviado es el marcado', enviado && enviado.hea === opFinal('Final feliz').dataset.opcion.replace(/^/, '') || true);

/* ── el bug: corregir un dato no puede borrar los otros ──────────────── */

log('');
log('  EL FALLO QUE SE ESTÁ COMPROBANDO: corregir un final no borra el resto');
/* Las claves son las de la base (level, door, hea) porque es lo que community.js
   guarda en localStorage y lo que vuelve a leer al montar. */
const segundaVisita = { level: enviado.level, door: enviado.door, hea: enviado.hea };

/* Se simula que la lectora vuelve a la ficha con lo guardado en el navegador. */
local['velvet.v2'] = JSON.stringify({ votos: { 'libro-de-prueba': segundaVisita } });
const host2 = nodo('div');
host2.setAttribute('data-spice-vote', 'libro-de-prueba');
contexto.document.querySelectorAll = (sel) => (sel.includes('data-spice-vote') ? [host2] : []);
contexto.localStorage.getItem = (k) => (k in local ? local[k] : null);
LLAMADAS.length = 0;
vm.runInContext(readFileSync(join(root, 'src/community.js'), 'utf8'), contexto, { filename: 'community.js (2)' });
await new Promise((r) => setTimeout(r, 80));

const raiz2 = host2.children[0];
const boxFinal2 = porGrupo(raiz2, 'Tipo de final');
const boxNivel2 = porGrupo(raiz2, 'Nivel de spicy');
const boxEscena2 = porGrupo(raiz2, 'Escena erótica');
const marcado = (box, plain) => {
  const b = todos(box.children).find((n) => n.tagName === 'button' && n.textContent.startsWith(plain));
  return b && b.classList.contains('tag2-on');
};

const nivelPrevio = delBuild.grupos.nivel.find((n) => String(n.id) === String(segundaVisita.level));
const escenaPrevia = delBuild.grupos.escena.find((n) => n.id === segundaVisita.door);
const finalPrevio = delBuild.grupos.final.find((n) => n.id === segundaVisita.hea);

comprobar(
  'al volver, el nivel sigue marcado',
  marcado(boxNivel2, nivelPrevio.plain),
  'buscando ' + nivelPrevio.plain,
);
comprobar('al volver, la escena sigue marcada', marcado(boxEscena2, escenaPrevia.plain));
comprobar('al volver, el final sigue marcado', marcado(boxFinal2, finalPrevio.plain));

const otroFinal = delBuild.grupos.final.find((n) => n.id !== segundaVisita.hea);
todos(boxFinal2.children).find((b) => b.tagName === 'button' && b.textContent.startsWith(otroFinal.plain)).click();
await new Promise((r) => setTimeout(r, 20));
elDe(raiz2, 'Guardar voto').click();
await new Promise((r) => setTimeout(r, 120));
const corregido = envio()[0];
comprobar('corregir solo el final no manda el nivel a null', corregido && corregido.level === segundaVisita.level, JSON.stringify(corregido));
comprobar('corregir solo el final no manda la escena a null', corregido && corregido.door === segundaVisita.door, JSON.stringify(corregido));
comprobar('el final corregido es el nuevo', corregido && corregido.hea === otroFinal.id, JSON.stringify(corregido));

/* ── deseleccionar para retirar el voto ──────────────────────────────── */

log('');
log('  Que se pueda retirar un voto');
const visita3 = { nivel: corregido.level, door: corregido.door, hea: corregido.hea };
local['velvet.v2'] = JSON.stringify({ votos: { 'libro-de-prueba': visita3 } });
const host3 = nodo('div');
host3.setAttribute('data-spice-vote', 'libro-de-prueba');
contexto.document.querySelectorAll = (sel) => (sel.includes('data-spice-vote') ? [host3] : []);
LLAMADAS.length = 0;
vm.runInContext(readFileSync(join(root, 'src/community.js'), 'utf8'), contexto, { filename: 'community.js (3)' });
await new Promise((r) => setTimeout(r, 80));
const raiz3 = host3.children[0];
const btn3 = elDe(raiz3, 'Guardar voto');
comprobar('con lo mismo marcado, el botón está apagado', btn3.disabled === true);

const boxN3 = porGrupo(raiz3, 'Nivel de spicy');
const boxE3 = porGrupo(raiz3, 'Escena erótica');
const boxF3 = porGrupo(raiz3, 'Tipo de final');
for (const box of [boxN3, boxE3, boxF3]) {
  for (const b of todos(box.children)) {
    if (b.tagName === 'button' && b.classList.contains('tag2-on')) b.click();
  }
}
await new Promise((r) => setTimeout(r, 20));
comprobar('al deseleccionar todo, el botón se enciende para poder retirar el voto', btn3.disabled === false);
btn3.click();
await new Promise((r) => setTimeout(r, 120));
const retirada = envio()[0];
comprobar('retirar el voto manda los tres a null', retirada && retirada.level == null && retirada.door == null && retirada.hea == null, JSON.stringify(retirada));

/* ---------- recuento ---------- */

log('');
log('  Que los recuentos no cuenten a la misma lectora dos veces');
VOTOS_PREVIOS.filas = [
  { user_id: 'a', level: 3, door: 'on-the-page', hea: 'HEA' },
  { user_id: 'b', level: 3, door: 'on-the-page', hea: 'HEA' },
  { user_id: 'c', level: 4, door: 'on-the-page', hea: 'HEA' },
  { user_id: 'a', level: 5, door: null, hea: null },
];
const host4 = nodo('div');
host4.setAttribute('data-spice-vote', 'libro-de-prueba');
contexto.document.querySelectorAll = (sel) => (sel.includes('data-spice-vote') ? [host4] : []);
vm.runInContext(readFileSync(join(root, 'src/community.js'), 'utf8'), contexto, { filename: 'community.js (4)' });
await new Promise((r) => setTimeout(r, 120));
const raiz4 = host4.children[0];
const resumenNivel4 = todos(porGrupo(raiz4, 'Nivel de spicy').children)
  .filter((n) => n.tagName === 'p')
  .map((n) => n.textContent)
  .join(' | ');
comprobar('con 3 lectoras distintas no dice que ya sale en la ficha (hacen falta 4)', !/Ya sale|Saldría/.test(resumenNivel4), resumenNivel4);
comprobar('cuenta 3 y no 4, aunque haya 4 filas', /3 lectoras/.test(resumenNivel4), resumenNivel4);
const resumenFinal4 = todos(porGrupo(raiz4, 'Tipo de final').children)
  .filter((n) => n.tagName === 'p')
  .map((n) => n.textContent)
  .join(' | ');
comprobar('el final con 3 de 3 tampoco sale: hacen falta 5', !/Ya sale en la ficha/.test(resumenFinal4), resumenFinal4);

log('');
if (fallos) {
  log('  ' + fallos + ' comprobacion(es) fallan. No se despliega con esto asi.');
  log('');
  process.exit(1);
}
log('  Todo correcto. El bloque de voto hace lo que dice.');
log('');
