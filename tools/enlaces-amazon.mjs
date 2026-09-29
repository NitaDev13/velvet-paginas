/**
 * enlaces-amazon.mjs — la lista de libros con huecos para los enlaces de Amazon.
 *
 *   node tools/enlaces-amazon.mjs           crea o actualiza la lista
 *   node tools/enlaces-amazon.mjs --leer    aplica lo que haya escrito
 *
 * POR QUE ES UN FICHERO Y NO UNA CONSULTA A AMAZON
 * -------------------------------------------------
 * Amazon no deja consultar nada de forma automatica. Se intento el 25 de
 * septiembre de 2026 y en cuatro vias distintas: la ficha de producto devuelve
 * 404 y su propia pagina dice que no se permite el acceso automatizado, la
 * busqueda contesta una vez y luego da 503, los nodos de mas vendidos devuelven
 * la carcasa vacia, y las tiendas de Espana respondieron 403 o 404.
 *
 * Asi que los enlaces hay que ponerlos a mano. Pero a mano de una en una, por
 * consola, es un trabajo de horas que ademas se pierde en cuanto se cierra la
 * ventana. Con una tabla, no: se abre, se pega, se guarda, y ya esta.
 *
 * QUE HACE AL ACTUALIZAR Y NO PISA LO PUESTO
 * ------------------------------------------
 * Si el fichero ya existe, se lee primero y se copia lo que haya escrito en las
 * columnas de enlace y de Kindle Unlimited. Regenerar la lista para anadir los
 * libros nuevos no puede perder el trabajo de veinte minutos.
 *
 * QUE SE APLICA
 * -------------
 * El enlace, tal cual, en el bloque de compra de la ficha, con una etiqueta de
 * Amazon para que se reconozca. Y lo de Kindle Unlimited, que va a la lista de
 * data/ku.txt, de la que se encarga el otro script.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const LEER = process.argv.includes('--leer');
const FICHERO = 'ENLACES-AMAZON.md';
const books = JSON.parse(readFileSync('data/books.json', 'utf8')).books;
const autores = JSON.parse(readFileSync('data/authors.json', 'utf8'));
const listaAutores = autores.authors || autores;
const nombreDe = (id) => listaAutores.find((a) => a.id === id)?.name || id;

/* Lo que ya estuviera escrito, para no perderlo. */
const puesto = new Map();
if (existsSync(FICHERO)) {
  const viejo = readFileSync(FICHERO, 'utf8').split('\n');
  for (const l of viejo) {
    const c = l.split('|').map((x) => x.trim());
    /*
     * Las columnas van una por detras de lo que parece: al partir por "|", la
     * parte 0 es la de antes del primer separador, que esta vacia porque la
     * linea empieza por "|". Asi que el titulo es c[2], el enlace c[5] y
     * Kindle Unlimited c[6].
     */
    if (c.length < 7) continue;
    const titulo = c[2];
    if (!titulo || titulo === 'Libro' || titulo.startsWith('---')) continue;
    puesto.set(titulo.toLowerCase(), { enlace: c[5] || '', ku: c[6] || '' });
  }
}

/*
 * Solo se recorta la autora, que puede ser larguisima con las coautoras. El
 * titulo no se toca nunca: al leer la tabla se busca el titulo entero en el
 * catalogo, y un titulo con "…" al final no existe ahi y se quedaria sin
 * enlace, sin avisar.
 */
const ancho = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

