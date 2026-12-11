-- ============================================================================
-- 0020_remove_instagram_location.sql — limpieza de campos sin uso del perfil
-- ----------------------------------------------------------------------------
-- Decisión de producto: Instagram y Ubicación no se usan. Se eliminan del
-- Perfil, de las fichas/enlaces y de la base. Esta migración es DESTRUCTIVA:
-- los valores guardados se pierden. Ejecutar una sola vez en cada entorno.
-- ============================================================================

alter table public.users drop constraint if exists users_instagram_format;

alter table public.users drop column if exists instagram_handle;
alter table public.users drop column if exists location;
