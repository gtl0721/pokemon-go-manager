# Pokémon Species Master

`public.pokemon_species` contains one selectable base species for every National
Pokédex number from `#0001` through `#1025`. Forms, Mega Evolutions, Primal
Reversions, Shadow, Shiny, Lucky, costumes, and regional presentation variants
are deliberately not separate species rows.

## Pinned data source

The catalog is generated from the open-source
[PokéAPI repository](https://github.com/PokeAPI/pokeapi) at commit
`dbef1b8570119d49b06943bc8ba6f0288d5872d5`:

- `data/v2/csv/pokemon_species.csv` supplies National Dex number, slug, and generation.
- `data/v2/csv/pokemon_species_names.csv` supplies Traditional Chinese
  (`zh-hant`), English (`en`), and Japanese (`ja`) names.
- `data/v2/csv/languages.csv` maps stable language identifiers to source IDs.

The generator rejects changed source files unless all SHA-256 checksums match:

| File | SHA-256 |
|---|---|
| `languages.csv` | `fbb60019a6a461783d5671a995d5f590db61792a273e90faa0ed630d102a19b8` |
| `pokemon_species.csv` | `9878f19c0637095cdd9a4134b4aac8fb2b64776d3bdc599aa68f15c3a011b87c` |
| `pokemon_species_names.csv` | `5d7b06270a31bdc51424be6032fc04a3a3c0ae7ac40af4aea69c1a2954ca1e7e` |

## Regeneration

The generator writes both the checked-in migration
`supabase/migrations/20260801000200_pokemon_species_catalog.sql` and the
Worker exact-match dataset
`services/vision-worker/data/pokemon_species_zh_tw.json`. Web and Worker
runtimes never call PokéAPI. To reproduce both with Node.js:

```powershell
node scripts/generate-pokemon-species-catalog.mjs
```

For an already downloaded set of the three pinned CSV files:

```powershell
node scripts/generate-pokemon-species-catalog.mjs --source-dir C:\path\to\csv
```

The generator requires exactly 1025 sequential species and complete Traditional
Chinese and English names before it writes SQL. The migration repeats these
checks transactionally, and `supabase/seed.sql` asserts the final row count
during every local reset.

## Search and access control

`search_pokemon_species(search_query, result_limit)`:

- is executable only by `authenticated`;
- is a `SECURITY INVOKER` function and therefore retains table RLS;
- returns only `is_selectable = true` rows;
- caps output at 50 rows;
- searches Traditional Chinese, English, Japanese, slug, and zero-padded or
  plain National Dex numbers;
- ranks exact matches before prefixes, then contains matches, and finally Dex order.

The Review UI calls the authenticated route
`GET /api/pokemon-species/search?q=...&limit=50` after a 250 ms debounce. A
selection stores the database `species_id`; the original OCR text remains in
`recognition_fields.raw_text` and `normalized_value`.
