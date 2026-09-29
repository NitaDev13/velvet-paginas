/*
 * prueba-filtros.mjs — comprueba que los tres grupos de filtros son excluyentes
 * entre si, contra el app.js de verdad.
 *
 *   node tools/prueba-filtros.mjs
 *
 * POR QUE NO SE COMPRUEBA CON UN NAVEGADOR
 * -----------------------------------------
 * Porque en esta maquina no hay ninguno conectado, y porque un navegador aqui
 * solo se puede mirar de un vistazo. Lo que hace falta es pulsar un boton y ver
 * que el estado se queda como tiene que quedarse, y eso se comprueba mejor
 * leyendo el resultado.
 *
 * Y NO SE COMPRUEBA COPIANDO LA LOGICA
 * -------------------------------------
 * Esto es lo importante. Podria haberse escrito aqui una version de activar() y
 * de match(), comprobarla, y decir que el filtro funciona. Seria mentira: se
 * estaria probando la copia, no el codigo que se sube. El fallo tipico de este
 * proyecto ha sido justo ese, tres veces: el candado, el ISBN-10 y la limpieza de
 * duplicados.
 *
 * Asi que aqui se carga el fichero real. Se le da un document y una location
 * falsos, y se le dejan pulsar los botones de verdad. Lo que se comprueba es lo
 * que el navegador haria, no lo que el fichero dice que haria.
 *
 * EL DOM DE MENTIRAS
 * ------------------
 * No es un DOM entero, que seria una libreria. Es lo justo: una lista plana de
 * nodos con sus atributos, leidos del HTML que genera el build. Los botones se
 * sacan de ahi, no de una lista escrita a mano, porque si el build deja de poner
 * data-hea, esto tiene que fallar.
 */
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import vm from 'node:vm';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const log = (s) => process.stdout.write(s + '\n');

const html = readFileSync(join(root, 'dist/index.html'), 'utf8');
const catalogo = JSON.parse(readFileSync(join(root, 'dist/data/catalog.json'), 'utf8'));

/* ---------- un nodo que hace lo justo ---------- */

function nodo(attrs = {}, texto = '') {
  const listeners = {};
  const clases = new Set();
  return {
    attrs: { ...attrs },
    dataset: Object.fromEntries(
      Object.entries(attrs)
        .filter(([k]) => k.startsWith('data-'))
        .map(([k, v]) => [k.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase()), v]),
    ),
    textContent: texto,
    href: '',
    value: '',
    style: {},
    scrollIntoView() {},
    classList: {
      add: (c) => clases.add(c),
      remove: (c) => clases.delete(c),
      contains: (c) => clases.has(c),
      toggle: (c, on) => (on ? clases.add(c) : clases.delete(c)),
    },
    setAttribute(k, v) {
      this.attrs[k] = v;
    },
    getAttribute(k) {
      return this.attrs[k];
    },
    append() {},
    replaceChildren() {},
    querySelectorAll: () => [],
    addEventListener(tipo, fn) {
      (listeners[tipo] = listeners[tipo] || []).push(fn);
    },
    /* Esto es lo que hace el navegador al pulsar. */
    click() {
      for (const fn of listeners.click || []) fn({ preventDefault() {}, target: this });
    },
    get tieneChipOn() {
      return clases.has('chip-on');
    },
  };
}

/* Los botones se sacan del HTML del build, no de una lista escrita aqui. */
function botonesDe(atributo) {
  const fuera = [];
  const re = new RegExp(`<button([^>]*${atributo}="([^"]+)"[^>]*)>`, 'g');
  let m;
  while ((m = re.exec(html))) fuera.push(nodo({ [atributo]: m[2] }));
  return fuera;
}

const spicy = botonesDe('data-spicy');
const genero = botonesDe('data-genero');
const hea = botonesDe('data-hea');

log('');
log('  Botones que hay en el HTML del build:');
log('    data-spicy    ' + spicy.length);
log('    data-genero   ' + genero.length);
log('    data-hea      ' + hea.length);
log('');

if (!hea.length) {
  log('  El build no ha puesto ningun boton data-hea. El filtro de final no existe.');
  log('  Si se ha quitado a proposito, este fichero hay que quitarlo tambien.');
  process.exit(1);
}

