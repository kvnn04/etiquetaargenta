-- ============================================================================
-- 0013_project_retention.sql — RETENCIÓN DEL RESPALDO EDITABLE
-- ----------------------------------------------------------------------------
-- Reglas del titular (dic-2026):
--   · Links públicos: 48 h de vigencia (el TTL lo aplica la app al publicar).
--   · Respaldo editable del proyecto (tope global: 15 días desde la creación
--     del link):
--       – Vigente / con observación sin decisión: mientras dura el link (48 h)
--         y, al vencer, 7 días más como «Vencido».
--       – Aprobado: 15 días desde la aprobación.
--       – Rechazado / Vencido: 7 días desde el rechazo o el vencimiento.
--   · Al terminar la ventana se limpia `projects.state` y el original privado
--     de Storage; se conservan título, links, respuestas y assets públicos
--     (registro histórico). `editable_cleared_at` marca la limpieza y evita
--     que un autosave tardío reviva el proyecto.
--
-- Se aplica A MANO en el SQL Editor de Supabase (no hay DATABASE_URL), como
-- 0007–0012. Idempotente.
-- ============================================================================

-- `state` pasa a ser NULLABLE: la limpieza borra el respaldo editable sin
-- borrar la fila (el título y los links siguen existiendo).
alter table public.projects alter column state drop not null;

-- Marca de limpieza. NULL = el proyecto todavía se puede reabrir en el editor.
alter table public.projects
  add column if not exists editable_cleared_at timestamptz;

comment on column public.projects.editable_cleared_at is
  'Momento en que se limpió el respaldo editable (state + diseño). NULL = editable.';

-- La limpieza perezosa busca proyectos del dueño todavía editables.
create index if not exists projects_editable_idx
  on public.projects (user_id, updated_at desc)
  where editable_cleared_at is null and state is not null;
