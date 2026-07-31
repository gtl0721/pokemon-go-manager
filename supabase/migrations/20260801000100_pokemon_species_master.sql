alter table public.pokemon_species
  add column national_dex_number integer,
  add column slug text,
  add column name_ja text,
  add column generation smallint,
  add column is_selectable boolean,
  add column source text;

update public.pokemon_species
set
  national_dex_number = dex_number,
  slug = trim(
    both '-'
    from lower(regexp_replace(canonical_name, '[^a-zA-Z0-9]+', '-', 'g'))
  ),
  name_en = coalesce(name_en, canonical_name),
  is_selectable = form_key = 'normal',
  source = 'legacy-step-2-seed';

-- Existing development databases may still contain Mega, Primal, Origin, or
-- other form rows. Preserve collection references by moving them to the base
-- species row before removing form-only catalog entries.
with ranked_species as (
  select
    id,
    first_value(id) over (
      partition by national_dex_number
      order by (form_key = 'normal') desc, id
    ) as base_species_id
  from public.pokemon_species
)
update public.pokemon_instances as instance
set species_id = ranked.base_species_id
from ranked_species as ranked
where instance.species_id = ranked.id
  and ranked.id <> ranked.base_species_id;

with ranked_species as (
  select
    id,
    first_value(id) over (
      partition by national_dex_number
      order by (form_key = 'normal') desc, id
    ) as base_species_id
  from public.pokemon_species
)
delete from public.pokemon_species as species
using ranked_species as ranked
where species.id = ranked.id
  and ranked.id <> ranked.base_species_id;

update public.pokemon_species
set
  form_key = 'normal',
  canonical_name = name_en,
  is_selectable = true;

alter table public.pokemon_species
  alter column national_dex_number set not null,
  alter column slug set not null,
  alter column name_en set not null,
  alter column is_selectable set default true,
  alter column is_selectable set not null,
  alter column source set not null,
  add constraint pokemon_species_national_dex_number_check
    check (national_dex_number between 1 and 1025),
  add constraint pokemon_species_national_dex_number_key
    unique (national_dex_number),
  add constraint pokemon_species_slug_check
    check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  add constraint pokemon_species_slug_key unique (slug),
  add constraint pokemon_species_name_en_check check (btrim(name_en) <> ''),
  add constraint pokemon_species_name_ja_check
    check (name_ja is null or btrim(name_ja) <> ''),
  add constraint pokemon_species_generation_check
    check (generation is null or generation between 1 and 9),
  add constraint pokemon_species_source_check check (btrim(source) <> ''),
  add constraint pokemon_species_base_species_only_check
    check (
      dex_number = national_dex_number
      and form_key = 'normal'
      and canonical_name = name_en
    );

create index pokemon_species_slug_trgm_idx
  on public.pokemon_species using gin (slug gin_trgm_ops);
create index pokemon_species_name_en_trgm_idx
  on public.pokemon_species using gin (name_en gin_trgm_ops);

drop policy pokemon_species_select_authenticated on public.pokemon_species;

create policy pokemon_species_select_authenticated
on public.pokemon_species
for select
to authenticated
using (is_selectable);

create or replace function public.search_pokemon_species(
  search_query text,
  result_limit integer default 50
)
returns table (
  id bigint,
  national_dex_number integer,
  slug text,
  name_en text,
  name_zh_tw text,
  name_ja text,
  generation smallint
)
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  with search_input as (
    select
      btrim(coalesce(search_query, '')) as query,
      lower(btrim(coalesce(search_query, ''))) as folded_query,
      case
        when btrim(coalesce(search_query, '')) ~ '^#?[0-9]{1,4}$'
          then nullif(
            regexp_replace(
              btrim(coalesce(search_query, '')),
              '^#?0*',
              ''
            ),
            ''
          )::integer
        else null
      end as dex_query,
      least(greatest(coalesce(result_limit, 50), 1), 50) as limited_result_count
  )
  select
    species.id,
    species.national_dex_number,
    species.slug,
    species.name_en,
    species.name_zh_tw,
    species.name_ja,
    species.generation
  from public.pokemon_species as species
  cross join search_input as input
  where species.is_selectable
    and (
      input.query = ''
      or species.national_dex_number = input.dex_query
      or strpos(lower(species.slug), input.folded_query) > 0
      or strpos(lower(species.name_en), input.folded_query) > 0
      or strpos(lower(species.name_zh_tw), input.folded_query) > 0
      or strpos(lower(coalesce(species.name_ja, '')), input.folded_query) > 0
    )
  order by
    case
      when species.national_dex_number = input.dex_query
        or lower(species.slug) = input.folded_query
        or lower(species.name_en) = input.folded_query
        or lower(species.name_zh_tw) = input.folded_query
        or lower(coalesce(species.name_ja, '')) = input.folded_query
      then 0
      when left(lower(species.slug), char_length(input.folded_query)) = input.folded_query
        or left(lower(species.name_en), char_length(input.folded_query)) = input.folded_query
        or left(lower(species.name_zh_tw), char_length(input.folded_query)) = input.folded_query
        or left(
          lower(coalesce(species.name_ja, '')),
          char_length(input.folded_query)
        ) = input.folded_query
      then 1
      else 2
    end,
    species.national_dex_number
  limit (select limited_result_count from search_input);
$$;

revoke execute on function public.search_pokemon_species(text, integer)
from public, anon;
grant execute on function public.search_pokemon_species(text, integer)
to authenticated;

create or replace function public.ensure_selectable_pokemon_species()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if not exists (
    select 1
    from public.pokemon_species as species
    where species.id = new.species_id
      and species.is_selectable
  ) then
    raise exception using
      errcode = '23514',
      message = 'Selected Pokémon species is not selectable';
  end if;

  return new;
end;
$$;

revoke execute on function public.ensure_selectable_pokemon_species()
from public, anon, authenticated;

create trigger pokemon_instances_require_selectable_species
before insert or update of species_id on public.pokemon_instances
for each row execute function public.ensure_selectable_pokemon_species();

comment on table public.pokemon_species is
  'National Pokédex species master; one selectable base species per number.';
comment on column public.pokemon_species.national_dex_number is
  'National Pokédex number from 1 through 1025.';
comment on column public.pokemon_species.slug is
  'Stable lowercase PokéAPI species identifier.';
comment on column public.pokemon_species.source is
  'Pinned source revision used to generate this row.';
