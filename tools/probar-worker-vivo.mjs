/*
 * probar-worker-vivo.mjs — comprueba el Worker de contacto YA DESPLEGADO, y dice
 * en castellano qué le pasa. Sin mandar ningún correo.
 *
 *   node tools/probar-worker-vivo.mjs https://velvet-contacto.algo.workers.dev
 *
 * POR QUÉ ESTE SCRIPT Y NO ABRIR EL FORMULARIO
 * ----------------------------------------------
 * El fallo más probable al montar esto no es que el código esté mal, que ya lo
 * comprueba tools/prueba-worker.mjs sin desplegar nada. Es que la dirección
 * esté mal escrita, que falte la clave de Resend, o que haya otro proyecto
 * delante contestando. Esos tres fallos se ven en el panel de Cloudflare como un
 * 404, un 503 o un 405, que no dicen nada. Aquí se traducen.
 *
 * NO MANDA NINGÚN CORREO
 * ----------------------
 * La petición que llega al Worker lleva la trampa de robots rellena
 * ("sitio"). El Worker responde 200 como si el envío fuera bien y no hace nada,
 * que es justo lo que hace con un bot. Es la única forma de probar el Worker
 * entero sin escribirle a la autora.
 *
 * LO QUE NO PUEDE COMPROBAR
 * -------------------------
 * Que la clave de Resend esté bien puesta. La comprobación de la clave está
 * DESPUÉS de la del mensaje, así que para llegar hasta ella hay que mandar un
 * mensaje de verdad. Por eso este script no la da por buena ni por mala: lo dice
 * y ahí se queda. Eso se comprueba una vez, escribiendo en /contacto/.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const log = (s) => process.stdout.write(s + '\n');

/* Si no le pasan la dirección, se busca en el propio código del navegador: es
   donde la metió la autora, y así el script no se queda sin hacer nada porque
   la dirección no se haya escrito bien al pasar el argumento. */
function adivinarDestino() {
  try {
    const js = readFileSync(root + '/src/contacto.js', 'utf8');
    const m = js.match(/const DESTINO_API\s*=\s*'([^']+)'/);
    if (m && /^https:\/\//.test(m[1]) && !m[1].includes('/api/contacto')) return m[1];
  } catch {
    /* sin fichero, sin problema */
  }
  return null;
}

const arg = process.argv[2] || adivinarDestino();

if (!arg) {
  log('');
  log('  Falta la dirección del Worker. Pásamela:');
  log('');
  log('    node tools/probar-worker-vivo.mjs https://velvet-contacto.algo.workers.dev');
  log('');
  log('  También vale sin https, con o sin barra final.');
  log('');
  process.exit(1);
}

