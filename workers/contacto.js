/*
 * workers/contacto.js — la función que recibe el formulario de /contacto/ y lo
 * convierte en un correo.
 *
 * ESTO NO SE SUBE ARRASTRANDO. Va en la cuenta de Cloudflare, aparte del sitio.
 * Las instrucciones están en workers/LEEME.md.
 *
 * POR QUÉ ESTÁ ESCRITO CON export default Y NO CON addEventListener
 * ------------------------------------------------------------------
 * La primera versión usaba `addEventListener('fetch', ...)`, el formato antiguo,
 * y funcionaba... hasta que se desplegó con `wrangler deploy` el 26 de
 * septiembre de 2026. Al desplegarlo contestaba 503 diciendo que no tenía la
 * clave de Resend, cuando la clave estaba guardada y hasta la versión decía
 * tenerla. La causa era esta línea, dentro del manejador:
 *
 *     return enviar(datos, evento.env || {});
 *
 * Con la compatibilidad de 2026-09-26, `evento.env` llega `undefined` en el
 * formato antiguo. El `|| {}` lo convertía en un objeto vacío, y el Worker
 * creía que no tenía ninguna variable. El plan B funcionaba, que es lo que hace
 * que este fallo sea tan difícil de ver: la página no se rompía, solo que nunca
 * llegaba el correo.
 *
 * La pista que faltaba era que el propio `|| {}` mentía. Un objeto vacío es
 * «verdadero» en JavaScript, así que el diagnóstico llegó a decir «hay env:
 * true» y «claves: []» en la misma línea. Las dos cosas eran ciertas, y juntas
 * decían justo lo que pasaba: que el env que llegaba no era el de Cloudflare sino
 * el objeto vacío del `||`.
 *
 * En el formato de módulo `env` no viene en el evento: viene como segundo
 * parámetro de `fetch`, y no se puede perder por el camino.
 *
 * POR QUÉ HACE FALTA ALGO ENTRE MEDIAS
 * -----------------------------------
 * El correo de destino no puede estar en el sitio. Si estuviera, en el código
 * fuente, que es lo primero que se mira cuando se quiere escribir a alguien, y
 * en cuanto se publicara un libro, medio mundo tendría tu bandeja.
 *
 * Así que el flujo es: la lectora escribe, el navegador manda el texto a esta
 * función, y la función lo pasa a tu correo. El texto pasa de largo. El correo
 * no está en ningún sitio de la web.
 *
 * POR QUÉ HACE FALTA RESEND Y NO SOLO CLOUDFLARE
 * ---------------------------------------------
 * Un Worker sabe hablar HTTP. No sabe abrir un servidor de correo ni hablar
 * SMTP. Para que salga un correo de verdad hace falta alguien que lo envíe, y
 * ese alguien tiene que ser una empresa de envío, no un alojamiento.
 *
 * Resend es la más sencilla que hay: 3000 correos al mes gratis, sin tarjeta,
 * y se da de alta con el mismo correo que quieres recibir.
 *
 * Un servicio de envío no guarda lo que mandas más de lo que tiene que guardarlo
 * para entregarlo. Eso es distinto de un formulario de contacto de los que hay
 * en internet, que guardan todo. Aun así, esto hay que decirlo en /privacidad/.
 *
 * SI NO HAY CLAVE DE RESEND
 * ------------------------
 * La función contesta 503 y el formulario del navegador abre el programa de
 * correo de la lectora con el texto ya escrito. Se sigue perdiendo el correo de
 * destino, y el mensaje se entrega, solo que a través del correo de la persona.
 * Es un plan B de verdad, no un error: si Resend se cae o se acaba el mes, la
 * página sigue funcionando.
 */

/* El correo de destino. Está AQUÍ, no en el sitio. */
var DESTINO = 'taniaalgcuenc@gmail.com';

/* EL REMITENTE Y POR QUÉ NO ES EL TUYO
 * -------------------------------------
 * Esto solía ser `contacto@velvetpaginas.workers.dev` y estaba mal por partida
 * doble: ese dominio ya no existe (se borró el Worker de la web) y, aunque
 * existiera, Resend no deja enviar desde un dominio que no se haya verificado.
 *
 * Verificar `velvetpaginas.pages.dev` en Resend es gratis y se puede hacer
 * cuando quieras: son dos registros DNS en Cloudflare y esperar la
 * propagación. Mientras tanto, la única dirección que Resend acepta sin
 * verificar es `onboarding@resend.dev`, y solo deja enviar al correo de la
 * cuenta, que es justo el de DESTINO. O sea que el mensaje llega igual de
 * seguro; lo único que cambia es qué pone en «de:».
 *
 * Para dejar el remitente bonito: verificar el dominio, y cambiar aquí
 * DESDE por 'Velvet Paginas <contacto@velvetpaginas.pages.dev>'.
 */
