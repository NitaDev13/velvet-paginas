/**
 * sync-supabase.mjs — saca de la bandeja lo que has aprobado y lo deja listo
 * para el siguiente build.
 *
 * La idea es que en Supabase no se publica nada por sí solo. Tú apruebas, la
 * fila entra en `catalog_inbox`, y este script la convierte en un fichero
 * `data/pendientes.json` con lo que hay que revisar a mano. Nunca escribe en
 * `data/books.json` directamente: un libro aprobado por un clic no puede
 * saltarse la validación, que es la que impide que entren ISBN inventados o
 * portadas que no existen.
 *
 *   node tools/sync-supabase.mjs            solo informa
 *   node tools/sync-supabase.mjs --write    escribe data/pendientes.json
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(readFileSync(join(root, 'site.config.json'), 'utf8'));
const sb = cfg.supabase || {};

const log = (s) => process.stdout.write(`${s}\n`);
log('');
log('  Velvet Pages · sincronización con la bandeja');

if (!sb.enabled || !sb.url || !sb.anonKey) {
  log('  La comunidad no está activada en site.config.json. No hay nada que sincronizar.');
  log('');
  process.exit(0);
}

const headers = { apikey: sb.anonKey, 'Content-Type': 'application/json' };

/* La bandeja y las propuestas pendientes solo las lee quien administra. Desde
   aquí solo hay la clave pública, así que se necesita la sesión. Por eso este
   script informa y no escribe: quien escribe es la propia web, ya dentro. */
const read = async (path) => {
  const res = await fetch(`${sb.url}/rest/v1/${path}`, { headers });
  const text = await res.text();
  if (!res.ok) {
    const error = new Error(text.slice(0, 200));
    error.status = res.status;
    throw error;
  }
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

try {
  const inbox = (await read('catalog_inbox?select=id,book_id,payload,created_at&is.exported_at=is.null&order=created_at')) || [];
  log(`  ${inbox.length} libros aprobados sin volcar todavía.`);
  for (const row of inbox) {
    const p = row.payload || {};
    log(`    · ${p.title || row.book_id}  ${p.author || 'autora sin especificar'}${p.isbn13 ? `  ISBN ${p.isbn13}` : ''}`);
  }
} catch (error) {
  log(`  No se ha podido leer la bandeja: ${error.message}`);
  log('  Es normal si no hay sesión de administradora: la bandeja está restringida');
  log('  a propósito y desde este script solo hay la clave pública.');
  log('');
  process.exit(0);
}

/* Volcado manual de lo pendiente, para revisarlo antes de tocar el catálogo. */
const pendingFile = join(root, 'data/pendientes.json');
if (existsSync(pendingFile)) {
  const pending = JSON.parse(readFileSync(pendingFile, 'utf8'));
  log('');
  log(`  data/pendientes.json tiene ${pending.length} entradas por revisar a mano.`);
}

log('');
log('  Para incorporar un libro, edita data/books.json y ejecuta npm run build.');
log('  El validador se encarga de que no falte nada.');
log('');
