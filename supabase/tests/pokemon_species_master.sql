\set ON_ERROR_STOP on

begin;

create extension if not exists pgtap;

select plan(29);

select has_column(
  'public', 'pokemon_species', 'national_dex_number', 'species has National Dex number'
);
select has_column('public', 'pokemon_species', 'slug', 'species has stable slug');
select has_column('public', 'pokemon_species', 'name_en', 'species has English name');
select has_column(
  'public', 'pokemon_species', 'name_zh_tw', 'species has Traditional Chinese name'
);
select has_column('public', 'pokemon_species', 'name_ja', 'species has Japanese name');
select has_column('public', 'pokemon_species', 'generation', 'species has generation');
select has_column(
  'public', 'pokemon_species', 'is_selectable', 'species has selectable flag'
);
select has_column('public', 'pokemon_species', 'source', 'species records their source');
select has_function(
  'public',
  'search_pokemon_species',
  array['text', 'integer']::name[],
  'bounded species search RPC exists'
);
select has_trigger(
  'public',
  'pokemon_instances',
  'pokemon_instances_require_selectable_species',
  'collection writes require a selectable species'
);
select ok(
  has_function_privilege(
    'authenticated',
    'public.search_pokemon_species(text,integer)',
    'execute'
  ),
  'authenticated users can execute species search'
);
select ok(
  not has_function_privilege(
    'anon',
    'public.search_pokemon_species(text,integer)',
    'execute'
  ),
  'anonymous users cannot execute species search'
);

select is(
  (select count(*) from public.pokemon_species),
  1025::bigint,
  'catalog contains exactly 1025 species'
);
select is(
  (
    select count(*)
    from generate_series(1, 1025) as expected(dex_number)
    left join public.pokemon_species as species
      on species.national_dex_number = expected.dex_number
    where species.id is null
  ),
  0::bigint,
  'National Pokédex 1 through 1025 has no gaps'
);
select is(
  (
    select count(*)
    from public.pokemon_species
    where name_zh_tw is null or btrim(name_zh_tw) = ''
  ),
  0::bigint,
  'Traditional Chinese names are complete'
);
select is(
  (
    select count(*)
    from public.pokemon_species
    where name_en is null or btrim(name_en) = ''
  ),
  0::bigint,
  'English names are complete'
);
select is(
  (
    select count(*)
    from (
      select national_dex_number
      from public.pokemon_species
      group by national_dex_number
      having count(*) > 1
    ) as duplicates
  ),
  0::bigint,
  'National Dex numbers are unique'
);
select is(
  (
    select count(*)
    from (
      select slug
      from public.pokemon_species
      group by slug
      having count(*) > 1
    ) as duplicates
  ),
  0::bigint,
  'species slugs are unique'
);
select is(
  (
    select count(*)
    from public.pokemon_species
    where form_key <> 'normal'
       or dex_number <> national_dex_number
       or canonical_name <> name_en
  ),
  0::bigint,
  'catalog contains species only and no separate forms'
);

select results_eq(
  $test$
    select national_dex_number, name_zh_tw, name_en
    from public.pokemon_species
    where national_dex_number in (1, 25, 150, 248, 484, 1000, 1025)
    order by national_dex_number
  $test$,
  $expected$
    values
      (1, '妙蛙種子'::text, 'Bulbasaur'::text),
      (25, '皮卡丘'::text, 'Pikachu'::text),
      (150, '超夢'::text, 'Mewtwo'::text),
      (248, '班基拉斯'::text, 'Tyranitar'::text),
      (484, '帕路奇亞'::text, 'Palkia'::text),
      (1000, '賽富豪'::text, 'Gholdengo'::text),
      (1025, '桃歹郎'::text, 'Pecharunt'::text)
  $expected$,
  'required catalog fixtures match the pinned source'
);

select is(
  (select national_dex_number from public.search_pokemon_species('班基', 50) limit 1),
  248,
  'Traditional Chinese partial search finds Tyranitar'
);
select is(
  (select national_dex_number from public.search_pokemon_species('班基拉斯', 50) limit 1),
  248,
  'Traditional Chinese exact search finds Tyranitar'
);
select is(
  (select national_dex_number from public.search_pokemon_species('Tyranitar', 50) limit 1),
  248,
  'English exact search finds Tyranitar'
);
select is(
  (select national_dex_number from public.search_pokemon_species('tyranitar', 50) limit 1),
  248,
  'English search is case insensitive'
);
select is(
  (select national_dex_number from public.search_pokemon_species('248', 50) limit 1),
  248,
  'numeric National Dex search finds Tyranitar'
);
select is(
  (select national_dex_number from public.search_pokemon_species('0248', 50) limit 1),
  248,
  'zero-padded National Dex search finds Tyranitar'
);
select is(
  (select count(*) from public.search_pokemon_species('', 1000)),
  50::bigint,
  'search result limit is capped at 50'
);

update public.pokemon_species
set is_selectable = false
where national_dex_number = 248;

set local request.jwt.claims =
  '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;

select is(
  (
    select count(*)
    from public.pokemon_species
    where national_dex_number = 248
  ),
  0::bigint,
  'RLS hides non-selectable species from authenticated clients'
);
select is(
  (select count(*) from public.search_pokemon_species('tyranitar', 50)),
  0::bigint,
  'search RPC also hides non-selectable species'
);

reset role;

select * from finish();

rollback;
