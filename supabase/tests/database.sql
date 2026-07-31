\set ON_ERROR_STOP on

begin;

create extension if not exists pgtap;

select plan(94);

-- Schema objects: tables, functions, triggers, indexes, and RPC privileges.
select has_table('public', 'profiles', 'profiles table exists');
select has_table('public', 'pokemon_species', 'pokemon_species table exists');
select has_table('public', 'uploads', 'uploads table exists');
select has_table('public', 'recognition_jobs', 'recognition_jobs table exists');
select has_table('public', 'recognition_fields', 'recognition_fields table exists');
select has_table('public', 'pokemon_instances', 'pokemon_instances table exists');
select has_table(
  'public',
  'pokemon_instance_moves',
  'pokemon_instance_moves table exists'
);
select has_table(
  'public',
  'pokemon_observations',
  'pokemon_observations table exists'
);
select has_column(
  'public', 'pokemon_instances', 'gender', 'instances store reviewed gender'
);
select has_column(
  'public',
  'pokemon_instances',
  'level_confidence',
  'instances store level-estimation confidence'
);
select has_column(
  'public',
  'pokemon_instances',
  'iv_percentage',
  'instances store derived IV percentage'
);
select has_column(
  'public',
  'pokemon_instances',
  'appraisal_stars',
  'instances store derived appraisal stars'
);
select has_column(
  'public',
  'pokemon_instances',
  'caught_country',
  'instances store caught country'
);
select has_column(
  'public', 'pokemon_instances', 'caught_city', 'instances store caught city'
);
select has_column(
  'public',
  'pokemon_instances',
  'caught_district',
  'instances store caught district'
);

select has_function(
  'public',
  'set_updated_at',
  array[]::name[],
  'set_updated_at() exists'
);
select has_function(
  'public',
  'handle_new_user',
  array[]::name[],
  'handle_new_user() exists'
);
select has_function(
  'public',
  'confirm_recognition_job',
  array['uuid', 'bigint', 'jsonb', 'jsonb', 'jsonb', 'uuid']::name[],
  'confirm_recognition_job(uuid, bigint, jsonb, jsonb, jsonb, uuid) exists'
);

select has_trigger(
  'public',
  'profiles',
  'profiles_set_updated_at',
  'profiles updated_at trigger exists'
);
select has_trigger(
  'public',
  'pokemon_species',
  'pokemon_species_set_updated_at',
  'pokemon_species updated_at trigger exists'
);
select has_trigger(
  'public',
  'uploads',
  'uploads_set_updated_at',
  'uploads updated_at trigger exists'
);
select has_trigger(
  'public',
  'recognition_jobs',
  'recognition_jobs_set_updated_at',
  'recognition_jobs updated_at trigger exists'
);
select has_trigger(
  'public',
  'recognition_fields',
  'recognition_fields_set_updated_at',
  'recognition_fields updated_at trigger exists'
);
select has_trigger(
  'public',
  'pokemon_instances',
  'pokemon_instances_set_updated_at',
  'pokemon_instances updated_at trigger exists'
);
select has_trigger(
  'public',
  'pokemon_instance_moves',
  'pokemon_instance_moves_set_updated_at',
  'pokemon_instance_moves updated_at trigger exists'
);
select has_trigger(
  'auth',
  'users',
  'on_auth_user_created',
  'auth.users profile creation trigger exists'
);

select index_is_unique(
  'public',
  'pokemon_species',
  'pokemon_species_dex_form_key_key',
  'species dex number and form key index is unique'
);
select index_is_unique(
  'public',
  'uploads',
  'uploads_user_image_hash_unique_idx',
  'non-null user image hash index is unique'
);
select index_is_unique(
  'public',
  'recognition_fields',
  'recognition_fields_job_field_key',
  'recognition job field index is unique'
);
select index_is_unique(
  'public',
  'pokemon_instance_moves',
  'pokemon_instance_moves_instance_slot_key',
  'pokemon instance move slot index is unique'
);
select ok(
  has_function_privilege(
    'authenticated',
    'public.confirm_recognition_job(uuid,bigint,jsonb,jsonb,jsonb,uuid)',
    'execute'
  ),
  'authenticated can execute confirm_recognition_job'
);
select ok(
  not has_function_privilege(
    'anon',
    'public.confirm_recognition_job(uuid,bigint,jsonb,jsonb,jsonb,uuid)',
    'execute'
  ),
  'anon cannot execute confirm_recognition_job'
);

