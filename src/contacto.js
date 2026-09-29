/**
 * contacto.js — manda el formulario de /contacto/.
 *
 * No lleva el correo de destino en ningún sitio. Va a /api/contacto/, que es
 * una función de Cloudflare, y la respuesta la manda ella. Lo que está en este
 * fichero es solo a dónde se manda y qué se escribe.
 *
 * Y SI NO HAY FUNCION
 * -------------------
 * Si Cloudflare devuelve 404, o un 405, o cualquier cosa que no sea nuestro, no
 * se enseña un error seco a la lectora. Se cae al programa de correo de su
 * dispositivo con el mensaje ya escrito, y se le dice que ha pasado. Un
 * formulario que falla en silencio es peor que no tener formulario: quien lo
 * escribe ha perdido tiempo, y si no ve que ha salido, lo vuelve a escribir.
 *
 * LO QUE NO HACE
 * --------------
 * No manda la contraseña de nada, no guarda lo escrito en el navegador, y no
 * escribe nada en una cookie. El mensaje va de memoria a la función y se
 * olvida. Si alguien recarga la página, hay que escribirlo otra vez.
 */
(() => {
  'use strict';

  const form = document.getElementById('contacto');
  if (!form) return;

  const estado = document.getElementById('c-estado');
  const boton = form.querySelector('[data-enviar]');
  const campos = {
    nombre: form.querySelector('#c-nombre'),
    email: form.querySelector('#c-email'),
    mensaje: form.querySelector('#c-mensaje'),
    trampa: form.querySelector('#c-trampa'),
  };

  const AVISO_CORTO = 'El mensaje es un poco corto. Cuéntame un poco más.';
  const AVISO_CORREO = 'Ese correo no parece un correo. Déjalo vacío si no quieres que te conteste.';

  function decir(texto, tono) {
    if (!estado) return;
    estado.textContent = texto || '';
    estado.className = 'text-xs ' + (tono === 'mal' ? 'text-red-300' : tono === 'bien' ? 'text-emerald-300' : 'text-stone-400');
  }

  function correoParecido(valor) {
    if (!valor) return true; // es opcional
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(valor);
  }

  /* El texto del programa de correo. El correo de destino no se pone aquí a
     propósito: en este fichero no está, y no tiene por qué estar.

     El asunto ya no lleva ningún motivo entre corchetes. El formulario tenía un
     desplegable para eso, pero quien escribe no lo rellena y quien lee tampoco
     lo usa para contestar: lo que decide es leer el mensaje. Con el select
     fuera, `[otro]` habría salido en todos los correos, y eso es peor que
     no poner nada. */
  function caerAlCorreo(datos) {
    const asunto = 'Mensaje para Velvet Páginas';
    const cuerpo = `${datos.mensaje}\n\n—\n${datos.nombre ? datos.nombre : 'Sin nombre'}${datos.email ? `\n${datos.email}` : ''}\n(Desde el formulario de velvetpaginas.pages.dev)`;
    location.href = `mailto:?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`;
  }

  /* LA DIRECCIÓN DE LA FUNCIÓN, Y POR QUÉ SE CALIENTA AL ABRIR
   *
   * La función de correo está en velvet-contacto.taniaalgcuenc.workers.dev, que
   * es OTRO proyecto de Cloudflare. Para hablar con ella, el navegador tiene que
   * resolver ese nombre, abrir una conexión segura nueva y, porque el envío es
   * un POST con JSON, hacer antes un preflight. Todo eso son cuatro viajes antes
   * de que salga el mensaje.
   *
   * Todo eso cabía en el reloj de 10 segundos cuando se escribió, y en una red
   * normal cabe de sobra. En el móvil, con datos, no siempre. Y el resultado era
   * que el mensaje acababa en el programa de correo de la lectora con la casilla
   * de destinatario vacía, sin explicación de por qué.
   *
   * Así que al abrir la página se manda ya una petición de comprobación, que el
   * Worker responde con su OPTIONS sin hacer nada. No envía nada, no guarda nada
   * y no aparece en nada: solo deja la conexión abierta para que, cuando alguien
   * pulse Enviar, el mensaje salga en una sola vuelta. El coste es una petición
   * por visita a la página de contacto, que es exactamente el sitio donde se va a
   * necesitar.
   */
  const DESTINO_API = 'https://velvet-contacto.taniaalgcuenc.workers.dev/';

  function calentarConexion() {
    try {
      fetch(DESTINO_API, { method: 'OPTIONS', mode: 'cors', cache: 'no-store', keepalive: true }).catch(() => {
        /* Si no se puede calentar, no pasa nada. El envío lo intenta igualmente. */
      });
    } catch {
      /* navegador sin fetch o sin OPTIONS: irrelevante para el envío */
    }
  }

  let mandando = false;

  form.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    if (mandando) return;

    const datos = {
      nombre: (campos.nombre?.value || '').trim().slice(0, 80),
      email: (campos.email?.value || '').trim().slice(0, 120),
      mensaje: (campos.mensaje?.value || '').trim().slice(0, 3000),
    };

    /* La trampa. Si viene rellena, es un robot. No se contesta nada, no se
       dice nada, y no se manda nada. */
    if (campos.trampa?.value) {
      decir('Enviado.', 'bien');
      form.reset();
      return;
    }

    if (datos.mensaje.length < 10) {
      decir(AVISO_CORTO, 'mal');
      campos.mensaje?.focus();
      return;
    }
    if (!correoParecido(datos.email)) {
      decir(AVISO_CORREO, 'mal');
      campos.email?.focus();
      return;
    }

    mandando = true;
    if (boton) boton.disabled = true;
    decir('Enviando…');

    /* El tiempo de espera. Eran 10 segundos, y con la conexión cruzada a otra
       dirección de Cloudflare había que hacer DNS, abrir la conexión segura,
       un preflight y el envío, todo dentro de ese reloj. En una red lenta, o
       con la conexión aún fría, se agotaba y caía al correo. 25 segundos no
       hacen esperar a nadie de más: si la función no contesta, el plan B de más
       abajo se encarga, y eso sí es instantáneo. */
    const t = new AbortController();
    const reloj = setTimeout(() => t.abort(), 25000);

    try {
      const respuesta = await fetch(DESTINO_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...datos, pagina: location.pathname }),
        signal: t.signal,
      });
      clearTimeout(reloj);
      mandando = false;
      if (boton) boton.disabled = false;

      if (!respuesta.ok) throw new Error('la función ha contestado ' + respuesta.status);

      form.reset();
      decir('Recibido. Contesto en dos o tres días.', 'bien');
    } catch (error) {
      clearTimeout(reloj);
      mandando = false;
      if (boton) boton.disabled = false;

      /* POR QUÉ ESTO YA NO ES AUTOMÁTICO
       *
       * Antes, cualquier fallo terminaba abriendo el programa de correo y
       * pintando un aviso en verde: «Abierto tu programa de correo con el
       * mensaje escrito». Todo lo que había hecho falta —abrir, escribir,
       * destinatario, enviar— quedaba en manos de quien leía, y el aviso verde
       * de la página decía que todo había ido bien cuando no era así.
       *
       * Se perdían mensajes así, y no había forma de saber que estaban perdidos.
       * Ahora el plan B se ofrece, pero no se dispara solo, y la página dice qué
       * ha pasado. Que una lectora tenga que pulsar un botón para esto es lo de
       * menos: lo importante es que la página no mienta sobre lo que ha
       * ocurrido.
       */
      const abortado = error && error.name === 'AbortError';
      const motivo = abortado
        ? 'no ha llegado a responder en 25 segundos'
        : error && error.message
          ? error.message
          : 'no se ha podido conectar';
      decir('No se ha podido enviar: ' + motivo + '.', 'mal');
      form.reset();
      planB(datos);
    }
  });

  /**
   * El plan B: una caja con un botón que abre el programa de correo con el
   * mensaje escrito. Se enseña al fallar, nunca por su cuenta.
   *
   * El `mailto:` va sin destinatario a propósito. El correo de destino está en
   * la función de Cloudflare y no puede estar en el código de la web, así que
   * quien usa el plan B tiene que escribir a quién lo manda. Ponerlo aquí a mano
   * sería volver a poner el correo de la autora en el sitio, que es justo lo que
   * se lleva semanas intentando que no ocurra.
   */
  function planB(datos) {
    const caja = el('div', 'mt-4 rounded-xl border border-velvet-700/50 bg-velvet-800/10 p-3');
    caja.append(
      el('p', 'text-xs leading-5 text-stone-300', 'Si prefieres, puedes abrir tu programa de correo con el mensaje ya escrito. Tendrás que poner tú a quién va dirigido.'),
      button('Abrir mi correo con el mensaje', 'btn btn-ghost mt-2 min-h-9 text-xs', () => caerAlCorreo(datos)),
    );
    if (estado) estado.after(caja);
    else form.append(caja);
  }

  /* Se calienta al abrir la página, no al pulsar Enviar. Está aquí abajo y no
     dentro del `submit` a propósito: si se calentara justo al enviar, el primer
     viaje seguiría contando dentro del reloj y no arreglaría nada. */
  calentarConexion();
})();
