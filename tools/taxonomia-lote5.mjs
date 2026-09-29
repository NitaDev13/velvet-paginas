/**
 * taxonomia-lote5.mjs — tropes y avisos que necesitan los trece libros nuevos.
 *
 * Cada entrada entra porque un libro concreto la pide, no por hacer la lista más
 * larga. Estos son los seis casos:
 *
 *   masked-man         A oscuras: Joshua Hammond solo existe con la máscara puesta.
 *   stalker            A oscuras y Obsesión psicópata, y la caza del «te stalks» de Arpías.
 *   voyeurism          De rodillas: la propia editorial escribe «voyeurism and play club kink».
 *   found-family       Arpías: cuatro asesinas que se criaron como hermanas.
 *   open-relationship  La saga Vibrating Love va entera de relaciones abiertas.
 *   threesome          Más allá del deseo: «amar a más de una persona».
 *
 * Y los dos avisos que no tenían sitio y sí lo necesitan:
 *
 *   persecucion        Seguir, vigilar y aparecer donde no toca.
 *   control-coercitivo Chantaje y manipulación para que alguien se quede.
 *
 * El primero hacia «Obsesión y acoso» y no «Acoso escolar», que ya existe y es
 * es otra cosa: allí en el colegio tienen quince años y aquí no.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const f = 'data/taxonomy.json';
const t = JSON.parse(readFileSync(f, 'utf8'));

const TROPE = [
  {
    id: 'masked-man',
    es: 'Masked man',
    en: 'Masked man',
    plain: 'El hombre de la máscara',
    gloss:
      'Alguien cuya identidad se esconde y a quien solo se conoce tapado. Puede ser un creador de contenido con millones de seguidores a quien nadie ha visto la cara, o alguien que se disfraza para poder acercarse sin ser reconocido.',
    aliases: [
      'Masked man',
      'masked man',
      'Hombre de la máscara',
      'hombre de la máscara',
      'Enmascarado',
      'El enmascarado',
    ],
  },
  {
    id: 'stalker',
    es: 'Stalker',
    en: 'Stalker',
    plain: 'Te sigue y no para',
    gloss:
      'La otra persona no se esconde: vigila, busca, aparece donde no debería estar. No es un amor desordenado ni uno que se confunde: es una persona que ha decidido que la otra es suya y actúa en consecuencia.',
    aliases: [
      'Stalker',
      'stalker',
      'Stalking',
      'stalker romance',
      'Obsesión y seguimiento',
      'Te sigue',
    ],
  },
  {
    id: 'voyeurism',
    es: 'Voyeurism',
    en: 'Voyeurism',
    plain: 'Te mira sin que lo sepas',
    gloss:
      'Alguien observa a la otra persona sin permiso, a escondidas, y esa mirada es lo que dispara la historia. Suele ir con sitios donde mirar es el deporte: clubes, ventanas, redes.',
    aliases: ['Voyeurism', 'voyeurism', 'Voyeurismo', 'voyeurismo'],
  },
  {
    id: 'found-family',
    es: 'Found family',
    en: 'Found family',
    plain: 'Familia elegida',
    gloss:
      'Personas que no se eligieron al nacer pero que se han vuelto familia y se protegen como tal. Aparece en historias de crimen, de guerra o de gente que no tenía a nadie.',
    aliases: [
      'Found family',
      'found family',
      'Familia elegida',
      'familia elegida',
      'Familia encontrada',
    ],
  },
  {
    id: 'open-relationship',
    es: 'Open relationship',
    en: 'Open relationship',
    plain: 'Relación abierta',
    gloss:
      'Una pareja que decide no ser la única. La pregunta de la historia no es si son infieles, sino si los acuerdos que pusieron aguantan: los celos, las inseguridades, lo que se cuenta y lo que no.',
    aliases: [
      'Open relationship',
      'open relationship',
      'Relación abierta',
      'relación abierta',
      'Relaciones abiertas',
      'Poliamoría',
      'No monogamia',
    ],
  },
  {
    id: 'threesome',
    es: 'Threesome',
    en: 'Threesome',
    plain: 'Amor a tres',
    gloss:
      'Una relación donde el deseo no se queda en dos. Puede ser el eje de la historia o solo una de sus partes.',
    aliases: ['Threesome', 'threesome', 'Trío', 'trio', 'Amor a tres'],
  },
];

const CW = [
  {
    id: 'persecucion',
    es: 'Persecución y acoso',
    note: 'Seguir a alguien, vigilarle, aparecer donde no debería. También amenazas y mensajes que noCesan.',
  },
  {
    id: 'control-coercitivo',
    es: 'Control coercitivo',
    note: 'Chantaje, manipulación, aislamiento, o usar el dinero o el poder para que alguien se quede. No es una discusión: es una manera de que la otra persona no pueda marcharse.',
  },
];

let anadidos = 0;
for (const x of TROPE) {
  if (t.tropes.some((y) => y.id === x.id)) {
    console.log(`  · ${x.id} ya estaba, se deja`);
    continue;
  }
  t.tropes.push(x);
  anadidos++;
}
for (const x of CW) {
  if (t.cw.some((y) => y.id === x.id)) {
    console.log(`  · ${x.id} ya estaba, se deja`);
    continue;
  }
  t.cw.push(x);
  anadidos++;
}

writeFileSync(f, JSON.stringify(t, null, 1) + '\n', 'utf8');
console.log(`\n  ${anadidos} entradas nuevas en la taxonomía`);
console.log(`  ahora: ${t.tropes.length} tropes, ${t.cw.length} avisos\n`);
