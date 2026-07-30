alter table public.recognition_jobs
  add column max_attempts integer not null default 3,
  add column heartbeat_at timestamptz,
  add column lease_expires_at timestamptz,
  add column next_attempt_at timestamptz not null default now(),
  add column engine_name text,
  add column engine_version text,
  add column pipeline_version text,
  add column output_metadata jsonb not null default '{}'::jsonb,
  add column job_confidence text;

alter table public.recognition_jobs
  add constraint recognition_jobs_max_attempts_check
    check (max_attempts between 1 and 10),
  add constraint recognition_jobs_attempt_limit_check
    check (attempt_count <= max_attempts),
  add constraint recognition_jobs_lease_state_check
    check (
      (
        status = 'processing'
        and locked_at is not null
        and locked_by is not null
        and btrim(locked_by) <> ''
        and heartbeat_at is not null
        and lease_expires_at is not null
        and lease_expires_at > locked_at
      )
      or (
        status <> 'processing'
        and locked_at is null
        and locked_by is null
        and heartbeat_at is null
        and lease_expires_at is null
      )
    ),
  add constraint recognition_jobs_error_code_check
    check (
      error_code is null
      or (
        char_length(error_code) between 1 and 64
        and error_code ~ '^[a-z0-9_]+$'
      )
    ),
  add constraint recognition_jobs_error_message_check
    check (
      error_message is null
      or (
        char_length(error_message) between 1 and 500
        and error_message !~ '[[:cntrl:]]'
      )
    ),
  add constraint recognition_jobs_engine_name_check
    check (engine_name is null or char_length(btrim(engine_name)) between 1 and 64),
  add constraint recognition_jobs_engine_version_check
    check (engine_version is null or char_length(btrim(engine_version)) between 1 and 64),
  add constraint recognition_jobs_pipeline_version_check
    check (
      pipeline_version is null
      or char_length(btrim(pipeline_version)) between 1 and 64
    ),
  add constraint recognition_jobs_output_metadata_check
    check (
      jsonb_typeof(output_metadata) = 'object'
      and pg_column_size(output_metadata) <= 65536
    ),
  add constraint recognition_jobs_confidence_check
    check (job_confidence is null or job_confidence in ('high', 'medium', 'low'));

drop index if exists public.recognition_jobs_active_queue_idx;

create index recognition_jobs_queue_claim_idx
  on public.recognition_jobs (next_attempt_at, created_at, id)
  where status = 'queued';

create index recognition_jobs_stale_lease_idx
  on public.recognition_jobs (lease_expires_at, id)
  where status = 'processing';

