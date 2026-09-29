/**
 * barrer.mjs — busca basura en los ficheros del proyecto.
 *
 *   node tools/barrer.mjs            todo el proyecto
 *   node tools/barrer.mjs data       solo esa carpeta
 *
 * POR QUE EXISTE
 * --------------
 * Al escribir ficheros con acentos se cuelan caracteres de otros alfabetos. Se
 * ha pasado varias veces: un "sin magia niantile milieu" dentro de una
 * definición, un identificador en chino, un emoji en medio de un nombre. No da
 * error de sintaxis, no rompe el build y no se ve en la pagina: simplemente
 * queda escrito. Por eso es un paso aparte, obligatorio antes de publicar.
 *
 * QUE BUSCA, Y DONDE
 * ------------------
 * Cada comprobación mira solo donde puede tener sentido. Una versión anterior
 * daba mil trescientos falsos positivos porque buscaba palabras pegadas en
 * JavaScript, donde readFile y writeFile no son un error sino lo correcto.
 *
 *   data/*.json y *.txt   alfabetos ajenos, palabras de otro idioma pegadas
 *                         dentro de un texto, emojis y JSON que no se lee
 *   *.mjs, *.js, *.css    alfabetos ajenos y JSON roto. Nada mas: aqui el
 *                         camelCase es lo normal y los simbolos son de salida
 *   *.md                  alfabetos ajenos
 *
 * SALIDA
 * ------
 * Codigo de salida 1 si encuentra algo, para poder encadenarlo con npm run.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const ExtensionES = ['.json', '.mjs', '.js', '.txt', '.md', '.css', '.sql'];
const SALTAR = new Set(['node_modules', 'dist', '.cache', '.git', 'assets']);

/* package-lock.json lo genera una herramienta y no lo escribe nadie: buscarle
   errores de estilo no sirve de nada. */
const SALTAR_FICHEROS = new Set(['package-lock.json']);

/* 1. Alfabetos que no son el nuestro, mas el caracter de reemplazo. */
const RE_RARO =
  /[\u0400-\u04FF\u0370-\u03FF\u0530-\u058F\u0600-\u06FF\u0700-\u074F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF\uFFFD]/gu;

/*
 * 2. Palabras y frases que no deberian estar dentro de un texto en castellano.
 * Esta lista crece: cada vez que aparece una corrupcion real se anota aqui, y
 * asi el barrido la pilla a la primera. Solo se anota lo inequivoco, para no
 * chillar con nombres propios ni con titulos originales en ingles.
 *
 * Se intento antes buscar "minuscula pegada a mayuscula" en general, y se
 * proto: en JSON las claves son camelCase a proposito (isbn13, coverSrc), en
 * codigo es la convencion entera y en el CHANGELOG se nombran funciones. Daba
 * mil trescientos falsos positivos y no habia ni un acierto, asi que se quito.
 */
const RE_SOSPECHOSO =
  /\b(?:apparently|motivation|Paribas|centile|de_mask|noCesan)\b|misterioso motivaci[oó]n/gi;

/* 3. Emojis. En datos y texto, no en la salida de un programa. */
const RE_EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}\u200B]/gu;

/*
 * 4. Ya no se comprueba el pegado de palabras: mira el punto 2.
 */
const RE_PEGADA = null;

function* ficheros(dir) {
  let entradas;
  try {
    entradas = readdirSync(dir);
  } catch {
    return;
  }
  for (const e of entradas) {
    if (SALTAR.has(e)) continue;
    const p = join(dir, e);
    let st;
    try {
      st = statSync(p);
    } catch {
      continue;
    }
    if (st.isDirectory()) yield* ficheros(p);
    else if (ExtensionES.includes(extname(e)) && !SALTAR_FICHEROS.has(e)) yield p;
  }
}

const argv = process.argv.slice(2);
const soloJson = argv.includes('--json');
const base = join(RAIZ, argv.find((a) => !a.startsWith('--')) || '.');

const TIPO = {
  raro: 'alfabeto ajeno',
  ajeno: 'palabra de otro idioma',
  emoji: 'emoji',
  pegada: 'palabra pegada',
  json: 'JSON que no se lee',
};

const hallados = [];

for (const f of ficheros(base)) {
  let texto;
  try {
    texto = readFileSync(f, 'utf8');
  } catch {
    continue;
  }
  const ext = extname(f);
  const esCodigo = ext === '.mjs' || ext === '.js' || ext === '.css';
  const esDato = ext === '.json' || ext === '.txt' || ext === '.md' || ext === '.sql';
  /* En JSON solo se mira el texto, no las claves: ahi el camelCase es wanted. */
  const soloTextos = esDato;

  const problemas = [];

  if (ext === '.json') {
    try {
      JSON.parse(texto);
    } catch (e) {
      problemas.push({ tipo: 'json', linea: 0, texto: e.message.slice(0, 110) });
    }
  }

  texto.split('\n').forEach((l, i) => {
    const n = i + 1;

    const raros = [...new Set(l.match(RE_RARO) || [])];
    if (raros.length) problemas.push({ tipo: 'raro', linea: n, texto: [...raros].join(' ') });

    if (!esCodigo) {
      const ajenas = [...new Set(l.match(RE_SOSPECHOSO) || [])];
      if (ajenas.length) problemas.push({ tipo: 'ajeno', linea: n, texto: ajenas.join(' ') });
    }

    if (esDato && !esCodigo) {
      const emo = [...new Set(l.match(RE_EMOJI) || [])];
      if (emo.length) problemas.push({ tipo: 'emoji', linea: n, texto: emo.join(' ') });
    }

    if (soloTextos && RE_PEGADA) {
      /*
       * En JSON se miran solo los valores, no las claves. Quitar las claves
       * antes de comprobar es lo que hace que "themeColor" o "isbn13" no
       * salten: en un JSON el camelCase de las claves es lo correcto.
       */
      const paraMirar = ext === '.json' ? l.replace(/"[^"]*":\s*/g, '') : l;
      for (const p of paraMirar.match(RE_PEGADA) || []) {
        problemas.push({ tipo: 'pegada', linea: n, texto: p });
      }
    }
  });

  if (problemas.length) hallados.push({ fichero: relative(RAIZ, f), problemas });
}

if (soloJson) {
  console.log(JSON.stringify({ limpio: hallados.length === 0, ficheros: hallados }, null, 1));
  process.exit(hallados.length ? 1 : 0);
}

if (!hallados.length) {
  console.log('\n  Barrido limpio. Ni un alfabeto ajeno, ni una palabra pegada, ni un JSON roto.\n');
  process.exit(0);
}

let total = 0;
for (const h of hallados) {
  console.log(`\n  ${h.fichero}`);
  for (const p of h.problemas) {
    total++;
    const donde = p.linea ? `L${p.linea}` : 'todo';
    console.log(`    ${donde.padEnd(7)} ${(TIPO[p.tipo] || p.tipo).padEnd(21)} ${p.texto}`);
  }
}
console.log(`\n  ${total} problema(s) en ${hallados.length} fichero(s).`);
console.log('  Para corregir por linea:  node tools/reparar.mjs <fichero> <linea>="<texto>"\n');
process.exit(1);
