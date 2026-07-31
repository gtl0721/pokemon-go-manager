import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const SOURCE_COMMIT = "dbef1b8570119d49b06943bc8ba6f0288d5872d5";
const SOURCE_BASE = `https://raw.githubusercontent.com/PokeAPI/pokeapi/${SOURCE_COMMIT}/data/v2/csv`;
const OUTPUT_PATH = path.resolve(
  "supabase/migrations/20260801000200_pokemon_species_catalog.sql",
);
const WORKER_OUTPUT_PATH = path.resolve(
  "services/vision-worker/data/pokemon_species_zh_tw.json",
);
const EXPECTED_HASHES = {
  "languages.csv":
    "fbb60019a6a461783d5671a995d5f590db61792a273e90faa0ed630d102a19b8",
  "pokemon_species.csv":
    "9878f19c0637095cdd9a4134b4aac8fb2b64776d3bdc599aa68f15c3a011b87c",
  "pokemon_species_names.csv":
    "5d7b06270a31bdc51424be6032fc04a3a3c0ae7ac40af4aea69c1a2954ca1e7e",
};

function parseArguments() {
  const sourceDirIndex = process.argv.indexOf("--source-dir");
  return {
    sourceDir:
      sourceDirIndex === -1
        ? null
        : path.resolve(process.argv[sourceDirIndex + 1] ?? ""),
  };
}