-- Seed integrity.
select ok(
  (select count(*) from public.pokemon_species) >= 30,
  'at least 30 species forms are seeded'
);
select is(
  (
    select count(*)
    from (
      select dex_number, form_key
      from public.pokemon_species
      group by dex_number, form_key
      having count(*) > 1
    ) as duplicates
  ),
  0::bigint,
  'seed has no duplicate dex number and form key'
);

-- Test users are transaction-local. Inserting auth.users also exercises
-- public.handle_new_user() and the auth.users trigger.
insert into auth.users (id, email, raw_user_meta_data)
values
  (
    '10000000-0000-4000-8000-000000000001',
    'pgtap-user-a@example.invalid',
    '{"display_name":"pgTAP User A"}'::jsonb
  ),
  (
    '10000000-0000-4000-8000-000000000002',
    'pgtap-user-b@example.invalid',
    '{"display_name":"pgTAP User B"}'::jsonb
  );

select is(
  (
    select count(*)
    from public.profiles
    where id in (
      '10000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000002'
    )
  ),
  2::bigint,
  'auth.users inserts automatically create profiles'
);

-- Constraints.
select lives_ok(
  $test$
    insert into public.pokemon_instances (
      id,
      user_id,
      species_id,
      attack_iv
    )
    values (
      '20000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000001',
      (
        select id
        from public.pokemon_species
        where dex_number = 150 and form_key = 'normal'
      ),
      15
    )
  $test$,
  'attack_iv 15 is accepted'
);
select throws_ok(
  $test$
    insert into public.pokemon_instances (user_id, species_id, attack_iv)
    values (
      '10000000-0000-4000-8000-000000000001',
      (
        select id
        from public.pokemon_species
        where dex_number = 150 and form_key = 'normal'
      ),
      16
    )
  $test$,
  '23514'::char(5),
  null,
  'attack_iv 16 is rejected'
);
select throws_ok(
  $test$
    insert into public.pokemon_instances (user_id, species_id, defense_iv)
    values (
      '10000000-0000-4000-8000-000000000001',
      (
        select id
        from public.pokemon_species
        where dex_number = 150 and form_key = 'normal'
      ),
      -1
    )
  $test$,
  '23514'::char(5),
  null,
  'defense_iv -1 is rejected'
);
select throws_ok(
  $test$
    insert into public.pokemon_instances (user_id, species_id, stamina_iv)
    values (
      '10000000-0000-4000-8000-000000000001',
      (
        select id
        from public.pokemon_species
        where dex_number = 150 and form_key = 'normal'
      ),
      16
    )
  $test$,
  '23514'::char(5),
  null,
  'stamina_iv 16 is rejected'
);
select throws_ok(
  $test$
    insert into public.pokemon_instances (
      user_id,
      species_id,
      is_shadow,
      is_purified
    )
    values (
      '10000000-0000-4000-8000-000000000001',
      (
        select id
        from public.pokemon_species
        where dex_number = 150 and form_key = 'normal'
      ),
      true,
      true
    )
  $test$,
  '23514'::char(5),
  null,
  'shadow and purified cannot both be true'
);
select throws_ok(
  $test$
    insert into public.pokemon_instances (user_id, species_id, size_class)
    values (
      '10000000-0000-4000-8000-000000000001',
      (
        select id
        from public.pokemon_species
        where dex_number = 150 and form_key = 'normal'
      ),
      'gigantic'
    )
  $test$,
  '23514'::char(5),
  null,
  'invalid size_class is rejected'
);
select throws_ok(
  $test$
    insert into public.pokemon_instances (user_id, species_id, status)
    values (
      '10000000-0000-4000-8000-000000000001',
      (
        select id
        from public.pokemon_species
        where dex_number = 150 and form_key = 'normal'
      ),
      'invalid'
    )
  $test$,
  '23514'::char(5),
  null,
  'invalid pokemon status is rejected'
);
select throws_ok(
  $test$
    insert into public.pokemon_instances (user_id, species_id, cp)
    values (
      '10000000-0000-4000-8000-000000000001',
      (
        select id
        from public.pokemon_species
        where dex_number = 150 and form_key = 'normal'
      ),
      0
    )
  $test$,
  '23514'::char(5),
  null,
  'CP 0 is rejected'
);
select throws_ok(
  $test$
    insert into public.pokemon_instances (
      user_id,
      species_id,
      hp_current,
      hp_max
    )
    values (
      '10000000-0000-4000-8000-000000000001',
      (
        select id
        from public.pokemon_species
        where dex_number = 150 and form_key = 'normal'
      ),
      101,
      100
    )
  $test$,
  '23514'::char(5),
  null,
  'hp_current greater than hp_max is rejected'
);
select throws_ok(
  $test$
    insert into public.pokemon_species (
      dex_number,
      form_key,
      canonical_name,
      name_zh_tw,
      name_en,
      national_dex_number,
      slug,
      generation,
      is_selectable,
      source
    )
    values (
      150,
      'normal',
      'Duplicate Mewtwo',
      '重複超夢',
      'Duplicate Mewtwo',
      150,
      'duplicate-mewtwo',
      1,
      true,
      'pgtap'
    )
  $test$,
  '23505'::char(5),
  null,
  'duplicate dex number and form key is rejected'
);

