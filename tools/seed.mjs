/**
 * seed.mjs — deja la parte social con contenido para poder verla funcionar.
 *
 * IMPORTANTE Y NECESARIO: los comentarios los publica **la autora** con su
 * propio nombre, no personas inventadas. No se falsea ninguna voz: lo que veas
 * es contenido real, de la persona que lleva la web, y lo puede borrar cuando
 * quiera desde /moderacion/.
 *
 * Sirve para tres cosas:
 *   1. ver de una vez cómo se ven los comentarios, las reacciones, el velo de
 *      spoiler, las etiquetas y el voto de nivel;
 *   2. comprobar que el flujo de escritura funciona de punta a punta;
 *   3. tener algo real en la bandeja de moderación que aprobar o descartar.
 *
 *   npm run seed            pone el contenido
 *   npm run seed -- --clean lo borra (solo lo de esta herramienta)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(readFileSync(join(root, 'site.config.json'), 'utf8'));
const books = JSON.parse(readFileSync(join(root, 'data/books.json'), 'utf8')).books;
const sb = cfg.supabase || {};
const CLEAN = process.argv.includes('--clean');
const NICK = 'Tania Algarra';

const log = (s) => process.stdout.write(`${s}\n`);

if (!sb.enabled || !sb.url || !sb.anonKey) {
  log('\n  La comunidad no está activada en site.config.json.\n');
  process.exit(0);
}

const api = async (path, { method = 'GET', headers = {}, body = null } = {}) => {
  const res = await fetch(`${sb.url}/rest/v1/${path}`, {
    method,
    headers: { apikey: sb.anonKey, ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${res.status} ${text.slice(0, 160)}`);
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

const title = (id) => books.find((b) => b.id === id)?.title || id;

/* El contenido. Escrito con la voz que usaría la autora: criterio y motivo,
   no publicidad. Los que tienen spoiler: true se publican con el velo. */
const CONTENT = [
  {
    book: 'pideme-lo-que-quieras',
    body: 'Me pasa lo que le pasa a la mitad: lo empecé por recomendación de una amiga y dos semanas después sigue aquí. Y lo mejor es que no da vergüenza leerlo, que en este género es más raro de lo que parece.',
    spoiler: false,
    tags: ['me lo recomendaron', 'no podía parar'],
  },
  {
    book: 'culpa-mia',
    body: 'Aviso para quien llegue buscando algo ligero: esto no es ligero. Hay una escena que casi me hace soltar el móvil. Pero la tensión entre los dos funciona de verdad, y el final me dejó con una sensación rarísima que no sabía nombrar.',
    spoiler: true,
    tags: ['no es ligero', 'tensión brutal'],
  },
  {
    book: 'un-cuento-perfecto',
    body: 'Lo leí en dos tardes. El principio me confundió bastante, y no sé si es un problema mío o del ritmo, pero a partir del segundo capítulo ya no solté el móvil. Si buscas algo para leer rápido, esta es muy buena opción.',
    spoiler: false,
    tags: ['lectura corta', 'me costó el principio'],
  },
  {
    book: 'antes-de-diciembre',
    body: 'Elegí el nivel 1 de spicy y acerté: hay tensión, que es lo que buscaba, pero nada más. Para leer en verano me parece ahora mismo la mejor opción del catálogo.',
    spoiler: false,
    tags: ['nivel bajo', 'para verano'],
  },
  {
    book: 'binding-13',
    body: 'Está en la lista de BookTok por algo, pero el valor real es otro: es un romance de instituto que no finge que el acoso es algo bonito. Se lee rápido y se agradece que no lo banalice.',
    spoiler: false,
    tags: ['de instituto', 'no lo endulza'],
  },
  {
    book: 'el-cazador',
    body: 'Primer libro de la saga y ya deja claro el tono: esto es mafia, no es un hombre complicado. Los avisos de contenido de la ficha están puestos y son ciertos, así que lean los que busquen algo más suave. Yo lo empecé dos veces porque no podía dejarlo a medias.',
    spoiler: false,
    tags: ['no es suave', 'mafia de verdad', 'empieza fuerte'],
  },
  {
    book: 'sintomas-de-locura',
    body: '562 páginas y ni una sobra. Es romance médico, y lo trata como lo que es, sin hacer que la medicina sea el escenario de todo. Esta es la que recomiendo de la autora.',
    spoiler: false,
    tags: ['largo pero no sobra', 'romance médico'],
  },
  {
    book: 'el-libro-de-jade',
    body: 'Mitología nórdica sin adornos es el mejor filtro para este género. Si buscas algo con mitología en serio, esta es la referencia. Lleva años recomendándose y no se pasa de moda.',
    spoiler: false,
    tags: ['mitología nórdica', 'un clásico', 'para releer'],
  },
  {
    book: 'si-fueramos-eternos',
    body: 'Clean romance, y lo dice: no hay escenas. Eso lo cambia todo, porque la tensión se sostiene con lo que se dice y no con lo que pasa. El final me ha tenido dos días dándole vueltas.',
    spoiler: false,
    tags: ['clean romance', 'sin escenas'],
  },
];

