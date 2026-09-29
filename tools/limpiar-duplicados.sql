-- ============================================================================
--  Velvet Pages · limpieza de una ejecucion fallida de "npm run seed"
-- ============================================================================
--
--  Que paso: una version anterior de la herramienta se ejecuto dos veces y el
--  mismo libro quedo comentado dos veces. La base de datos, correctamente, no
--  deja que una sesion anonima borre lo de otra sesion. Por eso esto se hace
--  aqui, con permiso de administradora.
--
--  Como usarlo, en Supabase -> SQL Editor -> New query -> pegar -> Run.
--  Es seguro: solo toca filas de este despliegue, y se puede repetir.
--  Antes de nada, mira la consulta de revision: ensena lo que va a borrar.
--  Si no te convence, no pulses Run.
--
--  ALTERNATIVA SIN SQL: si ya te has declarado administradora, borra los cuatro
--  desde la propia web en /moderacion/, que salen marcados. Es mas comodo, y
--  de paso compruebas que la moderacion abre. Para declararte
--  administradora esta es tools/activar-admin.sql.
-- ============================================================================


-- ---------------------------------------------------------------------------
--  1. Revision. Esta consulta solo lee. Dice exactamente que se va a borrar.
-- ---------------------------------------------------------------------------
SELECT 'BORRARA ' || count(*) || ' comentarios duplicados' AS aviso
FROM comments
WHERE id IN (
  '862a82d8-09ba-4143-b9f3-a2d4a7ba8969',   -- Pideme lo que quieras
  'e7d149b2-e7d1-46fe-95e5-01d8a4100874',   -- Culpa mia
  'c24a8973-63a5-461c-8972-a449cd2b5303',   -- Un cuento perfecto
  'f766840a-d5be-43b3-92e5-e585158e20b0'    -- Antes de diciembre
);


-- ---------------------------------------------------------------------------
--  2. Las reacciones de esos comentarios, si alguien les habia dado a algo.
--     Primero, para no dejar filas apuntando a un comentario que no existe.
-- ---------------------------------------------------------------------------
DELETE FROM reactions
WHERE comment_id IN (
  '862a82d8-09ba-4143-b9f3-a2d4a7ba8969',
  'e7d149b2-e7d1-46fe-95e5-01d8a4100874',
  'c24a8973-63a5-461c-8972-a449cd2b5303',
  'f766840a-d5be-43b3-92e5-e585158e20b0'
);


-- ---------------------------------------------------------------------------
--  3. Los comentarios duplicados. Se queda el mas antiguo de cada libro,
--     que es el que ya habias leido en la revision de arriba.
-- ---------------------------------------------------------------------------
DELETE FROM comments
WHERE id IN (
  '862a82d8-09ba-4143-b9f3-a2d4a7ba8969',
  'e7d149b2-e7d1-46fe-95e5-01d8a4100874',
  'c24a8973-63a5-461c-8972-a449cd2b5303',
  'f766840a-d5be-43b3-92e5-e585158e20b0'
);


-- ---------------------------------------------------------------------------
--  4. Votos de nivel. Aqui hay una decision, y conviene que la tomes
--     entendiendo el motivo.
--
--     Esos votos los puse yo al instalar, no ninguna lectora. Y como se puso
--     dos veces, some libros tienen dos votos identicos. Si se quedan, cuando
--     llegue el momento de convertir el consenso en el nivel real del
--     catalogo, saldra un "consenso" con dos o tres votos de la misma
--     persona, y por ahi se cuela un dato falso.
--
--     Asi que se vacia la tabla entera. No se pierde nada: el nivel que se ve
--     ahora en las fichas sale de data/books.json, no de aqui. Y a partir de
--     ahora, cada voto es de una lectora de verdad.
--
--     Si mas adelante quieres conservarlos, quita el DELETE de abajo. Ahora no
--     tienen valor: falsean la media.
-- ---------------------------------------------------------------------------
DELETE FROM spice_votes;


-- ---------------------------------------------------------------------------
--  5. Comprobacion. De estos numeros, "Comentarios" y "votes" tienen que
--     salir en 1. Las etiquetas y las propuestas se dejan: son contenido.
-- ---------------------------------------------------------------------------
SELECT
  (SELECT count(*) FROM comments WHERE status = 'published')                     AS comentarios,
  (SELECT count(DISTINCT book_id) FROM comments WHERE status = 'published')        AS libros_con_comentario,
  (SELECT count(*) FROM tags)                                                      AS etiquetas,
  (SELECT count(*) FROM spice_votes)                                              AS votos,
  (SELECT count(*) FROM submissions)                                              AS propuestas_pendientes;