insert into public.uploads (
  id,
  user_id,
  storage_path,
  original_filename,
  image_hash
)
values (
  '30000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001/constraints/hash-a.jpg',
  'owner-a.jpg',
  'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
);

select throws_ok(
  $test$
    insert into public.uploads (user_id, storage_path, image_hash)
    values (
      '10000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000001/constraints/hash-b.jpg',
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
    )
  $test$,
  '23505'::char(5),
  null,
  'duplicate non-null user image hash is rejected'
);
select lives_ok(
  $test$
    insert into public.uploads (id, user_id, storage_path, image_hash)
    values
      (
        '30000000-0000-4000-8000-000000000003',
        '10000000-0000-4000-8000-000000000001',
        '10000000-0000-4000-8000-000000000001/constraints/null-a.jpg',
        null
      ),
      (
        '30000000-0000-4000-8000-000000000004',
        '10000000-0000-4000-8000-000000000001',
        '10000000-0000-4000-8000-000000000001/constraints/null-b.jpg',
        null
      )
  $test$,
  'multiple null image hashes are accepted'
);
select throws_ok(
  $test$
    insert into public.uploads (user_id, storage_path, upload_status)
    values (
      '10000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000001/constraints/status.jpg',
      'invalid'
    )
  $test$,
  '23514'::char(5),
  null,
  'invalid upload_status is rejected'
);

insert into public.recognition_jobs (id, upload_id, status)
values (
  '40000000-0000-4000-8000-000000000001',
  '30000000-0000-4000-8000-000000000001',
  'needs_review'
);

select throws_ok(
  $test$
    insert into public.recognition_jobs (upload_id, status)
    values (
      '30000000-0000-4000-8000-000000000001',
      'invalid'
    )
  $test$,
  '23514'::char(5),
  null,
  'invalid recognition job status is rejected'
);
select throws_ok(
  $test$
    insert into public.recognition_fields (
      job_id,
      field_name,
      confidence,
      extraction_method
    )
    values (
      '40000000-0000-4000-8000-000000000001',
      'invalid-confidence',
      1.0001,
      'pgtap'
    )
  $test$,
  '23514'::char(5),
  null,
  'confidence greater than 1 is rejected'
);

insert into public.recognition_fields (
  id,
  job_id,
  field_name,
  confidence,
  extraction_method
)
values (
  '50000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000001',
  'cp',
  0.9500,
  'pgtap'
);

