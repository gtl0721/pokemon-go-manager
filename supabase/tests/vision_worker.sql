\set ON_ERROR_STOP on

begin;

create extension if not exists pgtap;

select plan(58);

select has_column(
  'public', 'recognition_jobs', 'max_attempts', 'jobs have a maximum attempt count'
);
select has_column(
  'public', 'recognition_jobs', 'heartbeat_at', 'jobs have a heartbeat timestamp'
);
select has_column(
  'public', 'recognition_jobs', 'lease_expires_at', 'jobs have a lease expiry'
);
select has_column(
  'public', 'recognition_jobs', 'next_attempt_at', 'jobs have a next attempt timestamp'
);
select has_column(
  'public', 'recognition_jobs', 'engine_name', 'jobs record the OCR engine'
);
select has_column(
  'public', 'recognition_jobs', 'output_metadata', 'jobs retain bounded OCR metadata'
);
select has_index(
  'public',
  'recognition_jobs',
  'recognition_jobs_queue_claim_idx',
  'queued jobs have a claim index'
);
select has_index(
  'public',
  'recognition_jobs',
  'recognition_jobs_stale_lease_idx',
  'processing jobs have a stale lease index'
);

select has_function(
  'public',
  'claim_recognition_job',
  array['text', 'integer'],
  'claim RPC exists'
);
select has_function(
  'public',
  'heartbeat_recognition_job',
  array['uuid', 'text', 'integer'],
  'heartbeat RPC exists'
);
select has_function(
  'public',
  'complete_recognition_job',
  array[
    'uuid', 'text', 'jsonb', 'text', 'text',
    'text', 'text', 'text', 'jsonb', 'text', 'text'
  ],
  'complete RPC exists'
);
select has_function(
  'public',
  'fail_recognition_job',
  array['uuid', 'text', 'boolean', 'text', 'text'],
  'failure RPC exists'
);
select has_function(
  'public',
  'requeue_stale_recognition_jobs',
  array['integer'],
  'stale recovery RPC exists'
);

select ok(
  has_function_privilege(
    'service_role', 'public.claim_recognition_job(text,integer)', 'EXECUTE'
  ),
  'service role can claim jobs'
);
select ok(
  not has_function_privilege(
    'authenticated', 'public.claim_recognition_job(text,integer)', 'EXECUTE'
  ),
  'authenticated users cannot claim jobs'
);
select ok(
  not has_function_privilege(
    'anon', 'public.claim_recognition_job(text,integer)', 'EXECUTE'
  ),
  'anonymous users cannot claim jobs'
);
select ok(
  has_function_privilege(
    'service_role',
    'public.heartbeat_recognition_job(uuid,text,integer)',
    'EXECUTE'
  ),
  'service role can heartbeat jobs'
);
select ok(
  not has_function_privilege(
    'authenticated',
    'public.heartbeat_recognition_job(uuid,text,integer)',
    'EXECUTE'
  ),
  'authenticated users cannot heartbeat jobs'
);
select ok(
  has_function_privilege(
    'service_role',
    'public.complete_recognition_job(uuid,text,jsonb,text,text,text,text,text,jsonb,text,text)',
    'EXECUTE'
  ),
  'service role can complete jobs'
);
select ok(
  not has_function_privilege(
    'authenticated',
    'public.complete_recognition_job(uuid,text,jsonb,text,text,text,text,text,jsonb,text,text)',
    'EXECUTE'
  ),
  'authenticated users cannot complete jobs'
);
select ok(
  has_function_privilege(
    'service_role',
    'public.fail_recognition_job(uuid,text,boolean,text,text)',
    'EXECUTE'
  ),
  'service role can fail jobs'
);
select ok(
  not has_function_privilege(
    'authenticated',
    'public.fail_recognition_job(uuid,text,boolean,text,text)',
    'EXECUTE'
  ),
  'authenticated users cannot fail jobs'
);
select ok(
  has_function_privilege(
    'service_role',
    'public.requeue_stale_recognition_jobs(integer)',
    'EXECUTE'
  ),
  'service role can recover stale jobs'
);

insert into auth.users (id, email, raw_user_meta_data)
values (
  '12000000-0000-4000-8000-000000000001',
  'worker-owner@example.invalid',
  '{}'::jsonb
);

