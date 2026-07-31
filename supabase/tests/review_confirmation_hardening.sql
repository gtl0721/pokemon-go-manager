\set ON_ERROR_STOP on

begin;

create extension if not exists pgtap;

select plan(23);

select has_function(
  'public',
  'confirm_recognition_job',
  array['uuid', 'bigint', 'jsonb', 'jsonb', 'jsonb', 'uuid']::name[],
  'hardened confirmation RPC exists'
);
select ok(
  has_function_privilege(
    'authenticated',
    'public.confirm_recognition_job(uuid,bigint,jsonb,jsonb,jsonb,uuid)',
    'execute'
  ),
  'authenticated can execute hardened confirmation RPC'
);
select ok(
  not has_function_privilege(
    'anon',
    'public.confirm_recognition_job(uuid,bigint,jsonb,jsonb,jsonb,uuid)',
    'execute'
  ),
  'anon cannot execute hardened confirmation RPC'
);
select ok(
  not has_function_privilege(
    'authenticated',
    'public.confirm_recognition_job_v2(uuid,bigint,jsonb,jsonb,jsonb,uuid)',
    'execute'
  ),
  'authenticated cannot bypass hardened wrapper'
);

insert into auth.users (id, email, raw_user_meta_data)
values (
  '80000000-0000-4000-8000-000000000001',
  'review-hardening@example.invalid',
  '{"display_name":"Review hardening"}'::jsonb
);

select lives_ok(
  $test$
    insert into public.pokemon_instances (
      id, user_id, species_id, estimated_level
    ) values (
      '81000000-0000-4000-8000-000000000001',
      '80000000-0000-4000-8000-000000000001',
      (select id from public.pokemon_species where national_dex_number = 150),
      30
    )
  $test$,
  'integer level 30 is valid'
);
select lives_ok(
  $test$
    insert into public.pokemon_instances (
      id, user_id, species_id, estimated_level
    ) values (
      '81000000-0000-4000-8000-000000000002',
      '80000000-0000-4000-8000-000000000001',
      (select id from public.pokemon_species where national_dex_number = 150),
      30.5
    )
  $test$,
  'half level 30.5 is valid'
);
select throws_ok(
  $test$
    insert into public.pokemon_instances (user_id, species_id, estimated_level)
    values (
      '80000000-0000-4000-8000-000000000001',
      (select id from public.pokemon_species where national_dex_number = 150),
      30.1
    )
  $test$,
  '23514'::char(5),
  null,
  'level 30.1 is rejected by the database'
);
select throws_ok(
  $test$
    insert into public.pokemon_instances (user_id, species_id, estimated_level)
    values (
      '80000000-0000-4000-8000-000000000001',
      (select id from public.pokemon_species where national_dex_number = 150),
      30.25
    )
  $test$,
  '23514'::char(5),
  null,
  'level 30.25 is rejected by the database'
);

insert into public.uploads (id, user_id, storage_path, upload_status)
values
  (
    '82000000-0000-4000-8000-000000000001',
    '80000000-0000-4000-8000-000000000001',
    '80000000-0000-4000-8000-000000000001/review/success.png',
    'needs_review'
  ),
  (
    '82000000-0000-4000-8000-000000000002',
    '80000000-0000-4000-8000-000000000001',
    '80000000-0000-4000-8000-000000000001/review/disallowed.png',
    'needs_review'
  ),
  (
    '82000000-0000-4000-8000-000000000003',
    '80000000-0000-4000-8000-000000000001',
    '80000000-0000-4000-8000-000000000001/review/invalid-level.png',
    'needs_review'
  );

insert into public.recognition_jobs (id, upload_id, status)
values
  (
    '83000000-0000-4000-8000-000000000001',
    '82000000-0000-4000-8000-000000000001',
    'needs_review'
  ),
  (
    '83000000-0000-4000-8000-000000000002',
    '82000000-0000-4000-8000-000000000002',
    'needs_review'
  ),
  (
    '83000000-0000-4000-8000-000000000003',
    '82000000-0000-4000-8000-000000000003',
    'needs_review'
  );

insert into public.recognition_fields (
  job_id,
  field_name,
  raw_text,
  normalized_value,
  confidence,
  extraction_method
)
values (
  '83000000-0000-4000-8000-000000000001',
  'cp',
  'CP 1500',
  '1500'::jsonb,
  0.9,
  'paddleocr'
);

set local request.jwt.claims =
  '{"sub":"80000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;

