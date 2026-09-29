/**
 * consenso.mjs — convierte los votos de las lectoras en datos del catálogo.
 *
 * POR QUÉ EXISTE ESTE SCRIPT
 * -------------------------
 * La ficha de cada libro ofrece un formulario para decir cuál es el nivel de
 * spicy, si las escenas se describen y cómo acaba. Desde el principio se le
 * dice a la lectora «con cuatro votos ya sale la media», y cuando el dato está
 * aplicado la ficha pone «nivel consensusado por 7 lectoras, media 3,4».
 *
 * Hasta que se escribió este script, eso no pasaba: los votos se guardaban en
 * Supabase y nadie los leía. Una lectora votaba, veía «guardado» y no cambiaba
 * nada. Los campos votes y mean de books.json los leía el generador para
 * pintar ese texto, pero ningún programa los escribía nunca.
 *
 *   node tools/consenso.mjs           informa, no toca nada
 *   node tools/consenso.mjs --write   escribe data/books.json
 *
 * REGLAS, Y POR QUÉ CADA UNA
 * --------------------------
 * El nivel de spicy es una escala del 1 al 5. Las lectoras pueden discrepar y
 * el promedio sigue siendo cierto: cuatro personas que dicen 3, 3, 4 y 3 dan
 * una media de 3,3 que describe bien al libro. Por eso basta con cuatro votos
 * y se usa la media aritmética.
 *
 * El tipo de puerta y el final no son una escala, son un hecho. Si cuatro
 * personas dicen «no hay escenas» y una dice «se describe», decir «no hay
 * escenas» es mentira, y alguien se lo cree y lee un libro pensando otra cosa.
 * Por eso no vale la mayoría simple: hace falta que la opción ganadora se
 * lleve una parte grande del voto. Para el final se pide todavía más, porque
 * es el dato por el que más gente compra o descarta un libro: cinco lectoras
 * y un 75% de acuerdo.
 *
 * PRIORIDAD DE LAS FUENTES
 * ------------------------
 * Si la autora ya declaró un valor, ese gana. El consenso no lo pisa: se
 * anota que las dos fuentes no coinciden y el dato declarado se queda a la
 * vista, que es más defendible que cambiarlo porque ahora hay más gente.
 *
 * Y al revés también: si un valor lo puso el consenso y las lectoras se
 * quedan por debajo del umbral, se retira y vuelve a decir «por confirmar».
 * Un consenso que ya no se sostiene no puede quedarse puesto.
 *
 * CADA DATO DICE DE DÓNDE SALE
 * ----------------------------
 * Se guarda consensusBy en cada campo y la ficha lo enseña. Una herramienta
 * de recomendación vale por lo que se puede fiar de ella, y un dato sin
 * procedencia parece igual que un dato editorial: justo lo que este proyecto
 * no puede permitirse.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(readFileSync(join(root, 'site.config.json'), 'utf8'));
const librosDoc = JSON.parse(readFileSync(join(root, 'data/books.json'), 'utf8'));
const libros = librosDoc.books;
const tax = JSON.parse(readFileSync(join(root, 'data/taxonomy.json'), 'utf8'));

const ESCRIBIR = process.argv.includes('--write');
const log = (s) => process.stdout.write(`${s}\n`);

/* Los umbrales viven en site.config.json y no aquí. Están en tres sitios a la
   vez —este script, el texto que se le promete a la lectora en la ficha y el
   bloque de voto del navegador— y si se cambian en un solo uno, la página
   cuenta una cosa y el consenso saca otra. La razón de cada número está en la
   cabecera de este fichero. */
const UMBRALES = {
  nivel: { votos: 4 },
  puerta: { votos: 4, porcentaje: 0.5 },
  final: { votos: 5, porcentaje: 0.75 },
  ...(cfg.consensus || {}),
};
const UMBRAL_NIVEL = UMBRALES.nivel.votos; // el número que se le promete a la lectora en pantalla
const UMBRAL_PUERTA = UMBRALES.puerta.votos;
const PORC_MIN_PUERTA = UMBRALES.puerta.porcentaje;
const UMBRAL_FINAL = UMBRALES.final.votos;
const PORC_MIN_FINAL = UMBRALES.final.porcentaje;

const finalesValidos = new Set(tax.hea.map((h) => h.id).filter((id) => id !== 'UNKNOWN'));
const puertasValidas = new Set(tax.door.map((d) => d.id).filter((id) => id !== 'UNKNOWN'));

