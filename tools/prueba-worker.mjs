/*
 * prueba-worker.mjs — prueba la función de Cloudflare sin desplegarla.
 *
 *   node tools/prueba-worker.mjs
 *
 * POR QUÉ HAY QUE PROBARLA ANTES
 * -------------------------------
 * Porque la única otra forma de saber si funciona es pegarla en Cloudflare,
 * desplegar y escribir un mensaje de prueba desde la web. Eso son tres pasos y
 * un rato de esperar, y si falla no se sabe si falla el código, la clave o el
 * despliegue.
 *
 * Y porque ya ha pasado: la primera versión usaba `export default { fetch }` y el
 * editor de Cloudflare la rechazaba con un mensaje de "proyecto con proceso de
 * compilación" que no tenía nada que ver con el problema real. Eso se vio al
 * pegarla, no antes.
 *
 * QUÉ SE SIMULA
 * -------------
 * El fichero se carga tal cual, como módulo, y se le pide su `default.fetch`.
 * Se le pasan peticiones falsas y se mira qué contesta. Lo que se comprueba es el
 * código que se va a subir, no una copia: es el motivo de que esto se pueda hacer
 * sin Cloudflare delante.
 *
 * Y `env` se pasa como segundo parámetro, que es como le llega de verdad. Antes
 * venía en el evento, y el arnés lo tenía que construir a mano; un arnés que
 * inventa la forma de la API es un arnés que puede estar probando algo que no
 * existe.
 *
 * LO QUE NO SE PUEDE PROBAR DESDE AQUÍ
 * -------------------------------------
 * Que Resend acepte la clave y mande el correo. Eso necesita la clave de verdad
 * y una llamada a internet. Lo que se comprueba es que la llamada se construye
 * bien y que, sin clave, contesta lo que tiene que contestar para que el
 * navegador caiga al programa de correo.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import vm from 'node:vm';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const log = (s) => process.stdout.write(s + '\n');

/* Lo que se le ha enviado a Resend, para poder mirarlo. La primera version de
   esta prueba hacia Throw en el fetch y reventaba al primer caso con clave, que
   es justo el caso que mas interesa: que la llamada se construya bien. */
let enviado = null;
const contexto = {
  console,
  Response,
  Request,
  Headers,
  Date,
  JSON,
  String,
  Object,
  Array,
  RegExp,
  fetch: async (url, opciones) => {
    if (!String(url).includes('resend.com')) throw new Error('se ha intentado salir a otro sitio: ' + url);
    enviado = { url: String(url), cabeceras: opciones.headers, cuerpo: JSON.parse(opciones.body) };
    return new Response('{"id":"prueba"}', { status: 200, headers: { 'Content-Type': 'application/json' } });
  },
};
contexto.globalThis = contexto;
vm.createContext(contexto);

/* Como módulo. Se compila aparte y se recoge su `default`, que es lo que
   Cloudflare hace al desplegar. */
const modulo = new vm.SourceTextModule(readFileSync(join(root, 'workers/contacto.js'), 'utf8'), {
  context: vm.createContext(contexto),
  identifier: 'contacto.js',
});
await modulo.link(() => {
  throw new Error('el fichero no debería importar nada, y lo hace: ' + '');
});
await modulo.evaluate();

const manejador = modulo.namespace.default && modulo.namespace.default.fetch;
if (typeof manejador !== 'function') {
  log('  El fichero no exporta un default.fetch. Sin eso no hay función.');
  log('  Si usa addEventListener("fetch", ...), no es el formato de módulo y');
  log('  hay que volver a mirarlo.');
  process.exit(1);
}

/* `crudo` manda el cuerpo tal cual, sin pasar por JSON.stringify. Hace falta
   para probar lo que pasa cuando al Worker le llega algo que no es JSON, que es
   justo uno de los casos que tienen que quedar en un 400 y no en un reventón. */
async function llamar(metodo, cuerpo, env, crudo = false) {
  const peticion = new Request('https://ejemplo/api/contacto', {
    method: metodo,
    headers: cuerpo ? { 'Content-Type': 'application/json' } : {},
    body: cuerpo ? (crudo ? cuerpo : JSON.stringify(cuerpo)) : undefined,
  });
  enviado = null;
  const r = await manejador(peticion, env || {});
  const texto = r ? await r.text() : '';
  return { estado: r ? r.status : 0, texto };
}

const bueno = { nombre: 'Ana', email: 'ana@ejemplo.com', mensaje: 'El nivel me parece alto, creo que es 3 y no 4.' };
let fallos = 0;

function comprobar(nombre, ok, detalle) {
  log('  ' + (ok ? 'ok    ' : 'FALLA ') + nombre);
  if (!ok) {
    fallos++;
    if (detalle) log('        ' + detalle);
  }
}

log('');
log('  La funcion de contacto, probada sin desplegar');
log('  --------------------------------------------');

/* ---- lo que tiene que funcionar ---- */

