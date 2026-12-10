-- ============================================================================
-- 0018_service_role_projects_update.sql — GRANT DE UPDATE PARA LA LIMPIEZA
-- ----------------------------------------------------------------------------
-- Síntoma: al abrir «Enlaces» o el editor aparece
--   [links cleanup project update]: permission denied for table projects
--
-- Causa: `ops/0910_base_grants.sql` le dio a `service_role` solo SELECT sobre
-- `public.projects`. La limpieza perezosa necesita UPDATE para persistir
-- `backup_until` antes de borrar un link vencido y para archivar el respaldo
-- (`state = null`, `editable_cleared_at`). BYPASSRLS salta la política pero NO
-- el GRANT de tabla.
--
-- Sumativa e idempotente: no revoca nada ni cambia el alcance de las filas.
-- El alcance lo sigue fijando el código (`.eq('user_id', …)`).
--
-- Se aplica A MANO en el SQL Editor de Supabase, como 0007–0017.
-- ============================================================================

grant usage on schema public to service_role;

grant select, update on public.projects
  to service_role;
