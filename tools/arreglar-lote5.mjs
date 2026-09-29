/**
 * arreglar-lote5.mjs — repara las cuatro corrupciones de data/lote-5-pendiente.json.
 *
 * No se puede usar la edicion por texto porque para encontrar la frase habria
 * que escribir el caracter estropeado, y al escribirlo se estropea otra vez
 * distinto. Con el numero de linea no hace falta escribirlo: se identifica el
 * trozo por donde empieza y por donde acaba, y se sustituye.
 *
 * Los fallos fueron de tres clases y conviene recordarlas porque se van a
 * repetir mientras se escriba castellano desde una consola:
 *
 *   1. Se colaron letras de otro alfabeto: "un misterioso motivaci" con un ideo-
 *      grama chino donde decia "motista". El motivo deberia ser "motista", que
 *      es lo que decia el original.
 *   2. Un emoji donde nada: "Nico Junior Trocci: por un se le colaron tres
 *      simbolos de un icono de hombre. Se quitan.
 *   3. Una palabra de otro idioma pegada dentro del castellano: "apparently
 *      inocente" y "policia y Paradox". Se restituyen las palabraspanishas.
 *
 * Despues de esto el fichero se relee entero y se comprueba que el JSON siga
 * valido, que es lo que de verdad importa.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const f = 'data/lote-5-pendiente.json';
let s = readFileSync(f, 'utf8');
const antes = s.length;

/* 1. "motivaci<basura>" -> "motista". Se busca por el trozo bueno de al lado,
   que si esta intacto, y se sustituye lo que hay hasta la coma siguiente. */
s = s.replace(/un misterioso motivaci[\s\S]{0,4}? y la mujer/, 'un misterioso motorista y la mujer');

/* 2. El icono de hombre detras de los dos puntos. */
s = s.replace(
  /Nico Junior Trocci:[^\n"]{0,6}un hombre del que se dice/,
  'Nico Junior Trocci: un hombre del que se dice',
);

/* 3a. "apparently inocente" -> "aparentemente inocente" */
s = s.replace(/dulce y apparently inocente/, 'dulce y aparentemente inocente');

/* 3b. "policia y Paradox" -> "policia que las investiga" */
s = s.replace(/"polic[ií]a y [^"]*", "investigaci[oó]n"/, '"policía que las investiga", "investigación"');

writeFileSync(f, s, 'utf8');
console.log(`\n  ${f}: ${antes - s.length === 0 ? 'sin cambios' : 'reparado'}`);

/* Lo que de verdad importa: que el JSON siga leyendose y sin Sospechosos. */
try {
  const d = JSON.parse(s);
  console.log(`  el JSON se lee bien: ${d.books.length} libros, ${d.authors.length} autoras`);

  const raros = /[\u0400-\u04FF\u4E00-\u9FFF\uFFFD]/gu;
  const pegados = /\b(?:apparently|motivation|Paribas|centile|noCesan)\b/gi;
  let malos = 0;
  d.books.forEach((b, i) => {
    const t = JSON.stringify(b);
    if (raros.test(t)) { console.log(`  libro ${i} (${b.id}): alfabeto ajeno`); malos++; }
    const p = t.match(pegados);
    if (p) { console.log(`  libro ${i} (${b.id}): ${[...new Set(p)].join(' ')}`); malos++; }
  });
  console.log(malos ? `  quedan ${malos} problema(s)` : '  ningun resto de corrupcion en los libros');
} catch (e) {
  console.log('  el JSON NO se lee: ' + e.message.slice(0, 140));
}
console.log('');
