-- ============================================================================
--  Velvet Pages · por qué desaparecían los votos de las lectoras
-- ============================================================================
--
--  ESTE FICHERO YA ESTÁ APLICADO. Está aquí para que se entienda qué se hizo y
--  por qué, no para volver a ejecutarlo. Es idempotente, así que si lo pegas
--  otra vez no rompe nada: simplemente no encontrará nada que quitar.
--
--  QUÉ PASABA
--  ----------
--  En esta base de datos solo está activado el acceso anónimo. Eso significa que
--  cada persona que lee la web sin registrarse es una fila en auth.users, y
--  Supabase va borrando esas filas anónimas pasado un tiempo.
--
--  El 25 de septiembre de 2026 se comprobó que spice_votes había pasado de 5
--  filas a 0, sin que nadie ejecutara ningún borrado. En la misma comprobación,
--  comments seguía con sus 9 filas, tags con 20 y reactions con 15.
--
--  Al mirarlo con esta consulta resultó que spice_votes, reactions y tag_votes
--  tenían una clave foránea a auth.users con ON DELETE CASCADE. comments y tags
--  no la tenían, y por eso seguían intactas. No era un descuido al crear las
--  tablas: era justo lo contrario, se habían escrito de dos maneras.
--
--      SELECT src.relname AS tabla, rc.delete_rule AS al_borrar
--      FROM information_schema.table_constraints tc
--      JOIN information_schema.key_column_usage kcu
--        ON kcu.constraint_name = tc.constraint_name
--      JOIN information_schema.referential_constraints rc
--        ON rc.constraint_name = tc.constraint_name
--      WHERE tc.constraint_type = 'FOREIGN KEY'
--        AND kcu.column_name = 'user_id'
--        AND tc.table_schema = 'public';
--
--  POR QUÉ ES GRAVE
--  ----------------
--  Una lectora votaba, veía «guardado» y se iba. Su voto desaparecía sin que
--  nadie se enterara. El sistema de consenso, que es lo que hace que el filtro
--  de nivel y el de final sirvan de algo, se vaciaba solo y en silencio. Es la
--  peor forma de fallar: una función que parece funcionar y no funciona.
--
--  EL CRITERIO
--  -----------
--  Un voto es un hecho sobre el libro, no un dato sobre la sesión. Que la
--  lectora se borre de la lista de usuarios no debería deshacer lo que
--  aportó. Por eso la solución no es guardar el voto de otra manera: es quitar
--  la dependencia de que la persona siga existiendo.
--
--  POR QUÉ SE QUITA LA LLAVE Y NO SE CAMBIA A SET NULL
--  --------------------------------------------------
--  SET NULL parece más prudente, pero es peor. Deja la fila viva y pone
--  user_id a vacío. Entonces el recuento deja de poder distinguir quién votó
--  qué, porque todos acaban con user_id nulo. Se pierde el voto y además se
--  pierde el «una persona, un voto», que es lo que impide que el filtro se
--  llene de manipulaciones.
--
--  QUITAR UNA LLAVE NO ABRE UN AGUERO
--  ---------------------------------
--  Esa llave solo decía «esta persona tiene que existir en auth.users».
--  Quitarla no borra ninguna fila. Y que alguien vote con el identificador de
--  otra persona lo impedía la política de Row Level Security, no la llave
--  foránea, y esa política no se ha tocado. Son dos cosas distintas.
--
--  SE EXCLUYE profiles A PROPÓSITO
--  ------------------------------
--  Un perfil sí es un dato sobre la persona: si la persona desaparece, el
--  perfil tampoco tiene sentido. Un voto no.
-- ============================================================================


-- ═══════════════════════════════════════════════════════════ el arreglo ═══
-- No ponía una lista de tablas a mano a propósito: si mañana se crea otra
-- tabla de aportaciones con la misma equivocación, tiene que entrar en el arreglo
-- sola. Por eso va contra la definición de la llave y no contra un nombre.

DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT con.conrelid::regclass AS tabla, con.conname AS nombre
    FROM pg_constraint con
    JOIN pg_class src ON src.oid = con.conrelid
    JOIN pg_class tgt ON tgt.oid = con.confrelid
    JOIN pg_attribute a ON a.attrelid = con.conrelid AND a.attnum = con.conkey[1]
    WHERE con.contype = 'f'
      AND tgt.relname = 'users'
      AND src.relnamespace = 'public'::regnamespace
      AND a.attname = 'user_id'
      AND src.relname <> 'profiles'
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.tabla, r.nombre);
    RAISE NOTICE 'Quitada: %  (tabla %)', r.nombre, r.tabla;
  END LOOP;
END $$;


-- Para comprobarlo, esta consulta tiene que devolver "No rows returned".
-- Si sigue saliendo spice_votes con CASCADE, el arreglo no se aplicó.
--
--   SELECT src.relname AS tabla, rc.delete_rule
--   FROM information_schema.table_constraints tc
--   JOIN information_schema.key_column_usage kcu
--     ON kcu.constraint_name = tc.constraint_name
--   JOIN information_schema.referential_constraints rc
--     ON rc.constraint_name = tc.constraint_name
--   WHERE tc.constraint_type = 'FOREIGN KEY'
--     AND kcu.column_name = 'user_id'
--     AND tc.table_schema = 'public';


-- ════════════════════════════════════════════ lo que sigue sin explicación ═══
--
--  submissions se quedó también a 0 filas, y esa tabla NO tenía la llave
--  foránea, así que la limpieza de usuarios no explica su caso. No se ha
--  localised el motivo y no corre prisa: ahí solo caen las propuestas de libros
--  del formulario, y hasta que no las mande ninguna lectora real no hay nada
--  que perder. Pendiente de mirar cuando haya tráfico.
