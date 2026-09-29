/**
 * update-spice.mjs — Actualiza los libros sin nivel de spicy con los datos
 * del JSON proporcionado por la autora.
 *
 * Uso: node tools/update-spice.mjs <ruta-al-json>
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));

const jsonPath = process.argv[2];
if (!jsonPath) {
  console.error('Uso: node tools/update-spice.mjs <ruta-al-json>');
  process.exit(1);
}

const newData = JSON.parse(readFileSync(resolve(jsonPath), 'utf8'));
const booksDoc = read('data/books.json');
const taxonomy = read('data/taxonomy.json');

// ── Mapeos de taxonomía ──────────────────────────────────────────────

const genreMap = {
  'Romance juvenil': 'romance-juvenil',
  'Paranormal': 'paranormal',
  'Romance contemporáneo': 'romance-contemporaneo',
  'New Adult': 'new-adult',
  'Dark romance': 'dark-romance',
  'Fantasía': 'fantasia',
  'Fantasía con romance': 'romantasy',
  'Romance erótico': 'romance-erotico',
};

const tropeMap = {
  'Amor prohibido': 'forbidden-love',
  'Están destinados': 'fated-mates',
  'Cura heridas': 'emotional-healing',
  'Pueblo pequeño': 'small-town',
  'Segunda oportunidad': 'second-chance',
  'Uno arisco, otro que lo desarma': 'grumpy-x-sunshine',
  'Polos opuestos': 'opposites-attract',
  'Convivir por obligación': 'forced-proximity',
  'A fuego lento': 'slow-burn',
  'De amigos a amantes': 'friends-to-lovers',
  'De enemigos a amantes': 'enemies-to-lovers',
  'Historia de deporte': 'sport-romance',
  'Instituto o academia': 'academy',
  'Del acoso al amor': 'bully-to-lovers',
  'Crimen organizado': 'mafia-romance',
  'Obsesión': 'obsession',
  'Se casan por acuerdo': 'arranged-marriage',
  'Se casan sin amor': 'marriage-of-convenience',
  'Suspenso romántico': 'romantic-suspense',
  'Familia elegida': 'found-family',
  'Hace cosas que no deberías perdonar': 'morally-grey',
  'Te sigue y no para': 'stalker',
  'Jefe y empleada': 'boss-employee',
  'La atracción está prohibida': 'forbidden-attraction',
  'Hay mucha tensión': 'tension',
  'Hay mucho dinero': 'billionaire',
  'Venganza': 'revenge',
  'Uno tiene al otro atrapado': 'captive',
  'Juegos de poder': 'mind-games',
  'Sin ser familia de sangre': 'stepbrothers',
  // Casos especiales que se ignoran:
  'Con lo sobrenatural': null,  // Es el "plain" del género paranormal
  'New Adult': null,             // Es un género, no un trope
};

// ── Índice de libros por título ──────────────────────────────────────

const titleIndex = new Map();
for (const book of booksDoc.books) {
  const key = book.title.toLowerCase().trim();
  if (!titleIndex.has(key)) titleIndex.set(key, []);
  titleIndex.get(key).push(book);
}

// ── Actualización ────────────────────────────────────────────────────

let updated = 0;
let skipped = 0;
const errors = [];

for (const item of newData.libros) {
  const key = item.titulo.toLowerCase().trim();
  const matches = titleIndex.get(key);

  if (!matches || matches.length === 0) {
    errors.push(`No encontrado: "${item.titulo}"`);
    skipped++;
    continue;
  }

  // Buscar el libro que tenga spice null (sin nivel)
  const book = matches.find((b) => b.spice?.level === null);
  if (!book) {
    // Si no tiene spice null, actualizar el primero que coincida
    const first = matches[0];
    if (first.spice?.level != null) {
      errors.push(`Ya tiene spice (${first.spice.level}): "${item.titulo}"`);
      skipped++;
      continue;
    }
  }

  const target = book || matches[0];

  // Actualizar spice
  if (item.nivel_spicy !== null && item.nivel_spicy !== undefined) {
    target.spice = {
      ...target.spice,
      level: item.nivel_spicy,
      of: 5,
      source: 'author',
      conflict: false,
    };
  }

  // Actualizar géneros
  if (item.genero) {
    const genreId = genreMap[item.genero];
    if (genreId) {
      if (!target.genres) target.genres = [];
      if (!target.genres.includes(genreId)) {
        target.genres.push(genreId);
      }
    } else {
      errors.push(`Género no reconocido: "${item.genero}" en "${item.titulo}"`);
    }
  }

  // Actualizar tropes
  if (item.tropes && item.tropes.length > 0) {
    if (!target.tropes) target.tropes = [];
    for (const tropeStr of item.tropes) {
      const tropeId = tropeMap[tropeStr];
      if (tropeId === null) continue; // Ignorar casos especiales
      if (tropeId && !target.tropes.includes(tropeId)) {
        target.tropes.push(tropeId);
      } else if (!tropeId) {
        errors.push(`Trope no reconocido: "${tropeStr}" en "${item.titulo}"`);
      }
    }
  }

  // Limpiar de "verify" los campos que acabamos de actualizar
  if (target.verify) {
    target.verify = target.verify.filter((v) => v !== 'spice' && v !== 'genres');
  }

  target.updatedAt = new Date().toISOString().slice(0, 10);
  updated++;
}

// ── Guardar ──────────────────────────────────────────────────────────

const outputPath = join(root, 'data/books.json');
writeFileSync(outputPath, JSON.stringify(booksDoc, null, 2) + '\n', 'utf8');

console.log(`\n✅ Actualizados: ${updated} libros`);
console.log(`⏭️  Saltados: ${skipped}`);
if (errors.length > 0) {
  console.log(`\n⚠️  Errores (${errors.length}):`);
  for (const err of errors) console.log(`   - ${err}`);
}
console.log(`\nArchivo guardado: data/books.json`);
