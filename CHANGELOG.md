# Changelog

## 2026-09-26 · v2.11 — el formulario sale de la privacidad, y la comisión sale de las condiciones

Tres cambios de texto en las dos páginas fijas, y un test que se enteró.

### `site/privacidad.html` — fuera «Si nos escribes por el formulario»

Eran tres párrafos que explicaban la ruta del mensaje (navegador, Cloudflare,
servicio de envío, correo) y por qué la dirección de la autora no está en la
página. Se van los tres.

Lo que queda de la página son las siete secciones que de verdad afectan a quien
lee: lo que se guarda en su dispositivo, cookies, métricas, comentarios y
datos de otras lectoras, moderación, enlaces a otras páginas y sus derechos. La
sección de «Tus derechos» sigue enlazando a `/contacto/`, así que el sitio
sigue siendo la forma de escribir.

### `site/terminos.html` — fuera «Enlaces de afiliación»

> Algunas compras nos dan comisión. No cambia lo que cuesta el libro ni qué
> Recommendation te hacemos, y está marcado en cada enlace.

Fuera. Además dearse llevar una palabra en inglés dentro de una frase en
castellano, era la tercera vez que salía el mismo aviso en tres sitios
distintos: la ficha, la home y aquí. Los tres se han ido en el mismo día.

### El espacio que faltaba

La sección de «Sin spoilers» decía:

> Las fichas no incluyen**argumentos** de los capítulos ni escenas descritas.

`incluyenargumentos`, sin espacio. Llevaba ahí desde antes de v2.7 y no se
había visto porque se lee rápido. Ahora: «Las fichas no incluyen argumentos de
los capítulos…».

### El test que se enteró

`tools/revisa-contacto.mjs` comprobaba que la privacidad hablara del formulario,
buscando literalmente `Si nos escribes por el formulario`. Con la sección fuera,
la comprobación ha fallado —que es lo que tiene que hacer un test, y no volverse
verde en silencio porque el texto ya no está—.

Ahora mira otra cosa: que la privacidad siga diciendo dónde se guarda lo que
pones en tu estantería. Es la parte de la política que más le afecta a quien
lee, y no depende de que haya un formulario desplegado.

## 2026-09-26 · v2.10 — fuera el desplegable del formulario, y tres frases que sobraban

### El desplegable de «Qué es»

El formulario de contacto tenía un `<select>` con cinco opciones: corregir,
proponer, portada, filtro, otra. Quien escribe no lo rellenaba —es opcional, y
la primera opción ya es «corregir un dato»—, y quien lo recibía tampoco lo usaba
para contestar: lo que hacía falta era abrir el mensaje.

Se quitó. Y como el select estaba en cinco sitios, tocaron los cinco:

- `site/contacto.html`: fuera el `<label>` y el `<select>`.
- `src/contacto.js`: fuera `motivo` de los campos y de lo que se manda.
- `workers/contacto.js`: fuera el mapa `MOTIVOS` y el `motivo` del asunto.
- `tools/revisa-contacto.mjs`: la comprobación pasa a exigir que **no** esté, y
  el número de etiquetas baja de 5 a 4 a propósito.
- `tools/prueba-worker.mjs`: el asunto ya no lleva el motivo entre corchetes.

**El asunto del correo.** Era `[${motivo}] Velvet Páginas`, y `motivo` venía del
select. Sin él, el `|| 'otro'` del navegador y el `? … : 'otro'` de la función
habrían puesto `[otro]` —o `[Otra cosa]`— en todos los correos. Eso es peor que
no poner nada, porque parece una categoría cuando no lo es. Ahora es
`Mensaje para Velvet Páginas` en los dos sitios.

**Lo que sigue igual:** la trampa para robots, el `maxlength` de 3000, el aviso
de mensaje corto, la validación del correo, el límite de 10 segundos y la caída
al programa de correo si la función no responde. Nada de eso se ha tocado.

**Y el formulario sigue sin funcionar por su cuenta**, igual que antes. La
razón no ha cambiado y está escrita en `src/contacto.js:102-114`: `DESTINO_API`
es `/api/contacto`, que no existe en Cloudflare Pages. Hay que desplegar el
Worker de `workers/` y poner ahí la dirección que te dé Cloudflare. Mientras no,
cada envío cae al programa de correo de la lectora, que sí entrega pero depende
de que ella lo tenga configurado.

### «Se decide por lo que lee la gente, no por quién paga»

En la home, el bloque de «¿Conoces más títulos interesantes?». Fuera «no por
quién paga», que era media frase y la otra mitad tampoco era cierta
desde el 26 de septiembre: hay comisión de Amazon y ya no se dice. Queda
«Se decide por lo que lee la gente. Dime título y ISBN y, en cuanto pueda, lo
miro para añadirlo.»

### Las etiquetas: el texto de los votos

En v2.9 se quitó «Pulsa para sumar tu voto», pero se sustituyó por «Se ven las
10 últimas. **Pulsa una para sumar tu voto**». O sea, el texto se había quedado
dentro de la frase nueva. Ahora la línea es solo:

> Las etiquetas se mostrarán las 10 últimas que pongan las lectoras.

No se anuncia el voto porque no hay ninguno todavía. Invitar a algo que no
existe es la misma clase de fallo que decir «nivel consensusado por 7 lectoras»
con cero votos.

### De paso

`src/contacto.js` tenía un `haCustomer` en medio de un comentario, de una
palabra estropeada en una edición anterior. Ahora dice «ha perdido tiempo».

## 2026-09-26 · v2.9 — siete textos que sobraban en la ficha

Son cambios de texto, pero casi todos estaban allí para tapar un problema
anterior, y ese problema ya no existe. Verlos uno por uno:

### Los dos que inviteban a votar

En la ficha, debajo de las tres cajas de Spicy / Final / Escena, salía:

> Nivel de la editorial. Si lo has leído y te parece otro, vótalo y pasa a ser
> consensusado.

> Nadie ha dicho todavía cómo acaba. Si lo has leído, dilo.

Los dos han desaparecido. Los dos decían el mismo texto que ahora pone el bloque
de voto de más abajo, con el número al lado: cuántas lectoras hay, cuál va
ganando y cuánto falta para que el dato se confirme. La misma invitación dos
veces en la misma pantalla solo hacía que la ficha pareciera más vacía de lo que
está.

**El caso de «nadie ha fijado el nivel» se ha tenido que dejar con cuidado.**
Quitar su rama entera de golpe hacía que un libro con nivel de la editorial
dijera «Nadie ha fijado el nivel todavía», que es mentira: el nivel lo puso
alguien. Así que ahora ese texto solo sale cuando no hay nivel de verdad
(`level: null`), que es lo que dice. Son 114 de 117 libros, así que sigue
apareciendo, pero solo donde es cierto.

Lo que **no** se ha tocado: el texto de «Nivel consensusado por 7 lectoras,
media 3,4», el de «El nivel lo puso la autora de esta web» y el de «El final me
lo dijo la autora de esta web». Esos dicen de dónde sale el dato, que es otra
cosa, y esa sí es información que no sale en ningún otro sitio.

### El aviso de la comisión de Amazon

Fuera, completo:

> Si compras desde aquí, Amazon me paga una comisión y a ti no te cuesta nada. No
> cambia qué libros están en el catálogo ni el orden en que salen: eso lo deciden
> los filtros.

El mecanismo de afiliado **sigue igual**: el `?tag=` se sigue poniendo en los
enlaces de Amazon y los botones siguen con `rel="nofollow noopener sponsored"`.
Lo que se quitó es el párrafo que lo explicaba. `comprueba-comision.mjs` no se
enteró, porque mira la etiqueta en los enlaces y no el texto que la rodeaba.

Se pueden borrar también `isAffiliate()` y `hayPago()`, que se habían quedado
sin usar: existían solo para decidir si ese párrafo se pintaba.

### «Aclarado para el filtro, no de marketing»

Este no era de la ficha. Era la `gloss` del trope **High heat** en
`data/taxonomy.json`, y salía en la sección Tropes de cada ficha, en el glosario,
en la página `/trope/high-heat/`, en los `title=` de los botones y en la
metadescripción de esa página.

La glosa era una nota de trabajo, no una definición. Ahora es:

> La escena explícita forma parte de la trama y se mantiene durante el libro. No
> es un episodio suelto ni un trámite antes del final.

Borrarla sin más habría roto la metadescripción de `/trope/high-heat/`, que se
arma con `${claro}: ${t.gloss} …`, y el FAQ de la misma página, que usa la glosa
como respuesta. Como sigue habiendo glosa, esas dos cosas siguen en pie y
`validate.mjs:135` sigue vigilando que ningún trope se quede sin explicación.

### Las etiquetas de las lectoras

Tres cosas, y una era un bug pequeño:

- **El título ya era «Etiquetas de las lectoras».** No se ha tocado.
- **El ejemplo del placeholder ha cambiado.** Era `«me hizo llorar», «no lo
  dejes para el final»…`. Lo segundo estaba de paso, porque es un consejo de
  lectura, no una etiqueta. Ahora es `«me hizo llorar», «me encantó»…`.
  Sigue sin caber «me enamoró del personaje principal»: son 30 letras y el campo
  tiene `maxLength = 24`, así que se cortaría al copiarlo. Ponerlo en un ejemplo
  que no se puede pegar es peor que no ponerlo.
- **Se ven las 10 últimas.** Antes la consulta era `order=created_at&limit=24`:
  las 24 **más antiguas**, y luego se reordenaban por número de votos. O sea, la
  lista no era ni lo más nuevo ni lo más votado, y no decía cuál de las dos
  cosas era. Ahora es `order=created_at.desc&limit=10` y sin reordenar. Los votos
  siguen apareciendo al lado de cada etiqueta.
- **«Pulsa para sumar tu voto»** era texto de más: la nota de las 10 últimas
  ocupa su sitio y la de los votos, también. Ahora la línea dice las dos cosas.

### El spoiler

> Es spoiler: quedará oculto hasta que alguien lo enseñe
> → Es spoiler: quedará oculto y se podrá ver si quieres saberlo.

El cambio va más allá de la redacción. El botón del comentario se llama
«Enséñamelo» y lo pulsa quien quiera, en su pantalla. El texto anterior
sugería que hacía falta que **otra persona** destapara el comentario, y eso no es
lo que pasa: la protección es real —el texto no existe en el DOM hasta que se
pulsa, no está detrás de un velo— pero la decisión es de quien lee.

## 2026-09-26 · v2.8 — el bloque de voto: se entienda, y que no borre lo que ya habías voted

### Lo que le pasaba a una lectora

En la ficha de cada libro, a la derecha, hay tres grupos de botones para decir
cuál es el nivel de spicy, si las escenas se describen y cómo acaba. Al pulsar
cualquiera de ellos salía inmediatamente:

> Guardado. Gracias por dejarlo más claro.

Que es un problema por dos razones a la vez.

La primera es lo que se veía. Los botones de los finales decían **Feliz**,
**Bien** y **Abierto**. Tres palabras que, sueltas, no significan nada: una
lectora que no sepa qué es un HFN no puede votarlo, y con «Bien» no hay forma de
saber si se está diciendo que termina bien de verdad o solo que no hay muerte
de nadie.

La segunda es lo que no se veía, y es peor.

### El fallo: corregir un dato borraba los otros dos

El bloque guardaba el voto entero cada vez que se pulsaba un botón: borraba lo
que tenías y volvía a escribir los tres campos. Pero al abrir la ficha, el
estado arrancaba **vacío**, porque no se recuperaba el voto anterior. O sea:

1. Votas nivel 3, «Se describe» y «Feliz». Se guarda `{3, on-the-page, HEA}`.
2. Vuelves a la ficha otro día. Los tres grupos salen en blanco.
3. Pulsas «Abierto» para corregir solo el final.
4. Se guarda `{null, null, OPEN}`: **tus votos de nivel y de escena desaparecen.**

Y como al volver salían en blanco, no había forma de enterarse. El dato que
alimenta el filtro de nivel y el de «cómo acaba» se estaba borrando solo, en
silencio, cada vez que alguien corregía un final.

### Qué se ha hecho

**Los botones se explican solos.** Los tres grupos se llaman «Nivel de spicy»,
«Escena erótica» y «Tipo de final», y cada opción es una etiqueta de dos
nivios: la frase en castellano arriba y el término debajo, que es el que se usa
al filtrar y hay que reconocer. Debajo del grupo aparece la explicación de lo que
has marcado.

La explicación **se escribe siempre, no solo en el `title`**. Es la decisión que
más importa aquí: un `title` no sale en táctil, y esta web se usa en el móvil. Es
la misma razón por la que `.tag2` existe en `src/styles.css` («se muestra
siempre, sin depender de que alguien pase el ratón por encima») y por la que los
botones de género del catálogo ya la usaban. Los de voto, no. Ahora sí.

Las etiquetas ya no están escritas a mano en `community.js`. Salen de
`data/taxonomy.json`, que es de donde salen las del glosario y las de cada
página de final. La primera versión llevaba su propia copia —«Feliz», «Bien»,
«Abierto»— y por eso era tan poco aclaratoria.

La glosa de HFN también se ha reescrito. Decía «Happily Not After: hay futuro y
termina bien…», que empieza por el término inglés y se lee como «no hay final
feliz», que es justo la confusión que había que evitar. Ahora empieza por lo que
importa («no es un final triste») y el origen del nombre va al final.

**Hay un botón y es «Guardar voto».** Los botones solo seleccionan. El botón
guarda una vez, con un `DELETE` y un `POST`. Si tocas algo después de guardar,
sale «Tienes cambios sin guardar» y el botón se vuelve a encender.

**Volver a la ficha ya no borra nada.** Lo que esta lectora tiene voted se lee de
`localStorage`, no de la base de datos. Es a propósito: pedir la sesión anónima
al abrir una ficha crearía una fila en `auth.users` por cada visita, que es lo
que avisa la documentación de Supabase y lo que vació `spice_votes` en
septiembre (`tools/arreglar-votos.sql`). El voto de la base sigue contando; esto
solo es para no mandar en blanco lo que ya estaba.

**Y se puede retirar un voto**, deseleccionando los tres y guardando. Antes no se
podía, y es lo que se rompió al arreglar lo otro: el botón se apaga cuando no hay
nada *nuevo*, no cuando no hay nada marcado.

**Cada grupo dice si eso ya sale en la ficha y cuánto falta.** Antes la página
prometía «con cuatro votos ya sale la media» y no enseñaba ni un solo recuento.
Sale el número de lectoras, cuál va ganando y cuánto falta para el umbral. Si el
valor lo puso la autora de esta web, avisa de eso en vez de prometer un consenso
que `tools/consenso.mjs` no va a pisar nunca.

El recuento **deduplica por `user_id`**, igual que `contar()` en
`tools/consenso.mjs`. Si no, la página podía decir «5 lectoras de acuerdo» y el
consenso sacar 4, y el mismo número en dos sitios según cuándo se mire.

### Los umbrales estaban en tres sitios

Estaban en `consenso.mjs`, en el texto que se le promete a la lectora y ahora
también en el bloque de voto. Si se cambian en uno solo, la página cuenta una cosa
y el consenso saca otra. Están ahora en `site.config.json`, con la razón de cada
número en la cabecera de `tools/consenso.mjs`, que es donde estaba la
explicación buena.

### Cómo se ha comprobado

`tools/prueba-votos.mjs` carga el `src/community.js` de verdad en un `vm` con un
`fetch` falso y le deja pulsar los botones. Veintiocho comprobaciones. Se leen las
etiquetas y los umbrales del HTML que genera el build, no de una lista escrita a
mano, así que si mañana cambia el nombre de un grupo o de una opción, la prueba
se entera.

Lo importante es que cubre el fallo del principio: marca nivel, escena y final,
vuelve a montar el bloque como si fuera una segunda visita, cambia **solo** el
final y comprueba que el nivel y la escena siguen ahí.

`npm run build` encadena la prueba, así que no se puede desplegar con eso roto.

### Lo que se deja fuera

El glosario («Cómo acaba») sigue enseñando los finales como `HEA`, `HFN` y
`Abierto`, sin la frase debajo, mientras que «La escena» sí usa el formato de dos
niveles. Es la misma inconsistencia que se acaba de arreglar en los botones de
voto, y está en `build.mjs:1448`: el grupo de los finales pasa `label: h.es` en
vez de `label: h.plain, term: h.es`. No se ha tocado en esta versión.

## 2026-09-26 · v2.7 — filtros que no se acumulan, y que te escriban sin saber tu correo

### Los tres filtros ahora son excluyentes

Antes se acumulaban. Pulsabas nivel de spicy, luego un género, y te salía la
combinación de las dos cosas: cero libros, o cuatro, según. El de «cómo acaba»
era un enlace que se llevaba por delante lo que hubiera puesto, y encima llevaba
a una página que no tenía ningún libro.

Ahora los tres grupos son excluyentes entre sí. Pulsas uno y se enciende ese.
Pulsas otro y el primero se apaga. Si vuelves a pulsar el mismo, se apaga. El
botón de «Todos» del nivel es el estado de «sin filtro de nivel», y por eso no se
apaga a sí mismo.

La búsqueda de texto no cuenta: no es un botón, es escribir, y escribir «mafia»
mientras se mira un filtro es lo más normal del mundo.