select throws_ok(
  $test$
    insert into public.recognition_fields (
      job_id,
      field_name,
      extraction_method
    )
    values (
      '40000000-0000-4000-8000-000000000001',
      'cp',
      'pgtap'
    )
  $test$,
  '23505'::char(5),
  null,
  'duplicate recognition job field is rejected'
);
select throws_ok(
  $test$
    insert into public.pokemon_instance_moves (
      pokemon_instance_id,
      move_slot,
      move_name
    )
    values (
      '20000000-0000-4000-8000-000000000001',
      'invalid',
      'Invalid Move'
    )
  $test$,
  '23514'::char(5),
  null,
  'invalid move_slot is rejected'
);

insert into public.pokemon_instance_moves (
  id,
  pokemon_instance_id,
  move_slot,
  move_name
)
values (
  '60000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001',
  'fast',
  'Confusion'
);

select throws_ok(
  $test$
    insert into public.pokemon_instance_moves (
      pokemon_instance_id,
      move_slot,
      move_name
    )
    values (
      '20000000-0000-4000-8000-000000000001',
      'fast',
      'Psycho Cut'
    )
  $test$,
  '23505'::char(5),
  null,
  'duplicate pokemon instance move slot is rejected'
);

-- updated_at runtime behavior.
create temporary table pgtap_timestamps (
  key text primary key,
  value timestamptz not null
) on commit drop;

alter table public.pokemon_species
disable trigger pokemon_species_set_updated_at;

update public.pokemon_species
set updated_at = clock_timestamp() - interval '1 day'
where national_dex_number = 1025;

alter table public.pokemon_species
enable trigger pokemon_species_set_updated_at;

insert into pgtap_timestamps (key, value)
select 'species', updated_at
from public.pokemon_species
where national_dex_number = 1025;

do $test$
begin
  perform pg_sleep(0.02);
end
$test$;

update public.pokemon_species
set
  canonical_name = 'Pecharunt pgTAP',
  name_en = 'Pecharunt pgTAP'
where national_dex_number = 1025;

select ok(
  (
    select species.updated_at > saved.value
    from public.pokemon_species as species
    join pgtap_timestamps as saved
      on saved.key = 'species'
    where species.national_dex_number = 1025
  ),
  'updated_at trigger advances the timestamp'
);

-- Storage bucket configuration.
select is(
  (
    select count(*)
    from storage.buckets
    where id = 'pokemon-screenshots'
  ),
  1::bigint,
  'pokemon-screenshots bucket exists'
);
select is(
  (
    select "public"
    from storage.buckets
    where id = 'pokemon-screenshots'
  ),
  false,
  'pokemon-screenshots bucket is private'
);
select is(
  (
    select file_size_limit
    from storage.buckets
    where id = 'pokemon-screenshots'
  ),
  10485760::bigint,
  'pokemon-screenshots bucket has a 10 MiB size limit'
);
select results_eq(
  $test$
    select mime_type
    from storage.buckets
    cross join lateral unnest(allowed_mime_types) as mime_type
    where id = 'pokemon-screenshots'
    order by mime_type
  $test$,
  $expected$
    values
      ('image/jpeg'::text),
      ('image/png'::text),
      ('image/webp'::text)
  $expected$,
  'pokemon-screenshots bucket allows JPEG, PNG, and WebP'
);

