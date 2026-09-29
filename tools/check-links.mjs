/**
 * check-links.mjs — comprueba que todo lo enlazado existe.
 *
 * Un sitio con 81 páginasgenerated es fácil que se queden enlaces colgados: un
 * slug renombrado en books.json deja huérfanas tres páginas y cuatro enlaces.
 * Esto lo caza antes de subir a Cloudflare.
 */
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve, relative } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');

/**
 * Base para resolver URLs. Sale de site.config.json y no se escribe a mano:
 * estaba escrito en tres sitios y se quedó en el dominio viejo, que es la
 * forma más difícil de notar de que algo va mal.
 */
const BASE = (JSON.parse(readFileSync(join(root, 'site.config.json'), 'utf8')).siteUrl || 'https://localhost').replace(
  /\/$/,
  '',
);
const HOST = BASE.replace(/^https?:\/\//, '');

if (!existsSync(dist)) {
  process.stdout.write('  No hay dist/. Ejecuta npm run build.\n');
  process.exit(1);
}

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.name.endsWith('.html')) out.push(full);
  }
  return out;
}

const pages = walk(dist);
const problems = [];
let checked = 0;

/**
 * Resuelve un href interno al fichero que debería existir en dist.
 *
 * Lo importante es que se resuelve CONTRA LA URL DE LA PÁGINA, igual que
 * hace el navegador. Antes se resolvía contra la raíz del sitio y las rutas
 * relativas se aceptaban sin comprobar nada, de modo que un catálogo entero
 * de portadas rotas pasaba el control con un "todo cuadra" enorme. Un
 * comprobador que no sabe distinguir /libro/x/ de / es peor que no tener,
 * porque da una confianza que no se ha ganado.
 */
function targetExists(href, from) {
  const clean = href.split('#')[0].split('?')[0];
  if (!clean) return true; // ancla dentro de la misma página
  if (/^(https?:|mailto:|tel:|data:)/.test(clean)) return true;

  // Resolucion de URL estandar: una ruta sin barra es relativa a la pagina.
  let path;
  try {
    path = new URL(clean, `${BASE}${from}`).pathname;
  } catch {
    return true; // no es una URL interpretable
  }
  if (path === '/') return existsSync(join(dist, 'index.html'));
  if (path.endsWith('/')) return existsSync(join(dist, path, 'index.html'));
  return existsSync(join(dist, path));
}

/**
 * Comprueba que las etiquetas del HTML estén equilibradas.
 *
 * Esto faltaba, y su ausencia costó caro. Al añadir el bloque de compra se
 * coló un </div> de más y las 194 fichas quedaron mal formadas: el navegador
 * las «repara» como puede, el bloque de Amazon acababa dentro de la rejilla y
 * se montaba encima del botón de nota. El comprobador de enlaces respondió
 * «todo cuadra» durante todo ese rato, porque solo miraba que las rutas
 * existieran. Un </div> de más no rompe ninguna ruta.
 *
 * Cuenta la profundidad de las etiquetas que sí tienen cierre, ignorando
 * commentary "void" y contenido de <script>/<style>. No sustituye a un
 * parser completo, pero pilla exactamente el fallo que nos pasó.
 */
const VOID = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta',
  'param', 'source', 'track', 'wbr',
]);