var DESDE = 'Velvet Paginas <onboarding@resend.dev>';

/* El asunto ya no lleva el motivo entre corchetes. El formulario tenía un
   desplegable para eso, pero quien escribe no lo rellena y quien lee tampoco lo
   usa: lo que hace falta es abrir el mensaje. Con el select fuera, el mapa
   MOTIVOS solo podía dar ['otra cosa'] en todos los correos, que es ruido. */
var ASUNTO = 'Mensaje para Velvet Páginas';

var CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};

/* Todas las respuestas llevan CORS, también las de error.
 *
 * Antes solo lo llevaba el preflight, y eso hacía que el plan B funcionara por
 * casualidad: las respuestas 400, 405, 502 y 503 salían sin
 * Access-Control-Allow-Origin, el navegador no podía leerlas, el fetch petaba y
 * caía al programa de correo de la lectora. Es decir, que el plan B dependía
 * justo de que el navegador no entendiera la respuesta. Arreglado el CORS, el
 * navegador lee el error, ve que no es un ok y cae igual —porque en el navegador
 * hay un if (!respuesta.ok) que lanza—, pero ahora por lo que toca y no porque
 * falte una cabecera.
 */
function reply(estado, cuerpo) {
  var cabeceras = { 'Content-Type': 'application/json; charset=utf-8' };
  for (var k in CORS) cabeceras[k] = CORS[k];
  return new Response(cuerpo, { status: estado, headers: cabeceras });
}

/* Lo que llega de la web, limpio y con tope. Nunca se pasa lo que llega tal
   cual a un correo: eso es lo que hace que un formulario se convierta en una
   herramienta para mandar spam en tu nombre. */
function limpiar(valor, maximo) {
  var s = String(valor === null || valor === undefined ? '' : valor);
  s = s.replace(/[\r\n]+/g, ' ');  /* una cabecera de correo dentro del texto es un truco */
  s = s.replace(/[<>]/g, ' ');
  return s.trim().slice(0, maximo);
}

async function enviar(datos, env) {
  var nombre = limpiar(datos.nombre, 80);
  var email = limpiar(datos.email, 120);
  var mensaje = limpiar(datos.mensaje, 3000);

  if (mensaje.length < 10) return reply(400, '{"error":"el mensaje es demasiado corto"}');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return reply(400, '{"error":"ese correo no es un correo"}');

  if (!env || !env.RESEND_API_KEY) {
    /* Plan B. El navegador cae al programa de correo de la lectora. */
    return reply(503, '{"error":"sin clave de correo, se usa el programa de correo"}');
  }

  var asunto = ASUNTO;
  var cuerpo = [
    mensaje,
    '',
    '—',
    nombre || 'Sin nombre',
    email || 'Sin correo, no hace falta contestar',
    'Pagina: ' + (limpiar(datos.pagina, 120) || 'desconocida'),
    'Recibido: ' + new Date().toISOString().slice(0, 16).replace('T', ' '),
  ].join('\n');

  var respuesta = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + env.RESEND_API_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: DESDE,
      to: [DESTINO],
      subject: asunto,
      /* reply_to solo si la lectora ha dado un correo. Si no, la función, que
         es donde no va a contestar nadie. */
      reply_to: email || 'onboarding@resend.dev',
      text: cuerpo,
    }),
  });

  if (!respuesta.ok) {
    var detalle = (await respuesta.text()).slice(0, 200);
    /* No se le enseña el error a la lectora, que no puede hacer nada con él.
       Se registra para que se pueda mirar. */
    console.error('resend:', respuesta.status, detalle);
    return reply(502, '{"error":"no se ha podido enviar"}');
  }

  return reply(200, '{"ok":true}');
}

/* `env` es el segundo parámetro de `fetch`, no una propiedad del evento. Esa es
   toda la diferencia con el formato antiguo, y es la que hacia que la clave de
   Resend no llegara nunca. La cabecera del fichero explica el caso entero. */
export default {
  async fetch(peticion, env) {
    if (peticion.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (peticion.method !== 'POST') return reply(405, '{"error":"solo se admite POST"}');

    var datos;
    try {
      datos = await peticion.json();
    } catch (e) {
      return reply(400, '{"error":"no se ha entendido el mensaje"}');
    }

    /* La trampa de los robots. Si viene rellena, se responde como si nada y no
       se manda nada. Sin decir nada, porque si se le dice, se aprende. */
    if (datos && datos.sitio) return reply(200, '{"ok":true}');

    return enviar(datos, env || {});
  },
};
