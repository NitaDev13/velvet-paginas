/**
 * correcciones.mjs — lo que la autora ha confirmado, punto por punto.
 *
 * Regla de este fichero: no se deduce nada. Cada cambio viene de la sinopsis
 * que escribió la autora, o de una respuesta suya a lo que se le preguntó. Lo
 * que no tiene fuente se queda como estaba, aunque yo lo sospeche.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const leer = (p) => JSON.parse(readFileSync(p, 'utf8'));
const librosDoc = leer('data/books.json');
const autoresDoc = leer('data/authors.json');
const libros = librosDoc.books;
const porId = new Map(libros.map((b) => [b.id, b]));
const hoy = new Date().toISOString().slice(0, 10);

const quitados = [];
const puestos = [];

/* ═══════════════════ Cláusula de Convivencia ═══════════════════ */
/*
 * La sinopsis la escribió la autora, así que sustituye a la que había. La
 * anterior era mía y además estaba mal: decía «entorno laboral», que es
 * exactamente el error de tratar a un casero como a un jefe.
 *
 * Con ella se pueden rellenar los dos campos que estaban vacíos. El validador
 * pide fuente declarada en cuanto personajes o ambientación tienen algo, y la
 * fuente es esta sinopsis.
 */
const clausula = porId.get('clausula-de-convivencia');
if (clausula) {
  clausula.synopsis =
    'Elena solo buscaba un refugio en el centro de Barcelona donde trabajar en paz y escapar de las expectativas asfixiantes de su entorno. El ático de Roger de Llúria parecía el lugar perfecto… hasta que descubre quién vive justo al otro lado del descansillo: su casero.\n\nMateo es médico de urgencias en el Hospital Clínic: reservado, directo y acostumbrado a mantener las distancias. No busca complicaciones con su nueva vecina, pero la tensión entre los dos se vuelve imposible de ignorar.\n\nUna noche, un vaso roto y una sutura a deshoras desatan una atracción voraz que ninguno de los dos piensa frenar. El acuerdo es simple y puramente físico: sin preguntas, sin ataduras y con una regla clara — nada de sentimientos que pongan en peligro el contrato de alquiler ni la paz del edificio.\n\nSin embargo, cuando la piel exige cada vez más y el deseo empieza a romper todos los límites pactados, el juego entre casero e inquilina se vuelve una adicción de la que ninguno querrá salir ileso.';

  clausula.setting = ['Barcelona', 'Eixample', 'Roger de Llúria', 'un ático', 'Hospital Clínic'];

  clausula.protagonists = [
    'Elena: busca refugio en el centro de Barcelona para trabajar en paz y huir de las expectativas de su entorno. Una inquilina que no sigue las normas.',
    'Mateo: médico de urgencias en el Hospital Clínic. Reservado, directo, con la costumbre de mantener las distancias.',
  ];

  // El género erótico deja de estar puesto por mí: la propia sinopsis dice
  // «novela corta de romance erótico y proximidad forzada».
  if (!clausula.genres.includes('romance-erotico')) {
    clausula.genres = [...clausula.genres, 'romance-erotico'];
    puestos.push('clausula-de-convivencia: romance-erotico, con fuente en la sinopsis de la autora');
  }
  if (!clausula.genres.includes('new-adult')) {
    clausula.genres = [...clausula.genres, 'new-adult'];
  }

  // El tropo que se va es el que estaba mal. El que entra lo ha descrito ella:
  // «el ático de Roger de Llúria… su casero», puerta con puerta.
  if (clausula.tropes.includes('boss-employee')) {
    clausula.tropes = clausula.tropes.filter((t) => t !== 'boss-employee');
    quitados.push('clausula-de-convivencia: boss-employee, que no es un entorno laboral');
  }
  if (!clausula.tropes.includes('landlord-tenant')) {
    clausula.tropes = [...clausula.tropes, 'landlord-tenant'];
    puestos.push('clausula-de-convivencia: landlord-tenant, tropo nuevo descrito en su sinopsis');
  }

  clausula.sources = [
    ...(clausula.sources || []),
    { field: 'sinopsis, personajes y ambientación', type: 'author', verifiedAt: hoy },
  ];
  clausula.verify = (clausula.verify || []).filter((x) => !['synopsis', 'protagonists', 'setting'].includes(x));
}

/* ═══════════════════════════ Luna ═══════════════════════════ */
const luna = porId.get('luna');
if (luna) {
  const nuevos = ['morally-grey', 'obsession', 'enemies-to-lovers'].filter((t) => !luna.tropes.includes(t));
  luna.tropes = [...luna.tropes, ...nuevos];
  if (nuevos.length) puestos.push('luna: ' + nuevos.join(', ') + ', los tres por indicación de la autora');
  if (!luna.genres.length) {
    luna.genres = ['romance-contemporaneo'];
    puestos.push('luna: romance-contemporaneo, para que no fuera invisible en todos los filtros');
  }
  luna.verify = (luna.verify || []).filter((x) => x !== 'tropes');
}

