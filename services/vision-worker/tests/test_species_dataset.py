import json
import re
from pathlib import Path
from typing import Any

DATASET_PATH = (
    Path(__file__).resolve().parents[1] / "data" / "pokemon_species_zh_tw.json"
)
CATALOG_PATH = (
    Path(__file__).resolve().parents[3]
    / "supabase"
    / "migrations"
    / "20260801000200_pokemon_species_catalog.sql"
)
FORM_KEY_PATTERN = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
CATALOG_ROW_PATTERN = re.compile(
    r"\(\s*(\d+),\s*'normal',\s*'((?:''|[^'])+)',\s*"
    r"'((?:''|[^'])+)',\s*'((?:''|[^'])+)',\s*(\d+),\s*'([^']+)'",
    re.MULTILINE,
)
REQUIRED_FIELDS = {
    "dex_number",
    "form_key",
    "canonical_name",
    "name_zh_tw",
    "name_en",
    "name_ja",
    "slug",
    "generation",
    "source",
    "aliases",
}


def load_species() -> list[dict[str, Any]]:
    with DATASET_PATH.open(encoding="utf-8") as dataset_file:
        data = json.load(dataset_file)

    assert isinstance(data, list)
    return data


def test_species_dataset_is_valid() -> None:
    species = load_species()
    keys: set[tuple[int, str]] = set()

    assert len(species) == 1025

    for entry in species:
        assert entry.keys() >= REQUIRED_FIELDS
        assert isinstance(entry["dex_number"], int)
        assert 1 <= entry["dex_number"] <= 1025
        assert isinstance(entry["form_key"], str)
        assert FORM_KEY_PATTERN.fullmatch(entry["form_key"])
        assert isinstance(entry["canonical_name"], str)
        assert entry["canonical_name"].strip()
        assert isinstance(entry["name_zh_tw"], str)
        assert entry["name_zh_tw"].strip()
        assert isinstance(entry["name_en"], str)
        assert entry["name_en"].strip()
        assert isinstance(entry["name_ja"], str)
        assert entry["name_ja"].strip()
        assert isinstance(entry["slug"], str)
        assert FORM_KEY_PATTERN.fullmatch(entry["slug"])
        assert isinstance(entry["generation"], int)
        assert 1 <= entry["generation"] <= 9
        assert isinstance(entry["source"], str)
        assert entry["source"].strip()
        assert isinstance(entry["aliases"], list)
        assert all(isinstance(alias, str) and alias.strip() for alias in entry["aliases"])

        key = (entry["dex_number"], entry["form_key"])
        assert key not in keys
        keys.add(key)

    assert [entry["dex_number"] for entry in species] == list(range(1, 1026))
    assert {entry["form_key"] for entry in species} == {"normal"}


def test_species_dataset_matches_generated_catalog_migration() -> None:
    species = load_species()
    catalog_sql = CATALOG_PATH.read_text(encoding="utf-8")
    catalog_species = {
        int(dex_number): (canonical_name, name_zh_tw, name_en, slug)
        for dex_number, canonical_name, name_zh_tw, name_en, _, slug in (
            CATALOG_ROW_PATTERN.findall(catalog_sql)
        )
    }
    dataset_species = {
        entry["dex_number"]: (
            entry["canonical_name"],
            entry["name_zh_tw"],
            entry["name_en"],
            entry["slug"],
        )
        for entry in species
    }

    assert len(catalog_species) == 1025
    assert dataset_species == catalog_species
    assert "on conflict (national_dex_number) do update" in catalog_sql.lower()
