import json
import re
from pathlib import Path
from typing import Any

DATASET_PATH = (
    Path(__file__).resolve().parents[1] / "data" / "pokemon_species_zh_tw.json"
)
SEED_PATH = Path(__file__).resolve().parents[3] / "supabase" / "seed.sql"
FORM_KEY_PATTERN = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
SEED_ROW_PATTERN = re.compile(
    r"\(\s*(\d+),\s*'([^']+)',\s*'([^']+)',\s*'([^']+)'",
    re.MULTILINE,
)
REQUIRED_FIELDS = {
    "dex_number",
    "form_key",
    "canonical_name",
    "name_zh_tw",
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

    assert len(species) >= 30

    for entry in species:
        assert entry.keys() >= REQUIRED_FIELDS
        assert isinstance(entry["dex_number"], int)
        assert entry["dex_number"] > 0
        assert isinstance(entry["form_key"], str)
        assert FORM_KEY_PATTERN.fullmatch(entry["form_key"])
        assert isinstance(entry["canonical_name"], str)
        assert entry["canonical_name"].strip()
        assert isinstance(entry["name_zh_tw"], str)
        assert entry["name_zh_tw"].strip()
        assert isinstance(entry["aliases"], list)
        assert all(isinstance(alias, str) and alias.strip() for alias in entry["aliases"])

        key = (entry["dex_number"], entry["form_key"])
        assert key not in keys
        keys.add(key)


def test_species_dataset_matches_seed() -> None:
    species = load_species()
    seed_sql = SEED_PATH.read_text(encoding="utf-8")
    seed_forms = {
        (int(dex_number), form_key): (canonical_name, name_zh_tw)
        for dex_number, form_key, canonical_name, name_zh_tw in SEED_ROW_PATTERN.findall(
            seed_sql
        )
    }
    dataset_forms = {
        (entry["dex_number"], entry["form_key"]): (
            entry["canonical_name"],
            entry["name_zh_tw"],
        )
        for entry in species
    }

    assert len(seed_forms) == 30
    assert dataset_forms == seed_forms
    assert "on conflict (dex_number, form_key) do update" in seed_sql.lower()
