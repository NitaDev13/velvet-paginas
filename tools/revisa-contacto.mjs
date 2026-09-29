/* revisa-contacto.mjs — comprueba la página de contacto sin abrirla a ojo. */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const BASE = 'http://localhost:4321';
const log = (s) => process.stdout.write(s + '\n');

/* El correo NO puede estar en la web. No se mira la pagina de contacto, que es
   lo facil: se recorre dist entero, que es lo que se sube. La primera version
   de esta comprobacion ponia un true de fijo en esa linea, que es exactamente
   el fallo que estamos corrigiendo en todo el proyecto: dar por buena la parte
   dificil sin mirarla. */
function dondeSaleElCorreo(aguja) {
  const dentro = [];
  const recorre = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, e.name);
      if (e.isDirectory()) recorre(full);
      else {
        try {
          if (readFileSync(full, 'utf8').includes(aguja)) dentro.push(full.slice(dist.length + 1));
        } catch {
          /* binarios: no se pueden leer como texto, y aqui no hay nada que buscar */
        }
      }
    }
  };
  if (existsSync(dist)) recorre(dist);
  return dentro;
}

const r = await fetch(BASE + '/contacto/');
const h = await r.text();
const scriptJs = h.match(/assets\/(contacto\.[a-f0-9]+\.js)/);
const js = scriptJs ? await (await fetch(BASE + '/assets/' + scriptJs[1])).text() : '';
const privacidad = await (await fetch(BASE + '/privacidad/')).text();

/* Lo que se busca es el CORREO CONCRETO, no el nombre de la cuenta.
 *
 * Antes se buscaba `taniaalgcuenc` a secas, y salió falso el 26 de septiembre de
 * 2026 al conectar el formulario con la función: la dirección del Worker es
 * velvet-contacto.taniaalgcuenc.workers.dev, y el subdominio de la cuenta de
 * Cloudflare contiene el mismo texto que el correo. El nombre de la cuenta es
 * público por necesidad —es el dominio de la función, y sin él el formulario no
 * puede funcionar—, pero el correo no, y son cosas distintas.
 *
 * Un comprobador que se dispara por algo que no es el fallo esconde el fallo, que
 * es justo lo que el comprobador tiene que evitar: si esta comprobación llega a
 * dar verde porque el nombre aparece en una URL, deja de avisar de nada.
 */
const CORREO = 'taniaalgcuenc@gmail.com';

const donde = dondeSaleElCorreo(CORREO);

log('  La pagina de contacto');
log('  ---------------------');
log('  ' + (r.ok ? 'responde 200' : 'responde ' + r.status));
log('');

const pruebas = [
  ['el correo de destino no sale en la pagina de contacto', !h.includes(CORREO)],
  ['el correo de destino no sale en NINGUN fichero de dist (' + donde.length + ')', donde.length === 0],
  ['hay un formulario', /id="contacto"/.test(h)],
  ['el formulario pide nombre', /id="c-nombre"/.test(h)],
  ['el formulario pide correo, opcional', /id="c-email"/.test(h)],
  ['el formulario NO lleva el desplegable de motivo', !/id="c-motivo"/.test(h)],
  ['el formulario pide el mensaje', /id="c-mensaje"/.test(h)],
  ['el mensaje es obligatorio', /id="c-mensaje"[^>]*required/.test(h)],
  ['hay trampa para robots', /id="c-trampa"/.test(h)],
  /* Cuatro campos con etiqueta: nombre, correo, mensaje y la trampa. El
     desplegable de motivo se quitó el 26 de septiembre de 2026, así que este
     número baja de 5 a 4 a propósito. */
  ['cada campo tiene su etiqueta', (h.match(/<label for="c-/g) || []).length === 4],
  ['carga su script', !!scriptJs],
  ['el script se responde', !!scriptJs && (await fetch(BASE + '/assets/' + scriptJs[1])).ok],
  ['el script no lleva el correo de destino', !js.includes(CORREO)],
  /* El plan B ya no se dispara solo. Antes, cualquier fallo terminaba abriendo el
     programa de correo y pintando un aviso en verde, que hacía creer que el
     mensaje se había enviado. Ahora solo se escribe el `mailto:` —el plan B está
     en la función, en la cadena— y quien le da es quien pulsa el botón.

     Lo que se comprueba es cuántas veces se LLAMA a `caerAlCorreo`, no si la
     función existe: la función tiene que seguir ahí, es el plan B. Llámala una
     sola vez desde el botón, y ninguna desde el `catch`. */
  [
    'el plan B solo se abre si alguien pulsa el boton',
    (js.match(/caerAlCorreo\(/g) || []).length === 2, // la definición y el botón
  ],
  ['el script avisa cuando no se ha podido enviar', /No se ha podido enviar/.test(js)],
  ['el script ofrece el plan B con un boton', /Abrir mi correo con el mensaje/.test(js)],
  ['el script da tiempo a la conexion', /25000/.test(js)],
  /* La política de seguridad de la web. Sin esta entrada en `connect-src`, el
     navegador bloquea el envío antes de que salga y el único síntoma es un
     «Failed to fetch» sin explicación. Pasó el 26 de septiembre de 2026, y no se
     veía ni probando con curl, porque las políticas son del navegador.

     La política se lee de `dist/_headers`, no de la respuesta. Dos razones: el
     fichero es lo que Cloudflare va a aplicar, y el servidor local de este
     proyecto no implementa `_headers` —eso solo existe en Pages—, así que
     buscando la cabecera en la respuesta el test daría verde sin comprobar
     nada, que es justo lo que hace peligroso a un comprobador. */
  [
    'la politica de seguridad permite llamar a la funcion',
    (() => {
      let csp = '';
      try {
        csp = (readFileSync(join(dist, '_headers'), 'utf8').match(/Content-Security-Policy:([^\n]*)/i) || [])[1] || '';
      } catch {
        return false;
      }
      const connect = (csp.split(';').find((d) => d.trim().startsWith('connect-src')) || '').trim();
      const destino = (js.match(/const DESTINO_API = '([^']+)'/) || [])[1] || '';
      if (!csp || !connect || !destino) return false;
      return connect.includes(destino.replace(/\/$/, ''));
    })(),
    'connect-src no incluye el origen de la funcion, o dist/_headers no lo tiene',
  ],
  ['el script tiene limite de espera', /AbortController/.test(js)],
  ['el script no guarda lo escrito', !/localStorage|sessionStorage/.test(js)],
  ['las cuatro paginas fijas abren', (await Promise.all(['/contacto/', '/privacidad/', '/terminos/', '/quien-soy/'].map((u) => fetch(BASE + u).then((x) => x.ok)))).every(Boolean)],
  /* La sección «Si nos escribes por el formulario» se quitó de la privacidad el
     26 de septiembre de 2026, así que esta comprobación ya no puede mirar eso.
     Lo que no puede faltar es lo que de verdad le afecta a quien lee: que la
     privacidad diga dónde se guarda lo que pone en su estantería. */
  ['privacidad habla de lo que se guarda en tu dispositivo', /almacenamiento local de tu navegador/.test(privacidad)],
];

let fallos = 0;
for (const [nombre, ok] of pruebas) {
  log('  ' + (ok ? 'ok    ' : 'FALLA ') + nombre);
  if (!ok) fallos++;
}

if (donde.length) {
  log('');
  log('  Donde sale, que no deberia:');
  for (const f of donde) log('    ' + f);
}

log('');
log(fallos ? '  ' + fallos + ' cosa(s) que no cuadran.' : '  Todo correcto.');
log('');
process.exit(fallos ? 1 : 0);