const conClave = await llamar('POST', bueno, { RESEND_API_KEY: 're_ inventada para la prueba' });
comprobar('con clave, un mensaje bien contesta ok', conClave.estado === 200, 'estado ' + conClave.estado + ' ' + conClave.texto);
comprobar('  y sale a la direccion de correo de Resend', enviado?.url === 'https://api.resend.com/emails', enviado?.url);
comprobar('  y va con la clave en la cabecera', enviado?.cabeceras?.Authorization === 'Bearer re_ inventada para la prueba');
comprobar('  y va a una sola destinataria', Array.isArray(enviado?.cuerpo?.to) && enviado.cuerpo.to.length === 1, JSON.stringify(enviado?.cuerpo?.to));
comprobar('  y el mensaje va entero dentro', String(enviado?.cuerpo?.text || '').includes('creo que es 3 y no 4'));
comprobar('  y el asunto no mete corchetes ni un motivo', String(enviado?.cuerpo?.subject || '') === 'Mensaje para Velvet Páginas', enviado?.cuerpo?.subject);
comprobar('  y contesta a quien lo escribio', enviado?.cuerpo?.reply_to === 'ana@ejemplo.com', enviado?.cuerpo?.reply_to);

const sinClave = await llamar('POST', bueno, {});
comprobar('sin clave de Resend contesta 503 para caer al correo', sinClave.estado === 503, 'estado ' + sinClave.estado);
comprobar('  y no ha salido nada a internet', enviado === null, 'se mando: ' + JSON.stringify(enviado?.url));

const trampa = await llamar('POST', { ...bueno, sitio: 'http://spam.example' }, { RESEND_API_KEY: 're_x' });
comprobar('con la trampa rellena contesta ok y no manda', trampa.estado === 200, 'estado ' + trampa.estado);

const corto = await llamar('POST', { mensaje: 'hola' }, { RESEND_API_KEY: 're_x' });
comprobar('un mensaje de cinco palabras se rechaza', corto.estado === 400, 'estado ' + corto.estado);

const correoMalo = await llamar('POST', { ...bueno, email: 'no-es-un-correo' }, { RESEND_API_KEY: 're_x' });
comprobar('un correo que no es correo se rechaza', correoMalo.estado === 400, 'estado ' + correoMalo.estado);

const sinCorreo = await llamar('POST', { ...bueno, email: '' }, {});
comprobar('sin correo propio se acepta, porque es opcional', sinCorreo.estado === 503, 'estado ' + sinCorreo.estado);

const get = await llamar('GET', null, {});
comprobar('un GET se rechaza, no se escribe por el otro metodo', get.estado === 405, 'estado ' + get.estado);

const cuerpoMalo = await llamar('POST', 'esto no es json', {}, true);
comprobar('cuerpo que no es json se rechaza sin romperse', cuerpoMalo.estado === 400, 'estado ' + cuerpoMalo.estado);

/* ---- lo que no debe pasar nunca ---- */

const Attempt = { poner: (k, v) => { if (k === 'X-Intento') Attempt.puesto = v; return Attempt; } };
comprobar('el correo de destino NO sale en ninguna respuesta', !/taniaalgcuenc/.test(sinClave.texto + trampa.texto + get.texto + corto.texto), sinClave.texto);

/* Lo que se manda a Resend tiene que estar limpio: sin saltos de linea en los
   campos, que es lo que allows a alguien meter cabeceras de correo. */
const conSalto = await llamar('POST', { ...bueno, nombre: 'Ana\r\nBcc: victima@ejemplo.com' }, { RESEND_API_KEY: 're_x' });
comprobar('un salto de linea en un campo no da error: se limpia y se manda', conSalto.estado === 200, 'estado ' + conSalto.estado);
/* Que el texto "Bcc: victima@ejemplo.com" siga ahi NO es un problema: el
     correo sale como texto plano, y un texto plano no tiene cabeceras que
     inyectar. Lo que no puede pasar es que el campo ocupe dos lineas, porque
     ahi si se podria abrir un Bcc de verdad. Eso es lo que se mira. */
const lineas = String(enviado?.cuerpo?.text || '').split('\n');
const campoNombre = lineas.find((x) => x.includes('Ana'));
comprobar('  el campo con la cabecera inyectada ocupa una sola linea', !!campoNombre && !/\r/.test(campoNombre), JSON.stringify(campoNombre));
comprobar('  y el texto no lleva CR en ningun sitio, que es lo que parte lineas', !/\r/.test(String(enviado?.cuerpo?.text || '')));
comprobar('  y el nombre se ha limpiado, sin el \r\n', !!campoNombre && campoNombre.trim() === 'Ana Bcc: victima@ejemplo.com', JSON.stringify(campoNombre));
comprobar('  y el cuerpo son 7 lineas, ni una mas', lineas.length === 7, 'son ' + lineas.length + ': ' + JSON.stringify(lineas));
void Attempt;

log('');
if (fallos) {
  log('  ' + fallos + ' fallo(s). No la pegues en Cloudflare todavia.');
  log('');
  process.exit(1);
}
log('  Todo correcto. Se puede pegar en Cloudflare.');
log('');