/* ── lectura de los votos ──────────────────────────────────────────── */

async function leerVotos() {
  const sb = cfg.supabase || {};
  if (!sb.enabled || !sb.url || !sb.anonKey) {
    log('\n  La comunidad no está activada en site.config.json. No hay votos que leer.\n');
    return new Map();
  }
  const porLibro = new Map();
  let pagina = 0;
  for (;;) {
    const desde = pagina * 1000;
    const r = await fetch(
      `${sb.url}/rest/v1/spice_votes?select=book_id,user_id,level,door,hea&offset=${desde}&limit=1000`,
      { headers: { apikey: sb.anonKey } },
    );
    if (!r.ok) {
      log(`  No se han podido leer los votos: HTTP ${r.status} ${(await r.text()).slice(0, 120)}`);
      log('  Sin los votos no se toca nada. El catálogo se queda como está.\n');
      return null;
    }
    const filas = await r.json();
    for (const f of filas) {
      if (!porLibro.has(f.book_id)) porLibro.set(f.book_id, []);
      porLibro.get(f.book_id).push(f);
    }
    if (filas.length < 1000) break;
    pagina += 1;
    if (pagina > 50) break; // tope de seguridad
  }
  return porLibro;
}

/**
 * Que devuelva la lista y no solo el total es lo que evita un fallo que sí
 * ocurrió: si la media se calculaba sumando todas las filas mientras el
 * recuento de personas quitaba las repetidas, una lectora que cambiaba su
 * voto de 3 a 5 empujaba el promedio. Con cuatro lectoras en 3, 3, 4 y 3 salía
 * 4,5. Los dos cálculos tienen que usar exactamente el mismo conjunto.
 */
function contar(votos, campo, validos) {
  const porValor = new Map();
  const aceptados = [];
  const vistas = new Set();
  for (const v of votos) {
    const valor = v[campo];
    if (valor == null || valor === 'UNKNOWN') continue;
    if (validos && !validos.has(valor)) continue;
    if (vistas.has(v.user_id)) continue;
    vistas.add(v.user_id);
    porValor.set(valor, (porValor.get(valor) || 0) + 1);
    aceptados.push(valor);
  }
  let total = 0;
  let ganador = null;
  let votosGanador = 0;
  for (const [valor, n] of porValor) {
    total += n;
    if (n > votosGanador) {
      ganador = valor;
      votosGanador = n;
    }
  }
  return { total, ganador, votosGanador, proporcion: total ? votosGanador / total : 0, valores: aceptados };
}

let simulando = false;
const porLibro = await leerVotos();

/**
 * Modo simulación: se prueban las reglas con votos inventados, sin tocar ni la
 * base de datos ni books.json. Existe porque con la comunidad vacía las reglas
 * no se ejecutan nunca, y unas reglas que nunca se han ejecutado son una
 * suposición, no una regla. Con esto se ven los umbrales funcionando.
 */
