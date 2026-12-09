-- ============================================================================
-- 0015_workshop_slug.sql — SLUG ÚNICO DEL TALLER PARA LA URL PÚBLICA
-- ----------------------------------------------------------------------------
-- Formato de enlace público:
--   /v/{workshop_slug}/hecho-para-vos/{linkId}
--
-- Reglas:
--   · el slug se deriva del NOMBRE COMERCIAL (users.brand_name): minúsculas,
--     sin tildes, sin espacios ni caracteres especiales;
--   · si el taller no configuró nombre comercial, el slug base es `taller`;
--   · el slug es ÚNICO en la base: ante colisión se agrega sufijo `-2`, `-3`…
--     (también entre talleres sin nombre: taller, taller-2, taller-3…);
--   · el trigger lo recalcula al cambiar brand_name; la ruta legacy
--     `/v/{linkId}` redirige al slug vigente, así los enlaces viejos siguen
--     funcionando aunque el taller se renombre.
--
-- Idempotente y sin DROPs, como el resto de las migraciones.
-- ============================================================================

alter table public.users add column if not exists workshop_slug text;

-- ---------------------------------------------------------------------------
-- Normalizador compartido (DB + backfill + trigger). Translate cubre el
-- español rioplatense; cualquier otro símbolo cae al separador `-`.
-- ---------------------------------------------------------------------------
create or replace function public.slugify_workshop_name(p_name text)
returns text
language plpgsql
immutable
as $$
declare
  s text;
begin
  s := lower(coalesce(p_name, ''));
  s := translate(
    s,
    'áàäâãéèëêíìïîóòöôõúùüûñç',
    'aaaaaeeeeiiiiooooouuuunc'
  );
  s := regexp_replace(s, '[^a-z0-9]+', '-', 'g');
  s := regexp_replace(s, '^-+|-+$', '', 'g');
  s := left(s, 60);
  s := regexp_replace(s, '-+$', '', 'g');
  return s;
end;
$$;

-- ---------------------------------------------------------------------------
-- Trigger: brand_name ⇒ workshop_slug único.
-- SECURITY DEFINER para poder ver TODAS las filas al buscar colisiones (la
-- RLS de users solo deja ver la propia). El advisory lock serializa dos
-- perfiles que cambian de nombre al mismo tiempo.
-- ---------------------------------------------------------------------------
create or replace function public.sync_workshop_slug()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base      text;
  candidate text;
  n         int := 0;
begin
  base := public.slugify_workshop_name(new.brand_name);
  if base = '' then
    base := 'taller'; -- fallback de producto: sin nombre comercial configurado
  end if;

  perform pg_advisory_xact_lock(hashtext('public.users.workshop_slug')::bigint);

  candidate := base;
  while exists (
    select 1
      from public.users u
     where u.workshop_slug = candidate
       and u.id <> new.id
  ) loop
    n := n + 1;
    candidate := left(base, greatest(1, 60 - length('-' || n::text))) || '-' || n::text;
  end loop;

  new.workshop_slug := candidate;
  return new;
end;
$$;

do $$
begin
  create trigger users_sync_workshop_slug
    before insert or update of brand_name on public.users
    for each row execute function public.sync_workshop_slug();
exception
  when duplicate_object then null;
end $$;

-- ---------------------------------------------------------------------------
-- Backfill: TODOS los talleres reciben su slug (nombre comercial o `taller`).
-- El UPDATE dispara el trigger anterior; se hace fila por fila para que cada
-- UPDATE vea los slugs ya asignados y resuelva las colisiones con sufijo.
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select id
      from public.users
     where workshop_slug is null
  loop
    update public.users
       set brand_name = brand_name
     where id = r.id;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Unicidad. Se crea DESPUÉS del backfill para que este no pueda chocar.
-- (Se mantiene parcial por si una fila queda con NULL por una escritura
-- manual: la app sigue usando el fallback `taller` en ese caso.)
-- ---------------------------------------------------------------------------
create unique index if not exists users_workshop_slug_unique
  on public.users (workshop_slug)
  where workshop_slug is not null;

do $$
begin
  alter table public.users
    add constraint users_workshop_slug_format
    check (
      workshop_slug is null
      or (
        workshop_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
        and char_length(workshop_slug) <= 60
      )
    );
exception
  when duplicate_object then null;
end $$;

comment on column public.users.workshop_slug is
  'Slug único del nombre comercial para la URL /v/{slug}/hecho-para-vos/{linkId}. Sin nombre comercial ⇒ taller, taller-2, …';

-- Verificación (copiable en el SQL Editor):
--   select id, brand_name, workshop_slug from public.users order by created_at;
--   -- esperado: slug único en TODAS las filas; sin brand_name ⇒ taller, taller-2…
-- ============================================================================
