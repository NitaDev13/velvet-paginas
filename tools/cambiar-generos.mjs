/*
 * Cambia los generos quitados por los que los sustituyen, en cualquier campo
 * de cualquier vibe.
 *
 *   node tools/cambiar-generos.mjs
 *
 * POR QUE HAY QUE HACERLO EN TODOS LOS CAMPOS
 * -------------------------------------------
 * El intento anterior solo miraba el campo `genres`. Quedaba una referencia en
 * `genresExclude` que la puerta de calidad NO ve, porque su comprobacion de
 * vibras solo mira los generos que se incluyen, no los que se excluyen.
 *
 * Eso es un agujero de la puerta, no solo un despiste: una vibe que excluye un
 * genero que ya no existe no da error, pero tampoco filtra nada. exclusion
 * silenciosa. Y una exclusion que no excluye es la peor manera de fallar,
 * porque la persona que la eligio cree que esta filtrando y no esta filtrando
 * nada.
 *
 * Asi que se recorre todo: genres, genresExclude, y tambien tropes, cw, hea y
 * door, por si algun dia pasa lo mismo con otro sitio.
 *
 * LO QUE SE SUSTITUYE
 * -------------------
 *   romantasy  ->  fantasia    misma cosa con otro nombre
 *   spicy      ->  romance-erotico   misma cosa con otro nombre
 */
import { readFileSync, writeFileSync } from 'node:fs';

const log = (s) => process.stdout.write(`${s}\n`);

const SUSTITUYE = {
  romantasy: 'fantasia',
  spicy: 'romance-erotico',
};

const CAMPOS = ['genres', 'genresExclude', 'tropes', 'tropesExclude', 'cw', 'hea', 'door', 'autoras'];

const f = 'data/vibes.json';
const d = JSON.parse(readFileSync(f, 'utf8'));
const tax = JSON.parse(readFileSync('data/taxonomy.json', 'utf8'));

log('');
log('  Cambiando lo quitado por lo que lo sustituye');
log('  -------------------------------------------');

let total = 0;
for (const v of d.vibes) {
  const antes = JSON.stringify(v.filters || {});
  for (const campo of CAMPOS) {
    const lista = v.filters?.[campo];
    if (!Array.isArray(lista)) continue;
    v.filters[campo] = lista.map((id) => {
      if (SUSTITUYE[id]) {
        total++;
        return SUSTITUYE[id];
      }
      return id;
    });
    v.filters[campo] = [...new Set(v.filters[campo])];
  }
  const despues = JSON.stringify(v.filters || {});
  if (antes !== despues) log('  ' + v.id.padEnd(26) + antes + '\n' + ' '.repeat(30) + '-> ' + despues);
}

writeFileSync(f, JSON.stringify(d, null, 1) + '\n', 'utf8');
log('');
log('  ' + total + ' referencia(s) cambiada(s)');

/* Comprobacion completa contra la taxonomia, en todos los campos. */
const universos = {
  genres: new Set(tax.genres.map((x) => x.id)),
  genresExclude: new Set(tax.genres.map((x) => x.id)),
  tropes: new Set(tax.tropes.map((x) => x.id)),
  tropesExclude: new Set(tax.tropes.map((x) => x.id)),
  cw: new Set(tax.cw.map((x) => x.id)),
  hea: new Set(tax.hea.map((x) => x.id)),
  door: new Set(tax.door.map((x) => x.id)),
  autoras: null,
};
const malos = [];
for (const v of d.vibes) {
  for (const campo of CAMPOS) {
    const lista = v.filters?.[campo];
    if (!Array.isArray(lista) || campo === 'autoras') continue;
    for (const id of lista) if (!universos[campo].has(id)) malos.push(v.id + ' -> ' + campo + ': ' + id);
  }
}
log(malos.length ? '  QUEDAN REFERENCIAS MALAS: ' + malos.join(', ') : '  ninguna vibra apunta a nada que no exista, en ningún campo');
log('');
if (malos.length) process.exit(1);