-- RLS metadata and exact policy inventory.
select ok(
  (
    select array_agg(relation.relname::text order by relation.relname)
    from pg_catalog.pg_class as relation
    join pg_catalog.pg_namespace as namespace
      on namespace.oid = relation.relnamespace
    where namespace.nspname = 'public'
      and relation.relrowsecurity
      and relation.relname in (
        'profiles',
        'pokemon_species',
        'uploads',
        'recognition_jobs',
        'recognition_fields',
        'pokemon_instances',
        'pokemon_instance_moves',
        'pokemon_observations'
      )
  ) = array[
    'pokemon_instance_moves',
    'pokemon_instances',
    'pokemon_observations',
    'pokemon_species',
    'profiles',
    'recognition_fields',
    'recognition_jobs',
    'uploads'
  ]::text[],
  'all eight application tables have RLS enabled'
);
select ok(
  (
    select array_agg(
      concat_ws('.', schemaname, tablename, policyname, lower(cmd))
      order by schemaname, tablename, policyname
    )
    from pg_policies
    where schemaname = 'public'
       or (
         schemaname = 'storage'
         and policyname like 'pokemon_screenshots_%'
       )
  ) = array[
    'public.pokemon_instance_moves.pokemon_instance_moves_delete_own.delete',
    'public.pokemon_instance_moves.pokemon_instance_moves_insert_own.insert',
    'public.pokemon_instance_moves.pokemon_instance_moves_select_own.select',
    'public.pokemon_instance_moves.pokemon_instance_moves_update_own.update',
    'public.pokemon_instances.pokemon_instances_insert_own.insert',
    'public.pokemon_instances.pokemon_instances_select_own.select',
    'public.pokemon_instances.pokemon_instances_update_own.update',
    'public.pokemon_observations.pokemon_observations_insert_own.insert',
    'public.pokemon_observations.pokemon_observations_select_own.select',
    'public.pokemon_species.pokemon_species_select_authenticated.select',
    'public.profiles.profiles_select_own.select',
    'public.profiles.profiles_update_own.update',
    'public.recognition_fields.recognition_fields_select_own.select',
    'public.recognition_jobs.recognition_jobs_select_own.select',
    'public.uploads.uploads_insert_own.insert',
    'public.uploads.uploads_select_own.select',
    'public.uploads.uploads_update_own.update',
    'storage.objects.pokemon_screenshots_delete_own.delete',
    'storage.objects.pokemon_screenshots_insert_own.insert',
    'storage.objects.pokemon_screenshots_select_own.select',
    'storage.objects.pokemon_screenshots_update_own.update'
  ]::text[],
  'all 21 application and storage policies exist'
);

-- RLS runtime isolation.
insert into public.uploads (
  id,
  user_id,
  storage_path,
  original_filename
)
values (
  '30000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000002/rls/owner-b.jpg',
  'owner-b.jpg'
);

insert into public.pokemon_instances (
  id,
  user_id,
  species_id,
  nickname
)
values (
  '20000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000002',
  (
    select id
    from public.pokemon_species
    where dex_number = 150 and form_key = 'normal'
  ),
  'Owner B Pokemon'
);

set local request.jwt.claims =
  '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;

select is(
  (
    select count(*)
    from public.uploads
    where id = '30000000-0000-4000-8000-000000000001'
  ),
  1::bigint,
  'User A can read their own upload'
);
select is(
  (
    select count(*)
    from public.uploads
    where id = '30000000-0000-4000-8000-000000000002'
  ),
  0::bigint,
  'User A cannot read User B upload'
);
select is(
  (
    select count(*)
    from public.pokemon_instances
    where id = '20000000-0000-4000-8000-000000000001'
  ),
  1::bigint,
  'User A can read their own pokemon instance'
);
select is(
  (
    select count(*)
    from public.pokemon_instances
    where id = '20000000-0000-4000-8000-000000000002'
  ),
  0::bigint,
  'User A cannot read User B pokemon instance'
);

update public.uploads
set original_filename = 'attacker-update.jpg'
where id = '30000000-0000-4000-8000-000000000002';

update public.pokemon_instances
set nickname = 'Attacker Update'
where id = '20000000-0000-4000-8000-000000000002';

select throws_ok(
  $test$
    delete from public.pokemon_instances
    where id = '20000000-0000-4000-8000-000000000001'
  $test$,
  '42501'::char(5),
  null,
  'User A cannot delete pokemon_instances without a DELETE grant or policy'
);
select ok(
  (select count(*) from public.pokemon_species) >= 30,
  'authenticated users can read pokemon_species'
);

reset role;

select is(
  (
    select original_filename
    from public.uploads
    where id = '30000000-0000-4000-8000-000000000002'
  ),
  'owner-b.jpg'::text,
  'User A cannot update User B upload'
);
select is(
  (
    select nickname
    from public.pokemon_instances
    where id = '20000000-0000-4000-8000-000000000002'
  ),
  'Owner B Pokemon'::text,
  'User A cannot update User B pokemon instance'
);