**Cómo se ha comprobado.** `tools/prueba-filtros.mjs` carga el `src/app.js` de
verdad en un `vm` con un `document` falso, lee los botones del HTML que genera el
build (no de una lista escrita a mano) y los pulsa. Veinticuatro comprobaciones.
Lo importante es *cómo* se ha comprobado, que es la parte que se ha hecho mal
tres veces en este proyecto: **no** se ha copiado la lógica del filtro en el
comprobador. Copiarla y comprobarla es comprobar la copia, y la copia siempre
funciona. Aquí se carga el fichero que se sube y se le deja pulsar los botones.

Eso salió: la primera vez que se ejecutó, `activar()` decía `filtros` donde
decía `filters`, y el filtro no funcionaba. Con `node --check` no se ve, porque
`filtros` es un nombre perfectamente válido hasta que se usa.

`npm run build` encadena la prueba, así que no se puede desplegar con eso roto.

### Los comentarios tuyos fuera

`npm run seed` publicaba nueve comentarios con el nombre de la autora, escritos
por el propio script. Salían en nueve libros, uno de ellos con velo de spoiler.

**Están en la base y no se pueden borrar desde el script.** La seguridad de la
base no deja que una sesión anónima borre comentarios de otra sesión. Y aquí hay
un fallo que ya estaba: `seed.mjs --clean` imprimía

> Borrados 9 comentarios

y no borraba ninguno. Un `DELETE` que no tiene permiso no da error: Supabase
responde que no había nada que borrar, que es lo mismo que responder que sí. El
script contaba la llamada, no el resultado. O sea, verificaba lo fácil y daba
por buena la parte difícil.

Arreglado en los dos sitios: `borrar-comentarios.mjs` y `seed.mjs --clean` borran
y **después vuelven a leer la tabla** y dicen si queda algo. Con lo que hay ahora
dicen que quedan nueve, y dan la línea para borrarlos a mano.

Además, la semilla ya no publica comentarios. Están guardados en el fichero
como nueve textos, sin publicar, con el motivo escrito: poner el nombre de
alguien debajo de un texto que no ha escrito es justo lo que en un catálogo no
puede pasar.

### El formulario de contacto

Antes la página de contacto llevaba el correo escrito arriba, en letras. Lo
quería así: que te escriban sin que lo lean. Es lo más tonto que se puede hacer,
porque el correo en una página es el primer sitio donde se mira para escribir.

Ahora hay un formulario de verdad, en `site/contacto.html`, con su propio
script. El correo de destino **no está en la web en ningún sitio**. Va a una
función de Cloudflare, que es donde vive de verdad, y de ahí al correo.

`tools/revisa-contacto.mjs` recorre `dist` entero y comprueba que el correo no
sale en ningún fichero. Dieciocho comprobaciones. Probado rompiéndolo: con el
correo metido en la página, da código 1 y dice en qué fichero está.

**Un plan B que no es un plan B de mentira.** Si la función no está, o no hay
clave de envío, o se cae, el formulario **abre el programa de correo de la
lectora con el texto ya escrito**. Se sigue perdiendo tu correo, el mensaje se
entrega, y la página no se rompe nunca. Hay un límite de diez segundos para que
nadie se quede mirando una pantalla.

Instrucciones para montarlo: `workers/LEEME.md`. Son dos pasos, y el primero ya
solo sirve por el camino largo.

### Los textos

- «Algo corto para una noche» → «Algo para leer en poco tiempo», y su frase
  («Para leer del tirón mañana en el tren. Que no me cambie la vida.») fuera.
- «Sorpréndeme con alguien que no haya leído. Gente de aquí, y también autoras
  que se están haciendo viral.» → solo la primera frase.
- «Erótico de verdad, no una excusa para que no haya argumento. Y que el
  argumento aguante.» → «A temperatura alta. De los que no se leen con la puerta
  cerrada.»
- «Morally grey sin que parezca un ejército de enemigos sin motivo.» → fuera.
- «Es un trope con aviso: la edad importa y la ficha no siempre la deja clara.» →
  fuera del glosario.
- «Uno arisca» → «Uno arisco».
- El bloque entero de las páginas de final vacío (siete frases) → una.
- «Lo que todavía no sabemos» ya no enumera los campos que faltan. Eran cinco
  cosas y solo una puede ser la que le interesa a quien está mirando. Las otras
  cuatro son ruido, y el ruido hace que la quinta no se lea.
- La sección de la lectora ya no lleva el «Sin cuenta, sin registro y sin nombre
  real…» ni el subtítulo «Comentarios». Se queda en «Lo que dicen las lectoras».
- El campo de escribir dice «Cuéntanos lo que quieras del libro. Si hay spoiler
  márcalo abajo.»
- El placeholder de la estantería: Quitar filtros sigue ahí.
- El aviso de contenido solo sale si el libro tiene alguno. Los otros dos estados
  fuera: un recuadro que dice «no lo sabemos» en 91 de 117 fichas es un recuadro
  en el 77 por ciento de las fichas, y a partir de ahí deja de ser una
  advertencia y pasa a ser el ruido de fondo.
- «Por confirmar por confirmar» salía en las 117 tarjetas del catálogo, porque
  el propio final ya se llama «Por confirmar» y le añadía otra vez.

### El candado que faltaba, y el que mentía

`npm run comentarios` recorre las 243 páginas de `dist` y mira el cuerpo
visible. Va encadenado en el build después de `check-links`, que con el
comentario dentro decía «Todo cuadra».

`revisar-promesas.mjs` hacía `fetch` a `localhost:4321`. Al encadenarlo en el
build se rompió, porque el build no arranca ningún servidor: el candado solo se
ejecutaba de verdad cuando ya había alguien mirando, que es cuando no hace
falta. Ahora lee `dist`.

Con lo que nunca debieron estar juntos: `sacar-comentarios.mjs --mover` —ya no
existe, y `cambia-lineas.mjs`—, `quita-frase.mjs`, `vibas.mjs` (cambia una vibra
por identificador, que no lleva acentos), `borrar-comentarios.mjs`,
`ver-comentarios.mjs`, `revisa-contacto.mjs`, `prueba-filtros.mjs`.

### Los tres finales

Los tres que faltaban, de los que ella había leído:

| Libro | Final | Lo dice |
|---|---|---|
| Cláusula de Convivencia | HEA | la autora de esta web |
| Cimientos del Deseo | HEA | la autora de esta web |
| Culpa Nuestra | OPEN | la autora de esta web |

**La diferencia que no era obvia.** «Final feliz» y «termina bien» no son lo mismo:

- **Final feliz (HEA)**: todo el mundo acaba bien. La pareja junta, la familia
  recompuesta, nadie muere, nadie pierde nada importante. El «y fueron felices».
- **Termina bien (HFN)**: los protagonistas se quedan juntos y están bien, pero
  no todo se arregla. Alguien sigue con un problema, alguien sigue sin hablar con
  alguien. La historia de amor se resuelve; el mundo no queda como nuevo.

Se puso primero como «termina bien», que es lo que significa «acaba bien», y se
corrigió a final feliz por ella. La diferencia está en el glosario, donde ya
estaba, pero en la ficha de un libro no se ven los dos términos si no se busca.

**Y el texto de la ficha, que mentía.** Con un final puesto, la ficha decía «El
final lo declaró la editorial». Con estos tres, eso quería decir que lo había
dicho Penguin. Y no es un error que se note: el texto es pequeño y gris, y quien lo
lee ya ha visto el final. Ahora hay tres textos según de dónde venga:

- lo confirman varias lectoras → «lo confirmaron N de M lectoras»
- lo dice la autora de esta web → «me lo dijo la autora de esta web, no la editorial»
- ningún dato de origen → «lo declaró la editorial»

El `hea` se queda en `verify` aunque el libro ya tenga final. Que lo diga la
dueña de la web no lo vuelve cierto, solo lo vuelve dicho por alguien. Lo que lo
confirma es que lo lean las lectoras, y en cada ficha hay un botón para el final.

**Otro bug, y otra vez lo encontró la prueba.** Los botones de final llevaban
`data-hea="Abierto"` y `data-hea="Por confirmar"`, porque cogían el nombre legible
en vez del identificador. El catálogo guarda `OPEN` y `UNKNOWN`. O sea que dos de
los cuatro botones se pulsaban y no filtraban nada, en silencio: un botón que no
hace nada no da error. Lo vio `prueba-filtros.mjs` al comparar cuántos libros
salen con cada final. Ahora llevan el identificador.

Lo mismo con los títulos de las páginas, que ya no dicen «vacía»: «Final feliz (2)»
y «Final abierto (1)».

`que-acabe-bien` y `pausa-entre-dos` tienen 2 libros cada una y el mínimo para
indexar es 3, así que los dos atajos siguen sin salir en la portada. En cuanto
confirme un final más, aparecen solos.

### Los textos que dijo ella el 26 por la tarde

- «Dos personas lo más opuestas posible… (o por eso) seETIMEructu.» → la última
  frase era texto corrupto, de los que no rompen el JSON ni dan error de
  sintaxis: sencillamente quedan escritos. Ahora es «…y a pesar de eso (o por
  eso) acaba importa más de lo que Tennessee Williams creía». Él lo escribió al
  revés, y aquí está bien.
