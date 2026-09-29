/**
 * marcar-ku.mjs — pasa la lista de data/ku.txt a los libros del catálogo.
 *
 *   npm run marcar-ku           dice qué reconoce y qué no, no toca nada
 *   npm run marcar-ku --write   lo aplica
 *
 * POR QUÉ HAY QUE ESCRIBIRLO A MANO
 * ---------------------------------
 * Se buscó automatizar y no hay por dónde. El 25 de septiembre de 2026:
 * la ficha de producto de Amazon devuelve 404 a una petición automática y su
 * propia página dice que no se permite el acceso automatizado; la búsqueda
 * contesta una vez y luego da 503; los nodos de más vendidos devuelven la
 * carcasa vacía; Fnac y Kobo dan 403 y Casa del Libro 404.
 *
 * Ponerlo a ojo tampoco vale. Si un libro aparece marcado y no está en
 * Kindle Unlimited, quien ha pulsado por eso no encuentra lo que buscaba, que es
 * la peor forma de perder a una lectora. La lista la pone quien sabe: la autora.
 *
 * CÓMO BUSCA
 * ----------
 * Ignora mayúsculas, tildes y signos, y acepta tanto el título a secas como
 * con el nombre de la saga. Así «Culpables», «culpables» y «Culpables
 * (Culpables 1)» caen en el mismo libro.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ESCRIBIR = process.argv.includes('--write');
const log = (s) => process.stdout.write(`${s}\n`);

const doc = JSON.parse(readFileSync(join(root, 'data/books.json'), 'utf8'));
const libros = doc.books;

const normalizar = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const clavesDe = (b) => {
  const sagaNombre = b.series?.name ? normalizar(b.series.name) : null;
  const sagaNumero = b.series?.name ? normalizar(`${b.series.name} ${b.series.order}`) : null;
  return new Set(
    [
      normalizar(b.title),
      sagaNumero ? normalizar(`${b.title} ${b.series.name} ${b.series.order}`) : null,
      sagaNumero,
      // Solo el nombre de la saga, sin número. Escribir «Culpables» tiene que
      // marcar la trilogía entera, que es justo lo que se quiere cuando una
      // saga va entera a Kindle Unlimited.
      sagaNombre,
    ].filter(Boolean),
  );
};

/* Un título puede llevar a más de un libro: el nombre de una saga. */
const indice = new Map();
for (const b of libros) for (const k of clavesDe(b)) {
  if (!indice.has(k)) indice.set(k, []);
  indice.get(k).push(b);
}

const listaFichero = join(root, 'data/ku.txt');
if (!existsSync(listaFichero)) {
  log('\n  No existe data/ku.txt. Se puede copiar de data/ku.ejemplo.txt\n');
  process.exit(0);
}

/*
 * Una sola regla para el fichero: todo lo que no sea comentario es un título.
 * Las líneas que empiezan por «//» o por «--», y las que solo son de igual, se
 * ignoran. No hay bloque de ejemplo ni nada que haya que acordarse de quitar.
 *
 * Se probaron las dos formas y la de dos marcadores era una trampa: un título
 * que empieza por guion se comía, y quien rellenase la lista no tendría por qué
 * saber que eso pasaba.
 */
const crudo = readFileSync(listaFichero, 'utf8').split(/\r?\n/);
const lineas = [];
for (const l of crudo) {
  const t = l.trim();
  if (!t) continue;
  if (t.startsWith('//') || t.startsWith('--')) continue;
  if (/^[=*_~-]+$/.test(t)) continue;
  lineas.push(t);
}

const reconocidos = [];
const noEncontrados = [];

for (const linea of lineas) {
  const encontrados = indice.get(normalizar(linea));
  if (encontrados?.length) {
    for (const b of encontrados) if (!reconocidos.includes(b)) reconocidos.push(b);
  } else if (linea.length > 3) {
    noEncontrados.push(linea);
  }
}

log('');
log('  Velvet Pages · Kindle Unlimited');
log('  -------------------------------');
log(`  ${lineas.length} línea(s) leída(s) del fichero`);

if (!lineas.length) {
  log('');
  log('  No hay ningún título en el fichero todavía. Se escriben uno por línea.');
  /*
   * Con lista vacía no se sale sin más, porque entonces el catálogo se queda
   * con los libros marcados de la última vez y la web sigue anunciando
   * Kindle Unlimited en fichas que ya no lo están. Vaciar la lista tiene que
   * quitarlos todos; es lo único que significa que no haya ningún título.
   */
  if (ESCRIBIR) {
    const marcados = libros.filter((b) => b.kindleUnlimited);
    for (const b of marcados) {
      delete b.kindleUnlimited;
      delete b.kindleUnlimitedCheckedAt;
    }
    doc.generatedAt = new Date().toISOString().slice(0, 10);
    writeFileSync(join(root, 'data/books.json'), JSON.stringify(doc, null, 1) + '\n', 'utf8');
    log('  Lista vacía: ' + marcados.length + ' etiqueta(s) quitada(s) del catálogo.');
    log('  Ahora la web no anuncia Kindle Unlimited en ninguna ficha.\n');
  } else {
    log('  Si se ejecuta con --write, se quitarán las etiquetas que hubiera.');
    log('  Para aplicarlo:  npm run marcar-ku --write\n');
  }
  process.exit(0);
}

log(`  ${reconocidos.length} libro(s) reconocidos en el catálogo`);
if (noEncontrados.length) {
  log('');
  log('  Estas líneas no coinciden con ningún libro del catálogo:');
  for (const n of noEncontrados) log('    ? ' + n);
  log('');
  log('  Puede que el título esté escrito de otra manera. Se avisa, pero no se');
  log('  rompe nada: simplemente esos libros no se marcan.');
}

if (ESCRIBIR) {
  const puestos = [];
  for (const b of reconocidos) {
    if (b.kindleUnlimited) continue;
    b.kindleUnlimited = true;
    b.kindleUnlimitedCheckedAt = new Date().toISOString().slice(0, 10);
    puestos.push(b.title);
  }
  // Los que estaban marcados y ya no aparecen en la lista dejan de estarlo: si
  // Kindle Unlimited ha cambiado, la lista manda.
  const siguen = new Set(reconocidos.map((b) => b.id));
  const quitados = [];
  for (const b of libros) {
    if (b.kindleUnlimited && !siguen.has(b.id)) {
      delete b.kindleUnlimited;
      delete b.kindleUnlimitedCheckedAt;
      quitados.push(b.title);
    }
  }
  doc.generatedAt = new Date().toISOString().slice(0, 10);
  writeFileSync(join(root, 'data/books.json'), JSON.stringify(doc, null, 1) + '\n', 'utf8');
  log('  ' + puestos.length + ' marcados como incluidos en Kindle Unlimited' + (puestos.length ? ':' : ''));
  for (const p of puestos) log('    · ' + p);
  if (quitados.length) {
    log('  ' + quitados.length + ' quitados, ya no están en la lista:');
    for (const q of quitados) log('    · ' + q);
  }
  log('');
  log('  Recuerda: npm run build para verlo en la web.\n');
} else {
  log('');
  log('  Esto es un simulacro. Para aplicarlo:  npm run marcar-ku --write\n');
}