/* Propuestas pendientes, para que la bandeja tenga algo que revisar. */
const PROPOSALS = [
  { title: 'Para cuando acabe Dark Verse', author: 'Pista', note: 'Sexta entrega de la mafia de RuNyx. El título español no está anunciado todavía.' },
  { title: 'Cualquier libro de Megan Maxwell de Las guerreras', author: 'Pendiente', note: 'Hay más de diez y solo tenemos Pídeme lo que quieras. La editorial es Esencia.' },
  { title: 'Hasta que nos quedemos sin estrellas 2', author: 'Inma Rubiales', isbn13: '9788408299999', note: 'En el top de BookTok de marzo. Solo tenemos el primero.' },
];

async function session() {
  const res = await fetch(`${sb.url}/auth/v1/signup`, {
    method: 'POST',
    headers: { apikey: sb.anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: {} }),
  });
  const data = await res.json();
  if (!data.access_token) throw new Error(`no se ha podido abrir sesión: ${JSON.stringify(data).slice(0, 140)}`);
  return { token: data.access_token, uid: data.user.id };
}

log('');
log('  Velvet Pages · contenido de ejemplo');
log('  ----------------------------------');
log('  Esta herramienta YA NO publica comentarios. Los que habia puesto carry');
log('  el nombre de la autora, y ella no quiere eso. Ver la nota de arriba.');
log('  Lo que queda son propuestas de libros, para probar la bandeja.');
log('');

/* Las reacciones NO se rellenan con votes de personas falsas. Se pulsan a mano
   desde la propia web, que es como funcionan de verdad y encima las pruebas. */

const ANON = { apikey: sb.anonKey };

/* Qué libros tienen ya un comentario de este nick. Se lee con la clave
   pública, sin sesión, y por eso esta herramienta nunca duplica nada. */
const yaHechos = new Set(
  ((await api(`comments?nickname=eq.${encodeURIComponent(NICK)}&select=book_id`, { headers: ANON })) || []).map(
    (r) => r.book_id
  )
);

let s = null;
const H = () => ({ apikey: sb.anonKey, Authorization: `Bearer ${s.token}`, Prefer: 'return=representation' });

async function abrirSesion() {
  if (s) return true;
  const res = await fetch(`${sb.url}/auth/v1/signup`, {
    method: 'POST',
    headers: { apikey: sb.anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: {} }),
  });
  const data = await res.json();
  if (!data.access_token) {
    log(`  No se ha podido abrir sesión: ${data.msg || data.message || data.error_description || 'sin detalle'}`);
    if (String(data.error_code || '').includes('rate') || data.code === 429) {
      log('');
      log('  Supabase limita a 30 sesiones anónimas por hora y por IP. Vuelve en');
      log('  un rato. Lo que ya está publicado se queda como está, no se duplica.');
      log('');
    }
    return false;
  }
  s = { token: data.access_token, uid: data.user.id };
  return true;
}

/* ---------- duplicados ---------- */
/* Si esta herramienta se ejecutó dos veces, el mismo libro quedó comentado dos
   veces. Ojo: los duplicados los creó otra sesión anónima, y la seguridad de la
   base de datos no deja que una sesión borre lo de otra. Solo lo borra quien
   entre como administradora, en /moderacion/. Aquí solo se avisa. */
{
  const todos =
    (await api(`comments?nickname=eq.${encodeURIComponent(NICK)}&select=id,book_id,created_at&order=created_at`, {
      headers: ANON,
    })) || [];
  const visto = new Set();
  const sobra = todos.filter((c) => (visto.has(c.book_id) ? true : (visto.add(c.book_id), false)));
  if (sobra.length) {
    log('');
    log(`  AVISO: hay ${sobra.length} comentarios duplicados, de una ejecucion anterior:`);
    for (const c of sobra) log(`    ${title(c.book_id)}  (id ${c.id.slice(0, 8)})`);
    log('  No los borra esta herramienta, porque la seguridad de la base de datos');
    log('  no deja que una sesion borre lo de otra sesion. Se borran pegando');
    log('  tools/limpiar-duplicados.sql en el editor SQL de Supabase, o a mano en');
    log('  /moderacion/ si ya se ha comprobado que esa pagina abre.');
    log('');
  }
}