insert into public.uploads (
  id,
  user_id,
  storage_path,
  original_filename,
  content_type,
  file_size_bytes,
  width,
  height,
  upload_status,
  uploaded_at
)
values
  (
    '32000000-0000-4000-8000-000000000001',
    '12000000-0000-4000-8000-000000000001',
    '12000000-0000-4000-8000-000000000001/one/one.png',
    'one.png',
    'image/png',
    2048,
    1170,
    2532,
    'uploaded',
    now()
  ),
  (
    '32000000-0000-4000-8000-000000000002',
    '12000000-0000-4000-8000-000000000001',
    '12000000-0000-4000-8000-000000000001/two/two.png',
    'two.png',
    'image/png',
    2048,
    1170,
    2532,
    'uploaded',
    now()
  ),
  (
    '32000000-0000-4000-8000-000000000003',
    '12000000-0000-4000-8000-000000000001',
    '12000000-0000-4000-8000-000000000001/stale/stale.png',
    'stale.png',
    'image/png',
    2048,
    1170,
    2532,
    'processing',
    now()
  ),
  (
    '32000000-0000-4000-8000-000000000004',
    '12000000-0000-4000-8000-000000000001',
    '12000000-0000-4000-8000-000000000001/idempotent/idempotent.png',
    'idempotent.png',
    'image/png',
    2048,
    1170,
    2532,
    'needs_review',
    now()
  ),
  (
    '32000000-0000-4000-8000-000000000005',
    '12000000-0000-4000-8000-000000000001',
    '12000000-0000-4000-8000-000000000001/processing/processing.png',
    'processing.png',
    'image/png',
    2048,
    1170,
    2532,
    'processing',
    now()
  );

insert into public.recognition_jobs (
  id,
  upload_id,
  status,
  attempt_count,
  max_attempts,
  locked_at,
  locked_by,
  heartbeat_at,
  lease_expires_at
)
values
  (
    '42000000-0000-4000-8000-000000000001',
    '32000000-0000-4000-8000-000000000001',
    'queued',
    0,
    3,
    null,
    null,
    null,
    null
  ),
  (
    '42000000-0000-4000-8000-000000000002',
    '32000000-0000-4000-8000-000000000002',
    'queued',
    0,
    3,
    null,
    null,
    null,
    null
  ),
  (
    '42000000-0000-4000-8000-000000000003',
    '32000000-0000-4000-8000-000000000003',
    'processing',
    1,
    3,
    now() - interval '2 minutes',
    'dead-worker',
    now() - interval '2 minutes',
    now() - interval '1 minute'
  ),
  (
    '42000000-0000-4000-8000-000000000004',
    '32000000-0000-4000-8000-000000000004',
    'needs_review',
    1,
    3,
    null,
    null,
    null,
    null
  ),
  (
    '42000000-0000-4000-8000-000000000005',
    '32000000-0000-4000-8000-000000000005',
    'processing',
    1,
    3,
    now(),
    'active-worker',
    now(),
    now() + interval '2 minutes'
  );

create temporary table worker_rpc_results (
  label text primary key,
  payload jsonb not null
) on commit drop;
grant select, insert, update on worker_rpc_results to service_role, authenticated;

set local role service_role;

select lives_ok(
  $test$
    insert into pg_temp.worker_rpc_results (label, payload)
    select 'claim-a', to_jsonb(claimed)
    from public.claim_recognition_job('worker-a', 120) as claimed
  $test$,
  'first worker can atomically claim a queued job'
);
select lives_ok(
  $test$
    insert into pg_temp.worker_rpc_results (label, payload)
    select 'claim-b', to_jsonb(claimed)
    from public.claim_recognition_job('worker-b', 120) as claimed
  $test$,
  'second worker can atomically claim the next queued job'
);

reset role;

select isnt(
  (select payload ->> 'job_id' from worker_rpc_results where label = 'claim-a'),
  (select payload ->> 'job_id' from worker_rpc_results where label = 'claim-b'),
  'two workers never claim the same job'
);
select is(
  (
    select status
    from public.recognition_jobs
    where id = (
      select (payload ->> 'job_id')::uuid
      from worker_rpc_results
      where label = 'claim-a'
    )
  ),
  'processing'::text,
  'claim moves the job to processing'
);
select is(
  (
    select attempt_count
    from public.recognition_jobs
    where id = (
      select (payload ->> 'job_id')::uuid
      from worker_rpc_results
      where label = 'claim-a'
    )
  ),
  1,
  'claim increments the attempt count'
);
select is(
  (select payload ->> 'owner_id' from worker_rpc_results where label = 'claim-a'),
  '12000000-0000-4000-8000-000000000001'::text,
  'claim returns only the owning user UUID needed for audit context'
);
select is(
  (
    select upload_status
    from public.uploads
    where id = (
      select (payload ->> 'upload_id')::uuid
      from worker_rpc_results
      where label = 'claim-a'
    )
  ),
  'processing'::text,
  'claim moves the matching upload to processing'
);