-- Storage policy runtime isolation, using the actual local storage.objects
-- required columns.
insert into storage.objects (
  id,
  bucket_id,
  name,
  owner
)
values (
  '70000000-0000-4000-8000-000000000002',
  'pokemon-screenshots',
  '10000000-0000-4000-8000-000000000002/2026/07/b.jpg',
  '10000000-0000-4000-8000-000000000002'
);

set local role authenticated;

select lives_ok(
  $test$
    insert into storage.objects (id, bucket_id, name, owner)
    values (
      '70000000-0000-4000-8000-000000000001',
      'pokemon-screenshots',
      '10000000-0000-4000-8000-000000000001/2026/07/a.jpg',
      '10000000-0000-4000-8000-000000000001'
    )
  $test$,
  'User A can insert an object under their own UUID path'
);
select throws_ok(
  $test$
    insert into storage.objects (bucket_id, name, owner)
    values (
      'pokemon-screenshots',
      '10000000-0000-4000-8000-000000000002/2026/07/rejected.jpg',
      '10000000-0000-4000-8000-000000000001'
    )
  $test$,
  '42501'::char(5),
  null,
  'User A cannot insert an object under User B UUID path'
);
select is(
  (
    select count(*)
    from storage.objects
    where id = '70000000-0000-4000-8000-000000000001'
  ),
  1::bigint,
  'User A can read their own storage object'
);
select is(
  (
    select count(*)
    from storage.objects
    where id = '70000000-0000-4000-8000-000000000002'
  ),
  0::bigint,
  'User A cannot read User B storage object'
);

reset role;

-- RPC fixtures.
insert into public.uploads (id, user_id, storage_path, upload_status)
values
  (
    '31000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001/rpc/success.jpg',
    'needs_review'
  ),
  (
    '31000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001/rpc/job-status.jpg',
    'needs_review'
  ),
  (
    '31000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001/rpc/upload-status.jpg',
    'uploaded'
  ),
  (
    '31000000-0000-4000-8000-000000000004',
    '10000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001/rpc/existing-owner.jpg',
    'needs_review'
  ),
  (
    '31000000-0000-4000-8000-000000000005',
    '10000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001/rpc/rollback.jpg',
    'needs_review'
  );

insert into public.recognition_jobs (id, upload_id, status)
values
  (
    '41000000-0000-4000-8000-000000000001',
    '31000000-0000-4000-8000-000000000001',
    'needs_review'
  ),
  (
    '41000000-0000-4000-8000-000000000002',
    '31000000-0000-4000-8000-000000000002',
    'queued'
  ),
  (
    '41000000-0000-4000-8000-000000000003',
    '31000000-0000-4000-8000-000000000003',
    'needs_review'
  ),
  (
    '41000000-0000-4000-8000-000000000004',
    '31000000-0000-4000-8000-000000000004',
    'needs_review'
  ),
  (
    '41000000-0000-4000-8000-000000000005',
    '31000000-0000-4000-8000-000000000005',
    'needs_review'
  );

insert into public.recognition_fields (
  id,
  job_id,
  field_name,
  normalized_value,
  confidence,
  extraction_method
)
values
  (
    '51000000-0000-4000-8000-000000000001',
    '41000000-0000-4000-8000-000000000001',
    'cp',
    '1500'::jsonb,
    0.9900,
    'pgtap'
  ),
  (
    '51000000-0000-4000-8000-000000000002',
    '41000000-0000-4000-8000-000000000001',
    'nickname',
    '"Tapmon"'::jsonb,
    0.9800,
    'pgtap'
  ),
  (
    '51000000-0000-4000-8000-000000000005',
    '41000000-0000-4000-8000-000000000005',
    'cp',
    '999'::jsonb,
    0.9700,
    'pgtap'
  );

create temporary table pgtap_rpc_results (
  label text primary key,
  instance_id uuid not null
) on commit drop;
grant select, insert on pgtap_rpc_results to authenticated;

set local request.jwt.claims = '{}';