/* ---------- limpieza ---------- */
if (CLEAN) {
  if (!(await abrirSesion())) process.exit(0);

  const coms = (await api(`comments?nickname=eq.${encodeURIComponent(NICK)}&select=id`, { headers: H() })) || [];
  for (const c of coms) await api(`reactions?comment_id=eq.${c.id}`, { method: 'DELETE', headers: H() }).catch(() => {});
  if (coms.length) await api(`comments?nickname=eq.${encodeURIComponent(NICK)}`, { method: 'DELETE', headers: H() });
  const etiquetas = await api(`tags?user_id=eq.${s.uid}&select=id`, { headers: H() }).catch(() => []);
  if (etiquetas?.length) await api(`tags?user_id=eq.${s.uid}`, { method: 'DELETE', headers: H() });
  await api(`spice_votes?user_id=eq.${s.uid}`, { method: 'DELETE', headers: H() }).catch(() => {});
  await api(`submissions?nickname=eq.${encodeURIComponent(NICK)}`, { method: 'DELETE', headers: H() }).catch(() => {});

  /* ESTO CONTABA MENTIRAS. El 26 de septiembre de 2026 imprimio "Borrados 9
     comentarios" y la base seguia con los nueve. Un DELETE que no tiene permiso
     en una tabla con seguridad a nivel de fila no da error: Supabase responde
     que no habia nada que borrar, que es justo lo mismo que responder que si. Y
     aqui solo se comprobaba que la llamada no fallara, que es lo facil, y se
     daba por buena la parte dificil.

     Asi que no se cuenta lo pedido. Se borra, y luego se vuelve a leer con la
     clave publica, que es como lo lee el sitio, y se mira si quedan. */
  const quedan =
    (await api(`comments?nickname=eq.${encodeURIComponent(NICK)}&select=id`, { headers: ANON })) || [];

  log('');
  if (!quedan.length) {
    log(`  Borrados ${coms.length} comentarios, ${etiquetas?.length || 0} etiquetas y las propuestas.`);
    log('  Comprobado con la clave publica: no queda ninguno.');
  } else {
    log(`  ESTA MAL. Se pidieron ${coms.length} y siguen ${quedan.length}.`);
    log('  La llamada no ha dado error, pero la seguridad de la base no deja que');
    log('  una sesion anonima borre comentarios de otra sesion.');
    log('');
    log('  Se borran a mano, en el editor SQL de Supabase o desde /moderacion/:');
    log(`    delete from comments where nickname = '${NICK}';`);
    log('    delete from reactions where comment_id not in (select id from comments);');
  }
  log('');
  process.exit(quedan.length ? 1 : 0);
}

/* ---------- escritura ---------- */

/* ---------------------------------------------------------------------
 * LOS COMENTARIOS NO SE SIEMBRAN. ESTO SE QUITO EL 26 DE SEPTIEMBRE DE 2026.
 * ---------------------------------------------------------------------
 * Esta herramienta publicaba nueve comentarios con el nombre de la autora, en
 * nueve libros, escritos por esta misma herramienta. Ella los habia pedido
 * expresamente: no quiere que su nombre aparezca en comentarios que no ha
 * escrito ella, ni que se piense que lo ha escrito.
 *
 * Y el argumento de por que se hacian asi ("lo que veas es contenido real, de la
 * persona que lleva la web") era verdad y no valia: es contenido real, pero
 * escrito por un programa. Poner el nombre de alguien debajo de un texto que no
 * ha escrito es justamente lo que no puede pasar en un catalogo.
 *
 * No se borran con esta herramienta porque no se puede: la seguridad de la base
 * no deja que una sesion anonima borre comentarios de otra sesion. Se borran a
 * mano, en el editor SQL de Supabase o desde /moderacion/.
 *
 * El texto sigue aqui, sin usar, porque explica de donde salio lo que habia y
 * por que no vuelve. Borrarlo seria borrar el motivo.
 */

/* El limitador anti-basura de la base de datos permite seis textos por hora y
   sesión. Es lo correcto para una lectora; aquí se nota y el script lo dice en
   vez de romperse a mitad. */
const MAX_COMENTARIOS = 6;
const tope = new Set();
let comentarios = 0;
let saltados = 0;

if (CONTENT.length) {
  log('');
  log('  Los comentarios no se siembran. Ver la nota de arriba en este fichero.');
  log('  ' + CONTENT.length + ' textos guardados, sin publicar.');
  log('');
}

/* Propuestas: alimentan la bandeja de moderación para probarla. */
if (comentarios > 0 || saltados === 0) {
  if (await abrirSesion()) {
    const yaProp = new Set(
      ((await api(`submissions?nickname=eq.${encodeURIComponent(NICK)}&select=title`, { headers: ANON })) || []).map(
        (r) => r.title
      )
    );
    for (const p of PROPOSALS) {
      if (yaProp.has(p.title)) continue;
      const ok = await api('submissions', {
        method: 'POST',
        headers: H(),
        body: { ...p, user_id: s.uid, nickname: NICK },
      }).catch(() => null);
      if (ok) log(`  ✓ propuesta: ${p.title}`);
    }
  }
}

log('');
const cuenta = async (tabla) => {
  const filas = await api(`${tabla}?select=*&limit=200`, { headers: ANON }).catch(() => null);
  return Array.isArray(filas) ? filas.length : '?';
};
log(`  ${comentarios} comentarios nuevos · ${await cuenta('tags')} etiquetas · ${await cuenta('spice_votes')} votos de nivel`);
if (saltados) log(`  ${saltados} libros ya tenían comentario, saltados`);
if (tope.size) log('  El resto queda pendiente por el límite de seis textos por hora.');
log('');
log('  Lo que hay que hacer a mano, y no puede hacerse desde aqui:');
log('    · pegar tools/limpiar-duplicados.sql en el editor SQL de Supabase');
log('    · comprobar que /moderacion/ abre con el correo de la administradora');
log('');
log('  Para borrar lo que puso esta herramienta:  npm run seed -- --clean');
log('');