set local role service_role;

select throws_ok(
  format(
    'select public.heartbeat_recognition_job(%L, %L, 120)',
    (select payload ->> 'job_id' from worker_rpc_results where label = 'claim-a'),
    'wrong-worker'
  ),
  'P0001'::char(5),
  'worker_lease_lost',
  'a different worker cannot heartbeat the lease'
);
select lives_ok(
  format(
    'select public.heartbeat_recognition_job(%L, %L, 120)',
    (select payload ->> 'job_id' from worker_rpc_results where label = 'claim-a'),
    'worker-a'
  ),
  'the lease owner can heartbeat the job'
);

select lives_ok(
  $test$
    insert into pg_temp.worker_rpc_results (label, payload)
    select 'complete', public.complete_recognition_job(
      (select (payload ->> 'job_id')::uuid from worker_rpc_results where label = 'claim-a'),
      'worker-a',
      '[
        {
          "field_name":"cp",
          "raw_text":"CP 1500",
          "normalized_value":1500,
          "confidence":0.98,
          "extraction_method":"paddleocr",
          "metadata":{
            "token":{
              "bbox":[1,2,3,4],
              "polygon":[[1,2],[3,2],[3,4],[1,4]],
              "source_variant":"original",
              "source_region":"full",
              "source_index":0
            }
          }
        },
        {
          "field_name":"attack_iv",
          "raw_text":null,
          "normalized_value":14,
          "confidence":0.91,
          "extraction_method":"bar_geometry",
          "metadata":{"bar_index":0}
        },
        {
          "field_name":"caught_date",
          "raw_text":"2019/1/3",
          "normalized_value":"2019-01-03",
          "confidence":0.95,
          "extraction_method":"ocr",
          "metadata":{"source_region":"caught_summary"}
        }
      ]'::jsonb,
      'PaddleOCR',
      '3.6.0',
      'opencv-paddleocr-v1',
      '0.2.0',
      '0.2.0',
      '{"token_count":1}'::jsonb,
      'detail',
      'medium'
    )
  $test$,
  'lease owner can atomically persist OCR output'
);

reset role;

select is(
  (select payload ->> 'job_status' from worker_rpc_results where label = 'complete'),
  'needs_review'::text,
  'successful OCR always returns needs_review'
);
select is(
  (
    select status
    from public.recognition_jobs
    where id = (
      select (payload ->> 'job_id')::uuid
      from worker_rpc_results
      where label = 'claim-a'
    )
  ),
  'needs_review'::text,
  'successful OCR never auto-confirms the job'
);
select is(
  (
    select screen_type
    from public.uploads
    where id = (
      select (payload ->> 'upload_id')::uuid
      from worker_rpc_results
      where label = 'claim-a'
    )
  ),
  'detail'::text,
  'worker persists screenshot classification in the existing upload field'
);
select is(
  (
    select count(*)
    from public.recognition_fields
    where job_id = (
      select (payload ->> 'job_id')::uuid
      from worker_rpc_results
      where label = 'claim-a'
    )
  ),
  3::bigint,
  'completion stores parsed fields'
);
select ok(
  (
    select roi #> '{token,polygon}' is not null
    from public.recognition_fields
    where job_id = (
      select (payload ->> 'job_id')::uuid
      from worker_rpc_results
      where label = 'claim-a'
    )
      and field_name = 'cp'
  ),
  'completion stores OCR token polygon metadata'
);
select is(
  (
    select normalized_value
    from public.recognition_fields
    where job_id = (
      select (payload ->> 'job_id')::uuid
      from worker_rpc_results
      where label = 'claim-a'
    )
      and field_name = 'attack_iv'
  ),
  '14'::jsonb,
  'completion accepts appraisal fields through the extended whitelist'
);

set local role service_role;

