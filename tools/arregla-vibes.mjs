/**
 * arregla-vibes.mjs — las vibras apuntan a generos que ya no existen.
 *
 *   node tools/arregla-vibes.mjs
 *
 * QUE PASÓ
 * --------
 * Se quitaron "romantasy" y "spicy" de la taxonomia porque decian lo mismo que
 * "fantasia" y "romance-erotico". La puerta de calidad lo vio al instante: dos
 * vibes filtraban por generos que ya no estaban.
 *
 * SE HAC SOBRE EL OBJETO, NO BUSCANDO TEXTO
 * ------------------------------------------
 * El primer intento busco las cadenas enteras en el fichero y no encontro
 * ninguna, porque el JSON esta partido en lineas y una lista de generos no
 * esta nunca en una sola. Se pierde el tiempo. Aqui se lee el JSON, se toca el
 * objeto y se vuelve a escribir. Ademas, asi el avis al final compara de verdad
 * con la taxonomia, en vez de fiarse de unas comillas.
 *
 * CADA VIBRA
 * ----------
 *   "Sin escenas explicitas"   NO se toca. Filtra por spicyMax, que es un
 *                              numero, no por el genero "spicy". El nombre
 *                              de la etiqueta era lo sobrante; el filtro
 *                              numerico sigue siendo util, y su texto explica
 *                              justo por que sobraba: esa vibe empareja el
 *                              nivel con la puerta, que es lo que de verdad
 *                              dice una lectora.
 *
 *   "No quiero llorar mucho"  tenia los dos generos duplicados. Se queda con
 *                              "romance-erotico", que es el mismo filtro.
 *
 *   "Un libro comfort"        excluye "romantasy". Ahora excluye "fantasia",
 *                              que es lo mismo, y asi sigue quitando la magia.
 *
 *   "Fantasia con buena       tiene "romantasy" y "paranormal". Se queda con
 *    historia de amor"        "fantasia" y "paranormal".
 */
import { readFileSync, writeFileSync } from 'node:fs';

const log = (s) => process.stdout.write(`${s}\n`);

/* Lo que hay en una vibe y lo que se queda. */
const REGLAS = {
  'no-quiero-llorar-mucho': (f) => {
    if (!f.genres) return 'sin filtro de genero';
    const antes = f.genres.join(', ');
    f.genres = f.genres.filter((g) => g !== 'spicy');
    if (f.genres.includes('romance-erotico')) {
      f.genres = [...new Set(f.genres)];
    }
    return 'generos: ' + antes + '  ->  ' + f.genres.join(', ');
  },
  'pausa-entre-dos': (f) => {
    if (!f.genresExclude) return 'sin exclusion de generos';
    const antes = f.genresExclude.join(', ');
    f.genresExclude = f.genresExclude.map((g) => (g === 'romantasy' ? 'fantasia' : g));
    return 'excluye: ' + antes + '  ->  ' + f.genresExclude.join(', ');
  },
  'fantasia-con-novio': (f) => {
    if (!f.genres) return 'sin filtro de genero';
    const antes = f.genres.join(', ');
    f.genres = f.genres.map((g) => (g === 'romantasy' ? 'fantasia' : g));
    return 'generos: ' + antes + '  ->  ' + f.genres.join(', ');
  },
};

const f = 'data/vibes.json';
const d = JSON.parse(readFileSync(f, 'utf8'));
const tax = JSON.parse(readFileSync('data/taxonomy.json', 'utf8'));

log('');
log('  Arreglando las vibras');
log('  ---------------------');

for (const v of d.vibes) {
  const regla = REGLAS[v.id];
  if (!regla) {
    /* Lo que no se toca, pero que se avisa si usa algo que ya no existe. */
    log('  ' + v.id.padEnd(26) + 'sin cambios');
    continue;
  }
  log('  ' + v.id.padEnd(26) + regla(v.filters || {}));
}

writeFileSync(f, JSON.stringify(d, null, 1) + '\n', 'utf8');

/* Y la comprobacion que de verdad importa: que nada apunte a un sitio inexistente. */
const generos = new Set(tax.genres.map((g) => g.id));
const tropes = new Set(tax.tropes.map((g) => g.id));
const cw = new Set(tax.cw.map((g) => g.id));
const hea = new Set(tax.hea.map((g) => g.id));
const doors = new Set(tax.door.map((g) => g.id));
const malos = [];

for (const v of d.vibes) {
  const x = v.filters || {};
  const mira = (lista, universo, nombre) => {
    for (const id of lista || []) if (!universo.has(id)) malos.push(v.id + ' -> ' + nombre + ' ' + id);
  };
  mira(x.genres, generos, 'genero');
  mira(x.genresExclude, generos, 'genero');
  mira(x.tropes, tropes, 'trope');
  mira(x.tropesExclude, tropes, 'trope');
  mira(x.cw, cw, 'aviso');
  mira(x.hea, hea, 'final');
  mira(x.door, doors, 'puerta');
}

log('');
log(malos.length ? '  QUEDAN REFERENCIAS MALAS: ' + malos.join(', ') : '  ninguna vibra apunta a nada que no exista');
log('');
if (malos.length) process.exit(1);