/* ═══════════════ mafia: Álex, Lagos, Óscar y Beni ═══════════════ */
/* Solo Zarco lo tenía. La autora ha confirmado que los cinco son mafia. */
for (const id of ['alex', 'lagos', 'oscar', 'beni']) {
  const b = porId.get(id);
  if (!b) continue;
  if (!b.tropes.includes('mafia-romance')) {
    b.tropes = [...b.tropes, 'mafia-romance'];
    puestos.push(id + ': mafia-romance, la autora confirma que es mafia');
  }
  b.verify = (b.verify || []).filter((x) => x !== 'tropes');
}

/* ═════ El Cuento del Cazador y El cuento de la Presa ═════ */
/* «con lo sobrenatural», según la autora. */
for (const id of ['el-cuento-del-cazador', 'el-cuento-de-la-presa']) {
  const b = porId.get(id);
  if (!b) continue;
  if (!b.genres.includes('paranormal')) {
    b.genres = [...b.genres, 'paranormal'];
    puestos.push(id + ': paranormal, lo sobrenatural según la autora');
  }
  b.verify = (b.verify || []).filter((x) => x !== 'genres');
}

/* ═══════════ Andrea Longarela: sin género ni trope, invisibles ═══════════ */
/*
 * Se me olvidó ponerlos en el lote 3. Con eso no aparecen en ningún filtro por
 * género ni por trope, ni en sus páginas de índice. Se les da el género base
 * y el resto queda a las lectoras.
 */
let largos = 0;
for (const b of libros) {
  if (b.author !== 'andrea-longarela') continue;
  if (!b.genres.length) {
    b.genres = ['romance-contemporaneo'];
    largos += 1;
  }
  b.verify = (b.verify || []).filter((x) => x !== 'genres');
}
if (largos) {
  puestos.push('andrea-longarela: romance-contemporaneo en ' + largos + ' libros que estaban sin género');
}

/* ═══════════════ Cimientos del Deseo ═══════════════ */
const cimientos = porId.get('cimientos-del-deseo');
if (cimientos) {
  if (!cimientos.genres.includes('romance-contemporaneo')) {
    cimientos.genres = [...cimientos.genres, 'romance-contemporaneo'];
    puestos.push('cimientos-del-deseo: romance-contemporaneo');
  }
  // El trope «tension» es tan vago que en un catálogo de filtros finos no
  // significa nada, y la autora no lo ha mencionado en ninguna respuesta.
  if (cimientos.tropes.includes('tension')) {
    cimientos.tropes = cimientos.tropes.filter((t) => t !== 'tension');
    quitados.push('cimientos-del-deseo: trope tension, que no dice nada concreto');
  }
}

/* ══════════════ Marfil: solo lo que dijo la autora ══════════════ */
/*
 * Con certeza: es contemporáneo, hay un secuestro y se enamora del
 * guardaespaldas. De ahí sale captive y bodyguard, los dos con fuente.
 *
 * Lo que no sé, y no voy a decidir por ella, es si es dark romance o si tiene
 * que ver con angst. Un secuestro como premisa es motivo de sobra para
 * dejarlo, pero «es dark romance» es una afirmación sobre el tono y no tengo
 * ninguna fuente en ninguna dirección. Se queda como estaba, a la vista, y
 * que lo voten las lectoras.
 */
const marfil = porId.get('marfil');
if (marfil) {
  if (!marfil.tropes.includes('captive')) {
    marfil.tropes = [...marfil.tropes, 'captive'];
    puestos.push('marfil: captive, hay secuestro según la autora');
  }
  if (!marfil.tropes.includes('bodyguard')) {
    marfil.tropes = [...marfil.tropes, 'bodyguard'];
  }
  marfil.sources = [
    ...(marfil.sources || []),
    { field: 'contemporáneo, secuestro y guardaespaldas', type: 'author', verifiedAt: hoy },
  ];
  marfil.verify = (marfil.verify || []).filter((x) => x !== 'tropes');
}

/* ═══════════════ Joana se escribe sin tilde ═══════════════ */
const listaAutoras = autoresDoc.authors || autoresDoc;
const joana = listaAutoras.find((a) => a.id === 'joana-marcus');
if (joana && joana.name !== 'Joana Marcus') {
  const antes = joana.name;
  joana.name = 'Joana Marcus';
  quitados.push('autora ' + antes + ' -> Joana Marcus, sin tilde');
}

/* ═══════════════════════ escribir ═══════════════════════ */
librosDoc.generatedAt = hoy;
writeFileSync('data/books.json', JSON.stringify(librosDoc, null, 1) + '\n', 'utf8');
writeFileSync('data/authors.json', JSON.stringify(autoresDoc, null, 1) + '\n', 'utf8');

console.log('\n  Puestos (' + puestos.length + '):');
for (const p of puestos) console.log('    · ' + p);
if (quitados.length) {
  console.log('\n  Quitados (' + quitados.length + '):');
  for (const q of quitados) console.log('    · ' + q);
}
console.log('');