select lives_ok(
  $test$
    insert into pg_temp.worker_rpc_results (label, payload)
    select 'retry', public.fail_recognition_job(
      (select (payload ->> 'job_id')::uuid from worker_rpc_results where label = 'claim-b'),
      'worker-b',
      true,
      'storage_unavailable',
      'Private Storage was temporarily unavailable'
    )
  $test$,
  'retryable failure is recorded safely'
);

reset role;

select is(
  (select payload ->> 'job_status' from worker_rpc_results where label = 'retry'),
  'queued'::text,
  'retryable failure returns the job to queued'
);
select ok(
  (
    select next_attempt_at > now()
    from public.recognition_jobs
    where id = (
      select (payload ->> 'job_id')::uuid
      from worker_rpc_results
      where label = 'claim-b'
    )
  ),
  'retry uses a future backoff without sleeping in the database'
);

set local role service_role;

select lives_ok(
  $test$
    insert into pg_temp.worker_rpc_results (label, payload)
    select 'stale', public.requeue_stale_recognition_jobs(100)
  $test$,
  'stale lease recovery runs'
);

reset role;

select is(
  (select (payload ->> 'requeued')::integer from worker_rpc_results where label = 'stale'),
  1,
  'stale recovery requeues a job below its attempt limit'
);
select is(
  (
    select status
    from public.recognition_jobs
    where id = '42000000-0000-4000-8000-000000000003'
  ),
  'queued'::text,
  'expired processing lease becomes queued'
);
select is(
  (
    select locked_by
    from public.recognition_jobs
    where id = '42000000-0000-4000-8000-000000000003'
  ),
  null,
  'stale recovery clears lease ownership'
);

set local role service_role;

select throws_ok(
  format(
    'select public.complete_recognition_job(%L::uuid, %L, %L::jsonb, %L, %L, %L, %L, %L, %L::jsonb, %L, %L)',
    '42000000-0000-4000-8000-000000000005',
    'active-worker',
    jsonb_build_array(
      jsonb_build_object(
        'field_name', forbidden.field_name,
        'raw_text', 'out of scope',
        'normalized_value', 'out of scope',
        'confidence', 0.99,
        'metadata', '{}'::jsonb
      )
    )::text,
    'PaddleOCR',
    '3.6.0',
    'opencv-paddleocr-v1',
    '0.2.0',
    '0.2.0',
    '{}'::jsonb::text,
    'detail',
    'low'
  ),
  '22023'::char(5),
  'worker_invalid_field',
  format('completion rejects out-of-scope field %s', forbidden.field_name)
)
from (
  values
    ('weight_kg'),
    ('height_m'),
    ('fast_move'),
    ('charged_move_1'),
    ('charged_move_2'),
    ('level')
) as forbidden(field_name);

reset role;

set local request.jwt.claims =
  '{"sub":"12000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;

select lives_ok(
  $test$
    insert into pg_temp.worker_rpc_results (label, payload)
    select 'idempotent', public.finalize_upload(
      '32000000-0000-4000-8000-000000000004'
    )
  $test$,
  'finalize remains idempotent after worker processing'
);
select is(
  (select payload ->> 'job_status' from worker_rpc_results where label = 'idempotent'),
  'needs_review'::text,
  'idempotent finalize returns the actual job status'
);
select is(
  (select payload ->> 'upload_status' from worker_rpc_results where label = 'idempotent'),
  'needs_review'::text,
  'idempotent finalize returns the actual upload status'
);
select lives_ok(
  $test$
    insert into pg_temp.worker_rpc_results (label, payload)
    select 'idempotent-processing', public.finalize_upload(
      '32000000-0000-4000-8000-000000000005'
    )
  $test$,
  'finalize remains idempotent while a worker owns a live processing lease'
);
select is(
  (
    select payload ->> 'job_status'
    from worker_rpc_results
    where label = 'idempotent-processing'
  ),
  'processing'::text,
  'idempotent finalize returns the actual processing status'
);
select throws_ok(
  $test$
    insert into public.recognition_jobs (
      upload_id, status, locked_by, locked_at, heartbeat_at, lease_expires_at
    )
    values (
      '32000000-0000-4000-8000-000000000004',
      'processing',
      'browser-worker',
      now(),
      now(),
      now() + interval '2 minutes'
    )
  $test$,
  '42501'::char(5),
  null,
  'authenticated clients cannot directly create processing jobs'
);

reset role;

select * from finish();
rollback;