- Enemies to lovers: «Se detestan o desconfían el uno del otro y todo va girando
  hasta acabar en otra cosa.»
- «Algo para leer en poco tiempo» / «Lectura corta.»
- «Erótico» / «A temperatura alta.»

Los trope y las vibras se cambian con `node tools/pon-gloss.mjs` y
`node tools/vibas.mjs`. No editando el JSON a mano: los dos comprueban que la
entrada existe y que el JSON sigue válido antes de escribir, y el texto se pasa
como argumento. `barrer` no pilla «seETIMEructu» porque busca alfabetos ajenos, no
texto estropeado dentro del castellano.

### El nivel del Clan Z

Los cuatro que no lo tenían, a 4: Lagos, Alex, Oscar y Beni. Zarco se queda en 5,
que viene de la sinopsis y es dato de otra persona.

Con eso el nivel pasa de 30 a 34 de 117.

**Y un texto que mentía.** Con nivel puesto y sin votos, la ficha decía «Nadie ha
fijado el nivel todavía», justo debajo del número que sí estaba. Con treinta
libros en esa situación, treinta libros que decían que su nivel no lo había fijado
nadie. Ahora hay cuatro textos según de dónde venga el número: consensusado por
lectoras, de la editorial, puesto por la autora de esta web, o sin nivel.

Igual que el del final: la contradicción estaba en el peor sitio, porque el
número se ve y el texto se lee, y desde ahí no hay forma de arreglarlo.

### El identificador de afiliado de Amazon

`taniaalgarra-21`, activado el 26 de septiembre de 2026. Con esto los **117
libros** tienen enlace de compra, y no solo los 43 que tenían ASIN: los que no lo
tienen reciben una búsqueda por ISBN, o por título y autora si no hay ISBN.

El bloque de compra va al final de la ficha, separado, con la nota de que hay
comisión: «Si compras desde aquí, Amazon me paga una comisión y a ti no te cuesta
nada. No cambia qué libros están en el catálogo ni el orden en que salen: eso lo
deciden los filtros.» Esa frase estaba escrita desde el principio, con
`affiliate.enabled` en `false`, y ahora por fin es verdad.

**Y casi se mete comisión donde no toca.** Al activarlo, cuatro enlaces a
`amazon.com` se quedaron sin etiqueta, en el bloque «De dónde salen estos datos».
Se llegó a «arreglarlos», y estaban bien como estaban: ese bloque es donde la
lectora mira de dónde sale lo que le estás contando, y un enlace con comisión ahí
no es una recomendación, es una cita que cobra. Habría puesto la comisión en
cuatro sitios donde no le toca.

Es más difícil de ver que el error contrario, que es el que se nota a simple
vista. Por eso `tools/comprueba-comision.mjs` mira las dos cosas: que ninguna
etiqueta se escape del bloque de compra, y que ninguna entre en el de fuentes. Va
encadenado en el build. Probado metiendo el tag a mano en un enlace de fuentes:
da código 1 y señala el fichero.

La primera versión de esa comprobación daba ocho falsos positivos, porque miraba
si el bloque de fuentes existía antes que el de compra, que es verdad en las 117
fichas, en vez de mirar dónde caía el enlace.

### Lo que sigue igual

243 páginas, 26402 referencias, todo cuadra. Ninguna página enseña texto de
programación. `dist/_headers` intacto, comprobado. La promesa de la portada se
sostiene.

### Lo que falta y solo puede hacer falta ella

**Los nueve comentarios** con su nombre. Siguen en la base. `npm run seed --clean`
lo intentaba y mentía, y está arreglado, pero la seguridad de la base no deja que
una sesión borre comentarios de otra. Ahora hay `node tools/sql-borrar-comentarios.mjs`,
que lee la tabla, separa los que hay que borrar de los que no por la hora, y
escribe el SQL con los identificadores concretos. El suyo no lo toca: es el de
Lagos, y sale como «hace 14 h». Los comentarios que escriba de aquí en adelante
tampoco: el corte está puesto a las 09:00 del 26 de septiembre, que son las 07:00
UTC, que es como los guarda Supabase.

Con eso la semilla ya no vuelve a crearlos.

**El Worker del formulario.** Quince minutos en Cloudflare, en `workers/LEEME.md`.
Hasta que se monte, el formulario funciona por el camino largo: abre el programa
de correo de quien escribe con el texto puesto.

**El `affiliate.tag` de Amazon.** Ya está: `taniaalgarra-21`. La web que hay que
declarar en el programa de afiliados es `https://velvetpaginas.pages.dev`, y esa
dirección no se puede cambiar después: Cloudflare da el subdominio al crear el
proyecto y no hay forma de pasarlo a un dominio propio sin montar otro.

**111 libros sin nivel confirmado y 114 sin final.** Ninguna de las dos cosas se
rellena a suposición.

## 2026-09-26 · v2.6 — un bloque de notas de programación estaba en la portada

### El fallo

En la portada, entre el título y los botones, se veían treinta y dos líneas de
notas internas sobre por qué se había quitado la promesa de los filtros de aviso.
En las ciento diecisiete fichas de libro, treinta y siete líneas más sobre los
tres estados del aviso de contenido.

Estaban ahí porque el cuerpo de cada página se construye con una plantilla de
texto, que va entre acentos graves, y **todo lo que está dentro de una plantilla
es texto**. Un `/*` ahí no abre un comentario: es una barra y un asterisco, y se
imprime. Los comentarios se pueden escribir donde uno quiere, menos ahí.

### Por qué no lo pilló nada

Es el tercer fallo de la misma familia en dos días, después del `<id>/` que
salió como etiqueta sin cerrar. Los tres son lo mismo: escribir algo pensado
para el código en un sitio donde sale para la web.

- El comprobador de sintaxis no lo pilla: el fichero es JavaScript válido.
- El barrido de basura no lo pilla: busca alfabetos ajenos y JSON roto, no estilo.
- El comprobador de enlaces no lo pilla: mira que las etiquetas cuadren, y un
  comentario sin etiquetas está perfectamente cuadrado. **Con el comentario
  puesto, `check-links` decía «Todo cuadra».**

Es el patrón de siempre: una comprobación que verifica lo fácil y aprueba la
parte difícil.

### Lo que se ha hecho

**`npm run comentarios`** — `tools/comprueba-comentarios-publicados.mjs`. Recorre
las 243 páginas de `dist` y mira el cuerpo visible, con los scripts y los estilos
fuera a propósito. Busca palabras de JavaScript, una flecha, el asterisco de
continuación y el cierre del bloque. Va encadenado en `npm run build` después de
`check-links`, así que el sitio no se puede subir con esto dentro.

Probado rompiendo el sitio: con el comentario puesto da código 1 y señala
`index.html`; sin él, código 0.

**`tools/sacar-comentarios.mjs`** — solo dice dónde, ya no mueve nada. Antes
tenía un `--mover` que se probó y que borró ocho líneas de código de verdad (la
lista de libros relacionados y la de fuentes): compilaba casi y reventaba al
pedir cualquier ficha. También se comía trece líneas de `dist/_headers`,
incluida la clave de seguridad, porque dentro de esa plantilla hay una línea que
es `/assets/*` y otra que es `/manifest.webmanifest`, y las dos parecen la
apertura de un comentario. Un heurístico que se come la cabecera de un fichero de
seguridad no se deja solo con que se le añada un flag. Ahora el bloque se descarta
si menos de la mitad de sus líneas empiezan por asterisco, que es lo que
distingue un comentario de una cabecera.

**Los tres bloques** fuera de las plantillas, antes de `function bookPage`, que
es donde siempre son comentarios de verdad. Movidos con `tools/mover-avisos.mjs`,
que va con números de línea exactos y comprueba antes y después que el fichero
sigue teniendo las mismas líneas.

### Los dos textos

- La portada: «Filtra por nivel de spicy, trope, género o por qué te apetece.
  Organiza tu estantería como quieras y aporta lo que te apetezca.» Se quitó
  «cómo acaba» porque de momento no tiene libros. También se había perdido al
  sacar el comentario, que se había llevado la frase por delante.
- El recuadro de los 91 libros sin avisos: «Si lo has leído, dínoslo, por favor.»
  Antes eran dos frases y media explicando que no lo sabemos, que no es lo mismo
  que no tenerlos, y que por eso no pone que no tenga ninguno. Todo eso era
  verdad y no hacía falta estar escrito.

### Lo que sigue igual

`dist/_headers` está intacto, comprobado. 243 páginas, 26402 referencias, todo
cuadra. La promesa de la portada se sostiene: spicy y trope tienen libros, y
«cómo acaba» sigue existiendo aunque ya no se nombre.