select throws_ok(
  $test$
    select public.confirm_recognition_job(
      '41000000-0000-4000-8000-000000000001',
      (
        select id
        from public.pokemon_species
        where dex_number = 150 and form_key = 'normal'
      ),
      '{}'::jsonb
    )
  $test$,
  'P0001',
  'Authentication is required to confirm a recognition job',
  'unauthenticated confirmation is rejected'
);

set local request.jwt.claims =
  '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}';
set local role authenticated;

select throws_ok(
  $test$
    select public.confirm_recognition_job(
      '41000000-0000-4000-8000-000000000001',
      (
        select id
        from public.pokemon_species
        where dex_number = 150 and form_key = 'normal'
      ),
      '{}'::jsonb
    )
  $test$,
  'P0001',
  'Recognition job was not found or is not owned by the current user',
  'User B cannot confirm User A recognition job'
);

reset role;
set local request.jwt.claims =
  '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;

select throws_ok(
  $test$
    select public.confirm_recognition_job(
      '41000000-0000-4000-8000-000000000002',
      (
        select id
        from public.pokemon_species
        where dex_number = 150 and form_key = 'normal'
      ),
      '{}'::jsonb
    )
  $test$,
  'P0001',
  'Recognition job must have status needs_review',
  'recognition job with non-review status is rejected'
);
select throws_ok(
  $test$
    select public.confirm_recognition_job(
      '41000000-0000-4000-8000-000000000003',
      (
        select id
        from public.pokemon_species
        where dex_number = 150 and form_key = 'normal'
      ),
      '{}'::jsonb
    )
  $test$,
  'P0001',
  'Upload must have status needs_review',
  'upload with non-review status is rejected'
);
select throws_ok(
  $test$
    select public.confirm_recognition_job(
      '41000000-0000-4000-8000-000000000001',
      9223372036854775807,
      '{}'::jsonb
    )
  $test$,
  'P0001',
  null,
  'unknown species is rejected'
);

select lives_ok(
  $test$
    insert into pg_temp.pgtap_rpc_results (label, instance_id)
    select
      'success',
      public.confirm_recognition_job(
        '41000000-0000-4000-8000-000000000001',
        (
          select id
          from public.pokemon_species
          where dex_number = 150 and form_key = 'normal'
        ),
        '{
          "nickname":"Tapmon",
          "cp":1500,
          "hp_current":100,
          "hp_max":100,
          "estimated_level":40.0,
          "level_confidence":0.82,
          "gender":"male",
          "attack_iv":15,
          "defense_iv":14,
          "hp_iv":13,
          "caught_country":"TW",
          "caught_city":"Kaohsiung",
          "caught_district":"Qijin",
          "status":"active"
        }'::jsonb,
        '[
          {"move_slot":"fast","move_key":"confusion","move_name":"Confusion"},
          {"move_slot":"charged_1","move_key":"psystrike","move_name":"Psystrike"}
        ]'::jsonb,
        '{"cp":1500,"nickname":"Tapmon"}'::jsonb
      )
  $test$,
  'User A can confirm their needs_review job'
);

reset role;

