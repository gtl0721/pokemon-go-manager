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
  v_upload_id uuid;
  v_job_status text;
  v_upload_status text;
  v_instance_id uuid;
  v_move jsonb;
  v_field_name text;
  v_confirmed_value jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication is required to confirm a recognition job';
  end if;

  if jsonb_typeof(p_pokemon_data) is distinct from 'object' then
    raise exception 'p_pokemon_data must be a JSON object';
  end if;

  if jsonb_typeof(p_moves) is distinct from 'array' then
    raise exception 'p_moves must be a JSON array';
  end if;

  if jsonb_typeof(p_confirmed_fields) is distinct from 'object' then
    raise exception 'p_confirmed_fields must be a JSON object';
  end if;

  select
    job.upload_id,
    job.status,
    upload.upload_status
  into
    v_upload_id,
    v_job_status,
    v_upload_status
  from public.recognition_jobs as job
  join public.uploads as upload
    on upload.id = job.upload_id
  where job.id = p_job_id
    and upload.user_id = v_user_id
  for update of job, upload;

  if not found then
    raise exception 'Recognition job was not found or is not owned by the current user';
  end if;

  if v_job_status <> 'needs_review' then
    raise exception 'Recognition job must have status needs_review';
  end if;

  if v_upload_status <> 'needs_review' then
    raise exception 'Upload must have status needs_review';
  end if;

  perform 1
  from public.pokemon_species
  where id = p_species_id;

  if not found then
    raise exception 'Selected Pokémon species does not exist';
  end if;

  if p_existing_pokemon_instance_id is null then
    insert into public.pokemon_instances (
      user_id,
      species_id,
      nickname,
      cp,
      hp_current,
      hp_max,
      estimated_level,
      attack_iv,
      defense_iv,
      stamina_iv,
      is_shiny,
      is_lucky,
      is_shadow,
      is_purified,
      is_favorite,
      is_best_buddy,
      size_class,
      height_m,
      weight_kg,
      caught_at,
      caught_location,
      source_upload_id,
      status
    )
    values (
      v_user_id,
      p_species_id,
      p_pokemon_data ->> 'nickname',
      (p_pokemon_data ->> 'cp')::integer,
      (p_pokemon_data ->> 'hp_current')::integer,
      (p_pokemon_data ->> 'hp_max')::integer,
      (p_pokemon_data ->> 'estimated_level')::numeric(4, 1),
      (p_pokemon_data ->> 'attack_iv')::smallint,
      (p_pokemon_data ->> 'defense_iv')::smallint,
      (p_pokemon_data ->> 'stamina_iv')::smallint,
      (p_pokemon_data ->> 'is_shiny')::boolean,
      (p_pokemon_data ->> 'is_lucky')::boolean,
      (p_pokemon_data ->> 'is_shadow')::boolean,
      (p_pokemon_data ->> 'is_purified')::boolean,
      (p_pokemon_data ->> 'is_favorite')::boolean,
      (p_pokemon_data ->> 'is_best_buddy')::boolean,
      p_pokemon_data ->> 'size_class',
      (p_pokemon_data ->> 'height_m')::numeric(8, 3),
      (p_pokemon_data ->> 'weight_kg')::numeric(10, 3),
      (p_pokemon_data ->> 'caught_at')::timestamptz,
      p_pokemon_data ->> 'caught_location',
      v_upload_id,
      coalesce(p_pokemon_data ->> 'status', 'active')
    )
    returning id into v_instance_id;
  else
    select instance.id
    into v_instance_id
    from public.pokemon_instances as instance
    where instance.id = p_existing_pokemon_instance_id
      and instance.user_id = v_user_id
    for update;

    if not found then
      raise exception 'Existing Pokémon instance was not found or is not owned by the current user';
    end if;

    update public.pokemon_instances as instance
    set
      species_id = p_species_id,
      nickname = case
        when p_pokemon_data ? 'nickname' then p_pokemon_data ->> 'nickname'
        else instance.nickname
      end,
      cp = case
        when p_pokemon_data ? 'cp' then (p_pokemon_data ->> 'cp')::integer
        else instance.cp
      end,
      hp_current = case
        when p_pokemon_data ? 'hp_current'
          then (p_pokemon_data ->> 'hp_current')::integer
        else instance.hp_current
      end,
      hp_max = case
        when p_pokemon_data ? 'hp_max' then (p_pokemon_data ->> 'hp_max')::integer
        else instance.hp_max
      end,
      estimated_level = case
        when p_pokemon_data ? 'estimated_level'
          then (p_pokemon_data ->> 'estimated_level')::numeric(4, 1)
        else instance.estimated_level
      end,
      attack_iv = case
        when p_pokemon_data ? 'attack_iv'
          then (p_pokemon_data ->> 'attack_iv')::smallint
        else instance.attack_iv
      end,
      defense_iv = case
        when p_pokemon_data ? 'defense_iv'
          then (p_pokemon_data ->> 'defense_iv')::smallint
        else instance.defense_iv
      end,
      stamina_iv = case
        when p_pokemon_data ? 'stamina_iv'
          then (p_pokemon_data ->> 'stamina_iv')::smallint
        else instance.stamina_iv
      end,
      is_shiny = case
        when p_pokemon_data ? 'is_shiny'
          then (p_pokemon_data ->> 'is_shiny')::boolean
        else instance.is_shiny
      end,
      is_lucky = case
        when p_pokemon_data ? 'is_lucky'
          then (p_pokemon_data ->> 'is_lucky')::boolean
        else instance.is_lucky
      end,
      is_shadow = case
        when p_pokemon_data ? 'is_shadow'
          then (p_pokemon_data ->> 'is_shadow')::boolean
        else instance.is_shadow
      end,
      is_purified = case
        when p_pokemon_data ? 'is_purified'
          then (p_pokemon_data ->> 'is_purified')::boolean
        else instance.is_purified
      end,
      is_favorite = case
        when p_pokemon_data ? 'is_favorite'
          then (p_pokemon_data ->> 'is_favorite')::boolean
        else instance.is_favorite
      end,
      is_best_buddy = case
        when p_pokemon_data ? 'is_best_buddy'
          then (p_pokemon_data ->> 'is_best_buddy')::boolean
        else instance.is_best_buddy
      end,
      size_class = case
        when p_pokemon_data ? 'size_class' then p_pokemon_data ->> 'size_class'
        else instance.size_class
      end,
      height_m = case
        when p_pokemon_data ? 'height_m'
          then (p_pokemon_data ->> 'height_m')::numeric(8, 3)
        else instance.height_m
      end,
      weight_kg = case
        when p_pokemon_data ? 'weight_kg'
          then (p_pokemon_data ->> 'weight_kg')::numeric(10, 3)
        else instance.weight_kg
      end,
      caught_at = case
        when p_pokemon_data ? 'caught_at'
          then (p_pokemon_data ->> 'caught_at')::timestamptz
        else instance.caught_at
      end,
      caught_location = case
        when p_pokemon_data ? 'caught_location'
          then p_pokemon_data ->> 'caught_location'
        else instance.caught_location
      end,
      source_upload_id = v_upload_id,
      status = case
        when p_pokemon_data ? 'status' then p_pokemon_data ->> 'status'
        else instance.status
      end
    where instance.id = v_instance_id;
  end if;

  delete from public.pokemon_instance_moves
  where pokemon_instance_id = v_instance_id;

  for v_move in
    select value
    from jsonb_array_elements(p_moves)
  loop
    if jsonb_typeof(v_move) is distinct from 'object' then
      raise exception 'Every p_moves entry must be a JSON object';
    end if;

    if v_move ->> 'move_slot' not in ('fast', 'charged_1', 'charged_2') then
      raise exception 'Move slot must be fast, charged_1, or charged_2';
    end if;

    if nullif(btrim(v_move ->> 'move_name'), '') is null then
      raise exception 'Move name must not be empty';
    end if;

    insert into public.pokemon_instance_moves (
      pokemon_instance_id,
      move_slot,
      move_key,
      move_name,
      is_legacy,
      is_elite_required,
      observed_at
    )
    values (
      v_instance_id,
      v_move ->> 'move_slot',
      nullif(btrim(v_move ->> 'move_key'), ''),
      v_move ->> 'move_name',
      coalesce((v_move ->> 'is_legacy')::boolean, false),
      coalesce((v_move ->> 'is_elite_required')::boolean, false),
      now()
    );
  end loop;

  insert into public.pokemon_observations (
    pokemon_instance_id,
    upload_id,
    cp,
    hp_current,
    hp_max,
    estimated_level,
    observed_moves,
    observed_at
  )
  select
    instance.id,
    v_upload_id,
    instance.cp,
    instance.hp_current,
    instance.hp_max,
    instance.estimated_level,
    p_moves,
    now()
  from public.pokemon_instances as instance
  where instance.id = v_instance_id;

  for v_field_name, v_confirmed_value in
    select key, value
    from jsonb_each(p_confirmed_fields)
  loop
    update public.recognition_fields
    set
      confirmed_value = v_confirmed_value,
      is_confirmed = true
    where job_id = p_job_id
      and field_name = v_field_name;
  end loop;

  update public.recognition_jobs
  set
    status = 'confirmed',
    finished_at = now(),
    error_code = null,
    error_message = null
  where id = p_job_id;

  update public.uploads
  set upload_status = 'confirmed'
  where id = v_upload_id;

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
