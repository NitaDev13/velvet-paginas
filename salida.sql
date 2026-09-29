-- Velvet Paginas: borrar los comentarios que escribio una herramienta.
-- Son 9 de 10. NO se toca ninguno de los 1 de abajo.
--
-- Pegalo en Supabase > SQL Editor > New query > Run.
-- Antes conviene mirar que son esos:
--   SELECT id, book_id, created_at FROM comments
--   WHERE id IN ('23e8853c-9e1c-487f-a7ef-969c66e89ac7', '1bbd8fde-6fff-4d56-a55e-21731c027657', '7c2b4f0f-48b8-40d5-a916-c6b61094abe6', '8370d6fd-ddfc-482d-937d-144f6e509ab6', '599053ef-25be-4630-9748-8566d4541907', 'ac6d0b83-af74-40a8-b451-f3c133c422f2', '3839efe0-2aac-4c88-92ce-fcf75e05bf96', '1b7f3624-737a-4174-bb54-d6939bd3ede3', '48ffba82-f324-4a67-a4f2-73a0cd582b6c');

DELETE FROM reactions
WHERE comment_id IN (
  '23e8853c-9e1c-487f-a7ef-969c66e89ac7',
  '1bbd8fde-6fff-4d56-a55e-21731c027657',
  '7c2b4f0f-48b8-40d5-a916-c6b61094abe6',
  '8370d6fd-ddfc-482d-937d-144f6e509ab6',
  '599053ef-25be-4630-9748-8566d4541907',
  'ac6d0b83-af74-40a8-b451-f3c133c422f2',
  '3839efe0-2aac-4c88-92ce-fcf75e05bf96',
  '1b7f3624-737a-4174-bb54-d6939bd3ede3',
  '48ffba82-f324-4a67-a4f2-73a0cd582b6c'
);

DELETE FROM comments
WHERE id IN (
  '23e8853c-9e1c-487f-a7ef-969c66e89ac7',
  '1bbd8fde-6fff-4d56-a55e-21731c027657',
  '7c2b4f0f-48b8-40d5-a916-c6b61094abe6',
  '8370d6fd-ddfc-482d-937d-144f6e509ab6',
  '599053ef-25be-4630-9748-8566d4541907',
  'ac6d0b83-af74-40a8-b451-f3c133c422f2',
  '3839efe0-2aac-4c88-92ce-fcf75e05bf96',
  '1b7f3624-737a-4174-bb54-d6939bd3ede3',
  '48ffba82-f324-4a67-a4f2-73a0cd582b6c'
);

-- Comprobacion: tiene que salir 1.
SELECT count(*) AS comentarios_que_quedan FROM comments;
