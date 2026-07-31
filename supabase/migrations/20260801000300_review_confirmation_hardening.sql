alter table public.pokemon_instances
  drop constraint pokemon_instances_estimated_level_check,
  add constraint pokemon_instances_estimated_level_check
    check (
      estimated_level is null
      or (
        estimated_level between 1 and 50
        and mod(estimated_level * 2, 1) = 0
      )
    );

alter table public.pokemon_observations
  drop constraint pokemon_observations_estimated_level_check,
  add constraint pokemon_observations_estimated_level_check
    check (
      estimated_level is null
      or (
        estimated_level between 1 and 50
        and mod(estimated_level * 2, 1) = 0
      )
    );

alter function public.confirm_recognition_job(
  uuid,
  bigint,
  jsonb,
  jsonb,
  jsonb,
  uuid
) rename to confirm_recognition_job_v2;

revoke execute on function public.confirm_recognition_job_v2(
  uuid,
  bigint,
  jsonb,
  jsonb,
  jsonb,
  uuid
) from public, anon, authenticated;

create or replace function public.confirm_recognition_job(
  p_job_id uuid,
  p_species_id bigint,
  p_pokemon_data jsonb,
  p_moves jsonb default '[]'::jsonb,
  p_confirmed_fields jsonb default '{}'::jsonb,
  p_existing_pokemon_instance_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_instance_id uuid;
  v_field_name text;
  v_confirmed_value jsonb;
  v_confirmed_field_count integer;
  v_allowed_fields constant text[] := array[
    'displayed_name',
    'nickname',
    'pokemon_species_name',
    'cp',
    'hp_current',
    'hp_max',
    'estimated_level',
    'level_confidence',
    'gender',
    'attack_iv',
    'defense_iv',
    'hp_iv',
    'iv_percentage',
    'appraisal_stars',
    'is_shiny',
    'is_lucky',
    'is_shadow',
    'is_purified',
    'is_favorite',
    'is_best_buddy',
    'caught_date',
    'caught_location_raw',
    'caught_country',
    'caught_city',
    'caught_district'
  ]::text[];
begin
  if v_user_id is null then
    raise exception 'Authentication is required to confirm a recognition job';
  end if;

  if jsonb_typeof(p_confirmed_fields) is distinct from 'object' then
    raise exception using
      errcode = '22023',
      message = 'p_confirmed_fields must be a JSON object';
  end if;

  select count(*)
  into v_confirmed_field_count
  from jsonb_object_keys(p_confirmed_fields);

  if v_confirmed_field_count > 32
    or octet_length(p_confirmed_fields::text) > 65536
  then
    raise exception using
      errcode = '22023',
      message = 'p_confirmed_fields exceeds the allowed size';
  end if;

  for v_field_name in
    select key
    from jsonb_each(p_confirmed_fields)
  loop
    if not (v_field_name = any(v_allowed_fields)) then
      raise exception using
        errcode = '22023',
        message = 'confirmed_field_not_allowed: ' || v_field_name;
    end if;
  end loop;

  v_instance_id := public.confirm_recognition_job_v2(
    p_job_id,
    p_species_id,
    p_pokemon_data,
    p_moves,
    p_confirmed_fields,
    p_existing_pokemon_instance_id
  );

  for v_field_name, v_confirmed_value in
    select key, value
    from jsonb_each(p_confirmed_fields)
  loop
    insert into public.recognition_fields (
      job_id,
      field_name,
      raw_text,
      normalized_value,
      confirmed_value,
      confidence,
      extraction_method,
      roi,
      is_confirmed
    )
    values (
      p_job_id,
      v_field_name,
      null,
      null,
      v_confirmed_value,
      1,
      'user_confirmed',
      null,
      true
    )
    on conflict (job_id, field_name) do update
    set
      confirmed_value = excluded.confirmed_value,
      is_confirmed = true;
  end loop;

  return v_instance_id;
end;
$$;

revoke execute on function public.confirm_recognition_job(
  uuid,
  bigint,
  jsonb,
  jsonb,
  jsonb,
  uuid
) from public, anon;

grant execute on function public.confirm_recognition_job(
  uuid,
  bigint,
  jsonb,
  jsonb,
  jsonb,
  uuid
) to authenticated;

comment on function public.confirm_recognition_job(
  uuid,
  bigint,
  jsonb,
  jsonb,
  jsonb,
  uuid
) is
  'Confirms an owned review job and upserts allowlisted human audit fields.';