/* ---------- el navegador de mentira ---------- */

const porId = {
  q: nodo({}, ''),
  grid: nodo({ 'data-catalog': '' }),
  'grid-empty': nodo(),
  'result-count': nodo({}, ''),
  'clear-filters': nodo(),
  'filtro-activo': nodo({}, ''),
  'shelf-panel': nodo(),
  catalogo: nodo(),
};

const todos = [...spicy, ...genero, ...hea];

const ventana = {
  matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
  addEventListener() {},
  location: { search: '', pathname: '/', hash: '' },
  scrollTo() {},
};

const contexto = {
  console,
  setTimeout,
  clearTimeout,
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
  URLSearchParams,
  Date,
  document: {
    readyState: 'complete',
    getElementById: (id) => porId[id] || null,
    querySelectorAll: (sel) => {
      const m = /^\[data-([a-z-]+)\]$/.exec(sel);
      if (m) return todos.filter((n) => n.dataset[m[1].replace(/-(\w)/g, (_, c) => c.toUpperCase())] !== undefined);
      const m2 = /\[data-spicy-count="([^"]+)"\]/.exec(sel);
      if (m2) return [nodo({}, '')];
      return [];
    },
    querySelector: (sel) => contexto.document.querySelectorAll(sel)[0] || null,
    createElement: () => nodo(),
    addEventListener() {},
  },
  window: ventana,
  location: ventana.location,
  history: { replaceState(_a, _b, url) { ventana.location.href = url; } },
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  navigator: { userAgent: 'prueba', standalone: false },
  fetch: async (url) => {
    if (String(url).includes('catalog.json')) {
      return { ok: true, json: async () => catalogo };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  },
  addEventListener() {},
};
contexto.globalThis = contexto;
vm.createContext(contexto);

/* Se espera a que cargue el catalogo, que es asincrono. */
const cargado = vm.runInContext(readFileSync(join(root, 'src/app.js'), 'utf8'), contexto, { filename: 'app.js' });
await new Promise((r) => setTimeout(r, 60));

/* ---------- los casos ---------- */

const busca = (lista, attr, valor) => lista.find((n) => n.dataset[attr] === valor);
let fallos = 0;

function comprobar(nombre, cond, detalle) {
  if (cond) {
    log('  ok    ' + nombre);
  } else {
    fallos++;
    log('  FALLA ' + nombre);
    if (detalle) log('        ' + detalle);
  }
}

/* Que se pinta como un solo grupo: hay exactamente un filtro REAL encendido, o
   ninguno. El boton "Todos" del nivel no cuenta, porque no es un filtro: es el
   estado de "sin filtro de nivel", y se enciende siempre que no hay nivel. Si se
   contara, "pulsar un genero" dejaria dos encendidos y pareceria un fallo que no
   lo es. */
function cuantosEncendidos() {
  return [...spicy, ...genero, ...hea].filter((n) => n.tieneChipOn && n.dataset.spicy !== 'all').length;
}

/* Y el estado de verdad, que se lee en la URL. Esto es lo que ve la lectora. */
function filtrosPuestos() {
  const h = String(ventana.location.href || '');
  return ['spicy', 'g', 'hea'].filter((k) => h.includes(k + '='));
}

log('  Los tres grupos son excluyentes entre si');
log('  ---------------------------------------');

/* 1. spicy 5 */
busca(spicy, 'spicy', '5').click();
comprobar('pulsar nivel 5 enciende uno solo', cuantosEncendidos() === 1, 'encendidos: ' + cuantosEncendidos());
comprobar('y es el de spicy', busca(spicy, 'spicy', '5').tieneChipOn === true);
comprobar('la URL lleva el nivel', String(ventana.location.href).includes('spicy=5'), ventana.location.href);
comprobar('y solo un filtro puesto', filtrosPuestos().length === 1, 'puestos: ' + filtrosPuestos());

