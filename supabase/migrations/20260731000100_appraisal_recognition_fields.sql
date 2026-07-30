alter table public.pokemon_instances
  add column gender text,
  add column level_confidence numeric(5, 4),
  add column iv_percentage numeric(5, 2),
  add column appraisal_stars smallint,
  add column caught_country text,
  add column caught_city text,
  add column caught_district text;

alter table public.pokemon_instances
  drop constraint pokemon_instances_estimated_level_check,
  add constraint pokemon_instances_estimated_level_check
    check (estimated_level is null or estimated_level between 1 and 50),
  add constraint pokemon_instances_level_confidence_check
    check (level_confidence is null or level_confidence between 0 and 1),
  add constraint pokemon_instances_gender_check
    check (gender is null or gender in ('male', 'female', 'genderless')),
  add constraint pokemon_instances_iv_percentage_check
    check (iv_percentage is null or iv_percentage between 0 and 100),
  add constraint pokemon_instances_appraisal_stars_check
    check (appraisal_stars is null or appraisal_stars between 0 and 4);

alter table public.pokemon_observations
  drop constraint pokemon_observations_estimated_level_check,
  add constraint pokemon_observations_estimated_level_check
    check (estimated_level is null or estimated_level between 1 and 50);

alter function public.complete_recognition_job(
  uuid,
  text,
  jsonb,
  text,
  text,
  text,
  text,
  text,
  jsonb,
  text,
  text
) rename to complete_recognition_job_v1;

revoke execute on function public.complete_recognition_job_v1(
  uuid,
  text,
  jsonb,
  text,
  text,
  text,
  text,
  text,
  jsonb,
  text,
  text
) from public, anon, authenticated, service_role;

