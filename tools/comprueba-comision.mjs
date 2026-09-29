/*
 * comprueba-comision.mjs — que la comisión de Amazon esté solo donde tiene que
 * estar, y en todas partes donde tiene que estar.
 *
 *   node tools/comprueba-comision.mjs
 *
 * POR QUÉ HACE FALTA
 * ------------------
 * El identificador de afiliado se puso el 26 de septiembre de 2026. En el
 * primer build, cuatro enlaces de amazon.com se quedaron sin etiqueta, en el
 * bloque "De dónde salen estos datos".
 *
 * Se llegó a "arreglarlos". Y estaban bien como estaban: ese bloque es donde la
 * lectora mira de dónde sale lo que le estás contando, y un enlace con comisión
 * ahí no es una recomendación, es una cita que cobra. El arreglo habría sido
 * meter la comisión en cuatro sitios donde no le toca.
 *
 * Por eso aquí se miran las dos cosas, y en las dos direcciones:
 *
 *   1. Que no se escape ninguna etiqueta fuera del bloque de compra.
 *   2. Que no se quede ninguna etiqueta puesta dentro de un bloque de fuentes.
 *
 * La segunda es la que casi se rompe. Es más difícil de ver que la primera, que
 * es la que se nota a simple vista.
 */
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const cfg = JSON.parse(readFileSync(join(root, 'site.config.json'), 'utf8'));
const log = (s) => process.stdout.write(s + '\n');

const TAG = cfg.affiliate?.tag;
const ACTIVO = cfg.affiliate?.enabled === true && !!TAG;

if (!existsSync(dist)) {
  log('  No hay dist/. Ejecuta npm run build.');
  process.exit(1);
}

function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const f = join(dir, e.name);
    if (e.isDirectory()) walk(f, out);
    else if (e.name.endsWith('.html')) out.push(f);
  }
  return out;
}

/* ¿Cae la posición `pos` entre los dos bloques? Si el de compra no existe, no
   puede estar en el de fuentes, porque el de fuentes se cierra antes. */
function caeEn(inicioFuentes, inicioCompra, pos) {
  if (inicioFuentes < 0) return false;
  if (inicioCompra < 0) return false;
  return pos > inicioFuentes && pos < inicioCompra;
}

log('');
log('  Comision de Amazon');
log('  ------------------');
log('  ' + (ACTIVO ? 'activada, tag ' + TAG : 'desactivada. Con las dos en false no se pinta ningun enlace de compra.'));

if (!ACTIVO) {
  log('');
  process.exit(0);
}

const paginas = walk(dist);

/* El bloque de compra es el que lleva el titulo "Si te apetece tenerlo". */
const COMPRA = 'Si te apetece tenerlo';
/* Y el de fuentes, el que dice de donde sale lo que se cuenta. */
const FUENTES = 'De dónde salen estos datos';

let conTag = 0;
let sinTag = 0;
let dentroDeFuentes = 0;
let fueraDeCompra = 0;
const ejemplosSinTag = [];
const ejemplosMal = [];

for (const f of paginas) {
  const h = readFileSync(f, 'utf8');
  const pagina = f.slice(dist.length + 1);

  /* Se parte la pagina en sus secciones, para saber en cual cae cada enlace. */
  const iCompra = h.indexOf(COMPRA);
  const iFuentes = h.indexOf(FUENTES);

  for (const m of h.matchAll(/<a [^>]*href="(https:\/\/www\.amazon\.[^"]*)"[^>]*>/g)) {
    const url = decodeURIComponent(m[1]);
    const llevaTag = url.includes('tag=');

    if (llevaTag) conTag++;
    else {
      sinTag++;
      if (ejemplosSinTag.length < 8) ejemplosSinTag.push({ pagina, url, enFuentes: caeEn(iFuentes, iCompra, m.index) });
    }

    /* Dónde cae el enlace, según qué bloque empieza antes y cuál después. En la
       ficha el orden es: primero "De dónde salen estos datos", y al final "Si te
       apetece tenerlo". Un enlace está en el de fuentes si cae entre los dos, y
       en el de compra si cae después del segundo.

       La primera version de esta comprobación solo miraba si el bloque de
       fuentes existía antes que el de compra, que es verdad en todas las fichas,
       y daba ocho falsos positivos. */
    const enFuentes = caeEn(iFuentes, iCompra, m.index);
    const enCompra = iCompra >= 0 && m.index > iCompra;

    if (llevaTag && enFuentes) {
      dentroDeFuentes++;
      if (ejemplosMal.length < 8) ejemplosMal.push({ pagina, url, donde: 'fuentes' });
    } else if (llevaTag && !enCompra) {
      fueraDeCompra++;
      if (ejemplosMal.length < 8) ejemplosMal.push({ pagina, url, donde: 'otra parte' });
    }
  }
}

log('  ' + paginas.length + ' paginas');
log('  enlaces a Amazon con el tag: ' + conTag);
log('  enlaces a Amazon sin el tag: ' + sinTag);
log('');

log('  Lo que se comprueba:');
log('    el tag no sale fuera del bloque de compra');
log('    y el tag no sale dentro del bloque de fuentes');
log('');

const fallos = [];

if (fueraDeCompra || dentroDeFuentes) {
  fallos.push('hay ' + (fueraDeCompra + dentroDeFuentes) + ' enlace(s) con el tag fuera del bloque de compra');
  log('  ! Con el tag donde no toca:');
  for (const e of ejemplosMal) log('      ' + e.pagina + '  (' + e.donde + ')  ' + e.url.slice(0, 70));
  log('');
}

if (sinTag) {
  log('  Sin el tag, y por que puede ser correcto:');
  for (const e of ejemplosSinTag) {
    log('      ' + e.pagina + '  ' + e.url.slice(0, 70) + (e.enFuentes ? '   [es una fuente: correcto]' : '   [revisar]'));
  }
  log('');
  const sinFuente = ejemplosSinTag.filter((e) => !e.enFuentes).length;
  if (sinFuente) fallos.push(sinTag + ' enlace(s) sin el tag, y al menos ' + sinFuente + ' no son de fuentes');
}

log('');
if (fallos.length) {
  log('  ' + fallos.length + ' cosa(s) que no cuadran:');
  for (const f of fallos) log('    · ' + f);
  log('');
  process.exit(1);
}

log('  La comision esta solo en el bloque de compra, y en todos.');
log('');