function parseCsv(content) {
  const rows = [];
  let field = "";
  let row = [];
  let quoted = false;

  for (let index = 0; index < content.length; index += 1) {
    const character = content[index];
    if (quoted) {
      if (character === '"' && content[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"') {
      quoted = true;
    } else if (character === ",") {
      row.push(field);
      field = "";
    } else if (character === "\n") {
      row.push(field.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += character;
    }
  }

  if (field || row.length > 0) {
    row.push(field.replace(/\r$/, ""));
    rows.push(row);
  }

  const [headers, ...values] = rows;
  if (!headers) throw new Error("CSV has no header row");
  return values
    .filter((value) => value.some(Boolean))
    .map((value) => Object.fromEntries(headers.map((key, index) => [key, value[index] ?? ""])));
}

async function loadSource(filename, sourceDir) {
  const bytes = sourceDir
    ? await readFile(path.join(sourceDir, filename))
    : Buffer.from(
        await (async () => {
          const response = await fetch(`${SOURCE_BASE}/${filename}`);
          if (!response.ok) {
            throw new Error(`Unable to download ${filename}: HTTP ${response.status}`);
          }
          return response.arrayBuffer();
        })(),
      );
  const actualHash = createHash("sha256").update(bytes).digest("hex");
  if (actualHash !== EXPECTED_HASHES[filename]) {
    throw new Error(
      `${filename} checksum mismatch: expected ${EXPECTED_HASHES[filename]}, received ${actualHash}`,
    );
  }
  return bytes.toString("utf8");
}

function sqlString(value) {
  return `'${value.replaceAll("'", "''")}'`;
}

function requiredName(namesBySpecies, speciesId, languageId, languageName) {
  const value = namesBySpecies.get(`${speciesId}:${languageId}`)?.trim();
  if (!value) {
    throw new Error(`Missing ${languageName} name for species ${speciesId}`);
  }
  return value;
}

async function main() {
  const { sourceDir } = parseArguments();
  const [languagesCsv, speciesCsv, namesCsv] = await Promise.all([
    loadSource("languages.csv", sourceDir),
    loadSource("pokemon_species.csv", sourceDir),
    loadSource("pokemon_species_names.csv", sourceDir),
  ]);
  const languages = parseCsv(languagesCsv);
  const speciesRows = parseCsv(speciesCsv)
    .filter((row) => Number(row.id) <= 1025)
    .toSorted((left, right) => Number(left.id) - Number(right.id));
  const names = parseCsv(namesCsv);
  const languageIds = new Map(
    languages.map((language) => [language.identifier, language.id]),
  );
  const namesBySpecies = new Map(
    names.map((name) => [
      `${name.pokemon_species_id}:${name.local_language_id}`,
      name.name,
    ]),
  );
  const zhTwLanguageId = languageIds.get("zh-hant");
  const englishLanguageId = languageIds.get("en");
  const japaneseLanguageId = languageIds.get("ja");

  if (!zhTwLanguageId || !englishLanguageId || !japaneseLanguageId) {
    throw new Error("Pinned source is missing a required language identifier");
  }
  if (speciesRows.length !== 1025) {
    throw new Error(`Expected 1025 species, received ${speciesRows.length}`);
  }
  speciesRows.forEach((species, index) => {
    if (Number(species.id) !== index + 1) {
      throw new Error(`Missing National Pokédex number ${index + 1}`);
    }
  });

  const source = `PokeAPI/pokeapi@${SOURCE_COMMIT}`;
  const workerRows = [];
  const values = speciesRows.map((species) => {
    const dexNumber = Number(species.id);
    const generation = Number(species.generation_id);
    const isLegendary = species.is_legendary === "1";
    const isMythical = species.is_mythical === "1";
    const nameZhTw = requiredName(
      namesBySpecies,
      species.id,
      zhTwLanguageId,
      "Traditional Chinese",
    );
    const nameEn = requiredName(
      namesBySpecies,
      species.id,
      englishLanguageId,
      "English",
    );
    const nameJa = requiredName(
      namesBySpecies,
      species.id,
      japaneseLanguageId,
      "Japanese",
    );
    workerRows.push({
      aliases: Array.from(new Set([nameZhTw, nameEn, species.identifier, nameJa])),
      canonical_name: nameEn,
      dex_number: dexNumber,
      form_key: "normal",
      generation,
      is_legendary: isLegendary,
      is_mythical: isMythical,
      name_en: nameEn,
      name_ja: nameJa,
      name_zh_tw: nameZhTw,
      slug: species.identifier,
      source,
    });
    return `  (${dexNumber}, 'normal', ${sqlString(nameEn)}, ${sqlString(nameZhTw)}, ${sqlString(nameEn)}, ${dexNumber}, ${sqlString(species.identifier)}, ${sqlString(nameJa)}, ${generation}, true, ${sqlString(source)}, ${isLegendary}, ${isMythical})`;
  });
  const sql = `-- Generated by scripts/generate-pokemon-species-catalog.mjs.\n-- Source: ${SOURCE_BASE}\n-- Source commit: ${SOURCE_COMMIT}\n-- Do not edit individual rows by hand; regenerate and run the integrity tests.\n\ninsert into public.pokemon_species (\n  dex_number,\n  form_key,\n  canonical_name,\n  name_zh_tw,\n  name_en,\n  national_dex_number,\n  slug,\n  name_ja,\n  generation,\n  is_selectable,\n  source,\n  is_legendary,\n  is_mythical\n)\nvalues\n${values.join(",\n")}\non conflict (national_dex_number) do update\nset\n  dex_number = excluded.dex_number,\n  form_key = excluded.form_key,\n  canonical_name = excluded.canonical_name,\n  name_zh_tw = excluded.name_zh_tw,\n  name_en = excluded.name_en,\n  slug = excluded.slug,\n  name_ja = excluded.name_ja,\n  generation = excluded.generation,\n  is_selectable = excluded.is_selectable,\n  source = excluded.source,\n  is_legendary = excluded.is_legendary,\n  is_mythical = excluded.is_mythical,\n  updated_at = now();\n\ndo $$\nbegin\n  if (select count(*) from public.pokemon_species) <> 1025 then\n    raise exception 'pokemon_species catalog must contain exactly 1025 rows';\n  end if;\n  if exists (\n    select expected.dex_number\n    from generate_series(1, 1025) as expected(dex_number)\n    left join public.pokemon_species as species\n      on species.national_dex_number = expected.dex_number\n    where species.id is null\n  ) then\n    raise exception 'pokemon_species catalog has missing National Pokédex numbers';\n  end if;\nend;\n$$;\n`;

  await Promise.all([
    writeFile(OUTPUT_PATH, sql, "utf8"),
    writeFile(
      WORKER_OUTPUT_PATH,
      `${JSON.stringify(workerRows, null, 2)}\n`,
      "utf8",
    ),
  ]);
  console.log(`Wrote ${speciesRows.length} species to ${OUTPUT_PATH}`);
  console.log(`Wrote ${workerRows.length} species to ${WORKER_OUTPUT_PATH}`);
}

await main();