## 2026-09-25 · v2.3 — las portadas que no se veían

### El fallo

Las 26 fichas con portada piden la imagen a una ruta que no existe. En
`data/books.json` las rutas se escriben sin barra inicial
(`assets/covers/...`), y eso funciona en la portada, donde la base es `/`, pero
en una ficha, que vive en `/libro/<id>/`, significa pedir
`/libro/<id>/assets/...`. Cuatro 404 por imagen —los tres candidatos del
`srcset` más el `src`— y veinticuatro por ficha. La web no era lenta: estaba
pidiendo imágenes que no existen.

**Por qué no lo detectó el comprobador de enlaces.** Dos motivos, y los dos
importan por separado:

- `targetExists()` devolvía `true` sin comprobar nada cuando la ruta era
  relativa, con un comentario que decía que se comprobaba «en la página que la
  contiene». No se comprobaba en ninguna parte.
- Nunca miraba los atributos `srcset`, que es donde viven casi todas las rutas
  de imagen. Solo buscaba `href` y `src`.

Y `url()` concatenaba sin asegurar la barra, así que el JSON-LD salía como
`https://velvetpages.esassets/...`.

**Arreglo.** Una normalización en un solo sitio (`assetUrl`), aplicada al
generar, en vez de corregir el JSON a mano: así ningún libro futuro puede
volver a traerla mal. El comprobador ahora resuelve con la misma semántica que
un navegador, contra la URL de la página, y mira también los `srcset`.
Referencias comprobadas: de 9537 a 11010.

### Idioma

Cuatro palabras en inglés dentro de texto en castellano, en `/contacto/`:
`equally`, `honestly`, `affected`, y un `sueleirsearse`. El validador revisa
ahora los ficheros de `site/` y avisa. Es aviso y no error, a propósito: no
quiero que un build se caiga por una palabra, pero sí que no pase inadvertida.

Correo de contacto: `hola@velvetpages.es` → `taniaalgcuenc@gmail.com`.

Se elimina la sección «Lo que no hago». Es una decisión de la autora y es
legítima: una declaración de=no-haces es marketing, y esta web no lo quiere.

### Enlaces de compra

Mecanismo montado y **dormido**: con `affiliate.enabled` en `false` no se pinta
nada, así que no hay ni un enlace a Amazon en el sitio.

Si algún día se activa, el bloque va al final de la ficha, separado y después
de todo lo que se sabe del libro, nunca dentro de la sinopsis. La nota de
comisión va dentro del propio bloque, que es donde menos pesa y donde la lee
quien va a pulsar. El orden de los filtros no depende de nada de esto.

Comprobado en los dos estados: apagado no renderiza; encendido pone la
etiqueta en los enlaces que ya existían y crea uno de búsqueda por ISBN en las
20 fichas que tienen ISBN.

### Moderación

La página decía «ese correo no está en la lista de administradores» y ahí se
acababa. Ahora la propia pantalla explica los dos pasos, con los nombres de los
botones, y el mensaje de error distingue entre contraseña mala y cuenta sin
crear —que es el caso real de quien entra por primera vez—.

`tools/activar-admin.sql` deja el mismo paso en SQL por si se prefiere.

## 2026-09-25 · v2 — reescritura como generador estático

### Por qué

La versión anterior era un único `index.html` con el catálogo dentro de un array
de JavaScript. Eso hacía tres cosas que limitaban el crecimiento:

- **Nada era indexable.** Google ejecutaba el JS y leía una página casi vacía.
  Sin URLs por libro, sin canonical, sin datos estructurados, sin sitemap.
