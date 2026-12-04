-- ============================================================================
-- 0014_link_titles.sql — TÍTULO PROPIO DE CADA ENLACE
-- ----------------------------------------------------------------------------
-- Cada versión publicada tiene un nombre independiente del proyecto y de las
-- demás versiones. El título es METADATA editable: el payload congelado sigue
-- siendo inmutable (R1). La API lo actualiza con service-role; `links` no
-- tiene policy de UPDATE para authenticated.
--
-- Backfill de links existentes:
--   · v1     ⇒ título del proyecto;
--   · v2+    ⇒ «título del proyecto · vN», para que las versiones viejas no
--              queden todas con el mismo nombre.
--
-- La columna queda NULLABLE a propósito: un deploy viejo que inserte sin
-- título no rompe la escritura y la app cae al título del proyecto.
-- ============================================================================

alter table public.links
  add column if not exists title text;

update public.links l
   set title = case
     when l.version > 1 then left(p.title, greatest(1, 80 - length(' · v' || l.version)))
                              || ' · v' || l.version
     else left(p.title, 80)
   end
  from public.projects p
 where l.project_id = p.id
   and (l.title is null or btrim(l.title) = '');

comment on column public.links.title is
  'Nombre propio de esta versión (editable; no forma parte del payload congelado).';

-- Verificación (copiable en el SQL Editor):
--   select link_id, project_id, version, title from public.links
--    order by created_at desc limit 10;
--   -- esperado: cada fila con un título; v2+ con sufijo «· vN».
-- ============================================================================