if (!LEER) {
  const lineas = [];
  lineas.push('# Enlaces de Amazon y Kindle Unlimited');
  lineas.push('');
  lineas.push('Rellena las dos últimas columnas y me lo dices. Con eso está hecho:');
  lineas.push('');
  lineas.push('');
  lineas.push('    node tools/enlaces-amazon.mjs --leer');
  lineas.push('');
  lineas.push('');
  lineas.push('**Cómo rellenarlas**');
  lineas.push('');
  lineas.push('- **Enlace de Amazon**: la dirección tal cual, empezando por `https://www.amazon.es/`. Vale la del libro en concreto, no la de la saga ni la de la autora. Si el libro está en varias ediciones, la del Kindle o la que tenga Kindle Unlimited.');
  lineas.push('- **Kindle Unlimited**: `si` o `no`. Si no estás segura, déjalo en blanco: es mejor no marcarlo que marcarlo mal.');
  lineas.push('');
  lineas.push('');
  lineas.push('No hace falta que lo hagas todo de una vez. Puedes rellenar diez, avisarme, y seguir otro día: lo que se ha guardado no se pierde.');
  lineas.push('');
  lineas.push('');
  lineas.push('Sobre Kindle Unlimited, dos cosas que conviene saber:');
  lineas.push('');
  lineas.push('');
  lineas.push('1. **No hay forma de comprobarlo automáticamente.** Amazon no publica ninguna lista y bloquea el acceso automatizado, así que el dato lo pones tú o no va.');
  lineas.push('2. **Cambia.** Un libro entra y sale del programa. Lo que marques aquí hay que revisarlo cada pocos meses, y la web pone la fecha de revisión al lado del título para que se note.');
  lineas.push('');
  lineas.push('');
  lineas.push('## Los libros');
  lineas.push('');
  lineas.push('');
  lineas.push('| # | Libro | Autora | ISBN | Enlace de Amazon | Kindle Unlimited |');
  lineas.push('|---|---|---|---|---|---|');

  let n = 0;
  for (const b of books) {
    n++;
    const ya = puesto.get(b.title.toLowerCase()) || {};
    const con = b.coAuthors?.length ? ` y ${b.coAuthors.length} más` : '';
    lineas.push(
      `| ${n} | ${b.title} | ${ancho(nombreDe(b.author) + con, 30)} | ${b.publication?.isbn13 || ''} | ${ya.enlace || ''} | ${ya.ku || ''} |`,
    );
  }

  writeFileSync(FICHERO, lineas.join('\n') + '\n', 'utf8');
  console.log(`\n  ${FICHERO}: ${n} libro(s) con huecos para rellenar.`);
  const yaHechos = [...puesto.values()].filter((p) => p.enlace).length;
  if (yaHechos) console.log(`  ${yaHechos} enlace(s) que ya estaban escritos se han conservado.`);
  console.log('  Rellena las dos últimas columnas y ejecuta:  node tools/enlaces-amazon.mjs --leer\n');
} else {
  if (!existsSync(FICHERO)) {
    console.log(`\n  No existe ${FICHERO}. Primero:  node tools/enlaces-amazon.mjs\n`);
    process.exit(0);
  }

  const doc = JSON.parse(readFileSync('data/books.json', 'utf8'));
  const porTitulo = new Map(doc.books.map((b) => [b.title.toLowerCase(), b]));
  const ku = [];

  let enlaces = 0;
  let yaTenian = 0;
  const descartados = [];
  for (const l of readFileSync(FICHERO, 'utf8').split('\n')) {
    const c = l.split('|').map((x) => x.trim());
    if (c.length < 7) continue;
    const crude = (c[2] || '').trim();
    const b = porNorm.get(norm(crude));
    if (!b) {
      /* La tabla puede haberse quedado vieja si el catalogo ha cambiado. */
      if (crude && !/^(Libro|---)/.test(crude)) sinPareja.add(crude);
      continue;
    }
    const url = c[5] || '';
    const marcada = (c[6] || '').toLowerCase();

    if (url && /^https?:\/\/(www\.)?amazon\./i.test(url)) {
      const yaLoTenia = (b.buy || []).some((x) => /amazon\./i.test(x.url || ''));
      b.buy = [{ label: 'Ver en Amazon', url }, ...(b.buy || []).filter((x) => !/amazon\./i.test(x.url || ''))];
      enlaces++;
      if (yaLoTenia) yaTenian++;
    } else if (url) {
    descartados.push('    ' + b.title + ': el enlace no parece de Amazon (' + url.slice(0, 60) + ')');
    }

    if (marcada) {
      const esSi = /^(si|s\u00ed|s|yes|y|x|verdadero|true|1)$/.test(marcada);
      const esNo = /^(no|n|falso|false|0|-|)$/.test(marcada);
      if (esSi) {
        ku.push(b.title);
      } else if (!esNo) {
        descartados.push(
          '    ' + b.title + ': en la columna de Kindle Unlimited hay «' + marcada +
            '», que no es si ni no. No se ha aplicado.',
        );
      }
      /* Un «no» no hace falta ponerlo: la lista manda y lo que no esta, no esta. */
    }
  }

  writeFileSync('data/books.json', JSON.stringify(doc, null, 1) + '\n', 'utf8');

  if (sinPareja.size) {
    console.log('');
    console.log('  Estas filas de la tabla no están en el catálogo, así que no se han aplicado:');
    for (const t of sinPareja) console.log('    · ' + t);
    console.log('  Suele pasar porque la tabla se hizo antes de añadir libros.');
    console.log('  Se arregla con:  node tools/enlaces-amazon.mjs');
  }
  console.log('');
  console.log(`  ${enlaces} libro(s) con enlace de Amazon${yaTenian ? ` (${yaTenian} ya lo tenían)` : ''}.`);
  if (descartados.length) {
    console.log('  Estos no se aplicaron:');
    for (const x of descartados) console.log(x);
  }

  if (ku.length) {
    writeFileSync('data/ku.txt', ku.join('\n') + '\n', 'utf8');
    console.log(`  ${ku.length} libro(s) añadidos a data/ku.txt para Kindle Unlimited.`);
    console.log('  Revísalo antes de aplicar:  node tools/marcar-ku.mjs');
  } else {
    console.log('  Nadie ha marcado Kindle Unlimited todavía.');
  }
  console.log('  Ahora: npm run marcar-ku --write, npm run build\n');
}
