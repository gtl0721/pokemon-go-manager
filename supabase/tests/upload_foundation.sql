\set ON_ERROR_STOP on

begin;

create extension if not exists pgtap;

select plan(40);

select has_column('public', 'uploads', 'uploaded_at', 'uploads has uploaded_at');
select has_column('public', 'uploads', 'failure_code', 'uploads has failure_code');
select is(
  (
    select column_default::text
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'uploads'
      and column_name = 'upload_status'
  ),
  '''pending''::text'::text,
  'new uploads default to pending'
);
select ok(
  exists (
    select 1 from pg_constraint
    where conname = 'uploads_pixel_count_check'
  ),
  'pixel count constraint exists'
);
select ok(
  exists (
    select 1 from pg_constraint
    where conname = 'uploads_content_type_check'
  ),
  'content type constraint exists'
);
select ok(
  exists (
    select 1 from pg_constraint
    where conname = 'uploads_storage_path_owner_check'
  ),
  'storage path ownership constraint exists'
);
select has_index(
  'public',
  'recognition_jobs',
  'recognition_jobs_upload_id_key',
  'recognition job is unique per upload'
);
select has_function(
  'public',
  'reserve_upload',
  array['text', 'text', 'text', 'bigint', 'integer', 'integer'],
  'reserve_upload RPC exists'
);
select has_function(
  'public',
  'finalize_upload',
  array['uuid'],
  'finalize_upload RPC exists'
);
select has_function('public', 'fail_upload', array['uuid', 'text'], 'fail_upload RPC exists');
select has_function('public', 'cancel_upload', array['uuid'], 'cancel_upload RPC exists');
select ok(
  has_function_privilege(
    'authenticated',
    'public.reserve_upload(text,text,text,bigint,integer,integer)',
    'EXECUTE'
  ),
  'authenticated can reserve uploads'
);
select ok(
  not has_function_privilege(
    'anon',
    'public.reserve_upload(text,text,text,bigint,integer,integer)',
    'EXECUTE'
  ),
  'anonymous cannot reserve uploads'
);
select ok(
  has_function_privilege('authenticated', 'public.finalize_upload(uuid)', 'EXECUTE'),
  'authenticated can finalize uploads'
);
select ok(
  not has_function_privilege('anon', 'public.finalize_upload(uuid)', 'EXECUTE'),
  'anonymous cannot finalize uploads'
);
select is(
  (select "public" from storage.buckets where id = 'pokemon-screenshots'),
  false,
  'screenshot bucket is private'
);
select is(
  (select file_size_limit from storage.buckets where id = 'pokemon-screenshots'),
  10485760::bigint,
  'screenshot bucket is limited to 10 MB'
);
select is(
  (select allowed_mime_types from storage.buckets where id = 'pokemon-screenshots'),
  array['image/jpeg', 'image/png', 'image/webp']::text[],
  'screenshot bucket MIME allowlist is exact'
);

insert into auth.users (id, email, raw_user_meta_data)
values
  (
    '11000000-0000-4000-8000-000000000001',
    'upload-user-a@example.invalid',
    '{}'::jsonb
  ),
  (
    '11000000-0000-4000-8000-000000000002',
    'upload-user-b@example.invalid',
    '{}'::jsonb
  );

create temporary table upload_rpc_results (
  label text primary key,
  result jsonb not null
);
grant select, insert, update on upload_rpc_results to authenticated;

set local request.jwt.claims =
  '{"sub":"11000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;

select lives_ok(
  $test$
    insert into pg_temp.upload_rpc_results (label, result)
    select 'reserve', public.reserve_upload(
      'pokemon.png',
      'pokemon.png',
      'image/png',
      2048,
      1170,
      2532
    )
  $test$,
  'User A can reserve a valid upload'
);
select ok(
  (select result ->> 'storage_path' from upload_rpc_results where label = 'reserve')
    like '11000000-0000-4000-8000-000000000001/%',
  'reservation path starts with User A UUID'
);
select is(
  (
    select upload_status
    from public.uploads
    where id = (
      select (result ->> 'upload_id')::uuid
      from upload_rpc_results
      where label = 'reserve'
    )
  ),
  'uploading'::text,
  'reservation starts in uploading state'
);
select throws_ok(
  $test$
    select public.reserve_upload(
      'pokemon.gif', 'pokemon.gif', 'image/gif', 2048, 1170, 2532
    )
  $test$,
  '22023'::char(5),
  'upload_invalid_file_type',
  'invalid MIME is rejected'
);
select throws_ok(
  $test$
    select public.reserve_upload(
      'pokemon.png', 'pokemon.png', 'image/png', 10485761, 1170, 2532
    )
  $test$,
  '22023'::char(5),
  'upload_invalid_file_size',
  'oversized metadata is rejected'
);

reset role;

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
  '33000000-0000-4000-8000-000000000002',
  '11000000-0000-4000-8000-000000000002',
  '11000000-0000-4000-8000-000000000002/33000000-0000-4000-8000-000000000002/b.png',
  'b.png',
  'image/png',
  2048,
  1170,
  2532,
  'uploading'
);

set local role authenticated;

select throws_ok(
  $test$
    select public.finalize_upload('33000000-0000-4000-8000-000000000002')
  $test$,
  '42501'::char(5),
  'upload_permission_denied',
  'User A cannot finalize User B upload'
);
select throws_ok(
  format(
    'select public.finalize_upload(%L)',
    (select result ->> 'upload_id' from upload_rpc_results where label = 'reserve')
  ),
  'P0001'::char(5),
  'upload_object_missing',
  'finalize rejects a missing Storage object'
);

reset role;

insert into storage.objects (bucket_id, name, owner, metadata)
select
  'pokemon-screenshots',
  result ->> 'storage_path',
  '11000000-0000-4000-8000-000000000001',
  '{"size":2048,"mimetype":"image/png"}'::jsonb
from upload_rpc_results
where label = 'reserve';

set local role authenticated;

select lives_ok(
  $test$
    insert into pg_temp.upload_rpc_results (label, result)
    select 'finalize', public.finalize_upload(
      (
        select (result ->> 'upload_id')::uuid
        from pg_temp.upload_rpc_results
        where label = 'reserve'
      )
    )
  $test$,
  'valid Storage object finalizes atomically'
);
select is(
  (
    select upload_status
    from public.uploads
    where id = (
      select (result ->> 'upload_id')::uuid
      from upload_rpc_results
      where label = 'reserve'
    )
  ),
  'uploaded'::text,
  'finalize marks upload uploaded'
);
select ok(
  (
    select uploaded_at is not null
    from public.uploads
    where id = (
      select (result ->> 'upload_id')::uuid
      from upload_rpc_results
      where label = 'reserve'
    )
  ),
  'finalize records uploaded_at'
);
select is(
  (
    select count(*)
    from public.recognition_jobs
    where upload_id = (
      select (result ->> 'upload_id')::uuid
      from upload_rpc_results
      where label = 'reserve'
    )
  ),
  1::bigint,
  'finalize creates one recognition job'
);
select is(
  (
    select status
    from public.recognition_jobs
    where upload_id = (
      select (result ->> 'upload_id')::uuid
      from upload_rpc_results
      where label = 'reserve'
    )
  ),
  'queued'::text,
  'new recognition job uses the existing queued state'
);
select lives_ok(
  $test$
    insert into pg_temp.upload_rpc_results (label, result)
    select 'duplicate', public.finalize_upload(
      (
        select (result ->> 'upload_id')::uuid
        from pg_temp.upload_rpc_results
        where label = 'reserve'
      )
    )
  $test$,
  'duplicate finalize is accepted idempotently'
);
select is(
  (
    select count(*)
    from public.recognition_jobs
    where upload_id = (
      select (result ->> 'upload_id')::uuid
      from upload_rpc_results
      where label = 'reserve'
    )
  ),
  1::bigint,
  'duplicate finalize does not duplicate the job'
);
select is(
  (select (result ->> 'idempotent')::boolean from upload_rpc_results where label = 'duplicate'),
  true,
  'duplicate finalize reports idempotency'
);
select is(
  (
    select count(*)
    from public.uploads
    where id = '33000000-0000-4000-8000-000000000002'
  ),
  0::bigint,
  'User A cannot read User B upload'
);
select throws_ok(
  $test$
    insert into storage.objects (bucket_id, name, owner)
    values (
      'pokemon-screenshots',
      '11000000-0000-4000-8000-000000000002/33000000-0000-4000-8000-000000000002/evil.png',
      '11000000-0000-4000-8000-000000000001'
    )
  $test$,
  '42501'::char(5),
  null,
  'User A cannot write to User B Storage prefix'
);

select lives_ok(
  $test$
    insert into pg_temp.upload_rpc_results (label, result)
    select 'failed-reserve', public.reserve_upload(
      'retry.webp', 'retry.webp', 'image/webp', 4096, 1170, 2532
    )
  $test$,
  'a second reservation can be created'
);
select lives_ok(
  $test$
    select public.fail_upload(
      (
        select (result ->> 'upload_id')::uuid
        from pg_temp.upload_rpc_results
        where label = 'failed-reserve'
      ),
      'browser_upload_failed'
    )
  $test$,
  'owner can mark an incomplete upload failed'
);
select is(
  (
    select upload_status
    from public.uploads
    where id = (
      select (result ->> 'upload_id')::uuid
      from upload_rpc_results
      where label = 'failed-reserve'
    )
  ),
  'failed'::text,
  'failed RPC records failed state'
);
select lives_ok(
  $test$
    select public.cancel_upload(
      (
        select (result ->> 'upload_id')::uuid
        from pg_temp.upload_rpc_results
        where label = 'failed-reserve'
      )
    )
  $test$,
  'owner can cancel a failed upload'
);
select is(
  (
    select upload_status
    from public.uploads
    where id = (
      select (result ->> 'upload_id')::uuid
      from upload_rpc_results
      where label = 'failed-reserve'
    )
  ),
  'cancelled'::text,
  'cancel RPC records cancelled state'
);

select * from finish();
rollback;
