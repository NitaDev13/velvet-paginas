/**
 * tres-comprobaciones.mjs — antes de tocar la taxonomia, tres cosas.
 *
 *   node tools/tres-comprobaciones.mjs
 *
 * 1. Que el recuento de `fantasia` y `romantasy` cuadre. El resumen dice 9 y 8,
 *    pero al listar los libros salen 4 con fantasia. O el resumen o la lista
 *    mienten, y no se borra un genero sin saber por que aparece en 9 libros
 *    cuando la lista dice que son 4.
 *
 * 2. Que sepas que las paginas de final feliz, final abierto y demas estan
 *    vacias, y que se vea bien o mal. Si una pagina vacia parece rota, hay que
 *    arreglarlo antes de meter libros, porque si no sigue pareciendo rota
 *    cuando solo queden cinco sin final.
 *
 * 3. Donde esta el nombre del sitio, que hay que cambiar en mas de un sitio y
 *    no solo en uno.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const log = (s) => process.stdout.write(s + '\n');
const libros = JSON.parse(readFileSync('data/books.json', 'utf8')).books;

/* --- 1. el recuento que no cuadra ------------------------------------------ */

log('');
log('  1. FANTASIA Y ROMANTASY, CUENTA POR CUENTA');
for (const g of ['fantasia', 'romantasy']) {
  const con = libros.filter((b) => (b.genres || []).includes(g));
  log('');
  log('  ' + g + ': ' + con.length);
  for (const b of con) {
    log('    ' + b.id.padEnd(34) + (b.title || '').slice(0, 34).padEnd(36) + 'generos: ' + (b.genres || []).join(' '));
  }
}

const soloF = libros.filter((b) => (b.genres || []).includes('fantasia') && !(b.genres || []).includes('romantasy'));
const soloR = libros.filter((b) => (b.genres || []).includes('romantasy') && !(b.genres || []).includes('fantasia'));
const ambos = libros.filter((b) => (b.genres || []).includes('fantasia') && (b.genres || []).includes('romantasy'));
log('');
log('  solo fantasia:  ' + soloF.length + '  ->  ' + soloF.map((b) => b.title).join(', '));
log('  solo romantasy: ' + soloR.length + '  ->  ' + soloR.map((b) => b.title).join(', '));
log('  los dos:        ' + ambos.length + '  ->  ' + ambos.map((b) => b.title).join(', '));

/* --- 2. las paginas de finales --------------------------------------------- */

log('');
log('  2. PAGINAS DE FINALES');
for (const u of ['/hea/hea/', '/hea/hfn/', '/hea/open/', '/finales/', '/spicy/1/', '/portadas/']) {
  let r;
  try {
    r = await fetch('http://localhost:4321' + u);
  } catch (e) {
    log('    ' + u.padEnd(16) + ' el servidor no contesta');
    continue;
  }
  const h = r.ok ? await r.text() : '';
  const t = h
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<[^>]+>/g, '\n')
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean);
  const n = (h.match(/([\d]+) libros?<\/p>/) || [])[1];
  log('    ' + (r.status === 200 ? 'OK  ' : r.status) + ' ' + u.padEnd(14) + (n != null ? n + ' libros' : 'sin numero') + '   ' + (t[0] || '').slice(0, 50));
  if (r.status === 200 && !n) {
    const Mid = t.slice(1, 6);
    log('        ' + Mid.join(' | ').slice(0, 150));
  }
}

/* --- 3. donde esta el nombre del sitio -------------------------------------- */

log('');
log('  3. DONDE ESTA EL NOMBRE DEL SITIO');
const ficheros = [];
(function anda(dir) {
  for (const e of readdirSync(dir)) {
    if (['node_modules', 'dist', '.cache', '.git', 'assets'].includes(e)) continue;
    const p = join(dir, e);
    const st = statSync(p);
    if (st.isDirectory()) anda(p);
    else if (/\.(json|mjs|js|css|html|md)$/.test(e)) ficheros.push(p);
  }
})('.');

for (const f of ficheros) {
  const t = readFileSync(f, 'utf8');
  const lineas = t.split('\n');
  lineas.forEach((l, i) => {
    if (/Velvet Pages|VelvetPages|siteName|velvet-paginas/.test(l)) {
      log('    ' + f.padEnd(34) + 'L' + (i + 1) + '  ' + l.trim().slice(0, 84));
    }
  });
}
log('');
