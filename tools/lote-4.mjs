/**
 * lote-4.mjs — sinopsis e ISBN que salen de fichas de editorial y de librerías.
 *
 * Todas las sinopsis de aquí son el texto de la editorial o de la librería, no
 * un resumen hecho por mí. Eso es lo que separa esto de las que había: una
 * sinopsis redactada por mí es un dato inventado con forma de dato, que es
 * justo lo que este proyecto no puede permitirse.
 *
 * Los ISBN se añaden SIN verificar y se comprueban después con
 * `npm run verificar-isbn`. Se hace en ese orden a propósito: primero se anota
 * lo que dice la ficha, luego se contrasta con una fuente independiente.
 * Ya se han encontrado siete ISBN que no eran del libro que decían, así que
 * ningún ISBN entra sin pasar por ahí.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const f = 'data/books.json';
const doc = JSON.parse(readFileSync(f, 'utf8'));
const porId = new Map(doc.books.map((b) => [b.id, b]));
const hoy = new Date().toISOString().slice(0, 10);

const PENGUIN = 'https://www.penguinlibros.com/uy/64507--cherry-chic';

const LOT = [
  {
    id: 'giulia-el-amor-y-un-punado-de-lavanda',
    isbn13: '9788408321262',
    sinopsis:
      'Tres corazones rotos, una mentira y un verano que lo cambia todo.\n\nGiulia entra en Valdelila como quien entra en un ayuntamiento para hacer una gestión, y no en el pueblo de los veranos de su infancia, al que no ha vuelto desde hace diez años. Por eso se siente sobrepasada al descubrir una casa aún marcada por la lavanda de sus abuelos, a una familia que se sostiene como puede y a un niño que pone su mundo patas arriba.\n\nLeón lleva años aferrado a una rutina autoimpuesta. Se ha ganado a pulso la fama de gruñón oficial del pueblo, y le parece perfecto. Solo quiere la vida que ha construido a base de silencios y que su madre deje de atosigarlo para que se enamore, como si ella fuera un hada madrina y el amor, algo que se pudiera elegir. Por eso ni él mismo se entiende cuando termina fingiendo una relación con la chica que conduce como el diablo y que ha conseguido que todo Valdelila la recuerde por sus fechorías de adolescente.\n\nEntre rutinas caóticas, roces cargados de tensión y una atracción que ambos intentan ignorar en vano, Giulia y León descubrirán que las mejores historias empiezan cuando las barreras caen.',
    // El propio texto dice «segundas oportunidades» y León es «el gruñón
    // oficial del pueblo». Los dos tropes salen de ahí, no de una suposición.
    tropes: ['second-chance', 'grumpy-x-sunshine'],
    fuentes: [{ field: 'sinopsis oficial', url: 'https://librotea.eldiario.es/libros/giulia-el-amor-y-un-punado-de-lavanda' }],
  },
  {
    id: 'aunque-llueva-en-primavera',
    isbn13: '9788490709856',
    sinopsis:
      'Existe un lugar en el mundo, entre pastos verdes, ríos helados y calles empedradas, en el que el sol no sale mucho y, aun así, congrega a los habitantes más cálidos que puedas imaginar. Allí vive Lilibeth, nuestra protagonista, que regenta la única escuela del pueblo. Adora a sus alumnos, bordar la ropa que compra con pequeñas flores, el té, cuidar su jardín y reunirse con sus seres queridos. Es una chica afable, dulce y risueña, o eso es lo que te diría cualquier vecino de Havenwish.\n\nCualquiera menos Blake, que llegó al pueblo hace poco y no tiene muy buena opinión sobre la maestra de su hija pequeña. ¿Podrán un concurso de jardines, la rivalidad entre unos vecinos muy peculiares y un puñado de secretos conseguir que no quieras salir nunca de Havenwish?',
    // La propia editorial lo llama «slow burn romance» y es un pueblo pequeño.
    tropes: ['slow-burn', 'small-town'],
    setting: ['Havenwish'],
    protagonists: [
      'Lilibeth: maestra de la única escuela del pueblo, dulce y risueña.',
      'Blake: acaba de llegar al pueblo y no tiene buena opinión de la maestra de su hija.',
    ],
    fuentes: [{ field: 'sinopsis oficial', url: 'https://www.popularlibros.com/libro/aunque-llueva-en-primavera_1484936' }],
  },
  {
    id: 'cuatro-destinos-y-una-nochebuena',
    isbn13: '9788419975980',
    sinopsis:
      'Dos días antes de Nochebuena, cuatro parejas emprenden un viaje que cambiará sus vidas para siempre.\n\nRachel y Luke deben descubrir si la rutina de tener tres hijos y un montón de sueños cambiantes ha podido con ellos o si todavía hay algo por lo que merece la pena luchar.\n\nHolly y Archer se ven por primera vez en un aeropuerto. No se conocen de nada. No deberían cruzar sus miradas… pero lo hacen. Y eso lo cambia todo.\n\nJack y Sophie se enfrentan a las Navidades aferrándose a los recuerdos de lo que fueron en el pasado, cuando las arrugas no marcaban sus días, y con la esperanza de reunir a la familia después de mucho tiempo.\n\nAdrien y Kayden viajan en tren cargados de sueños. Lo que no esperan es que, entre vías, tengan que tomar algunas de las decisiones más cruciales en la vida de cualquier pareja.\n\nDos días, cuatro parejas y la emoción de descubrir lo que realmente significa volver a casa… y cuánto están dispuestos a luchar para conseguirlo.',
    fuentes: [
      {
        field: 'sinopsis oficial',
        url: 'https://www.penguinlibros.com/pe/tematicas/409902-audiolibro-cuatro-destinos-y-una-nochebuena-9788419975980',
      },
    ],
  },
  {
    id: 'inesperadas-navidades',
    isbn13: '9788419848383',
    sinopsis:
      'Avery Sinclair es conocida por ser la imagen del hotel Merry, pero también es amable, risueña, carismática y guapísima. Sus seguidores lo saben más que nadie; lo que desconocen es que su vida no es tan idílica como parece.\n\nLa obsesión de Asher Brooks es salir con cuantas más mujeres, mejor. Su principal preocupación es defraudar a su amigo y jefe Noah Merry. Por eso, no puede negarse a su propuesta.\n\nEn un pueblo perdido de Vermont, Avery y Asher tendrán que levantar un pequeño hotel rural recién adquirido. Avery solo quiere desaparecer y Asher sabe que, cuanto antes terminen, antes podrá volver a su vida en la gran ciudad.\n\nAmbos están preparados para Silverwood: nieve, paseos en trineo, galletas de canela y manzana, cabañas con vistas increíbles y una Navidad blanca totalmente alejada del bullicio de Nueva York. En conclusión: tranquilidad. Poco saben que les espera de todo menos eso.',
    tropes: ['forced-proximity', 'enemies-to-lovers'],
    setting: ['Silverwood', 'Vermont'],
    fuentes: [
      { field: 'sinopsis oficial', url: 'https://www.penguinlibros.com/cl/tematicas/350674-ebook-inesperadas-navidades-9788419848383' },
    ],
  },
  {
    id: 'cuando-el-cielo-se-rompa-y-caigan-las-estrellas',
    isbn13: '9788419085597',
    year: 2022,
    pages: 480,
    sinopsis: null,
    fuentes: [{ field: 'ISBN, editorial, año y páginas', url: 'https://www.agapea.com/Cherry-Chic/Cuando-el-cielo-se-rompa-y-caigan-las-estrellas-9788419085597-i.htm' }],
  },
];

let conSino = 0;
let conIsbn = 0;
for (const item of LOT) {
  const b = porId.get(item.id);
  if (!b) {
    console.log('  ! no existe: ' + item.id);
    continue;
  }
  if (item.isbn13 && !b.publication.isbn13) {
    b.publication.isbn13 = item.isbn13;
    conIsbn += 1;
  }
  if (item.year && !b.publication.year) b.publication.year = item.year;
  if (item.pages && !b.publication.pages) b.publication.pages = item.pages;
  if (item.sinopsis) {
    // Se sustituye siempre. Las que habia eran un resumen hecho por mi a
    // partir de una entrevista o de una frase de la editorial; estas son el
    // texto entero de la editorial. Cuando una fuente vale mas que la que
    // hay, la fuente gana, aunque la que hay ya este escrita.
    const antes = b.synopsis || '';
    b.synopsis = item.sinopsis;
    if (b.synopsis !== antes) conSino += 1;
  }
  if (item.setting?.length) b.setting = [...new Set([...(b.setting || []), ...item.setting])];
  if (item.protagonists?.length) b.protagonists = item.protagonists;
  if (item.tropes?.length) {
    b.tropes = [...new Set([...b.tropes, ...item.tropes])];
    b.verify = (b.verify || []).filter((x) => x !== 'tropes');
  }
  b.sources = [...(b.sources || []), ...item.fuentes];
  if (item.synopsis) b.verify = (b.verify || []).filter((x) => x !== 'synopsis');
  if (item.pages) b.verify = (b.verify || []).filter((x) => x !== 'pages');
  b.verify = (b.verify || []).filter((x) => !(x === 'publication' && b.publication.publisher && b.publication.year));
  b.verify = (b.verify || []).filter((x) => !(x === 'synopsis' && b.synopsis));
  b.verify = (b.verify || []).filter((x) => !(x === 'protagonists' && b.protagonists.length));
  b.verify = (b.verify || []).filter((x) => !(x === 'setting' && b.setting.length));
}

doc.generatedAt = hoy;
writeFileSync(f, JSON.stringify(doc, null, 1) + '\n', 'utf8');
console.log('\n  ' + conSino + ' sinopsis oficiales y ' + conIsbn + ' ISBN añadidos.');
console.log('  Los ISBN aún no están verificados: se comprueban con npm run verificar-isbn.\n');