create or replace function public.finalize_upload(p_upload_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, storage, auth
as $$
declare
  v_user_id uuid := auth.uid();
  v_upload public.uploads%rowtype;
  v_object storage.objects%rowtype;
  v_object_size bigint;
  v_object_type text;
  v_job public.recognition_jobs%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'upload_unauthenticated';
  end if;

  select *
  into v_upload
  from public.uploads
  where id = p_upload_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'upload_not_found';
  end if;

  if v_upload.user_id <> v_user_id then
    raise exception using errcode = '42501', message = 'upload_permission_denied';
  end if;

  select *
  into v_job
  from public.recognition_jobs
  where upload_id = v_upload.id;

  if found then
    return jsonb_build_object(
      'upload_id', v_upload.id,
      'job_id', v_job.id,
      'upload_status', v_upload.upload_status,
      'job_status', v_job.status,
      'idempotent', true
    );
  end if;

  if v_upload.upload_status <> 'uploading' then
    raise exception using errcode = 'P0001', message = 'upload_invalid_state';
  end if;

  select *
  into v_object
  from storage.objects
  where bucket_id = 'pokemon-screenshots'
    and name = v_upload.storage_path;

  if not found then
    raise exception using errcode = 'P0001', message = 'upload_object_missing';
  end if;

  if coalesce(v_object.metadata ->> 'size', '') !~ '^[0-9]+$' then
    raise exception using errcode = 'P0001', message = 'upload_object_metadata_invalid';
  end if;

  v_object_size := (v_object.metadata ->> 'size')::bigint;
  v_object_type := coalesce(
    v_object.metadata ->> 'mimetype',
    v_object.metadata ->> 'contentType'
  );

  if v_object_size <> v_upload.file_size_bytes
    or v_object_size not between 1 and 10485760
  then
    raise exception using errcode = 'P0001', message = 'upload_object_size_mismatch';
  end if;

  if v_object_type is distinct from v_upload.content_type
    or v_object_type not in ('image/jpeg', 'image/png', 'image/webp')
  then
    raise exception using errcode = 'P0001', message = 'upload_object_type_mismatch';
  end if;

  update public.uploads
  set
    upload_status = 'uploaded',
    uploaded_at = now(),
    failure_code = null
  where id = v_upload.id;

  insert into public.recognition_jobs (upload_id, status)
  values (v_upload.id, 'queued')
  returning * into v_job;

  return jsonb_build_object(
    'upload_id', v_upload.id,
    'job_id', v_job.id,
    'upload_status', 'uploaded',
    'job_status', v_job.status,
    'idempotent', false
  );
end;
$$;

revoke execute on function public.finalize_upload(uuid) from public, anon;
grant execute on function public.finalize_upload(uuid) to authenticated;

create or replace function public.claim_recognition_job(
  p_worker_id text,
  p_lease_seconds integer default 120
)
returns table (
  job_id uuid,
  upload_id uuid,
  owner_id uuid,
  worker_id text,
  bucket text,
  storage_path text,
  content_type text,
  expected_size_bytes bigint,
  expected_width integer,
  expected_height integer,
  attempt_count integer,
  max_attempts integer,
  lease_expires_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job_id uuid;
begin
  if p_worker_id is null
    or char_length(btrim(p_worker_id)) not between 1 and 128
    or p_worker_id ~ '[[:cntrl:]]'
  then
    raise exception using errcode = '22023', message = 'worker_invalid_id';
  end if;

  if p_lease_seconds not between 30 and 900 then
    raise exception using errcode = '22023', message = 'worker_invalid_lease';
  end if;

  select job.id
  into v_job_id
  from public.recognition_jobs as job
  join public.uploads as upload on upload.id = job.upload_id
  where job.status = 'queued'
    and job.next_attempt_at <= now()
    and job.attempt_count < job.max_attempts
    and upload.upload_status in ('uploaded', 'queued')
  order by job.next_attempt_at, job.created_at, job.id
  for update of job skip locked
  limit 1;

  if v_job_id is null then
    return;
  end if;

  update public.recognition_jobs as job
  set
    status = 'processing',
    attempt_count = job.attempt_count + 1,
    locked_by = btrim(p_worker_id),
    locked_at = clock_timestamp(),
    started_at = coalesce(job.started_at, clock_timestamp()),
    heartbeat_at = clock_timestamp(),
    lease_expires_at = clock_timestamp() + make_interval(secs => p_lease_seconds),
    finished_at = null,
    error_code = null,
    error_message = null
  where job.id = v_job_id;

  update public.uploads as upload
  set
    upload_status = 'processing',
    failure_code = null
  from public.recognition_jobs as job
  where job.id = v_job_id
    and upload.id = job.upload_id;

  return query
  select
    job.id,
    upload.id,
    upload.user_id,
    job.locked_by,
    'pokemon-screenshots'::text,
    upload.storage_path,
    upload.content_type,
    upload.file_size_bytes,
    upload.width,
    upload.height,
    job.attempt_count,
    job.max_attempts,
    job.lease_expires_at
  from public.recognition_jobs as job
  join public.uploads as upload on upload.id = job.upload_id
  where job.id = v_job_id;
end;
$$;

create or replace function public.heartbeat_recognition_job(
  p_job_id uuid,
  p_worker_id text,
  p_lease_seconds integer default 120
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lease_expires_at timestamptz;
begin
  if p_lease_seconds not between 30 and 900 then
    raise exception using errcode = '22023', message = 'worker_invalid_lease';
  end if;

  update public.recognition_jobs
  set
    heartbeat_at = clock_timestamp(),
    lease_expires_at = clock_timestamp() + make_interval(secs => p_lease_seconds)
  where id = p_job_id
    and status = 'processing'
    and locked_by = p_worker_id
    and lease_expires_at > clock_timestamp()
  returning lease_expires_at into v_lease_expires_at;

  if v_lease_expires_at is null then
    raise exception using errcode = 'P0001', message = 'worker_lease_lost';
  end if;

  return jsonb_build_object(
    'job_id', p_job_id,
    'worker_id', p_worker_id,
    'lease_expires_at', v_lease_expires_at
  );
end;
$$;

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
set search_path = public
as $$
declare
  v_job public.recognition_jobs%rowtype;
  v_field jsonb;
  v_field_name text;
begin
  select *
  into v_job
  from public.recognition_jobs
  where id = p_job_id
  for update;

  if not found
    or v_job.status <> 'processing'
    or v_job.locked_by is distinct from p_worker_id
    or v_job.lease_expires_at <= clock_timestamp()
  then
    raise exception using errcode = 'P0001', message = 'worker_lease_lost';
  end if;

  if jsonb_typeof(p_fields) <> 'array'
    or jsonb_array_length(p_fields) > 32
    or pg_column_size(p_fields) > 65536
  then
    raise exception using errcode = '22023', message = 'worker_invalid_fields';
  end if;

  if jsonb_typeof(p_output_metadata) <> 'object'
    or pg_column_size(p_output_metadata) > 65536
  then
    raise exception using errcode = '22023', message = 'worker_invalid_metadata';
  end if;

  if p_job_confidence not in ('high', 'medium', 'low') then
    raise exception using errcode = '22023', message = 'worker_invalid_confidence';
  end if;

  if p_screen_type not in ('detail', 'appraisal', 'unknown') then
    raise exception using errcode = '22023', message = 'worker_invalid_screen_type';
  end if;

  delete from public.recognition_fields
  where job_id = p_job_id
    and not is_confirmed;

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
        'is_shiny',
        'is_lucky',
        'is_shadow',
        'is_purified',
        'is_favorite',
        'is_best_buddy'
      )
      or jsonb_typeof(v_field -> 'confidence') <> 'number'
      or (v_field ->> 'confidence')::numeric not between 0 and 1
      or coalesce(char_length(v_field ->> 'raw_text'), 0) > 500
      or coalesce(v_field ->> 'raw_text', '') ~ '[[:cntrl:]]'
      or jsonb_typeof(coalesce(v_field -> 'metadata', '{}'::jsonb)) <> 'object'
    then
      raise exception using errcode = '22023', message = 'worker_invalid_field';
    end if;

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
      v_field_name,
      nullif(v_field ->> 'raw_text', ''),
      v_field -> 'normalized_value',
      (v_field ->> 'confidence')::numeric,
      coalesce(nullif(v_field ->> 'extraction_method', ''), 'paddleocr'),
      coalesce(v_field -> 'metadata', '{}'::jsonb),
      false
    );
  end loop;

  update public.recognition_jobs
  set
    status = 'needs_review',
    worker_version = p_worker_version,
    parser_version = p_parser_version,
    engine_name = p_engine_name,
    engine_version = p_engine_version,
    pipeline_version = p_pipeline_version,
    output_metadata = p_output_metadata,
    job_confidence = p_job_confidence,
    finished_at = clock_timestamp(),
    locked_at = null,
    locked_by = null,
    heartbeat_at = null,
    lease_expires_at = null,
    error_code = null,
    error_message = null
  where id = p_job_id;

  update public.uploads
  set
    upload_status = 'needs_review',
    screen_type = p_screen_type,
    failure_code = null
  where id = v_job.upload_id;

  return jsonb_build_object(
    'job_id', p_job_id,
    'upload_id', v_job.upload_id,
    'job_status', 'needs_review',
    'field_count', jsonb_array_length(p_fields)
  );
end;
$$;

create or replace function public.fail_recognition_job(
  p_job_id uuid,
  p_worker_id text,
  p_retryable boolean,
  p_error_code text,
  p_error_message text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.recognition_jobs%rowtype;
  v_status text;
  v_delay_seconds integer;
begin
  select *
  into v_job
  from public.recognition_jobs
  where id = p_job_id
  for update;

  if not found
    or v_job.status <> 'processing'
    or v_job.locked_by is distinct from p_worker_id
    or v_job.lease_expires_at <= clock_timestamp()
  then
    raise exception using errcode = 'P0001', message = 'worker_lease_lost';
  end if;

  if p_error_code is null
    or p_error_code !~ '^[a-z0-9_]{1,64}$'
    or p_error_message is null
    or char_length(p_error_message) not between 1 and 500
    or p_error_message ~ '[[:cntrl:]]'
  then
    raise exception using errcode = '22023', message = 'worker_invalid_error';
  end if;

  if p_retryable and v_job.attempt_count < v_job.max_attempts then
    v_status := 'queued';
    v_delay_seconds := case v_job.attempt_count when 1 then 5 else 30 end;
  else
    v_status := 'failed';
    v_delay_seconds := 0;
  end if;

  update public.recognition_jobs
  set
    status = v_status,
    next_attempt_at = clock_timestamp() + make_interval(secs => v_delay_seconds),
    finished_at = case when v_status = 'failed' then clock_timestamp() else null end,
    locked_at = null,
    locked_by = null,
    heartbeat_at = null,
    lease_expires_at = null,
    error_code = p_error_code,
    error_message = p_error_message
  where id = p_job_id;

  update public.uploads
  set
    upload_status = v_status,
    failure_code = case when v_status = 'failed' then p_error_code else null end
  where id = v_job.upload_id;

  return jsonb_build_object(
    'job_id', p_job_id,
    'upload_id', v_job.upload_id,
    'job_status', v_status,
    'retryable', p_retryable and v_status = 'queued',
    'attempt_count', v_job.attempt_count,
    'max_attempts', v_job.max_attempts
  );
end;
$$;

create or replace function public.requeue_stale_recognition_jobs(
  p_limit integer default 100
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_requeued integer := 0;
  v_failed integer := 0;
begin
  if p_limit not between 1 and 1000 then
    raise exception using errcode = '22023', message = 'worker_invalid_limit';
  end if;

  with stale as (
    select job.id
    from public.recognition_jobs as job
    where job.status = 'processing'
      and job.lease_expires_at <= clock_timestamp()
    order by job.lease_expires_at, job.id
    for update skip locked
    limit p_limit
  ),
  changed as (
    update public.recognition_jobs as job
    set
      status = case
        when job.attempt_count < job.max_attempts then 'queued'
        else 'failed'
      end,
      next_attempt_at = clock_timestamp(),
      finished_at = case
        when job.attempt_count >= job.max_attempts then clock_timestamp()
        else null
      end,
      locked_at = null,
      locked_by = null,
      heartbeat_at = null,
      lease_expires_at = null,
      error_code = 'worker_lease_expired',
      error_message = 'Worker processing lease expired'
    from stale
    where job.id = stale.id
    returning job.upload_id, job.status
  ),
  uploads_changed as (
    update public.uploads as upload
    set
      upload_status = changed.status,
      failure_code = case
        when changed.status = 'failed' then 'worker_lease_expired'
        else null
      end
    from changed
    where upload.id = changed.upload_id
    returning changed.status
  )
  select
    count(*) filter (where status = 'queued'),
    count(*) filter (where status = 'failed')
  into v_requeued, v_failed
  from uploads_changed;

  return jsonb_build_object('requeued', v_requeued, 'failed', v_failed);
end;
$$;

revoke execute on function public.claim_recognition_job(text, integer)
  from public, anon, authenticated;
revoke execute on function public.heartbeat_recognition_job(uuid, text, integer)
  from public, anon, authenticated;
revoke execute on function public.complete_recognition_job(
  uuid, text, jsonb, text, text, text, text, text, jsonb, text, text
) from public, anon, authenticated;
revoke execute on function public.fail_recognition_job(uuid, text, boolean, text, text)
  from public, anon, authenticated;
revoke execute on function public.requeue_stale_recognition_jobs(integer)
  from public, anon, authenticated;

grant execute on function public.claim_recognition_job(text, integer) to service_role;
grant execute on function public.heartbeat_recognition_job(uuid, text, integer)
  to service_role;
grant execute on function public.complete_recognition_job(
  uuid, text, jsonb, text, text, text, text, text, jsonb, text, text
) to service_role;
grant execute on function public.fail_recognition_job(uuid, text, boolean, text, text)
  to service_role;
grant execute on function public.requeue_stale_recognition_jobs(integer)
  to service_role;
