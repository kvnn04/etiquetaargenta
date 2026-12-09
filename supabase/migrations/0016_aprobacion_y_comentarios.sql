-- ============================================================================
-- 0016_aprobacion_y_comentarios.sql — APROBACIÓN + COMENTARIOS DEL CLIENTE
-- ----------------------------------------------------------------------------
-- Nuevo flujo del visor público:
--   · El cliente solo puede APROBAR el diseño o dejar UN COMENTARIO.
--   · Aprobar deja el proyecto en `aprobado` (+ approved_at).
--   · Comentar deja el proyecto en `con_observaciones` (+ observed_at) y
--     mantiene la aprobación disponible para después.
--   · El comentario sube el límite de 280 a 300 code points.
--
-- La tabla `link_responses` sigue siendo la fuente de la respuesta del link.
-- `projects.status` es el estado agregado que ve el taller. Las RPCs actualizan
-- ambos en la MISMA transacción: si falla la escritura, no queda estado a medias.
--
-- Idempotente: add column if not exists + drop/add constraint + create or
-- replace function. Se aplica A MANO en el SQL Editor de Supabase.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Estado agregado del proyecto
-- ---------------------------------------------------------------------------
alter table public.projects
  add column if not exists status text not null default 'en_proceso';
alter table public.projects
  add column if not exists approved_at timestamptz;
alter table public.projects
  add column if not exists observed_at timestamptz;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.projects'::regclass
      and conname = 'projects_status_check'
  ) then
    alter table public.projects
      add constraint projects_status_check
      check (status in ('en_proceso', 'aprobado', 'con_observaciones'));
  end if;
end $$;

comment on column public.projects.status is
  'Estado del proyecto para el taller: en_proceso | aprobado | con_observaciones.';
comment on column public.projects.approved_at is
  'Última aprobación registrada por un cliente (UTC).';
comment on column public.projects.observed_at is
  'Último comentario/observación registrado por un cliente (UTC).';

-- Backfill honesto: los proyectos con historia ya registrada no arrancan en
-- `en_proceso`. Si hay una aprobación (nueva o legacy), gana `aprobado`; si
-- solo hay comentarios, queda `con_observaciones`.
update public.projects p
   set status = 'aprobado',
       approved_at = coalesce(p.approved_at, src.approved_at),
       updated_at = now()
  from (
    select l.project_id,
           max(coalesce(r.decided_at, a.approved_at)) as approved_at
      from public.links l
      left join public.link_responses r
        on r.link_id = l.link_id and r.decision = 'approved'
      left join public.link_approvals a
        on a.link_id = l.link_id
     where r.link_id is not null or a.link_id is not null
     group by l.project_id
  ) src
 where p.id = src.project_id
   and p.status <> 'aprobado';

update public.projects p
   set status = 'con_observaciones',
       observed_at = coalesce(p.observed_at, src.observed_at),
       updated_at = now()
  from (
    select l.project_id, max(r.observed_at) as observed_at
      from public.links l
      join public.link_responses r on r.link_id = l.link_id
     where r.observation is not null
     group by l.project_id
  ) src
 where p.id = src.project_id
   and p.status = 'en_proceso';

-- ---------------------------------------------------------------------------
-- 2) Comentarios de hasta 300 code points
-- ---------------------------------------------------------------------------
-- El CHECK inline original se llama link_responses_observation_check. Se
-- eliminan ambos nombres posibles para que la migración sea re-ejecutable.
alter table public.link_responses
  drop constraint if exists link_responses_observation_check;
alter table public.link_responses
  drop constraint if exists link_responses_observation_max_300;

alter table public.link_responses
  add constraint link_responses_observation_max_300
  check (observation is null or char_length(observation) between 1 and 300);

comment on column public.link_responses.observation is
  'Texto 1..300 code points; comentario único del cliente (antes 280).';

