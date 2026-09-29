/**
 * prueba-estanteria.mjs — comprueba que los cuatro estados se pisan bien.
 *
 *   node tools/prueba-estanteria.mjs
 *
 * POR QUÉ HAY QUE PROBARLA
 * -----------------------
 * El fallo era lógico, no de escritura: los estados no se excluian entre si. Eso
 * no da error de sintaxis, no rompe nada y no se ve en el codigo: se ve usando
 * la web. Y aquí no hay quien la use, asi que la unica forma de saber que está
 * bien es probarla por separado.
 *
 * Se copia la función tal cual, con la misma lista de estados, y se le pide que
 * haga lo que haria alguien real: marcar como leido un libro que estaba en "por
 * leer", y ver si se queda en los dos.
 *
 * LO QUE SE COMPRUEBA
 * -------------------
 *   1. Poner "lo he leido" quita de "por leer"
 *   2. Poner "lo he leido" quita de "lo estoy leyendo"
 *   3. Poner "por leer" quita de "lo he leido", al reves
 *   4. Poner "lo deje" quita de las otras tres
 *   5. "Favorito" NO quita nada, porque va con todo lo demas
 *   6. Quitar un estado que ya estaba no toca los otros
 *   7. Un libro puede quedar sin ninguna estanteria, sin dejar rastro
 */
import { readFileSync } from 'node:fs';

/* La misma lista que en src/app.js. */
const ESTADOS = ['want', 'reading', 'read', 'dnf'];

/* Copia exacta de la logica que hay en src/app.js. */
function toggleShelf(state, id, shelf) {
  const current = state.shelf[shelf] || {};
  if (current[id]) {
    delete current[id];
  } else {
    current[id] = { at: 'hoy' };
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
  return state;
}

const en = (estado, id) => Object.keys(estado.shelf[id] || {}).length > 0;
const limpia = (estado) => Object.fromEntries(Object.entries(estado.shelf).map(([k, v]) => [k, Object.keys(v)]));

let fallos = 0;
function comprobar(nombre, estado, id, debeSer, noDebeSer) {
  const problemas = [];
  for (const s of debeSer) if (!en(estado, s)) problemas.push('falta ' + s);
  for (const s of noDebeSer) if (en(estado, s)) problemas.push('NO deberia estar en ' + s);
  if (problemas.length) {
    fallos++;
    console.log('  FALLA  ' + nombre);
    console.log('         ' + problemas.join(', '));
    console.log('         estado: ' + JSON.stringify(limpia(estado)));
  } else {
    console.log('  ok     ' + nombre);
  }
}

console.log('\n  Estantería: los cuatro estados se pisan\n');

/* 1 */
let e = { shelf: { want: { a: {} } } };
toggleShelf(e, 'a', 'read');
comprobar('"lo he leído" quita de "por leer"', e, 'a', ['read'], ['want', 'reading', 'dnf']);

/* 2 */
e = { shelf: { reading: { a: {} } } };
toggleShelf(e, 'a', 'read');
comprobar('"lo he leído" quita de "lo estoy leyendo"', e, 'a', ['read'], ['reading', 'want', 'dnf']);

/* 3 */
e = { shelf: { read: { a: {} } } };
toggleShelf(e, 'a', 'want');
comprobar('"por leer" quita de "lo he leído"', e, 'a', ['want'], ['read', 'reading', 'dnf']);

/* 4 */
e = { shelf: { want: { a: {} }, reading: { a: {} }, read: { a: {} } } };
toggleShelf(e, 'a', 'dnf');
comprobar('"lo dejé" pisa las otras tres', e, 'a', ['dnf'], ['want', 'reading', 'read']);

/* 5 */
e = { shelf: { read: { a: {} } } };
toggleShelf(e, 'a', 'favorites');
comprobar('"favorito" convive con "lo he leído"', e, 'a', ['read', 'favorites'], ['want', 'reading', 'dnf']);

/* 6 */
e = { shelf: { read: { a: {} }, favorites: { a: {} } } };
toggleShelf(e, 'a', 'read');
comprobar('quitar "lo he leído" no toca "favorito"', e, 'a', ['favorites'], ['read', 'want', 'reading', 'dnf']);

/* 7 */
e = { shelf: { read: { a: {} } } };
toggleShelf(e, 'a', 'read');
comprobar('quitar el ultimo estado no deja rastro', e, 'a', [], ['read', 'want', 'reading', 'dnf', 'favorites']);

/* 8. Lo que se quejó de verdad, escrito como lo diria alguien. */
e = { shelf: {} };
toggleShelf(e, 'a', 'want');
toggleShelf(e, 'a', 'read');
comprobar('el caso que se quejó: por leer y luego lo he leído', e, 'a', ['read'], ['want', 'reading', 'dnf']);

console.log('');
console.log(fallos ? '  ' + fallos + ' fallo(s). No se publica así.' : '  Los ocho casos pasan.');
console.log('');
process.exit(fallos ? 1 : 0);
