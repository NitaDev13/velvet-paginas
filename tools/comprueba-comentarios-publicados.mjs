/**
 * comprueba-comentarios-publicados.mjs — mira si se ha colado algún comentario
 * de programacion en el HTML que se sirve.
 *
 *   npm run build            ya lo ejecuta al final
 *   node tools/comprueba-comentarios-publicados.mjs    a mano
 *
 * EL FALLO
 * --------
 * El cuerpo de cada pagina se construye con una plantilla de texto, que va
 * entre acentos graves. Todo lo que esta dentro, incluidas las lineas que
 * empiezan por barra y asterisco, es TEXTO. No es un comentario: sale en la
 * web, a la vista de quien abra la pagina.
 *
 * Paso dos veces el 26 de septiembre de 2026. Una con la ruta de un aviso
 * escrita dentro de un comentario, que salio como etiqueta sin cerrar y la cogio
 * el comprobador de enlaces, porque rompia el HTML. Y otra con treinta y dos
 * lineas de notas sobre por que se habia quitado una promesa de la portada, mas
 * un bloque de treinta y siete sobre los estados del aviso de contenido, que NO
 * cogio nadie: el fichero era JavaScript valido, las etiquetas cuadraban y el
 * barrido de basura no mira estilos. Salieron en medio de la portada y en las
 * ciento diecisiete fichas de libro.
 *
 * POR QUE ESTE LEE dist Y NO tools/build.mjs
 * -------------------------------------------
 * Porque el fallo no se ve en el codigo. En el codigo, un bloque de notas es un
 * bloque de notas. En la pagina es texto, y ahi se nota.
 *
 * La primera version de esta herramienta hacia fetch a una lista de veinte y dos
 * paginas escritas a mano. Eso es el mismo error de otra manera: comprueba lo
 * que se le ocurre comprobar y se lo salta el resto. La lista estaba escrita en
 * el fichero y se quedo corta, y ademas hacia falta un servidor arrancado para
 * poder ejecutarla.
 *
 * Ahora recorre dist entero, que es lo que de verdad se sube a Cloudflare. Si
 * existe una pagina, se mira. Si no existe, no hay nada que mirar.
 *
 * QUE BUSCA
 * ---------
 * Solo el cuerpo visible: los scripts y los estilos son codigo a proposito y se
 * quitan antes de mirar. Del resto, cinco rastros de un comentario de
 * programacion: palabras de JavaScript, una flecha, y las dos formas que tiene
 * un comentario de dejar rastro, el asterisco de continuacion y el cierre.
 */
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const log = (s) => process.stdout.write(s + '\n');

if (!existsSync(dist)) {
  log('  No hay dist/. Ejecuta npm run build.');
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

const RASTROS = [
  { texto: '\n */', que: 'el cierre de un comentario' },
  { texto: '\n  * ', que: 'un asterisco de comentario' },
  { texto: '\n * ', que: 'un asterisco de comentario' },
  { texto: '=> {', que: 'una flecha de javascript' },
  { texto: 'function ', que: 'una palabra de javascript' },
];

/* Palabras que no deberian aparecer nunca en el texto de una pagina. Se buscan
   con limites de palabra, porque "const" esta dentro de "constante" y
   "function" dentro de... nada, pero mejor no fiarse. */
const PALABRAS = /\b(const|let|var|return|import|export|require|undefined|null|true|false)\b/;

const paginas = walk(dist);
log('');
log('  Comentarios de programacion en la web');
log('  -------------------------------------');
log('  ' + paginas.length + ' paginas\n');

let malas = 0;

for (const fichero of paginas) {
  const h = readFileSync(fichero, 'utf8');
  const cuerpo = h
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ');

  const hallados = [];
  for (const r of RASTROS) if (cuerpo.includes(r.texto)) hallados.push(r.que);
  if (PALABRAS.test(cuerpo)) hallados.push('una palabra de javascript');

  if (hallados.length) {
    malas++;
    const donde = fichero.slice(dist.length + 1);
    log('  ' + donde);
    for (const q of hallados) log('      ' + q);
  }
}

log('');
if (malas) {
  log('  ' + malas + ' pagina(s) enseñan texto de programacion.');
  log('');
  log('  Que hacer:');
  log('    Un comentario dentro de una plantilla de texto es texto, no codigo.');
  log('    Hay que sacarlo por encima de donde empieza la plantilla, que es donde');
  log('    no hay ningun acento grave abierto.');
  log('    Para saber por donde empezar:  node tools/sacar-comentarios.mjs');
  log('');
  process.exit(1);
}

log('  Ninguna pagina enseña texto de programacion.\n');