create or replace function public.complete_recognition_job(
  p_job_id uuid,
  p_worker_id text,
  p_fields jsonb,
  p_engine_name text,
  p_engine_version text,
  p_pipeline_version text,
  p_worker_version text,
  p_parser_version text,
  p_output_metadata jsonb default '{}'::jsonb,
  p_screen_type text default 'unknown',
  p_job_confidence text default 'low'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_field jsonb;
  v_field_name text;
  v_legacy_fields jsonb := '[]'::jsonb;
  v_extended_fields jsonb := '[]'::jsonb;
  v_result jsonb;
begin
  if jsonb_typeof(p_fields) <> 'array'
    or jsonb_array_length(p_fields) > 32
    or pg_column_size(p_fields) > 65536
  then
    raise exception using errcode = '22023', message = 'worker_invalid_fields';
  end if;

  for v_field in select value from jsonb_array_elements(p_fields)
  loop
    v_field_name := v_field ->> 'field_name';
    if v_field_name is null
      or v_field_name not in (
        'displayed_name',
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
      )
      or jsonb_typeof(v_field -> 'confidence') <> 'number'
      or (v_field ->> 'confidence')::numeric not between 0 and 1
      or coalesce(char_length(v_field ->> 'raw_text'), 0) > 500
      or coalesce(v_field ->> 'raw_text', '') ~ '[[:cntrl:]]'
      or jsonb_typeof(coalesce(v_field -> 'metadata', '{}'::jsonb)) <> 'object'
      or coalesce(v_field ->> 'extraction_method', '') not in (
        'ocr',
        'bar_geometry',
        'arc_geometry',
        'icon_detection',
        'color_analysis',
        'derived',
        'user_confirmed',
        'paddleocr',
        'paddleocr_displayed_text',
        'paddleocr_species_exact_match'
      )
    then
      raise exception using errcode = '22023', message = 'worker_invalid_field';
    end if;

    if v_field_name in (
      'displayed_name',
      'pokemon_species_name',
      'cp',
      'hp_current',
      'hp_max',
      'is_shiny',
      'is_lucky',
      'is_shadow',
      'is_purified',
      'is_favorite',
      'is_best_buddy'
    ) then
      v_legacy_fields := v_legacy_fields || jsonb_build_array(v_field);
    else
      v_extended_fields := v_extended_fields || jsonb_build_array(v_field);
    end if;
  end loop;

  v_result := public.complete_recognition_job_v1(
    p_job_id,
    p_worker_id,
    v_legacy_fields,
    p_engine_name,
    p_engine_version,
    p_pipeline_version,
    p_worker_version,
    p_parser_version,
    p_output_metadata,
    p_screen_type,
    p_job_confidence
  );

  for v_field in select value from jsonb_array_elements(v_extended_fields)
  loop
    insert into public.recognition_fields (
      job_id,
      field_name,
      raw_text,
      normalized_value,
      confidence,
      extraction_method,
      roi,
      is_confirmed
    )
    values (
      p_job_id,
      v_field ->> 'field_name',
      nullif(v_field ->> 'raw_text', ''),
      v_field -> 'normalized_value',
      (v_field ->> 'confidence')::numeric,
      v_field ->> 'extraction_method',
      coalesce(v_field -> 'metadata', '{}'::jsonb),
      false
    );
  end loop;

  return v_result || jsonb_build_object(
    'field_count',
    jsonb_array_length(p_fields)
  );
end;
$$;

revoke execute on function public.complete_recognition_job(
  uuid,
  text,
  jsonb,
  text,
  text,
  text,
  text,
  text,
  jsonb,
  text,
  text
) from public, anon, authenticated;

grant execute on function public.complete_recognition_job(
  uuid,
  text,
  jsonb,
  text,
  text,
  text,
  text,
  text,
  jsonb,
  text,
  text
) to service_role;

alter function public.confirm_recognition_job(
  uuid,
  bigint,
  jsonb,
  jsonb,
  jsonb,
  uuid
) rename to confirm_recognition_job_v1;

revoke execute on function public.confirm_recognition_job_v1(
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
  v_pokemon_data jsonb := p_pokemon_data;
begin
  if v_user_id is null then
    raise exception 'Authentication is required to confirm a recognition job';
  end if;

  if p_pokemon_data ? 'hp_iv' then
    v_pokemon_data := v_pokemon_data
      || jsonb_build_object('stamina_iv', p_pokemon_data -> 'hp_iv');
  end if;

  v_instance_id := public.confirm_recognition_job_v1(
    p_job_id,
    p_species_id,
    v_pokemon_data,
    p_moves,
    p_confirmed_fields,
    p_existing_pokemon_instance_id
  );

  update public.pokemon_instances as instance
  set
    gender = case
      when p_pokemon_data ? 'gender' then p_pokemon_data ->> 'gender'
      else instance.gender
    end,
    level_confidence = case
      when p_pokemon_data ? 'level_confidence'
        then (p_pokemon_data ->> 'level_confidence')::numeric(5, 4)
      else instance.level_confidence
    end,
    iv_percentage = case
      when instance.attack_iv is not null
        and instance.defense_iv is not null
        and instance.stamina_iv is not null
      then round(
        (
          instance.attack_iv
          + instance.defense_iv
          + instance.stamina_iv
        )::numeric / 45 * 100,
        2
      )
      else null
    end,
    appraisal_stars = case
      when instance.attack_iv is null
        or instance.defense_iv is null
        or instance.stamina_iv is null
      then null
      when instance.attack_iv + instance.defense_iv + instance.stamina_iv = 45 then 4
      when instance.attack_iv + instance.defense_iv + instance.stamina_iv >= 37 then 3
      when instance.attack_iv + instance.defense_iv + instance.stamina_iv >= 30 then 2
      when instance.attack_iv + instance.defense_iv + instance.stamina_iv >= 23 then 1
      else 0
    end,
    caught_country = case
      when p_pokemon_data ? 'caught_country'
        then p_pokemon_data ->> 'caught_country'
      else instance.caught_country
    end,
    caught_city = case
      when p_pokemon_data ? 'caught_city' then p_pokemon_data ->> 'caught_city'
      else instance.caught_city
    end,
    caught_district = case
      when p_pokemon_data ? 'caught_district'
        then p_pokemon_data ->> 'caught_district'
      else instance.caught_district
    end
  where instance.id = v_instance_id
    and instance.user_id = v_user_id;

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
