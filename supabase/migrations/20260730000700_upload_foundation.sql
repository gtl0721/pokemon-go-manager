alter table public.uploads
  add column uploaded_at timestamptz,
  add column failure_code text;

alter table public.uploads
  alter column upload_status set default 'pending',
  drop constraint uploads_upload_status_check,
  drop constraint uploads_file_size_bytes_check,
  drop constraint uploads_width_check,
  drop constraint uploads_height_check;

update public.uploads
set uploaded_at = coalesce(uploaded_at, created_at)
where upload_status in ('uploaded', 'queued', 'processing', 'needs_review', 'confirmed');

alter table public.uploads
  add constraint uploads_upload_status_check
    check (
      upload_status in (
        'pending',
        'uploading',
        'uploaded',
        'queued',
        'processing',
        'needs_review',
        'confirmed',
        'failed',
        'cancelled'
      )
    ),
  add constraint uploads_file_size_bytes_check
    check (
      file_size_bytes is null
      or file_size_bytes between 1 and 10485760
    ),
  add constraint uploads_width_check
    check (width is null or width between 320 and 10000),
  add constraint uploads_height_check
    check (height is null or height between 480 and 10000),
  add constraint uploads_pixel_count_check
    check (
      width is null
      or height is null
      or width::bigint * height::bigint <= 40000000
    ),
  add constraint uploads_content_type_check
    check (
      content_type is null
      or content_type in ('image/jpeg', 'image/png', 'image/webp')
    ),
  add constraint uploads_original_filename_check
    check (
      original_filename is null
      or (
        btrim(original_filename) <> ''
        and char_length(original_filename) <= 255
        and original_filename !~ '[[:cntrl:]/\\]'
      )
    ),
  add constraint uploads_storage_path_owner_check
    check (storage_path like user_id::text || '/%'),
  add constraint uploads_failure_code_check
    check (
      failure_code is null
      or (
        char_length(failure_code) between 1 and 64
        and failure_code ~ '^[a-z0-9_]+$'
      )
    );

update storage.buckets
set
  "public" = false,
  file_size_limit = 10485760,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']::text[]
where id = 'pokemon-screenshots';

create unique index recognition_jobs_upload_id_key
  on public.recognition_jobs (upload_id);

create or replace function public.protect_upload_client_write()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user <> 'authenticated' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.upload_status <> 'pending' or new.uploaded_at is not null then
      raise exception using
        errcode = '42501',
        message = 'upload_client_state_forbidden';
    end if;
    return new;
  end if;

  if new.user_id is distinct from old.user_id
    or new.storage_path is distinct from old.storage_path
    or new.content_type is distinct from old.content_type
    or new.file_size_bytes is distinct from old.file_size_bytes
    or new.width is distinct from old.width
    or new.height is distinct from old.height
    or new.upload_status is distinct from old.upload_status
    or new.uploaded_at is distinct from old.uploaded_at
    or new.failure_code is distinct from old.failure_code
  then
    raise exception using
      errcode = '42501',
      message = 'upload_client_state_forbidden';
  end if;

  return new;
end;
$$;

revoke execute on function public.protect_upload_client_write() from public, anon, authenticated;

create trigger uploads_protect_client_write
before insert or update on public.uploads
for each row execute function public.protect_upload_client_write();