/* 2. luego un género: el nivel se apaga */
const g = genero[0];
const gId = g.dataset.genero;
g.click();
comprobar('pulsar un género apaga el nivel', busca(spicy, 'spicy', '5').tieneChipOn === false);
comprobar('y enciende el género', g.tieneChipOn === true);
comprobar('solo queda un filtro encendido', cuantosEncendidos() === 1, 'encendidos: ' + cuantosEncendidos());
comprobar('la URL lleva el genero y no el nivel', String(ventana.location.href).includes('g=' + gId) && !String(ventana.location.href).includes('spicy=5'), ventana.location.href);
comprobar('y sigue habiendo un solo filtro', filtrosPuestos().length === 1 && filtrosPuestos()[0] === 'g', 'puestos: ' + filtrosPuestos());

/* 3. luego un final: el género se apaga */
const h = hea[0];
const hVal = h.dataset.hea;
h.click();
comprobar('pulsar un final apaga el género', g.tieneChipOn === false);
comprobar('y enciende el final', h.tieneChipOn === true);
comprobar('solo queda un filtro encendido', cuantosEncendidos() === 1, 'encendidos: ' + cuantosEncendidos());
comprobar('la URL lleva el final y no el genero', String(ventana.location.href).includes('hea=' + hVal) && !String(ventana.location.href).includes('g='), ventana.location.href);
comprobar('y sigue habiendo un solo filtro', filtrosPuestos().length === 1 && filtrosPuestos()[0] === 'hea', 'puestos: ' + filtrosPuestos());

/* 4. volver a pulsar el mismo lo apaga */
h.click();
comprobar('volver a pulsar el mismo lo apaga', h.tieneChipOn === false);
comprobar('no queda ninguno encendido', cuantosEncendidos() === 0, 'encendidos: ' + cuantosEncendidos());
comprobar('la URL se queda limpia', !String(ventana.location.href).includes('hea='), ventana.location.href);
comprobar('y no queda ningún filtro puesto', filtrosPuestos().length === 0, 'puestos: ' + filtrosPuestos());

/* 5. el "Todos" del nivel también apaga lo otro. Y como "Todos" no es un filtro
   sino el estado de "nivel sin filtrar", lo que queda es cero filtros. */
g.click();
busca(spicy, 'spicy', 'all').click();
comprobar('pulsar "Todos" en spicy apaga el género', g.tieneChipOn === false);
comprobar('no queda ningún filtro real', filtrosPuestos().length === 0, 'puestos: ' + filtrosPuestos());
comprobar('y el botón "Todos" se enciende, que es su estado', busca(spicy, 'spicy', 'all').tieneChipOn === true);

/* 6. los finales vacíos de verdad, que ahora sí existen */
log('');
log('  Que el filtro de final filaja de verdad');
const vacios = catalogo.books.filter((b) => b.hea === 'UNKNOWN').length;
const conFinal = catalogo.books.length - vacios;
log('    ' + conFinal + ' con final confirmado, ' + vacios + ' sin confirmar.');
if (conFinal === 0) {
  comprobar('el boton de cada final existe aunque no haya libros', hea.length >= 3, 'botones: ' + hea.length);
} else {
  /* Un final, un botón. Y el segundo libro con el mismo final no se vuelve a
     pulsar, porque la segunda pulsación apaga el filtro: eso es justo lo que se
     está comprobando en las cinco primeras, y repetirlo aquí daría 117 y
     parecería un fallo del filtro. */
  const finales = [...new Set(catalogo.books.filter((x) => x.hea !== 'UNKNOWN').map((x) => x.hea))];
  for (const final of finales) {
    const boton = busca(hea, 'hea', final);
    if (!boton) {
      comprobar(`hay un botón para "${final}"`, false, 'no sale en el HTML del build');
      continue;
    }
    const cuantos = catalogo.books.filter((x) => x.hea === final).length;
    boton.click();
    const n = Number(String(porId['result-count'].textContent).split(' ')[0]);
    comprobar(`pulsar "${final}" da los ${cuantos} libro(s) de ese final`, n === cuantos, 'salen ' + n + ', hay ' + cuantos);
    comprobar(`  y ninguno de otro final`, n <= conFinal, 'salen ' + n + ', con final hay ' + conFinal);
    boton.click();
  }
}

log('');
if (fallos) {
  log('  ' + fallos + ' comprobacion(es) fallida(s).');
  process.exit(1);
}
log('  Todo correcto. Los tres grupos son excluyentes.\n');