select ok(
  (
    select instance_id is not null
    from pgtap_rpc_results
    where label = 'success'
  ),
  'successful confirmation returns a pokemon_instance_id'
);
select is(
  (
    select count(*)
    from public.pokemon_instances
    where id = (
      select instance_id
      from pgtap_rpc_results
      where label = 'success'
    )
  ),
  1::bigint,
  'successful confirmation creates a pokemon instance'
);
select ok(
  (
    select
      stamina_iv = 13
      and gender = 'male'
      and level_confidence = 0.8200
      and iv_percentage = 93.33
      and appraisal_stars = 3
      and caught_country = 'TW'
      and caught_city = 'Kaohsiung'
      and caught_district = 'Qijin'
    from public.pokemon_instances
    where id = (
      select instance_id
      from pgtap_rpc_results
      where label = 'success'
    )
  ),
  'confirmation maps HP IV and derives trusted appraisal fields'
);
select is(
  (
    select count(*)
    from public.pokemon_observations
    where pokemon_instance_id = (
      select instance_id
      from pgtap_rpc_results
      where label = 'success'
    )
  ),
  1::bigint,
  'successful confirmation creates an observation'
);
select results_eq(
  $test$
    select move_slot, move_name
    from public.pokemon_instance_moves
    where pokemon_instance_id = (
      select instance_id
      from pgtap_rpc_results
      where label = 'success'
    )
    order by move_slot
  $test$,
  $expected$
    values
      ('charged_1'::text, 'Psystrike'::text),
      ('fast'::text, 'Confusion'::text)
  $expected$,
  'successful confirmation replaces moves with the supplied set'
);
select ok(
  (
    select count(*) = 2
       and bool_and(is_confirmed)
       and bool_and(confirmed_value is not null)
    from public.recognition_fields
    where job_id = '41000000-0000-4000-8000-000000000001'
      and field_name in ('cp', 'nickname')
  ),
  'successful confirmation updates confirmed recognition fields'
);
select is(
  (
    select status
    from public.recognition_jobs
    where id = '41000000-0000-4000-8000-000000000001'
  ),
  'confirmed'::text,
  'successful confirmation marks the recognition job confirmed'
);
select is(
  (
    select upload_status
    from public.uploads
    where id = '31000000-0000-4000-8000-000000000001'
  ),
  'confirmed'::text,
  'successful confirmation marks the upload confirmed'
);

set local role authenticated;

select throws_ok(
  $test$
    select public.confirm_recognition_job(
      '41000000-0000-4000-8000-000000000001',
      (
        select id
        from public.pokemon_species
        where dex_number = 150 and form_key = 'normal'
      ),
      '{}'::jsonb
    )
  $test$,
  'P0001',
  'Recognition job must have status needs_review',
  'the same job cannot be confirmed twice'
);
select throws_ok(
  $test$
    select public.confirm_recognition_job(
      '41000000-0000-4000-8000-000000000004',
      (
        select id
        from public.pokemon_species
        where dex_number = 150 and form_key = 'normal'
      ),
      '{}'::jsonb,
      '[]'::jsonb,
      '{}'::jsonb,
      '20000000-0000-4000-8000-000000000002'
    )
  $test$,
  'P0001',
  null,
  'User A cannot confirm into User B existing pokemon instance'
);

-- RPC statement rollback after a late move validation failure.
select throws_ok(
  $test$
    select public.confirm_recognition_job(
      '41000000-0000-4000-8000-000000000005',
      (
        select id
        from public.pokemon_species
        where dex_number = 150 and form_key = 'normal'
      ),
      '{"nickname":"Must Roll Back","cp":999}'::jsonb,
      '[{"move_slot":"invalid","move_name":"Bad Move"}]'::jsonb,
      '{"cp":999}'::jsonb
    )
  $test$,
  'P0001',
  'Move slot must be fast, charged_1, or charged_2',
  'invalid late-stage move input rejects the RPC'
);

reset role;

select is(
  (
    select count(*)
    from public.pokemon_instances
    where source_upload_id = '31000000-0000-4000-8000-000000000005'
  ),
  0::bigint,
  'failed RPC leaves no pokemon instance'
);
select is(
  (
    select count(*)
    from public.pokemon_observations
    where upload_id = '31000000-0000-4000-8000-000000000005'
  ),
  0::bigint,
  'failed RPC leaves no observation'
);
select is(
  (
    select status
    from public.recognition_jobs
    where id = '41000000-0000-4000-8000-000000000005'
  ),
  'needs_review'::text,
  'failed RPC leaves the recognition job unconfirmed'
);
select is(
  (
    select upload_status
    from public.uploads
    where id = '31000000-0000-4000-8000-000000000005'
  ),
  'needs_review'::text,
  'failed RPC leaves the upload unconfirmed'
);
select ok(
  (
    select not is_confirmed and confirmed_value is null
    from public.recognition_fields
    where id = '51000000-0000-4000-8000-000000000005'
  ),
  'failed RPC leaves recognition fields unconfirmed'
);

select * from finish();
rollback;