create or replace function public.reserve_upload(
  p_original_filename text,
  p_sanitized_filename text,
  p_content_type text,
  p_file_size_bytes bigint,
  p_width integer,
  p_height integer
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_user_id uuid := auth.uid();
  v_upload_id uuid := gen_random_uuid();
  v_storage_path text;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'upload_unauthenticated';
  end if;

  if p_original_filename is null
    or btrim(p_original_filename) = ''
    or char_length(p_original_filename) > 255
    or p_original_filename ~ '[[:cntrl:]/\\]'
  then
    raise exception using errcode = '22023', message = 'upload_invalid_filename';
  end if;

  if p_sanitized_filename is null
    or p_sanitized_filename !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$'
    or p_sanitized_filename not like '%.%'
  then
    raise exception using errcode = '22023', message = 'upload_invalid_filename';
  end if;

  if p_content_type not in ('image/jpeg', 'image/png', 'image/webp') then
    raise exception using errcode = '22023', message = 'upload_invalid_file_type';
  end if;

  if p_file_size_bytes is null or p_file_size_bytes not between 1 and 10485760 then
    raise exception using errcode = '22023', message = 'upload_invalid_file_size';
  end if;

  if p_width is null
    or p_height is null
    or p_width not between 320 and 10000
    or p_height not between 480 and 10000
    or p_width::bigint * p_height::bigint > 40000000
  then
    raise exception using errcode = '22023', message = 'upload_invalid_dimensions';
  end if;

  v_storage_path :=
    v_user_id::text || '/' || v_upload_id::text || '/' || p_sanitized_filename;

  insert into public.uploads (
    id,
    user_id,
    storage_path,
    original_filename,
    content_type,
    file_size_bytes,
    width,
    height,
    upload_status
  )
  values (
    v_upload_id,
    v_user_id,
    v_storage_path,
    p_original_filename,
    p_content_type,
    p_file_size_bytes,
    p_width,
    p_height,
    'uploading'
  );

  return jsonb_build_object(
    'upload_id', v_upload_id,
    'bucket', 'pokemon-screenshots',
    'storage_path', v_storage_path,
    'status', 'uploading'
  );
end;
$$;

revoke execute on function public.reserve_upload(text, text, text, bigint, integer, integer)
  from public, anon;
grant execute on function public.reserve_upload(text, text, text, bigint, integer, integer)
  to authenticated;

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
  v_job_id uuid;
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

  if v_upload.upload_status in ('uploaded', 'queued') then
    select id
    into v_job_id
    from public.recognition_jobs
    where upload_id = v_upload.id;

    return jsonb_build_object(
      'upload_id', v_upload.id,
      'job_id', v_job_id,
      'upload_status', v_upload.upload_status,
      'job_status', 'queued',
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
  on conflict (upload_id) do update
  set upload_id = excluded.upload_id
  returning id into v_job_id;

  return jsonb_build_object(
    'upload_id', v_upload.id,
    'job_id', v_job_id,
    'upload_status', 'uploaded',
    'job_status', 'queued',
    'idempotent', false
  );
end;
$$;

revoke execute on function public.finalize_upload(uuid) from public, anon;
grant execute on function public.finalize_upload(uuid) to authenticated;

create or replace function public.fail_upload(
  p_upload_id uuid,
  p_failure_code text default 'upload_failed'
)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'upload_unauthenticated';
  end if;

  if p_failure_code is null or p_failure_code !~ '^[a-z0-9_]{1,64}$' then
    raise exception using errcode = '22023', message = 'upload_invalid_failure_code';
  end if;

  update public.uploads
  set
    upload_status = 'failed',
    uploaded_at = null,
    failure_code = p_failure_code
  where id = p_upload_id
    and user_id = auth.uid()
    and upload_status in ('pending', 'uploading');

  if not found then
    raise exception using errcode = 'P0002', message = 'upload_not_found_or_not_mutable';
  end if;
end;
$$;

revoke execute on function public.fail_upload(uuid, text) from public, anon;
grant execute on function public.fail_upload(uuid, text) to authenticated;

create or replace function public.cancel_upload(p_upload_id uuid)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'upload_unauthenticated';
  end if;

  update public.uploads
  set
    upload_status = 'cancelled',
    uploaded_at = null,
    failure_code = null
  where id = p_upload_id
    and user_id = auth.uid()
    and upload_status in ('pending', 'uploading', 'failed');

  if not found then
    raise exception using errcode = 'P0002', message = 'upload_not_found_or_not_mutable';
  end if;
end;
$$;

revoke execute on function public.cancel_upload(uuid) from public, anon;
grant execute on function public.cancel_upload(uuid) to authenticated;
