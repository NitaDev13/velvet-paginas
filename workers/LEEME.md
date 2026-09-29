# Poner el formulario de contacto en marcha

Esto son dos cosas y una tarde: la web, y la función que recibe los mensajes.

Antes de nada: **la web no se sube arrastrando el Worker**. Son dos proyectos
distintos de Cloudflare, aunque los dos estén en la misma cuenta.

| Proyecto | Qué es | Dónde vive |
|---|---|---|
| `velvetpaginas` (Pages) | La web | `velvetpaginas.pages.dev` |
| `velvet-contacto` (Worker) | La función del formulario | `velvet-contacto.taniaalgcuenc.workers.dev` |

---

## 1. La web (Pages)

Solo arrastrar ficheros, no hay código que pegar.

1. `npm run build` en la raíz. Lo que sale en `dist/` es lo que se sube.
2. Panel de Cloudflare → proyecto `velvetpaginas` → **Create deployment** →
   arrastrar la carpeta `dist` **entera**, no su contenido suelto.

La dirección tiene que ser `velvetpaginas.pages.dev` porque es lo que espera
`site.config.json`. Los canonical, el sitemap y las imágenes de redes sociales
salen de ahí, así que si el proyecto se llama otra cosa, la web entera le
estará diciendo a Google que su versión buena está en casa de otro.

**Comprueba que subiste la versión buena antes de tocar nada más.** Entra en la
dirección y pulsa `Ctrl+U`: el `canonical` tiene que decir `velvetpaginas.pages.dev`.

## 2. La función (Worker)

Esta sí lleva código, y **no se pega en el panel**: el editor de Cloudflare se
niega. Se sube desde la terminal, con Wrangler.

```bash
npx wrangler login
npx wrangler deploy -c workers/wrangler.toml --keep-vars
```

La primera vez `login` pregunta si puede instalar Wrangler (`y`). Luego abre el
navegador y hay que darle a Allow.

**Por qué `--keep-vars`:** sin esa bandera, Wrangler borra todas las variables
antes de desplegar. La ayuda lo dice: *"If you set variables via the dashboard
you probably want to use this flag."*

**Por qué el fichero está en `workers/`:** su `wrangler.toml` está ahí y no en la
raíz. Si estuviera en la raíz, Cloudflare Pages lo leería al compilar la web y
se liaría, porque el `name` de ese fichero es el de un Worker, no el de la web.

### Comprobar que funciona, sin mandar correos

```bash
npm run probar-worker            # el código, sin desplegar: 20 comprobaciones
npm run probar-worker-vivo       # el Worker ya desplegado, y dice qué falta
```

El segundo acepta la dirección, o la lee sola si ya está puesta en
`src/contacto.js`. Traduce los estados a castellano:

| Qué contesta | Qué significa |
|---|---|
| `200` en la prueba con trampa | Está vivo. No ha mandado nada. |
| `503` | Le falta `RESEND_API_KEY`. |
| `404` | La dirección está mal, o no se ha desplegado. |
| `405` a un POST | No es el Worker: hay otra cosa delante. |

## 3. Que el mensaje llegue solo

Un Worker sabe hablar HTTP. No sabe abrir un servidor de correo. Para que salga
de verdad hace falta un servicio de envío.

1. En <https://resend.com>, cuenta con **el mismo correo que quieres recibir**.
   Sin tarjeta. 3000 correos al mes gratis.
2. **API Keys** → **Create API Key** → cópiala. Empieza por `re_`.
3. En Cloudflare, Worker `velvet-contacto` → **Settings** → **Variables and
   Secrets** → **Add**: nombre `RESEND_API_KEY`, valor la clave, tipo **Secret**.

**No hace falta añadir dominio.** Sin dominio verificado Resend solo deja enviar
al correo de la cuenta, que es justo el que usa `DESTINO` en `contacto.js`. Lo
que se pierde es el remitente bonito (ver más abajo).

Y después **vuelve a desplegar**, porque añadir el secreto no reinicia el
Worker por sí solo:

```bash
npx wrangler deploy -c workers/wrangler.toml --keep-vars
```

## 4. Conectar el web con la función

Una línea en `src/contacto.js`, la constante `DESTINO_API`. Con la puesta:

```js
const DESTINO_API = 'https://velvet-contacto.taniaalgcuenc.workers.dev/';
```

Después, `npm run build` y volver a subir `dist`.

---

## EL REMITENTE, Y POR QUÉ NO ES EL TUYO

`workers/contacto.js` manda desde `onboarding@resend.dev`, no desde una dirección
tuya. Y no es descuido: Resend responde

> 403 · The velvetpaginas.workers.dev domain is not verified

a cualquier remitente de un dominio que no se haya verificado. Como el destino es
el correo de la cuenta, el mensaje llega igual de seguro; lo único que cambia es
qué pone en «de:».

**Para dejarlo en tu nombre** (gratis, unos 15 minutos):

1. En Resend → **Domains** → **Add Domain** → `velvetpaginas.pages.dev`.
2. Resend te dará un registro `TXT` y unos `MX`. Se ponen en Cloudflare →
   `velvetpaginas` → **DNS** → **Add record**.
3. Cuando Resend lo marque en verde, en `workers/contacto.js` se cambia `DESDE`
   por `'Velvet Paginas <contacto@velvetpaginas.pages.dev>'` y se vuelve a
   desplegar.

Aviso: `velvetpaginas.workers.dev` **no sirve** para esto, porque ese proyecto se
borró. El dominio que hay que verificar es `velvetpaginas.pages.dev`.

---

## LO QUE ESTO NO HACE

- **No guarda los mensajes.** Van del navegador a la función al correo. No hay
  base de datos de mensajes ni histórico.
- **No pide cuenta.** Nadie tiene que crear nada para escribirte.
- **No deja tu correo en la web.** En el código fuente de `/contacto/` no está.
  Se comprueba con `npm run revisa-contacto`.
- **No manda nada si salta la trampa de robots.** Campo invisible: si viene
  relleno se responde «enviado» y no se manda correo.

## SI ALGÚN DÍA NO LLEGA

No se rompe la página. Si a Cloudflare le pasa algo, o se acaba el mes de Resend,
o la clave se borra, la llamada falla y **el navegador abre el programa de correo
de quien escribe**, con el texto ya escrito. Es un plan B de verdad, no un error.

## DOS FALLOS QUE COSTARON TIEMPO, PARA NO REPETIRLOS

**1. `evento.env` no existe en el formato antiguo.** La primera versión usaba
`addEventListener('fetch', ...)` y leía la clave de ahí. Con la compatibilidad de
2026-09-26 eso llega `undefined`, así que el `|| {}` del código lo convertía en un
objeto vacío y el Worker creía que no tenía ninguna variable. Contestaba 503
diciendo que faltaba la clave cuando la clave estaba puesta, y el plan B
funcionaba, que es lo que lo hacía invisible.

Está en `export default { async fetch(peticion, env) }` a propósito. No se toca.

Y el diagnóstico que lo destapó mentía: decía `hayEnv: true` y `claves: []` en la
misma línea, porque un objeto vacío es «verdadero» en JavaScript. Un `|| {}` de
escondite justo el fallo que estaba buscado.

**2. El `LEEME` anterior mandaba a pegar el código en el panel.** Ese editor no
deja escribir, y su vista previa no es un campo de texto. Arriba está el camino
que sí funciona.