select lives_ok(
  $test$
    select public.confirm_recognition_job(
      '83000000-0000-4000-8000-000000000001',
      (select id from public.pokemon_species where national_dex_number = 150),
      '{
        "cp":1500,
        "estimated_level":30.5,
        "level_confidence":0.82,
        "attack_iv":12,
        "status":"active"
      }'::jsonb,
      '[]'::jsonb,
      '{"cp":1500,"estimated_level":30.5,"level_confidence":0.82,"attack_iv":12}'::jsonb
    )
  $test$,
  'confirmation succeeds with manually added audit fields'
);
select is(
  (
    select extraction_method
    from public.recognition_fields
    where job_id = '83000000-0000-4000-8000-000000000001'
      and field_name = 'attack_iv'
  ),
  'user_confirmed',
  'missing manual field is inserted with an audit extraction method'
);
select is(
  (
    select raw_text
    from public.recognition_fields
    where job_id = '83000000-0000-4000-8000-000000000001'
      and field_name = 'cp'
  ),
  'CP 1500',
  'existing OCR raw text is preserved'
);
select is(
  (
    select extraction_method
    from public.recognition_fields
    where job_id = '83000000-0000-4000-8000-000000000001'
      and field_name = 'cp'
  ),
  'paddleocr',
  'existing OCR extraction metadata is preserved'
);
select is(
  (
    select confirmed_value
    from public.recognition_fields
    where job_id = '83000000-0000-4000-8000-000000000001'
      and field_name = 'cp'
  ),
  '1500'::jsonb,
  'existing OCR field receives the confirmed value'
);
select is(
  (
    select count(*)
    from public.recognition_fields
    where job_id = '83000000-0000-4000-8000-000000000001'
  ),
  4::bigint,
  'one audit row exists per confirmed field'
);
select is(
  (
    select count(distinct field_name)
    from public.recognition_fields
    where job_id = '83000000-0000-4000-8000-000000000001'
  ),
  4::bigint,
  'confirmed audit fields contain no duplicates'
);
select throws_ok(
  $test$
    select public.confirm_recognition_job(
      '83000000-0000-4000-8000-000000000001',
      (select id from public.pokemon_species where national_dex_number = 150),
      '{}'::jsonb
    )
  $test$,
  'P0001',
  'Recognition job must have status needs_review',
  'repeated confirmation is rejected'
);
select is(
  (
    select count(*)
    from public.recognition_fields
    where job_id = '83000000-0000-4000-8000-000000000001'
  ),
  4::bigint,
  'repeated confirmation cannot add duplicate audit fields'
);
select is(
  (
    select level_confidence
    from public.pokemon_instances
    where source_upload_id = '82000000-0000-4000-8000-000000000001'
  ),
  0.8200::numeric,
  'level confidence is persisted by confirmation'
);
select is(
  (
    select confirmed_value
    from public.recognition_fields
    where job_id = '83000000-0000-4000-8000-000000000001'
      and field_name = 'level_confidence'
  ),
  '0.82'::jsonb,
  'level confidence is included in the audit fields'
);

select throws_ok(
  $test$
    select public.confirm_recognition_job(
      '83000000-0000-4000-8000-000000000002',
      (select id from public.pokemon_species where national_dex_number = 150),
      '{}'::jsonb,
      '[]'::jsonb,
      '{"weight_kg":100}'::jsonb
    )
  $test$,
  '22023',
  'confirmed_field_not_allowed: weight_kg',
  'non-allowlisted audit field is rejected'
);
select is(
  (
    select status
    from public.recognition_jobs
    where id = '83000000-0000-4000-8000-000000000002'
  ),
  'needs_review',
  'rejected audit input leaves the job reviewable'
);

select throws_ok(
  $test$
    select public.confirm_recognition_job(
      '83000000-0000-4000-8000-000000000003',
      (select id from public.pokemon_species where national_dex_number = 150),
      '{"estimated_level":30.1,"status":"active"}'::jsonb,
      '[]'::jsonb,
      '{"estimated_level":30.1}'::jsonb
    )
  $test$,
  '23514'::char(5),
  null,
  'confirmation RPC rejects level 30.1'
);
select is(
  (
    select status
    from public.recognition_jobs
    where id = '83000000-0000-4000-8000-000000000003'
  ),
  'needs_review',
  'invalid level rolls back the confirmation job state'
);

reset role;

select * from finish();

rollback;