let base = arg.trim().replace(/\/+$/, '');
if (!/^https?:\/\//.test(base)) base = 'https://' + base;
const url = base + '/';

log('');
log('  Velvet Páginas · el Worker de contacto, en vivo');
log('  --------------------------------------------');
log('  ' + url);
log('');

let fallos = 0;
function linea(ok, texto, extra) {
  if (!ok) fallos++;
  log('  ' + (ok ? 'ok    ' : 'FALLA ') + texto + (extra ? '   ' + extra : ''));
}

/* ── 1. ¿Contesta algo? ─────────────────────────────────────────────────── */

let res = null;
try {
  res = await fetch(url, { method: 'GET', redirect: 'follow' });
} catch (e) {
  log('  FALLA no contesta');
  log('        ' + e.message);
  log('');
  log('  Cosas que puede ser:');
  log('    · la dirección está mal escrita;');
  log('    · el Worker no se ha desplegado todavía;');
  log('    · el proyecto se llama de otra manera. Lo pone en la pestaña');
  log('      Settings del Worker, arriba del todo.');
  log('');
  process.exit(1);
}

const server = res.headers.get('server') || '';
const esCloudflare = /cloudflare/i.test(server);

/* El Worker real contesta 405 a un GET, con cuerpo JSON y CORS. Un GET que
   devuelve 200 con HTML y "Cloudflare" delante es alojamiento de ficheros: eso
   es la web, no el Worker. */
const esWorker = res.status === 405 && /solo se admite POST/.test(await res.text().catch(() => ''));

if (res.status === 200 && !esWorker) {
  log('  FALLA ahí hay una web, no el Worker del formulario');
  log('');
  log('  Ha contestado ' + res.status + ' con una página HTML. Eso es el');
  log('  alojamiento de ficheros estáticos, no el Worker. Pasa lo mismo si le');
  log('  das la dirección de velvetpaginas.pages.dev.');
  log('');
  log('  El Worker del formulario tiene otro nombre: velvet-contacto.');
  log('');
  process.exit(1);
}

linea(true, 'contesta, y el server es ' + (esCloudflare ? 'Cloudflare' : server || 'desconocido'));
linea(esWorker, 'es el Worker del formulario y no otra cosa');

/* ── 2. ¿Deja que la web le hable desde otro sitio? ─────────────────────── */

try {
  const pre = await fetch(url, {
    method: 'OPTIONS',
    headers: { Origin: 'https://velvetpaginas.pages.dev', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' },
  });
  const origen = pre.headers.get('access-control-allow-origin');
  linea(pre.status === 204, 'el preflight contesta 204', 'contestó ' + pre.status);
  linea(origen === '*' || /velvetpaginas/.test(origen || ''), 'permite que le hable la web', 'Access-Control-Allow-Origin: ' + (origen || '(no viene)'));
} catch (e) {
  linea(false, 'el preflight falla', e.message);
}

/* ── 3. ¿Acepta un envío? (con la trampa, así que no manda nada) ────────── */

try {
  const post = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://velvetpaginas.pages.dev' },
    body: JSON.stringify({ mensaje: 'prueba automatica, esta no llega', sitio: 'https://prueba.invalid' }),
  });
  const texto = await post.text();
  linea(post.status === 200, 'acepta el envío', 'estado ' + post.status);
  linea(/ok/.test(texto), 'dice que ha sido correcto', texto.slice(0, 80));
  const origenPost = post.headers.get('access-control-allow-origin');
  linea(!!origenPost, 'los errores también traen CORS', 'Access-Control-Allow-Origin: ' + (origenPost || '(no viene)'));
} catch (e) {
  linea(false, 'no acepta el envío', e.message);
}

/* ── 4. ¿Rechaza un mensaje vacío? (también sin mandar nada) ───────────── */

try {
  const corto = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mensaje: 'hola' }),
  });
  linea(corto.status === 400, 'rechaza un mensaje demasiado corto', 'estado ' + corto.status);
} catch (e) {
  linea(false, 'falla con un mensaje corto', e.message);
}

/* ── qué falta, si falta ───────────────────────────────────────────────── */

log('');
let faltaAlgo = false;

try {
  const sinClave = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mensaje: 'mensaje de longitud suficiente para pasar la comprobacion' }),
  });
  if (sinClave.status === 503) {
    faltaAlgo = true;
    log('  FALTA  la clave de Resend');
    log('');
    log('    El Worker.contesta 503: está vivo pero no tiene RESEND_API_KEY.');
    log('    En resend.com: API Keys → Create API Key. Después, en Cloudflare:');
    log('    velvet-contacto → Settings → Variables and Secrets → Add.');
    log('    Nombre RESEND_API_KEY, valor la clave re_..., y tipo Secret.');
    log('    Luego Deploy otra vez.');
    log('');
  } else if (sinClave.status === 200) {
    log('  CUIDADO  esto ha mandado un correo de verdad');
    log('');
    log('    Estado 200 con un mensaje real: la clave está puesta y el envío');
    log('    funciona. Acabas de escribirte un mensaje de prueba. Ya puedes');
    log('    vaciar la bandeja.');
    log('');
  } else {
    log('  La clave de Resend no se puede comprobar sin mandar un correo.');
    log('  Estado ' + sinClave.status + '. Si no es 503, mira el Worker en el panel.');
    log('');
  }
} catch (e) {
  log('  No se ha podido comprobar la clave: ' + e.message);
  log('');
}

log('  ─────────────────────────────────────────────');
if (fallos || faltaAlgo) {
  log('  Esto todavía NO funciona. Arriba está lo que falta, en orden.');
  log('');
  process.exit(1);
}
log('  El Worker está bien. Solo falta probarlo desde /contacto/ con un');
log('  mensaje de verdad, y eso ya es cosa tuya.');
log('');