-- ---------------------------------------------------------------------------
-- 3) RPC de APROBACIÓN
-- ----------------------------------------------------------------------------
-- Se conserva el soporte histórico de `rejected` para links viejos, pero el
-- visor nuevo solo llama con `approved`. Además de `link_responses` y
-- `link_approvals`, actualiza `projects.status` en la misma transacción.
-- ---------------------------------------------------------------------------
create or replace function public.link_register_decision(
  p_link_id text,
  p_decision text,
  p_variant_id text,
  p_observation text default null,
  p_channel text default null,
  p_user_agent text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link public.links%rowtype;
  v_response public.link_responses%rowtype;
  v_has_response boolean := false;
  v_observation text;
  v_legacy_variant text;
  v_legacy_at timestamptz;
  v_user_agent text := left(nullif(btrim(coalesce(p_user_agent, '')), ''), 200);
begin
  if p_decision is null or p_decision not in ('approved', 'rejected') then
    return jsonb_build_object('ok', false, 'code', 'INVALID_DECISION');
  end if;
  if p_variant_id is null or p_variant_id not in ('A', 'B', 'C') then
    return jsonb_build_object('ok', false, 'code', 'INVALID_VARIANT');
  end if;
  if p_channel is not null and p_channel not in ('email', 'whatsapp') then
    return jsonb_build_object('ok', false, 'code', 'INVALID_CHANNEL');
  end if;
  -- La aprobación no lleva observación ni canal: el comentario va por su
  -- propia ruta y el aviso al taller sale por email.
  if p_decision = 'approved' and p_observation is not null then
    return jsonb_build_object('ok', false, 'code', 'OBSERVATION_NOT_ALLOWED');
  end if;
  if p_decision = 'approved' and p_channel is not null then
    return jsonb_build_object('ok', false, 'code', 'INVALID_CHANNEL');
  end if;

  if p_observation is not null then
    v_observation := nullif(
      btrim(
        regexp_replace(
          regexp_replace(p_observation, E'\r\n?', E'\n', 'g'),
          E'\n{3,}', E'\n\n', 'g'
        )
      ),
      ''
    );
    if v_observation is null or char_length(v_observation) > 300 then
      return jsonb_build_object('ok', false, 'code', 'INVALID_OBSERVATION');
    end if;
  end if;

  select * into v_link
  from public.links
  where link_id = p_link_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'LINK_NOT_FOUND');
  end if;
  if v_link.expires_at <= now() then
    return jsonb_build_object('ok', false, 'code', 'LINK_EXPIRED');
  end if;

  if coalesce(jsonb_typeof(v_link.payload -> 'variants'), 'null') <> 'array' then
    return jsonb_build_object('ok', false, 'code', 'INVALID_VARIANT');
  end if;
  if not exists (
    select 1
    from jsonb_array_elements(v_link.payload -> 'variants') as variant
    where variant ->> 'id' = p_variant_id
  ) then
    return jsonb_build_object('ok', false, 'code', 'INVALID_VARIANT');
  end if;

  select * into v_response
  from public.link_responses
  where link_id = p_link_id;

  v_has_response := found;

  -- Legacy (R14.13): la última aprobación vieja es una decisión aprobada.
  if (not v_has_response or v_response.decision is null) then
    select variant_id, approved_at
    into v_legacy_variant, v_legacy_at
    from public.link_approvals
    where link_id = p_link_id
    order by approved_at desc
    limit 1;

    if found then
      update public.projects
         set status = 'aprobado',
             approved_at = coalesce(approved_at, v_legacy_at, now()),
             updated_at = now()
       where id = v_link.project_id
         and user_id = v_link.user_id;

      return jsonb_build_object(
        'ok', false,
        'code', 'DECISION_TAKEN',
        'legacy', true,
        'decision', 'approved',
        'decision_variant_id', v_legacy_variant,
        'decided_at', v_legacy_at,
        'response', case when v_has_response then to_jsonb(v_response) else null end
      );
    end if;
  end if;

  if v_has_response and v_response.decision is not null then
    if v_response.decision = p_decision and v_response.decision_variant_id = p_variant_id then
      -- R14.4/R14.7: un motivo DISTINTO no es un reintento idempotente.
      if p_decision = 'rejected'
         and p_observation is not null
         and v_response.observation is not null
         and v_observation <> v_response.observation then
        return jsonb_build_object(
          'ok', false,
          'code', 'OBSERVATION_TAKEN',
          'response', to_jsonb(v_response)
        );
      end if;

      if p_decision = 'approved' then
        update public.projects
           set status = 'aprobado',
               approved_at = coalesce(approved_at, v_response.decided_at, now()),
               updated_at = now()
         where id = v_link.project_id
           and user_id = v_link.user_id;

        return jsonb_build_object('ok', true, 'already', true, 'response', to_jsonb(v_response));
      end if;

      if p_channel = v_response.decision_channel then
        return jsonb_build_object('ok', true, 'already', true, 'response', to_jsonb(v_response));
      end if;

      -- Fallback honesto del aviso de rechazo legacy: el email no salió.
      if v_response.decision_channel = 'email'
         and v_response.decision_email_sent_at is null
         and p_channel = 'whatsapp' then
        update public.link_responses
        set decision_channel = 'whatsapp',
            decision_email_error = null
        where link_id = p_link_id
        returning * into v_response;

        return jsonb_build_object(
          'ok', true,
          'already', true,
          'fallback', true,
          'response', to_jsonb(v_response)
        );
      end if;
    end if;

    return jsonb_build_object(
      'ok', false,
      'code', 'DECISION_TAKEN',
      'response', to_jsonb(v_response)
    );
  end if;

  if p_decision = 'rejected' then
    -- Rechazo reutilizando una observación ya enviada (R14.3/R14.4).
    if v_has_response and v_response.observation is not null then
      if v_observation is not null and v_observation <> v_response.observation then
        return jsonb_build_object(
          'ok', false,
          'code', 'OBSERVATION_TAKEN',
          'response', to_jsonb(v_response)
        );
      end if;
      if p_channel is null then
        return jsonb_build_object('ok', false, 'code', 'INVALID_CHANNEL');
      end if;

      update public.link_responses
      set decision = 'rejected',
          decision_variant_id = p_variant_id,
          decided_at = now(),
          decision_channel = p_channel,
          decision_user_agent = v_user_agent
      where link_id = p_link_id
      returning * into v_response;

      return jsonb_build_object('ok', true, 'already', false, 'response', to_jsonb(v_response));
    end if;

    if v_observation is null then
      return jsonb_build_object('ok', false, 'code', 'OBSERVATION_REQUIRED');
    end if;
    if p_channel is null then
      return jsonb_build_object('ok', false, 'code', 'INVALID_CHANNEL');
    end if;

    insert into public.link_responses (
      link_id, decision, decision_variant_id, decided_at, decision_channel, decision_user_agent,
      observation, observed_at, observation_channel, observation_user_agent
    ) values (
      p_link_id, 'rejected', p_variant_id, now(), p_channel, v_user_agent,
      v_observation, now(), p_channel, v_user_agent
    )
    returning * into v_response;

    return jsonb_build_object('ok', true, 'already', false, 'response', to_jsonb(v_response));
  end if;

  -- Aprobación: el comentario va por la ruta aparte. El proyecto pasa a
  -- `aprobado` con la fecha/hora de esta aprobación.
  if v_has_response then
    update public.link_responses
    set decision = 'approved',
        decision_variant_id = p_variant_id,
        decided_at = now(),
        decision_channel = null,
        decision_user_agent = v_user_agent
    where link_id = p_link_id
    returning * into v_response;
  else
    insert into public.link_responses (
      link_id, decision, decision_variant_id, decided_at, decision_user_agent
    ) values (
      p_link_id, 'approved', p_variant_id, now(), v_user_agent
    )
    returning * into v_response;
  end if;

  -- Doble escritura legacy: el badge histórico y los consumidores viejos siguen.
  insert into public.link_approvals (link_id, variant_id, approved_at, user_agent)
  values (p_link_id, p_variant_id, v_response.decided_at, v_user_agent);

  update public.projects
     set status = 'aprobado',
         approved_at = v_response.decided_at,
         updated_at = now()
   where id = v_link.project_id
     and user_id = v_link.user_id;

  return jsonb_build_object('ok', true, 'already', false, 'response', to_jsonb(v_response));
