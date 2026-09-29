/**
 * libros-de-la-autora.mjs — lo que la autora ha mandado de sus tres libros.
 *
 *   Serie Límites Rotos, el primero y el segundo.
 *   La sinopsis de Cimientos del Deseo, entera.
 *   Luna pasa a Próximo Lanzamiento con su sinopsis.
 *   Los tres con un enlace a su web, donde se puede pedir el primer capítulo.
 *
 * La web de la autora no va como enlace de compra: esa es para Amazon y lleva
 * `rel="sponsored"`, que es justo lo contrario de lo que es lo suyo. Va aparte,
 * debajo de su nombre, que es donde alguien que está mirando el libro la
 * encuentra.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const leer = (p) => JSON.parse(readFileSync(p, 'utf8'));
const doc = leer('data/books.json');
const libros = doc.books;
const porId = new Map(libros.map((b) => [b.id, b]));
const hoy = new Date().toISOString().slice(0, 10);

const WEB = 'https://taniaalgarra.netlify.app/';
const puestos = [];
const quitados = [];

/* ═════════════════════ serie Límites Rotos ═════════════════════ */
for (const [id, orden] of [['clausula-de-convivencia', 1], ['cimientos-del-deseo', 2]]) {
  const b = porId.get(id);
  if (!b) continue;
  const antes = b.series?.name;
  b.series = { name: 'Límites Rotos', order: orden };
  puestos.push(b.title + ': saga «Límites Rotos» número ' + orden + (antes ? ' (antes sin saga)' : ''));
}

/* ═════════════════════ Cimientos del Deseo ═════════════════════ */
const cimientos = porId.get('cimientos-del-deseo');
if (cimientos) {
  cimientos.synopsis =
    'Un arquitecto que siempre juega bajo sus propias reglas. Una arquitecta técnica con un horario innegociable. Y una atracción capaz de hacer temblar cualquier estructura.\n\nOlivia Ramos tiene una regla sagrada: de nueve y media a cinco. Ni un minuto antes, ni un minuto después. Como madre soltera recién llegada a Barcelona y sin red familiar, no puede permitirse fisuras ni horas extra. Su tiempo está medido al milímetro para proteger lo único prioritario en su vida: su hijo Eric y la estabilidad que tanto le ha costado construir tras un pasado que la dejó sola ante el abismo.\n\nMarc Puig necesita urgentemente reforzar su estudio de arquitectura ante el desborde de proyectos y licencias. Cuando entrevista a Olivia, se encuentra con una profesional brillante, precisa y con el carácter suficiente para cantarle las cuarenta a los constructores veteranos… pero también con una mujer hermética que marca distancias con una frialdad milimétrica.\n\nSin embargo, trabajar codo con codo entre planos, andamios y visitas de obra hace que la complicidad técnica empiece a cruzarse con una química peligrosa. Cada mirada sostenida, cada roce en la mesa de dibujo y el silencio del estudio cuando se quedan a solas amenazan con derribar el control de Olivia, mientras Marc descubre que detrás de esa coraza blindada hay una mujer y un niño por los que está dispuesto a esperar el tiempo que haga falta.';

  cimientos.protagonists = [
    'Olivia Ramos: arquitecta técnica, madre soltera de Eric, con un horario intocable como forma de proteger su estabilidad.',
    'Marc Puig: arquitecto, perdido en proyectos y licencias, que descubre que hay cosas que merece la pena esperar.',
  ];
  cimientos.setting = ['Barcelona'];

  // Lo que la propia sinopsis sostiene: un arquitecto que trabaja con alguien
  // con quien no puede evitar cruzarse. La proximidad forzada no estaba puesta, y
  // aquí es literal: comparten estudio y obra.
  if (!cimientos.tropes.includes('forced-proximity')) {
    cimientos.tropes = [...cimientos.tropes, 'forced-proximity'];
    puestos.push('cimientos-del-deseo: forced-proximity, comparten estudio y obra');
  }
  // «está dispuesto a esperar el tiempo que haga falta» y «amenazan con
  // derribar el control» es definición de fuego lento.
  if (!cimientos.tropes.includes('slow-burn')) {
    cimientos.tropes = [...cimientos.tropes, 'slow-burn'];
    puestos.push('cimientos-del-deseo: slow-burn, el texto dice que él espera el tiempo que haga falta');
  }
  if (!cimientos.genres.includes('romance-erotico')) {
    cimientos.genres = [...cimientos.genres, 'romance-erotico'];
    puestos.push('cimientos-del-deseo: romance-erotico (tú lo confirmas si no lo es)');
  }
  cimientos.sources = [
    ...(cimientos.sources || []),
    { field: 'sinopsis, personajes y saga', type: 'author', verifiedAt: hoy },
  ];
  cimientos.verify = (cimientos.verify || []).filter((x) => !['synopsis', 'protagonists', 'setting', 'series'].includes(x));
}

/* ═════════════════════════ Luna ═════════════════════════ */
const luna = porId.get('luna');
if (luna) {
  luna.status = 'upcoming';
  luna.synopsis =
    'Territorio de lobos. Una intrusa humana. Dos hombres lobo. Y una atracción que romperá todas las reglas.\n\nPrepárate para un nuevo universo de fantasía romántica y pasión salvaje bajo la luz de la luna.';
  // Su propio texto dice «fantasía romántica» y «hombres lobo». No dice el
  // nombre de la saga, así que no se le pone uno.
  for (const g of ['romantasy', 'paranormal']) {
    if (!luna.genres.includes(g)) {
      luna.genres = [...luna.genres, g];
      puestos.push('luna: ' + g + ', por su propia descripción');
    }
  }
  luna.sources = [
    ...(luna.sources || []),
    { field: 'sinopsis, género y estado de publicación', type: 'author', verifiedAt: hoy },
  ];
  luna.verify = (luna.verify || []).filter((x) => x !== 'synopsis');
}

/* ═══════ la web de la autora en sus tres libros ═══════ */
for (const id of ['luna', 'clausula-de-convivencia', 'cimientos-del-deseo']) {
  const b = porId.get(id);
  if (!b) continue;
  b.links = [
    ...(b.links || []).filter((l) => l.url !== WEB),
    { label: 'Web de la autora', url: WEB, note: 'Se puede pedir el primer capítulo gratis' },
  ];
  if (!b.sources.some((s) => s.url === WEB)) {
    b.sources.push({ field: 'web de la autora', url: WEB, verifiedAt: hoy });
  }
}

/* ═══════ Los chicos de Tommen, partida en dos por las mayúsculas ═══════ */
/*
 * «Los chicos de Tommen» y «Los Chicos de Tommen» son la misma saga con la
 * inicial en mayúscula y en minúscula. En la búsqueda no se distinguen, así
 * que el catálogo acaba con dos páginas de la misma serie con dos libros cada
 * una, y la segunda dice que la saga tiene un solo libro.
 */
for (const b of libros) {
  if (b.series?.name === 'Los Chicos de Tommen') {
    b.series.name = 'Los chicos de Tommen';
    puestos.push(b.title + ': unificada con la saga «Los chicos de Tommen», estaba partida por las mayúsculas');
  }
}

doc.generatedAt = hoy;
writeFileSync('data/books.json', JSON.stringify(doc, null, 1) + '\n', 'utf8');

console.log('\n  Puestos (' + puestos.length + '):');
for (const p of puestos) console.log('    · ' + p);
console.log('');