if (process.argv.includes('--simular')) {
  const u = (n) => 'simulada-' + n;
  const libroNivel = 'libro-nivel-cuatro';
  const votosSimulados = new Map([
    [
      libroNivel,
      [
        // nivel: 3, 3, 4, 3 -> media 3,3 con cuatro lectoras. Cumple.
        { user_id: u(1), level: 3, door: 'on-the-page', hea: 'HEA' },
        { user_id: u(2), level: 3, door: 'on-the-page', hea: 'HEA' },
        { user_id: u(3), level: 4, door: 'fade-to-black', hea: 'HEA' },
        { user_id: u(4), level: 3, door: 'on-the-page', hea: 'HEA' },
        // una quinta persona que repite voto no debe contar dos veces
        { user_id: u(1), level: 5, door: null, hea: null },
      ],
    ],
    [
      'libro-final-disputado',
      [
        // final: 4 a favor de HEA y 2 en contra. No llega al 75%, se queda sin poner.
        { user_id: u(1), level: null, door: null, hea: 'HEA' },
        { user_id: u(2), level: null, door: null, hea: 'HEA' },
        { user_id: u(3), level: null, door: null, hea: 'HEA' },
        { user_id: u(4), level: null, door: null, hea: 'HEA' },
        { user_id: u(5), level: null, door: null, hea: 'HFN' },
        { user_id: u(6), level: null, door: null, hea: 'HFN' },
      ],
    ],
    [
      'libre-poca-gente',
      [
        // tres personas no llegan al umbral de cuatro: no se pone nada.
        { user_id: u(1), level: 5, door: 'closed-door', hea: 'HEA' },
        { user_id: u(2), level: 5, door: 'closed-door', hea: 'HEA' },
        { user_id: u(3), level: 4, door: 'closed-door', hea: 'HEA' },
      ],
    ],
    [
      'libre-que-se-retira',
      [
        // nivel puesto por consenso y luego las lectoras se van: se retira.
        { user_id: u(1), level: 4, door: null, hea: null },
      ],
    ],
  ]);
  porLibro.clear();
  for (const [k, v] of votosSimulados) porLibro.set(k, v);

  // Libros de laboratorio, que no tocan el catálogo de verdad.
  const guarda = libros.splice(0, libros.length);
  libros.push(
    { id: libroNivel, title: 'Prueba: nivel con cuatro lectoras', spice: { level: null, of: 5, door: 'UNKNOWN', source: 'unknown', votes: 0, mean: null, conflict: false }, hea: 'UNKNOWN', verify: ['hea'] },
    { id: 'libro-final-disputado', title: 'Prueba: final repartido 4-2', spice: { level: null, of: 5, door: 'UNKNOWN', source: 'unknown', votes: 0, mean: null, conflict: false }, hea: 'UNKNOWN', verify: ['hea'] },
    { id: 'libre-poca-gente', title: 'Prueba: solo tres lectoras', spice: { level: null, of: 5, door: 'UNKNOWN', source: 'unknown', votes: 0, mean: null, conflict: false }, hea: 'UNKNOWN', verify: ['hea'] },
    { id: 'libre-que-se-retira', title: 'Prueba: el consenso se retira', spice: { level: 3, of: 5, door: 'UNKNOWN', source: 'consensus', votes: 9, mean: 3, consensusBy: 9, conflict: false }, hea: 'UNKNOWN', verify: ['hea'] },
  );
  log('\n  MODO SIMULACIÓN: datos inventados, no se escribe nada en ningún sitio.\n');
  simulando = true;
}

if (porLibro === null) process.exit(1);
if (simulando && ESCRIBIR) {
  log('  En modo simulación no se escribe nada. Quita --simular.');
  process.exit(0);
}

const tituloDe = (id) => libros.find((b) => b.id === id)?.title || id;
const lineas = [];
let aplicadas = 0;
let retiradas = 0;
let conflictos = 0;

/* ── recorrido ─────────────────────────────────────────────────────── */

