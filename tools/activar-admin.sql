-- ============================================================================
--  Velvet Pages · dejarte como administradora
-- ============================================================================
--
--  Como en la base de datos solo esta activado el acceso anonimo, entrar en
--  /moderacion/ pide correo y contrasena, y ese usuario todavia no existe.
--  Son dos pasos, y solo este segundo es SQL.
--
--  PASO 1 (obligatorio, en el panel, no es SQL)
--    Authentication -> Users -> "Add user"
--      Email:             taniaalgcuenc@gmail.com
--      Password:          la que quieras
--      [x] Auto Confirm User
--    Pulsa Save.
--
--  PASO 2 (este fichero)
--    SQL Editor -> New query -> pega esto -> Run
--
--  Si no quieres pegar SQL, el paso 2 se hace sin escribir nada:
--    Database -> Tables -> admins -> "Insert row" -> tu correo en la columna
--    "email" -> Save. Es lo mismo.
-- ============================================================================


-- Revision. Esta consulta solo lee. Deberia salirte una fila con tu correo
-- si ya lo anadiste desde el editor de tablas. Si sale vacia, todavia no.
SELECT * FROM admins;


-- Anadirse. on conflict evita el error si lo ejecutas dos veces.
INSERT INTO admins (email) VALUES ('taniaalgcuenc@gmail.com')
ON CONFLICT (email) DO NOTHING;


-- Comprobacion. Ahora tiene que salir tu fila.
SELECT * FROM admins;
