-- ============================================================================
-- 0019_free_link_quota.sql — CUPO MENSUAL DE LINKS DEL PLAN FREE
-- ----------------------------------------------------------------------------
-- Decisión del titular (dic-2026):
--   · FREE puede generar enlaces comerciales con estos topes:
--       - 2 enlaces ACTIVOS a la vez (vigentes esperando respuesta);
--       - 10 enlaces GENERADOS por mes calendario
--         (America/Argentina/Buenos_Aires, clave `YYYY-MM`).
--   · El contador mensual es PERSISTENTE en la cuenta: NO se recalcula desde
--     `links` (borrar un link NO devuelve cupo). Solo incrementa cuando la
--     publicación se hace con plan FREE; los links creados en PRO no consumen.
--   · PRO (y `pro_grace`) conserva sus reglas: 15 activos, sin cupo mensual.
--
-- La reserva es ATÓMICA por fila de `users` (UPDATE condicional): dos publishes
-- simultáneos no pueden superar el límite. La usan las API routes con
-- service-role; anon/authenticated NO pueden ejecutarla.
--
-- Idempotente: add column if not exists + create or replace function.
-- Se aplica A MANO en el SQL Editor de Supabase, como 0010–0018.
-- ============================================================================

alter table public.users
  add column if not exists free_links_month_key text,
  add column if not exists free_links_month_count integer not null default 0;

comment on column public.users.free_links_month_key is
  'Mes calendario del contador FREE en America/Argentina/Buenos_Aires (YYYY-MM). NULL = nunca publicó en FREE.';

comment on column public.users.free_links_month_count is
  'Links generados con plan FREE durante free_links_month_key. Se reinicia al cambiar de mes; borrar links NO devuelve cupo.';

-- ============================================================================
-- RESERVA ATÓMICA DE UN LINK FREE
-- ----------------------------------------------------------------------------
-- Devuelve SIEMPRE una fila:
--   allowed=true  ⇒ el cupo quedó reservado (used ya incluye este link);
--   allowed=false ⇒ límite alcanzado o usuario inexistente (used = valor real).
-- El UPDATE condicional toma el lock de la fila: dos requests concurrentes se
-- serializan y el segundo vuelve a evaluar el WHERE sobre el valor actualizado.
-- ============================================================================
create or replace function public.consume_free_link_quota(
  p_user_id uuid,
  p_month text,
  p_limit integer default 10
)
returns table (allowed boolean, month_key text, used integer)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_key text;
  v_count integer;
begin
  -- Entrada inválida: fail-closed (no reserva nada).
  if p_user_id is null
     or p_month is null
     or p_month !~ '^[0-9]{4}-(0[1-9]|1[0-2])$'
     or p_limit is null
     or p_limit < 1 then
    return query select false, p_month, 0;
    return;
  end if;

  update public.users u
     set free_links_month_key = p_month,
         free_links_month_count = case
           when u.free_links_month_key = p_month
             then coalesce(u.free_links_month_count, 0) + 1
           else 1
         end
   where u.id = p_user_id
     and (
       u.free_links_month_key is distinct from p_month
       or coalesce(u.free_links_month_count, 0) < p_limit
     )
  returning u.free_links_month_key, u.free_links_month_count
       into v_key, v_count;

  if found then
    return query select true, v_key, v_count;
    return;
  end if;

  -- Sin UPDATE: o el usuario no existe o ya llegó al límite del mes.
  select u.free_links_month_key, coalesce(u.free_links_month_count, 0)
    into v_key, v_count
    from public.users u
   where u.id = p_user_id;

  if not found then
    return query select false, p_month, 0;
    return;
  end if;

  return query select false, v_key, v_count;
end;
$$;

-- Si el INSERT del link falla después de reservar, se devuelve el cupo.
create or replace function public.refund_free_link_quota(
  p_user_id uuid,
  p_month text
)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  update public.users u
     set free_links_month_count = greatest(coalesce(u.free_links_month_count, 0) - 1, 0)
   where u.id = p_user_id
     and u.free_links_month_key = p_month;
$$;

-- ============================================================================
-- GRANTS — solo service-role (el contador no se toca desde el cliente).
-- ============================================================================
grant usage on schema public to service_role;

revoke all on function public.consume_free_link_quota(uuid, text, integer)
  from public, anon, authenticated;
revoke all on function public.refund_free_link_quota(uuid, text)
  from public, anon, authenticated;

grant execute on function public.consume_free_link_quota(uuid, text, integer)
  to service_role;
grant execute on function public.refund_free_link_quota(uuid, text)
  to service_role;

-- PostgREST cachea el esquema: recargarlo para que la RPC quede disponible.
notify pgrst, 'reload schema';

-- Verificación (copiable en el SQL Editor):
--   select id, plan, free_links_month_key, free_links_month_count from public.users;
--   select * from public.consume_free_link_quota('<uuid>', '2026-12', 10);
-- ============================================================================