for (const b of libros) {
  const votos = porLibro.get(b.id) || [];

  /* ---- nivel de spicy: escala, media aritmética ---- */
  const nivel = contar(votos, 'level');
  const declarada = b.spice.source === 'user' || b.spice.source === 'catalog';
  const poneNivel = nivel.total >= UMBRAL_NIVEL;

  if (!declarada && poneNivel) {
    const media = Math.round((nivel.valores.reduce((a, n) => a + n, 0) / nivel.total) * 10) / 10;
    b.spice.level = media;
    b.spice.mean = media;
    b.spice.votes = nivel.total;
    b.spice.source = 'consensus';
    b.spice.consensusBy = nivel.total;
    aplicadas += 1;
    lineas.push(`  ${b.title}: nivel ${media}/5, confirmado por ${nivel.total} lectoras`);
  } else if (b.spice.source === 'consensus' && !poneNivel) {
    b.spice.level = null;
    b.spice.mean = null;
    b.spice.votes = 0;
    b.spice.source = 'unknown';
    delete b.spice.consensusBy;
    retiradas += 1;
    lineas.push(`  ${b.title}: el nivel ya no se sostiene (solo ${nivel.total} votos), vuelve a por confirmar`);
  }

  /* Conflicto: la autora declaró un nivel y el consenso se aparta de verdad. */
  if (declarada && poneNivel) {
    const media = nivel.valores.reduce((a, n) => a + n, 0) / nivel.total;
    const lejos = Math.abs(media - b.spice.level) >= 1;
    if (lejos) {
      b.spice.conflict = true;
      conflictos += 1;
      lineas.push(
        `  ${b.title}: la autora puso ${b.spice.level}/5 y ${nivel.total} lectoras dicen ${media.toFixed(1)}. Se queda el de la autora y queda marcado.`,
      );
    }
  }

  /* ---- tipo de puerta: hecho, mayoría reforzada ---- */
  const puerta = contar(votos, 'door', puertasValidas);
  if (b.spice.door === 'UNKNOWN' && puerta.total >= UMBRAL_PUERTA && puerta.proporcion >= PORC_MIN_PUERTA) {
    b.spice.door = puerta.ganador;
    b.spice.doorBy = puerta.votosGanador;
    aplicadas += 1;
    lineas.push(`  ${b.title}: puerta «${puerta.ganador}», ${puerta.votosGanador} de ${puerta.total} lectoras`);
  } else if (b.spice.doorBy && (puerta.total < UMBRAL_PUERTA || puerta.proporcion < PORC_MIN_PUERTA)) {
    b.spice.door = 'UNKNOWN';
    delete b.spice.doorBy;
    retiradas += 1;
    lineas.push(`  ${b.title}: la puerta ya no se sostiene, vuelve a por confirmar`);
  }

  /* ---- final: el dato más delicado ---- */
  const fin = contar(votos, 'hea', finalesValidos);
  const authorDeclaro = b.hea && b.hea !== 'UNKNOWN';
  const ponerFinal = fin.total >= UMBRAL_FINAL && fin.proporcion >= PORC_MIN_FINAL;
  if (!authorDeclaro && ponerFinal) {
    b.hea = fin.ganador;
    b.heaBy = { source: 'consensus', votes: fin.votosGanador, of: fin.total };
    quitarVerify(b, 'hea');
    aplicadas += 1;
    lineas.push(`  ${b.title}: final «${fin.ganador}», ${fin.votosGanador} de ${fin.total} lectoras de acuerdo`);
  } else if (b.heaBy?.source === 'consensus' && !ponerFinal) {
    b.hea = 'UNKNOWN';
    delete b.heaBy;
    b.verify = [...new Set([...(b.verify || []), 'hea'])];
    retiradas += 1;
    lineas.push(`  ${b.title}: el final ya no se sostiene (${fin.total} votos), vuelve a por confirmar`);
  }
}

function quitarVerify(b, campo) {
  if (!b.verify) return;
  b.verify = b.verify.filter((x) => x !== campo);
}

/* ── informe ──────────────────────────────────────────────────────── */

const conNivel = libros.filter((b) => b.spice?.source === 'consensus').length;
const conFinal = libros.filter((b) => b.heaBy?.source === 'consensus').length;
const conPuerta = libros.filter((b) => b.spice?.doorBy).length;

log('');
log('  Velvet Pages · consenso de lectoras');
log('  ---------------------------------');
log(`  ${porLibro.size} libro(s) con algún voto · umbral ${UMBRAL_NIVEL} lectoras para el nivel`);
log(`  final: ${UMBRAL_FINAL} lectoras y ${Math.round(PORC_MIN_FINAL * 100)}% de acuerdo`);
log('');

if (lineas.length) {
  log('  Cambios:');
  for (const l of lineas) log(l);
  log('');
}

log(`  Dato puesto por consenso ahora mismo:`);
log(`    nivel de spicy   ${conNivel} libros`);
log(`    tipo de puerta   ${conPuerta} libros`);
log(`    final            ${conFinal} libros`);
log('');

const sinFinal = libros.filter((b) => !b.hea || b.hea === 'UNKNOWN').length;
log(`  Sin final confirmado: ${sinFinal} de ${libros.length}.`);
if (sinFinal) {
  log('  El filtro de "cómo acaba" sale vacío en esas fichas hasta que lleguen votos.');
  log('  Es lo que toca: hace falta que lean, voten y se ejecute este script.');
  log('');
}

if (!ESCRIBIR) {
  if (lineas.length) {
    log('  Esto es un simulacro. No se ha escrito nada.');
    log('  Cuando lo apruebes:  node tools/consenso.mjs --write\n');
  } else {
    log('  Nada que cambiar. No se ha escrito nada.\n');
  }
  process.exit(0);
}

librosDoc.generatedAt = new Date().toISOString().slice(0, 10);
writeFileSync(join(root, 'data/books.json'), JSON.stringify(librosDoc, null, 1) + '\n', 'utf8');
log(`  Escrito. ${aplicadas} dato(s) nuevo(s), ${retiradas} retirado(s), ${conflictos} conflicto(s) marcado(s).`);
log('  Ahora hay que revisar el diff de data/books.json antes de publicar.\n');
