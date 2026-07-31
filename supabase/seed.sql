-- The complete, version-pinned National Pokédex catalog is migration-owned in
-- 20260801000200_pokemon_species_catalog.sql. Keep seed.sql as a reset-time
-- assertion so a partial or accidentally edited catalog fails loudly.
do $$
begin
  if (select count(*) from public.pokemon_species) <> 1025 then
    raise exception 'pokemon_species catalog must contain exactly 1025 rows';
  end if;
end;
$$;