end;
$$;

revoke all on function public.link_register_decision(text, text, text, text, text, text) from public;
grant execute on function public.link_register_decision(text, text, text, text, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- 4) RPC de COMENTARIO
-- ----------------------------------------------------------------------------
-- Un comentario por link. Se puede enviar antes de aprobar; una vez aprobado
-- ya no se aceptan comentarios nuevos (la UI también deshabilita el botón).
-- ---------------------------------------------------------------------------
create or replace function public.link_register_observation(
  p_link_id text,
  p_message text,
  p_channel text,
  p_user_agent text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link public.links%rowtype;
  v_response public.link_responses%rowtype;
  v_has_response boolean := false;
  v_message text;
  v_user_agent text := left(nullif(btrim(coalesce(p_user_agent, '')), ''), 200);
begin
  if p_channel is null or p_channel not in ('email', 'whatsapp') then
    return jsonb_build_object('ok', false, 'code', 'INVALID_CHANNEL');
  end if;

  v_message := nullif(
    btrim(
      regexp_replace(
        regexp_replace(coalesce(p_message, ''), E'\r\n?', E'\n', 'g'),
        E'\n{3,}', E'\n\n', 'g'
      )
    ),
    ''
  );
  if v_message is null or char_length(v_message) > 300 then
    return jsonb_build_object('ok', false, 'code', 'INVALID_OBSERVATION');
  end if;

  select * into v_link
  from public.links
  where link_id = p_link_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'LINK_NOT_FOUND');
  end if;
  if v_link.expires_at <= now() then
    return jsonb_build_object('ok', false, 'code', 'LINK_EXPIRED');
  end if;

  select * into v_response
  from public.link_responses
  where link_id = p_link_id;

  v_has_response := found;

  if v_has_response and v_response.observation is not null then
    if v_message = v_response.observation then
      if p_channel = v_response.observation_channel then
        if v_response.decision is null then
          update public.projects
             set status = 'con_observaciones',
                 observed_at = coalesce(observed_at, v_response.observed_at, now()),
                 updated_at = now()
           where id = v_link.project_id
             and user_id = v_link.user_id;
        end if;

        return jsonb_build_object('ok', true, 'already', true, 'response', to_jsonb(v_response));
      end if;

      -- Fallback honesto legacy: el email no salió, el cliente elige WhatsApp.
      if v_response.observation_channel = 'email'
         and v_response.observation_email_sent_at is null
         and p_channel = 'whatsapp' then
        update public.link_responses
        set observation_channel = 'whatsapp',
            observation_email_error = null
        where link_id = p_link_id
        returning * into v_response;

        if v_response.decision is null then
          update public.projects
             set status = 'con_observaciones',
                 observed_at = coalesce(observed_at, v_response.observed_at, now()),
                 updated_at = now()
           where id = v_link.project_id
             and user_id = v_link.user_id;
        end if;

        return jsonb_build_object(
          'ok', true,
          'already', true,
          'fallback', true,
          'response', to_jsonb(v_response)
        );
      end if;
    end if;

    return jsonb_build_object(
      'ok', false,
      'code', 'OBSERVATION_TAKEN',
      'response', to_jsonb(v_response)
    );
  end if;

  -- El visor nuevo deshabilita "Comentar" después de aprobar. La RPC también
  -- lo bloquea para que un POST viejo no baje el proyecto de `aprobado`.
  if v_has_response and v_response.decision is not null then
    return jsonb_build_object(
      'ok', false,
      'code', 'DECISION_TAKEN',
      'response', to_jsonb(v_response)
    );
  end if;

  if v_has_response then
    update public.link_responses
    set observation = v_message,
        observed_at = now(),
        observation_channel = p_channel,
        observation_user_agent = v_user_agent
    where link_id = p_link_id
    returning * into v_response;
  else
    insert into public.link_responses (
      link_id, observation, observed_at, observation_channel, observation_user_agent
    ) values (
      p_link_id, v_message, now(), p_channel, v_user_agent
    )
    returning * into v_response;
  end if;

  update public.projects
     set status = 'con_observaciones',
         observed_at = v_response.observed_at,
         updated_at = now()
   where id = v_link.project_id
     and user_id = v_link.user_id;

  return jsonb_build_object('ok', true, 'already', false, 'response', to_jsonb(v_response));
end;
$$;

revoke all on function public.link_register_observation(text, text, text, text) from public;
grant execute on function public.link_register_observation(text, text, text, text) to service_role;

-- ============================================================================
-- Verificación (copiable en el SQL Editor):
--
--   select column_name, data_type, column_default
--     from information_schema.columns
--    where table_schema = 'public' and table_name = 'projects'
--      and column_name in ('status', 'approved_at', 'observed_at');
--
--   select conname, pg_get_constraintdef(oid)
--     from pg_constraint
--    where conrelid = 'public.link_responses'::regclass
--      and conname = 'link_responses_observation_max_300';
--
--   -- El CHECK del proyecto debe aceptar los tres estados:
--   select conname, pg_get_constraintdef(oid)
--     from pg_constraint
--    where conrelid = 'public.projects'::regclass
--      and conname = 'projects_status_check';
-- ============================================================================