- **Cuatro fuentes de verdad** para el catálogo, fusionadas comparando prefijos
  de título. «Marfil» y «Marfil (En marfil #1)» colisionaban por casualidad.
- **El nivel de spicy inventado.** La línea 174 asignaba un 3 a todo libro sin
  nivel conocido, lo que contradecía la propia regla `noInventedData` del JSON.

### Qué hay ahora

**Datos**
- `data/books.json` como fuente de verdad única: 26 libros, migrados de los tres
  catálogos anteriores sin perder ni añadir información.
- `data/authors.json`, `data/taxonomy.json` (9 géneros, 41 tropes, 10 avisos de
  contenido, HEA y tipo de escena, todo con glosa) y `data/vibes.json`.
- Separados `genres` y `tropes`, que antes iban mezclados en el mismo array.
- El nivel de spicy lleva `source`, `votes`, `mean` y `conflict`. Cuando dos
  fuentes discrepan, el libro se marca y la web lo enseña como «en disputa».
- Nuevo campo `door`: a puerta cerrada, fade to black o en página. El número solo
  miente sin ese dato.
- `hea` con cuatro valores: HEA, HFN, abierto y por confirmar.
- `verify` por libro: qué campos están sin documentar. `npm run validate` lo
  resume y el build falla si algún dato obligatorio es inventado.

**Portadas**
- 22 de 26 portadas generadas en 240/480/960 WebP y servidas en local.
- Se acabaron OpenLibrary y el endpoint muerto de Amazon en tiempo de carga: se
  descargan una vez en el build y la web ya no depende de ningún servidor externo.
- Descartadas automáticamente las de menos de 240×340 px, que eran el «no
  disponible» de la API.
- 4 libros sin portada utilizable: `pideme-lo-que-quieras` (175×263),
  `hasta-que-nos-quedemos-sin-estrellas`, `el-tiempo-que-tuvimos` y
  `el-desafio-de-la-bestia` (1×1). Necesitan la imagen buena.
- Iconos regenerados desde los SVG de marca: de 1,5 MB a entre 788 B y 11 KB.

**Sitio**
- 126 páginas estáticas: portada, 26 fichas, todos los libros, 16 autoras, 9
  géneros, 41 tropes, 4 finales, 5 niveles de spicy, 14 atajos, glosario,
  niveles, privacidad, condiciones, quién soy, contacto, portadas y 404.
- Las tarjetas se renderizan en el HTML. Google ya lee los libros.
- JSON-LD `Book`, `ItemList`, `BreadcrumbList`, `Person` y `FAQPage`, más
  `SearchAction` en la portada.
- Imagen social de 1200×630 por libro, generada con sharp.
- `sitemap.xml` con `lastmod` real y `robots.txt`.
- Páginas de taxonomía por debajo de 3 libros marcadas `noindex` para no
  fabricar contenido fino.

**Producto**
- Estados: por leer, leyendo, leído, favorito y lo dejé. Antes solo había
  favoritos y un contador.
- Notas privadas por libro, con marca de spoiler y botón de revelar.
- Etiquetas propias por libro.
- Exportar la estantería a un fichero JSON.
- Buscador tolerante a acentos y a errores, con filtros de spicy, género y
  texto, sincronizados con la URL para poder compartir una búsqueda.
- El filtro «Sin consensusar» funciona: antes devolvía siempre cero resultados
  por comparar contra `Number('unknown')`.
- Glosario con 41 tropos explicados, cada uno enlazado desde las fichas.

**Instalable**
- `manifest.webmanifest` con iconos maskable y accesos directos.
- Service worker: red primero en navegación, caché primero en assets con hash,
  stale-while-revalidate en el catálogo. Funciona sin conexión.
- Aviso de instalación en Android y en iOS.

**Peso**
- CSS 41 KB, JS 29 KB, sin una sola dependencia en el navegador. Antes: Tailwind
  por CDN, Lucide por unpkg y dos sistemas de render duplicados, uno de ellos con
  `innerHTML` e interpolación cruda.
- Añadido `tools/check-links.mjs`: 7191 referencias comprobadas en 127 ficheros,
  incluidos JSON-LD, `alt` de imágenes y enlaces del sitemap.

### Neutralidad

Quitada la sección hero «Autora destacada», el `featured` en los libros de Tania
Algarra y el botón de compra que solo aparecía en sus fichas. Ahora sus libros
se comportan igual que los de cualquier otra: mismos botones, mismos filtros,
mismo trato. Su nombre queda en el pie y en `/quien-soy/`, donde explica por qué.

### Archivos antiguos

Borrados `index.html`, `Velvet_Pages_Catalogo_Editorial.json` y
`Velvet_Pages_Base_Datos_Verificada.json`. Su contenido ya estaba volcado en
`data/books.json` y ningún script los leía. El build sigue generando las mismas
páginas y el comprobador de enlaces sigue limpio.

---

## 2026-09-25 · v2.1 — iconos, marca y lenguaje claro

### Iconos: era un error mío

La marca buena era `assets/icons/velvet.png` — el monograma **VP** con el perfil
de mujer, el libro abierto y el corazón. Se había sustituido por un SVG genérico
con una V en un círculo dorado, y además el emblema personal de la autora
(`favicon.png`, el **TA**) se usaba como si fuera el logo de la web. Las dos
cosas mal.

- Nuevo `tools/brand.mjs`, que genera la iconografía desde el original sin
  redibujar nada: mide dónde está cada elemento de la marca y decide los
  recortes.
- La detección de regiones cuenta píxeles por fila y por columna en vez de
  buscar el primer y el último píxel: la marca tiene un par de píxeles sueltos
  por el ruido del PNG que estiraban el recorte hasta el borde de la imagen.
- Toda la iconografía sale del **círculo entero**, sin recortes. Se probaron dos
  alternativas y las dos fallaban: recortar el emblema a cuadrado metía el texto
  del lockup en la imagen, y montarlo sobre un color plano dejaba una costura
  visible porque el interior del círculo tiene su propio degradado. El círculo
  completo se lee bien a 32 px.
- Eliminado el favicon SVG. Un SVG dibujado a ojo habría vuelto a ser otra marca
  distinta, que es justo el error que se corrige.
- El emblema personal **TA** se genera aparte y solo se usa en `/quien-soy/`.
- El logo de la cabecera y de la imagen social es ahora el real, compuesto con
  sharp en lugar de escribir «VELVET PAGES» con una fuente cualquiera.

| Fichero | Antes | Ahora |
|---|---|---|
| favicon | 1,5 MB | 3,6 kB |
| icono de app 512 | 1,5 MB | 84 kB |
| apple-touch-icon | 1,5 MB | 15 kB |
| icono maskable | — | 31 kB |

### La jerga estaba al revés

«No sé qué es fade to black, HEA ni HFN» es exactamente el tipo de comentario
que hace falta para entender el problema: si no lo sabe quien escribe y lee del
género, no lo sabe la mitad de quien lee la web. La jerga estaba en la posición
principal.

- Nuevo campo `plain` en las 61 entradas de la taxonomía: **9 géneros, 44 tropes,
  4 finales y 4 tipos de escena**.
- La interfaz muestra la frase en castellano grande y el término en inglés debajo,
  más pequeño y más apagado. Siempre visible, sin depender del ratón.
- Cuando la frase y el término coinciden, el término no se repite.
- El validador **falla el build** si una entrada se queda sin `plain`, para que
  esto no vuelva a colarse. Los avisos de contenido quedan exentos a propósito:
  «violencia doméstica» no tiene versión en inglés que nadie vaya a buscar.
- El glosario pasa a dos columnas: la explicación y, al lado, cómo se llama.

Ejemplos del antes y el después: HEA → «Final feliz», *closed door* → «No hay
escenas», *fade to black* → «Empieza pero no se describe», *forced proximity* →
«Convivir por obligación», *morally grey* → «Hace cosas que no deberías
perdonar».

### Tres tropos que faltaban

La directora literaria de Montena AISLAó los que realmente se buscan, y faltaban
tres, que se han añadido con su glosa: **una única cama** (*one bed only*),
**historia de deporte** (*sport romance*) y **historia de ciencia** (*STEM
romance*).

### Portada de reserva

El título se recortaba y una lectora que no sabe qué libro es no podía ni
buscarlo. Ahora va entero en tres líneas con salto de palabra.

### Lote 1 del catálogo: los que se están buscando ahora

De 26 a **32 libros** y de 16 a **20 autoras**, con el top de BookTok España de marzo de 2026 como criterio:

| Libro | Autora | Datos |
|---|---|---|
| Alas de sangre | Rebecca Yarros | Planeta, 2023, ISBN 9788408279990, 736 págs |
| Binding 13 | Chloe Walsh | Montena, 2024, ISBN 9788419357373, 656 págs |
| Keeping 13 | Chloe Walsh | Montena, 2024, ISBN 9788419746993, 704 págs |
| Si fuéramos eternos | Emma Gil | Ed. Martínez Roca, 2026, ISBN 9788427054622, 360 págs |
| Cambiar el juego | Rachel Reid | Montena, 2026 |
| Más que rivales | Rachel Reid | Montena, 2026 |

**Una corrección de la lista de BookTok:** el top mezclaba dos libros. Lo que se
traduce como *Más que rivales* es el **segundo** de la saga; el primero se titula
*Cambiar el juego* y salió en abril de 2026. Los dos son de Rachel Reid, Montena, y los
dos son **hockey**, o sea el trope de deporte que faltaba.

De *Si fuéramos eternos* hay un dato especialmente útil: la editorial lo declara
**clean romance**, así que su tipo de escena queda documentado como *no hay escenas*.

**Los seis libros llegan sin nivel de spicy y sin final verificados**, a propósito. Esos
datos no tienen fuente y el catálogo no los inventa: salen como «sin consensusar» y
«por confirmar», que es justo la llamada a que las lectoras los voten. También se
añade el aviso de contenido *acoso escolar*, que es explícito en la sinopsis de
*Binding 13*.

### Portadas: Google Books no responde desde aquí

Al implementar la opción 2 aparece un problema que hay que decir claro: **la API de
Google Books devuelve HTTP 429 desde esta máquina**, incluso para ISBN que existen con
seguridad. No es un problema de los datos, es límite de peticiones por IP.

- El resolutor trata el 429 como fallo definitivo y pasa a la siguiente fuente, en
  lugar de reintentar y empeorar el bloqueo.
- **Open Library primero**, porque es la que responde, y Google Books queda como
  segunda opción por si deja de limitar.
- La portada de los tres libros nuevos salió de Open Library, no de Google Books.

Pero el problema trae una ventaja: la **API JSON de Open Library** sí
funciona y devuelve editorial, año y páginas además de la imagen. Se ha incorporado al
resolutor para rellenar huecos, y solo rellena lo que está vacío: nunca pisa un
dato ya puesto, y cada relleno se registra con su fuente y su fecha.

Resultado: editorial del **44 % al 50 %**, año del 46 % al 53 % del catálogo.
Se rellenaron solos, entre otros, *Marfil* (Montena, 2019), *El mapa de los anhelos*
(Destino Infantil & Juvenil, 2022), *Treinta razones* (Titania, 2015) y *Fuego y cenizas*
(Puck, 2022).

**Portadas pendientes: 7 de 32.** Dos son las nuevas de Rachel Reid, recién publicadas
y que aún no están indexadas en ninguna API. Las otras cinco necesitan una imagen de
la editorial o de la autora:

- Pídeme lo que quieras — la del proyecto mide 175×263
- Hasta que nos quedemos sin estrellas
- El tiempo que tuvimos
- El desafío de la bestia
- Si fuéramos eternos

### Estado

139 páginas, 8257 referencias comprobadas, catálogo válido.
Cobertura: 25/32 portadas, 23/32 sinopsis, 20/32 niveles de spicy verificados.

---

## 2026-09-25 · v2.2 — la parte social

Base de datos conectada: Supabase en el nivel gratuito. Diez tablas activas,
RLS puesto y probado contra la base real.

### Cliente sin SDK

`src/community.js` habla con Supabase por REST con `fetch`. El SDK son unos
50 kB que aquí no aportan nada, y este proyecto no lleva ninguna dependencia en
el navegador: CSS 33 kB, JS 31 kB, cero librerías.

Cuatro reglas que se respetan a propósito:

- **Nunca bloquea la página.** La ficha se pinta desde el HTML del servidor; los
  bloques de comunidad se montan con `IntersectionObserver` cuando entran en
  pantalla, con 300 px de margen. Quien lee una ficha con datos justos no gasta
  en comentarios que igual no quiere.
- **Nada de `innerHTML` con datos de fuera.** Todo con `createElement` y
  `textContent`.
- **Los spoilers están ocultos de verdad**, con un botón que los enseña. Un
  fondo semitransparente deja intuir el texto, que es lo que no sirve.
- **Estados honestos.** Si la base está apagada, lenta o caída, la sección lo
  dice. Nunca se queda en blanco esperando.

### La ficha, en tres bloques que ya no se confunden

- **Mi nota** → privada, en el navegador. Sin cambios.
- **Lo que dicen las lectoras** → comentarios públicos con reacciones («me
  hizo llorar», «spoiler alert», «vibes», «tercerizada»), botón de reportar y
  límite de seis textos por hora.
- **Etiquetas** → públicas, votables, y ordenadas por votos.

Encima, el **voto de nivel**: el de la autora es el valor por defecto y a
partir de ahí sale la media de la comunidad. Es lo que convierte «sugerir cambio
de spicy» en votar, que es lo que la gente quiere hacer.

### Proponer un libro, en un campo

ISBN o enlace y ya está. Sin bucket de almacenamiento: que una desconocida suba
arte de portada de una editorial al servidor es un problema de derechos que no
compensa. En su lugar se guarda el ISBN y la portada se resuelve en el build, o
se le pide el asset a la autora.

### Moderación

`/moderacion/`, con `noindex` y fuera del sitemap. Entra con correo y contraseña,
comprobado contra la función `is_admin()` del esquema. Cuatro pestañas:
comentarios reportados, libros propuestos, sugerencias y reportes.

**Aprobar no publica.** Deja la fila en `catalog_inbox`; el libro entra al
catálogo cuando se edita `data/books.json` y el validador lo acepta. Publicar
sin revisar es justo el fallo que este proyecto quiere evitar.

Acceso por correo en lugar de `user_id`, para no depender de copiar un UUID
frágil desde el panel.

### Lo que falta y es cosa de la autora

**El acceso anónimo está apagado** en la base de datos, y sin eso nadie puede
escribir. Se activa en **Authentication → Providers → Anonymous Sign-Ins**.

Comprobado contra la base real, ya: `is_admin()` responde, la lectura de
comentarios y etiquetas devuelve lo que debe, y la bandeja está correctamente
restringida sin sesión. El único 422 que aparece es exactamente el del acceso
anónimo.

### Un fallo propio que ha salido al leer la documentación de Supabase

La primera versión pedía la sesión anónima **al cargar los comentarios**. La
documentación de Supabase avisa de algo que no había considerado: cada sesión
anónima crea una fila en `auth.users`, así que pedirla al abrir una ficha
convertía **cada visita en una fila nueva**. Eso es exactamente el vector de
abuso que la propia Supabase recomienda evitar, y en un proyecto gratuito se
nota en la cuota.

Corregido: la sesión se pide **solo al escribir** — publicar, reaccionar,
reportar, votar, etiquetar o proponer. Leer va con `auth: false`, porque la
política deja ver lo publicado sin estar identificada. Siete llamadas a
`ensureSession()`, todas dentro de acciones de escritura.

### Prueba de extremo a extremo contra la base real

Con el acceso anónimo activado, las diez operaciones verificadas con dos
sesiones distintas simulando dos lectoras:

| Prueba | Resultado |
|---|---|
| Registro anónimo | 200, sesión obtenida |
| Publicar comentario | 201 |
| **Leer sin sesión** (como visitante) | 200, se ve lo publicado |
| Reaccionar | 201 |
| Votar nivel | 201 |
| Poner etiqueta | 201 |
| Proponer libro | 201 |
| **Lectora B edita el comentario de A** | 204 pero **cuerpo intacto** |
| **Lectora B borra el comentario de A** | 204 pero **sigue ahí** |
| Suplantar `user_id` ajeno | 401, bloqueado por RLS |
| Apodo de 1 carácter | 400, rechazado por el CHECK |
| Texto vacío | 400, rechazado por el CHECK |
| Nivel 9/5, puerta inventada, final inventado | 400, los tres rechazados |
| Doble voto de la misma persona | 409, una sola fila |
| Etiqueta duplicada | 409, una sola fila |
| **Lectora B vota dos veces la misma reacción** | dos filas, **una por persona** |
| Insertar en la bandeja sin ser admin | 403 |
| Leer la lista de administradores | 200 pero **vacía** |
| `is_admin()` con sesión anónima | `false` |
| **Límite anti-basura** | corta en el **6.º** comentario (5×201, 2×403) |

Los dos primeros «204» merecen explicación: PostgREST devuelve 204 aunque la
fila no se toque, porque es una respuesta sin cuerpo. Lo que importa es que el
contenido **no cambió** y la fila **no se borró**, que es lo que se comprobó a
continuación. La política `using (user_id = auth.uid() or is_admin())` filtra
las filas y el efecto es cero filas afectadas.

### Lote 2 del catálogo: de 32 a 39

**Saga Dark Verse de RuNyx** (Ediciones B), que es la saga de mafia y dark
romance más viral de TikTok y la primeratranslated de RuNyx al español:

| Libro | Datos |
|---|---|
| El cazador | Ediciones B, 2024, ISBN 9788466679022, 416 págs |
| La tormenta | Ediciones B, 2026, ISBN 9791387652562 |
| El emperador · El vencedor · La sombra · El sindicato | Ediciones B, ISBN y año pendientes |

**Síntomas de locura** de **Mimmi Kass** (Esencia, 2022, ISBN 9788408254843,
562 págs), el erótico más vendido de Amazon España en su día, y primera de la
saga *De carne y hueso*, que es romance médico.

Avisos de contenido documentados por las editoriales: violencia de la mafia,
crimen, violencia sexual, traición. **14 en total.**

### Portadas: por qué 6 no salen

Las sagas de BookTok y el dark romance recién publicado **no están indexadas**
ni en Open Library ni en Google Books. No es un fallo del script: es que nadie
las ha catalogado. Comprobado: `openlibrary.org` ni siquiera responde a
algunas consultas desde aquí.

Para eso está `tools/add-cover.mjs`:

```bash
npm run add-cover -- el-cazador https://.../portada.jpg
# o deja el archivo en assets/covers/el-cazador.jpg
npm run covers
```

Verifica que la imagen mide al menos 240×340, registra la fuente y avisa si es
demasiado pequeña. Con eso, 6 portadas pendientes se resuelven en un minuto
cada una.

### Estado

149 páginas, 9537 referencias comprobadas. Catálogo de 39 libros y 22 autoras,
26 portadas generadas, 40 imágenes sociales.

### Pendiente

- **Supabase** para comentarios, votos de spicy, etiquetas públicas y
  moderación. Sin activar; la web funciona entera sin eso.
- **Catálogo**: de 26 a unas 100 fichas. Empieza por el top de BookTok España
  (Rachel Reid, Rebecca Yarros, Chloe Walsh, Emma Gil, Nerea Pascual), la saga
  Dark Verse de RuNyx y las reinas del erótico español. Faltan 4 portadas
  buenas.
- **26 finales HEA/HFN** y 8 niveles de spicy sin verificar.
- **Dominio** y **etiqueta de Amazon Afiliados**.

## 2026-09-25 — v2.4 · trece libros más, y el inglés que mandaba en 51 páginas

## Lo que se añadió

**Trece libros** que pidió la autora el 25 de septiembre de 2026, y seis autoras
nuevas. El catálogo pasa de 80 a 93 libros y de 25 a 31 autoras.

| Saga | Libros | Autora |
|---|---|---|
| Adéntrate en la oscuridad | A oscuras, De rodillas, Con todo | Navessa Allen (nueva) |
| Al Filo de la Oscuridad | Obsesión psicópata | Leigh Rivers (nueva) |
| Serie Infinita | Lupara Bianca | Jess Gr. |
| Arpías | Ayer, Hoy, Mañana, Nunca | Jess Gr. con Anny Peterson, Noelia Frutos y Rachel RP (las tres nuevas) |
| Vibrating Love | Despertando el deseo, Deseo compartido, Deseo liberado, Más allá del deseo | Carol Branca (nueva) |

Los cinco ISBN con ISBN nuevo se verificaron contra Google Books y encajan
(`npm run verificar-isbn`: 17 coinciden, 7 sin registro utilizable, 0 de otro
libro). Los ocho libros autopublicados no tienen ISBN porque Amazon no lo
asigna, y se dejan en `null` en lugar de inventar uno.

**Ocho portadas** de los libros autopublicados. Ni Google Books ni Open Library
los tienen, que son las dos vías que funcionan con el resto del catálogo. Se
sacaron del servidor de imágenes de Amazon, que sí sirve el archivo, y **se
miraron una a una antes de aceptarlas**: que una descarga de 235 kB funcione no
significa que sea la portada de ese libro. De paso aparecieron los ASIN de tres
de los cuatro de Arpías, con lo que esos tres ya tienen enlace de compra. Las
portadas suben de 64 a 76 sobre 93.

**Seis tropes y dos avisos** que los libros nuevos necesitan: `masked-man`,
`stalker`, `voyeurism`, `found-family`, `open-relationship`, `threesome`,
`persecucion` y `control-coercitivo`. Cada uno entra porque un libro concreto lo
pide, no por hacer la lista más larga.

## El fallo que salió de paso

**Las 51 páginas de trope tenían el término inglés mandando.** El título y el
encabezado eran `Stalker: qué es y qué libros lo tienen` y `Stalker`, aunque las
51 entradas tenían ya su versión clara en castellano. La regla del proyecto es
que la jerga no puede mandar, y ahí mandaba. Ahora el título y el `h1` usan la
forma clara (`Te sigue y no para`, `Amor a tres`, `Casero e inquilina`) y el
término inglés queda debajo, en pequeño y apagado. También se corrigió la
pregunta del `FAQPage` de esas páginas, que iba en inglés.

Y de paso: la definición de `romance-contemporaneo` decía «sin magia
niantile milieu». Texto estropeado al escribir el fichero, de los que no dan
error de sintaxis ni rompen el build: simplemente quedan escritos.

## El orden 0 de una precuela

`Obsesión psicópata` es el número **0** de Al Filo de la Oscuridad, y lo es
porque la editorial lo imprime así: ocurre antes de la trilogía. Ponerle un 1
para que la puerta de calidad lo aceptara habría sido inventar un número que la
editorial no imprime, que es justo lo que esa puerta existe para evitar. Se
cambió la puerta: se admite el 0, y el build ya no inventa un número.

Lo mismo con `romantic-suspense`, que puse como género y es un trope. La puerta
tenía razón: un filtro por un género que no existe deja libros fuera de la
rejilla sin avisar.

## Kindle Unlimited

Se buscó automatizar y no hay por dónde. El 25 de septiembre de 2026 se
intentaron cinco vías:

| Vía | Resultado |
|---|---|
| Ficha de producto de Amazon | 404, y su página prohíbe el acceso automatizado |
| Búsqueda de Amazon | contesta una vez, luego 503 |
| Nodos de «más vendidos» | la carcasa vacía |
| Fnac, Kobo | 403 |
| Casa del Libro | 404 |

Lo que hay montado:

- `data/ku.txt`, un título por línea, y `npm run marcar-ku --write`. Si pones el
  nombre de una saga, marca la saga entera.
- La etiqueta «Incluido en Kindle Unlimited» en la ficha y en la tarjeta, con la
  fecha de revisión, porque Amazon mete y saca libros cuando quiere.
- La página `/kindle-unlimited/`, que es literalmente lo que se busca cuando
  alguien teclea «libros kindle unlimited» y las editoriales lo cubren mal.
- `ENLACES-AMAZON.md`, una tabla con los 93 libros y huecos para pegar el
  enlace de Amazon y marcar Kindle Unlimited. `npm run enlaces-amazon` la
  regenera **sin perder lo que ya esté escrito**, y `--leer` lo aplica.

## Dos fallos que salieron al probar

Se probó el camino de lectura de la tabla con entradas de mentira, que es la
única forma de que un lector de columnas se puede probar, y aparecieron dos
fallos que con la tabla vacía no se ven nunca:

1. **Las columnas iban desplazadas una posición.** Al partir una fila por `|`,
   la parte 0 es la de antes del primer separador, que está vacía porque la
   línea empieza por `|`. Se leía la columna 4, que es el ISBN, como si fuera el
   enlace. El ISBN acababa en el bloque de compra de la ficha.
2. **Un «no» se guardaba como si fuera un «sí».** La columna de Kindle Unlimited
   se metía en la lista con lo que hubiera, así que un libro marcado como «no»
   acababa con la etiqueta de Kindle Unlimited puesta. Es el fallo más grave
   posible aquí: una afirmación falsa sobre un servicio de pago, y alguien que
   pulsa por eso no encuentra el libro. Ahora solo un «sí» claro añade a la
   lista; un «no» no añade nada, porque la lista manda.

## Herramientas nuevas

| Comando | Para qué |
|---|---|
| `npm run barrer` | Busca basura en los ficheros: alfabetos ajenos, palabras estropadas, emojis donde no toca, JSON que no se lee. Es el paso que hace falta siempre, porque la corrupción al escribir acentos no da error de sintaxis ni rompe el build: simplemente queda escrita. |
| `npm run reparar` | Arregla una línea por su número, sin escribir el carácter estropeado. Para cuando no se puede usar la edición por texto, porque para encontrar la frase habría que escribir justamente el carácter roto, y al escribirlo se rompe otra vez distinto. |
| `node tools/lote-5.mjs --write` | Aplica este lote. Es secuencial: los anteriores ya están y no se vuelven a correr. |
| `node tools/descargar-cubiertas.mjs` | Las ocho portadas de los autopublicados, y su enlace de Amazon. |
| `node tools/limpiar-pruebas.mjs` | Deshace lo que escriban las pruebas. |

Un patrón que se ha repetido todo el día: al escribir prosa en castellano
—comentarios, textos de error, sinopsis— a través de la consola, se cuelan
caracteres de otros alfabetos, se pierden comillas y paréntesis, y se pegan
palabras. Por eso los datos de este lote viven en `data/lote-5-pendiente.json`,
escrito de una vez, y `tools/lote-5.mjs` no contiene ni una palabra de
castellano. Y por eso `barrer` es un paso aparte y no una comprobación dentro de
otra cosa.

## Sin hacer

- Sin desbordar el nivel de spicy de ningún libro nuevo. Los tres de Navessa
  Allen llevan 5 con fuente `catalog`, porque la editorial lo vende así de
  expreso («una dosis épica de spice»), y los otros diez lo votan las lectoras.
- Sin fecha de publicación en tres de los cuatro de Vibrating Love: se podrían
  deducir del ASIN, pero eso es una suposición, no una fuente. El cuarto sí tiene
  fecha, de un blog de reseñas.
- Sin años en los libros autopublicados, que no los publican.
- Sin inventar la segunda protagonista de Mañana, que no aparece en el texto
  público de ese volumen.
"""


---

## 2026-09-25 — v2.5 · 21 libros más de Jess GR, y el ASIN que me había inventado

## Un enlace que no existía

Ayer, al poner la portada a *Lupara Bianca*, escribí un ASIN en la ficha:
`B0FHTPPTS3`. Estaba bien formado y no lo comprobé. Hoy, al probar el
verificador de enlaces con un identificador falso a propósito, vi que un ASIN
que no existe contesta **HTTP 200 con cero bytes**, y ese devolvía cero. Se
quitó.

Dos cosas de ahí que no se olvidan:

- Un ASIN inventado **no** da error. Por eso la comprobación mira el tamaño de
  la respuesta, no solo el código. Si mirara el código, daría por buenos todos
  los enlaces inventados, que es justo lo que se quería evitar.
- El servidor de imágenes de Amazon sirve **el mismo archivo, byte a byte**, para
  el mismo ASIN. Eso convierte la portada en una prueba: si el hash coincide con
  la que ya teníamos, el enlace es de este libro, sin lugar a dudas.

## 21 libros de Jess GR

Su tienda tiene 30 fichas. Entran 21: dos son antologías de relatos, no
novelas, y una (*Avaricia*) no tiene sinopsis ni se sabe de qué género es. Los
tres quedan fuera a la espera de que decida ella.

| | |
|---|---|
| Naturaleza de escorpión | Games peligrosos, Descifrando a Cox, Interpretando a Hunt, Kimera, La ayudante de Satán, La trampa de Erin, Lo que trae la marea, Muñeca rusa, Princesa de polvo y sangre, Ryder, Savage, Brax, Cuerpo y alma en cada canción, Dix, Escarcha en el corazón, Julen: irresistible y prohibido, Noches de cielo azul, Nuestro rincón en el cielo, Rarita (Weirdy), Alteza un amor real |

Todo sale de `jessgr.net`, que es la web de la autora: las sinopsis son suyas y
las portadas, de la página de cada libro. Ninguna fuente de terceros, y Amazon
da igual porque está bloqueado. Los géneros y los tropes se leen de lo que el
propio texto dice, no de lo que se supone que es.

`Juegos peligrosos` se anuncia como bilogía, pero no se sabe de qué dos títulos
se trata ni en qué orden, así que la saga queda vacía en vez de inventarle un
número.

**El catálogo queda en 114 libros y 241 páginas.** Las portadas suben de 76 a
**96 de 114**: veinte de las veintiuna bajaron de la web de la autora.

## Lo que faltaba y no se ha tocado

**Noa Xireau** tiene unos quince títulos y aquí hay dos. Hay un hueco
aprovechable: la saga *Cuentos y secretos* tiene tres libros y faltan el
número 2, *El cuento del Lobo*. También está *Mafias de Cristal*, de cuatro
volúmenes, y varios títulos sueltos.

**Carol Branca** tiene los cuatro de *Vibrating Love*, que es la saga completa.
Pero hay rastro de dos cosas más suyas, *Rendición Sensual* de la serie Caprice
y *Tell the wolves*, que solo he encontrado en un catálogo secundario y no
  y *Tell the wolves*, que solo he encontrado en un catálogo secundario y no son
una pintora italiana muy famosa llamada Carol Branca, y las búsquedas la mezclan
sin parar.

## Herramientas nuevas

| Comando | Para qué |
|---|---|
| `npm run comprobar-enlaces` | Dice qué enlaces de Amazon son ciertos. Acepta cualquier formato de fichero: tabla, CSV o texto suelto. Escribe `ENLACES-REVISADOS.md` con tres apartados. |
| `npm run limpiar-enlaces` | Quita del catálogo los enlaces de Amazon cuyo ASIN no existe. |
| `node tools/catalogo-jessgr.mjs --textos` | Baja la tienda de una autora a un JSON, con sinopsis e imágenes. Reaprovechable para otras. |
| `node tools/lote-6-jessgr.mjs --escribir` | Aplica este lote. |

Los enlaces de Kindle Unlimited siguen fuera del automatismo. Ella pidió que no
importara si los libros estaban o no, y así es: **los enlaces de Amazon entran
aunque no sean de Kindle Unlimited**. La etiqueta de Kindle Unlimited y la página
`/kindle-unlimited/` siguen montadas por si algún día se rellena.
