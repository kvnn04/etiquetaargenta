-- ============================================================================
-- 0017_link_expiry_cleanup.sql — LINKS VENCIDOS + ANCLA DEL RESPALDO EDITABLE
-- ----------------------------------------------------------------------------
-- Decisión del titular (dic-2026):
--   · Un link que cumple sus 48 h SIN aprobación se borra (fila + assets).
--     No queda fila VENCIDA ni aviso de vencimiento en «Mis enlaces».
--   · Los links aprobados se conservan como historial con badge APROBADO.
--   · El respaldo editable del proyecto sigue la regla vigente: 15 días desde
--     la aprobación, 7 días desde el vencimiento/comentario, con el tope global
--     de 15 días desde la creación.
--
-- Como el link puede desaparecer antes que el proyecto, el deadline del
-- respaldo se persiste acá (`projects.backup_until`). La limpieza perezosa lo
-- escribe ANTES de borrar el último link de un proyecto.
--
-- Idempotente: add column if not exists + create index if not exists.
-- Se aplica A MANO en el SQL Editor de Supabase, como 0010–0016.
-- ============================================================================

alter table public.projects
  add column if not exists backup_until timestamptz;

comment on column public.projects.backup_until is
  'Fin del respaldo editable cuando el link que lo originó ya no existe. NULL = se calcula desde links.';

-- La limpieza perezosa busca links vencidos por dueño.
create index if not exists links_expiry_cleanup_idx
  on public.links (user_id, expires_at);

-- La limpieza actualiza `backup_until` con service-role. BYPASSRLS no salta el
-- GRANT de tabla: sin esto, el update muere con "permission denied for table
-- projects". También lo cubre 0018 para instalaciones que ya aplicaron 0017.
grant select, update on public.projects
  to service_role;
