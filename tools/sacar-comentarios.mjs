/**
 * sacar-comentarios.mjs — dice si hay comentarios de programacion dentro de las
 * plantillas de texto de build.mjs, que es donde se publican por error.
 *
 *   node tools/sacar-comentarios.mjs
 *
 * PARA QUE ESTO EXISTE
 * --------------------
 * El cuerpo de cada pagina se construye con una plantilla de texto, que va
 * entre acentos graves. Todo lo que esta dentro, incluidas las lineas que
 * empiezan por barra y asterisco, es TEXTO. No es un comentario: sale en la
 * web, a la vista de quien abra la pagina.
 *
 * Esto solo dice donde. Quien decide es npm run comentarios, que mira el HTML
 * generado y es el que frena el build. Aqui solo se busca el principio para no
 * tener que leer doscientas lineas de plantilla a ojo.
 *
 * POR QUE NO TIENE UN --mover
 * --------------------------
 * Se probo. Y movia los bloques a un sitio mas arriba, que seguia siendo una
 * plantilla, y luego borro ocho lineas de codigo de verdad, que eran la lista
 * de libros relacionados y la de fuentes. Compilaba casi, y reventaba al pedir
 * la ficha de cualquier libro.
 *
 * Ademas el detector se comia trece lineas de la cabecera de _headers, incluida
 * la clave de seguridad, porque dentro de esa plantilla hay una linea que es
 * "/assets/*" y otra que es "/manifest.webmanifest", y las dos parecen la
 * apertura de un comentario. Un heuristico que se come la cabecera de un
 * fichero de seguridad no se deja solo con que se le anada un flag.
 *
 * Asi que aqui no se mueve nada. Se dice donde esta y lo mueve quien lo esta
 * leyendo, con las manos, que es como se mueve bien.
 *
 * EL FILTRO DE OLER A COMENTARIO
 * -----------------------------
 * Un bloque de comentario de verdad es casi todo lineas que empiezan por
 * asterisco. La cabecera de _headers no tiene ni una. Se descarta el bloque si
 * menos de la mitad de sus lineas huelen a comentario, y asi el falso positivo
 * desaparece sin tener que exceptuar ningun caso.
 */
import { readFileSync } from 'node:fs';

const FICHEROS = ['tools/build.mjs'];
const log = (s) => process.stdout.write(s + '\n');

log('');
log('  Comentarios dentro de plantillas de texto');
log('  -----------------------------------------');

let enTotal = 0;

for (const FICHERO of FICHEROS) {
  const lineas = readFileSync(FICHERO, 'utf8').split('\n');

  /* Cuantos acentos graves hay por encima de cada linea. Un numero impar quiere
     decir que estamos dentro de una plantilla. */
  const graves = [0];
  for (const l of lineas) graves.push(graves[graves.length - 1] + (l.match(/`/g) || []).length);
  const dentro = (i) => graves[i] % 2 === 1;

  /* Un bloque empieza en una linea que es solo barra-asterisco y acaba en una
     que termina en asterisco-barra. */
  const bloques = [];
  let desde = null;
  for (const [i, l] of lineas.entries()) {
    if (desde === null && /^\s*\/\*\s*$/.test(l)) desde = i;
    else if (desde !== null && /\*\/\s*$/.test(l)) {
      bloques.push({ desde, hasta: i });
      desde = null;
    }
  }

  /* De una sola linea, que no se pillan buscando apertura y cierre. */
  for (const [i, l] of lineas.entries()) {
    if (/^\s*\/\*.*\*\/\s*$/.test(l)) bloques.push({ desde: i, hasta: i });
  }

  const buenos = bloques
    .filter((b) => dentro(b.desde))
    .filter((b) => {
      const n = b.hasta - b.desde + 1;
      const conAsterisco = lineas
        .slice(b.desde, b.hasta + 1)
        .filter((x) => /^\s*(\*|\/\*)/.test(x)).length;
      return conAsterisco / n >= 0.5;
    })
    .sort((a, b) => a.desde - b.desde);

  log('');
  log('  ' + FICHERO + ': ' + buenos.length + ' bloque(s)');
  for (const b of buenos) {
    const n = b.hasta - b.desde + 1;
    enTotal++;
    log('    L' + (b.desde + 1) + '  ' + String(n).padStart(2) + ' linea(s)');
    log('        ' + (lineas[b.desde + 1] || lineas[b.desde] || '').trim().slice(0, 66));
  }
}

log('');
if (enTotal) {
  log('  ' + enTotal + ' bloque(s) se publican. Hay que sacarlos por encima de donde');
  log('  empieza la plantilla, que es donde no hay ningun acento grave abierto.');
  log('');
  log('  Para ver si de verdad sale:  npm run comentarios');
  log('');
} else {
  log('  Ninguno. Todo correcto.');
  log('');
}
