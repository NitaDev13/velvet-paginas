/**
 * vibes.mjs — reescribe las reglas de los atajos.
 *
 * POR QUÉ
 * -------
 * Una vibra es una promesa corta: «no quiero llorar mucho», «tension sin sexo
 * explícito». Si la regla de detrás no cumple lo que promete, es peor que no
 * tenerla, porque alguien pulsa buscando algo concreto y encuentra otra cosa.
 *
 * Lo que había estaba mal en cuatro sitios:
 *
 *   · «Que acabe bien» y «Un libro comfort» tenían la MISMA regla, byte a
 *     byte: las dos filtraban por final HEA o HFN. Dos tarjetas, una página.
 *   · «No quiero llorar mucho» aceptaba cualquier romance contemporáneo, new
 *     adult o spicy, y quitando el trope «angst». Es decir, casi todo el
 *     catálogo, con una etiqueta que promete lo contrario.
 *   · «Duele pero me gustó» aceptaba cualquier dark romance o romantasy, que
 *     incluye books que no duelen en absoluto.
 *   · «Tensión sin sexo explícito» era «nivel de spicy 3 o menos». El 3 sí
 *     tiene escenas. La regla no era lo que decía el nombre.
 *
 * Y el filtro no podía excluir géneros, solo tropes. Sin eso, «un libro
 * comfort» no puede decir «nada de dark romance», que es justo lo que
 * comfort significa. Se ha añadido genresExclude al filtro.
 *
 * Lo que no se ha hecho: inventar reglas que den libros. Si una vibra se
 * queda vacía porque nadie ha voted el nivel todavía, se queda vacía. Prefiero
 * un atajo que no aparece a un atajo que miente.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const f = 'data/vibes.json';
const doc = JSON.parse(readFileSync(f, 'utf8'));

/*
 * Lo que duele de verdad, para quitarlo de un libro comfort. Solo tropes: la
 * traición y el crimen son avisos de contenido, no tropes, y meterlos aquí
 * revienta la validación. El filtro no sabe excluir avisos, y no se le añade
 * una regla solo para esto: con los tropes que hay, la promesa ya se cumple.
 */
const DOLIENTE = ['angst', 'morally-grey', 'captive', 'obsession', 'revenge', 'addiction'];

const REGLAS = {
  // Final bueno, sea feliz o sea «bien». No se toca nada más: quien quiere
  // cualquiera de los dos finales, los quiere.
  'que-acabe-bien': { hea: ['HEA', 'HFN'] },

  // Comfort: final feliz, y nada de que alguien salga mal parado por dentro.
  'pausa-entre-dos': {
    hea: ['HEA'],
    genresExclude: ['dark-romance', 'romantasy', 'paranormal', 'romance-erotico'],
    tropesExclude: DOLIENTE.concat(['mafia-romance', 'bdsm']),
  },

  // Lo contrario: que duela, pero por una razón concreta. Sin un trope que lo
  // justifique no cuenta, porque dark romance es una etiqueta de mercado y no
  // una emoción.
  'lo-que-me-hizo-llorar': {
    tropes: ['morally-grey', 'obsession', 'captive', 'angst', 'addiction', 'revenge'],
  },

  // Ni eso ni lo otro: tensión sin escenas. El 3 queda fuera porque sí las
  // tiene, y además se pide que la historia cocine despacio.
  'tension-sin-explicito': { spicyMax: 2, tropes: ['slow-burn'] },

  // Lo que de verdad se pidió: que no te deje con el corazón roto, pero
  // admitiendo tensión. Se quitan los géneros que duelen y se deja el resto.
  'no-quiero-llorar-mucho': {
    genres: ['romance-contemporaneo', 'new-adult', 'spicy', 'romance-erotico', 'romance-juvenil'],
    genresExclude: ['dark-romance', 'romantasy', 'paranormal'],
    tropesExclude: ['angst', 'morally-grey', 'captive', 'obsession', 'revenge', 'addiction'],
  },
};

/* Textos que acompañan a las reglas cambiadas, para que el texto y la regla
   digan lo mismo. */
const TEXTOS = {
  'tension-sin-explicito': {
    es: 'Sin escenas explícitas',
    prompt: 'Que haya tensión de la buena, pero nada gráfico. Nivel 1 o 2 y a fuego lento.',
  },
  'lo-que-me-hizo-llorar': {
    es: 'Duele pero me gustó',
    prompt: 'Personajes que llegan tarde, obsesión, cuentas pendientes. Con final feliz o sin él, me da igual mientras lo sienta.',
  },
  'pausa-entre-dos': {
    es: 'Un libro comfort',
    prompt: 'Final feliz, nada de dark romance, ni secretos feroces ni gente que acabe destrozada. Para terminar de buenas.',
  },
  'no-quiero-llorar-mucho': {
    es: 'No quiero llorar mucho',
    prompt: 'Con tensión, pero sin que me deje con el corazón roto. Sin dark romance ni finales que duelan.',
  },
};

let cambios = 0;
for (const v of doc.vibes) {
  const nueva = REGLAS[v.id];
  if (nueva) {
    v.filters = nueva;
    cambios += 1;
  }
  const texto = TEXTOS[v.id];
  if (texto) {
    v.es = texto.es;
    v.prompt = texto.prompt;
  }
}

writeFileSync(f, JSON.stringify(doc, null, 2) + '\n', 'utf8');
console.log('\n  ' + cambios + ' reglas de vibras reescritas.');
console.log('  Añadido genresExclude al filtro, para que un libro comfort pueda');
console.log('  decir «nada de dark romance».\n');