function etiquetasDesbalanceadas(html) {
  const sinCierre = new Set();
  for (const m of html.matchAll(/<([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/g)) {
    const tag = m[1].toLowerCase();
    if (VOID.has(tag)) continue;
    // Una etiqueta auto-cerrada como <br/> o que abre y cierra en el mismo
    // sitio no cuenta.
    if (/\/>$/.test(m[0])) continue;
    if (/^<(\w+)[^>]*>.*<\/\1>\s*$/s.test(m[0])) continue;
    sinCierre.add(tag);
  }
  // Se limpia el interior de script, style, pre y textarea: ahí el «<» es
  // texto, no una etiqueta.
  const limpio = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<pre[\s\S]*?<\/pre>/gi, '')
    .replace(/<textarea[\s\S]*?<\/textarea>/gi, '');

  const pila = [];
  for (const m of limpio.matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/g)) {
    const cierra = m[1] === '/';
    const tag = m[2].toLowerCase();
    if (VOID.has(tag) || !sinCierre.has(tag)) continue;
    if (/^<\w+[^>]*\/>$/.test(m[0])) continue;
    if (cierra) {
      const arriba = pila.pop();
      if (arriba !== tag) return { problema: `se cierra </${tag}> pero estaba abierto <${arriba || 'nada'}>` };
    } else {
      pila.push(tag);
    }
  }
  if (pila.length) return { problema: `quedan sin cerrar: ${pila.slice(-4).reverse().join(' > ')}` };
  return null;
}

for (const file of pages) {
  const html = readFileSync(file, 'utf8');
  const from = `/${relative(dist, file).replace(/\\/g, '/').replace(/index\.html$/, '')}`;

  const desbalance = etiquetasDesbalanceadas(html);
  if (desbalance) problems.push(`${from}: el HTML no está bien formado, ${desbalance.problema}`);

  for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const href = m[1];
    if (/^(https?:|mailto:|data:|#)/.test(href)) {
      if (href.startsWith(BASE)) {
        // Debe existir la ruta equivalente en dist.
        const path = href.slice(BASE.length) || '/';
        checked += 1;
        if (!targetExists(path, from)) problems.push(`${from} → ${href} (URL absoluta sin página correspondiente)`);
      }
      continue;
    }
    checked += 1;
    if (!targetExists(href, from)) problems.push(`${from} → ${href}`);
  }

  // Los srcset se celiacan. Portadas, imagenes sociales: es donde viven casi
  // todas las rutas rotas, porque solo se rompen ahi y no en un href.
  for (const m of html.matchAll(/\bsrcset="([^"]+)"/g)) {
    for (const candidate of m[1].split(',')) {
      const url = candidate.trim().split(/\s+/)[0];
      if (!url) continue;
      checked += 1;
      if (!targetExists(url, from)) problems.push(`${from} → srcset ${url}`);
    }
  }

  // Marcadores de plantilla que no deberían quedarse.
  for (const token of ['__CSS__', '__JS__', '__PRECACHE__', '__VERSION__', '{{', 'undefined']) {
    if (html.includes(token)) problems.push(`${from} contiene el marcador sin sustituir: ${token}`);
  }

  // Datos estructurados: JSON-LD tiene que ser JSON válido.
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      JSON.parse(m[1]);
    } catch (error) {
      problems.push(`${from} tiene un JSON-LD inválido: ${error.message}`);
    }
  }

  // Sin <img> sin alt.
  for (const m of html.matchAll(/<img\b[^>]*>/g)) {
    if (!/\balt=/.test(m[0])) problems.push(`${from} tiene un <img> sin alt: ${m[0].slice(0, 80)}`);
  }
}

/* Coherencia del sitemap con lo que hay en disco. */
const sitemap = join(dist, 'sitemap.xml');
if (existsSync(sitemap)) {
  const xml = readFileSync(sitemap, 'utf8');
  for (const m of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const path = m[1].replace(/^https?:\/\/[^/]+/, '') || '/';
    checked += 1;
    if (!targetExists(path)) problems.push(`sitemap.xml → ${m[1]} (no existe esa página)`);
  }
} else {
  problems.push('falta sitemap.xml');
}

const log = (s) => process.stdout.write(`${s}\n`);
log('');
log('  Velvet Pages · enlaces');
log(`  ${pages.length} páginas · ${checked} referencias comprobadas`);

if (problems.length) {
  log(`  ${problems.length} problema(s):`);
  for (const p of problems.slice(0, 40)) log(`    ✗ ${p}`);
  if (problems.length > 40) log(`    … y ${problems.length - 40} más`);
  log('');
  process.exit(1);
}
log('  Todo cuadra.');
log('');
