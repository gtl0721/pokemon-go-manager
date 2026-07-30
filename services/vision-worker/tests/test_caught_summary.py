from pathlib import Path

from app.parsers.caught_summary import CaughtSummaryParser

DATA_DIR = Path(__file__).resolve().parents[1] / "data"


def parser() -> CaughtSummaryParser:
    import json

    species = json.loads(
        (DATA_DIR / "pokemon_species_zh_tw.json").read_text(encoding="utf-8")
    )
    return CaughtSummaryParser(species)


def test_parses_sample_species_date_and_location_without_hardcoding() -> None:
    result = parser().parse(
        [
            "這隻 班基拉斯 是在 2019/1/3 捉到的台灣，",
            "高雄市 旗津區 附近捉到的",
        ]
    )

    assert result.species_candidate == "班基拉斯"
    assert result.species_match is not None
    assert result.species_match.canonical_name == "Tyranitar"
    assert result.species_match.form_key == "normal"
    assert result.caught_date == "2019-01-03"
    assert result.caught_location_raw == "台灣，高雄市旗津區附近"
    assert result.caught_country == "台灣"
    assert result.caught_city == "高雄市"
    assert result.caught_district == "旗津區"
    assert result.warnings == ()


def test_date_formats_and_real_calendar_validation() -> None:
    caught = parser()

    assert caught.parse(["這隻 超夢 是在 2024-02-29 捉到的"]).caught_date == "2024-02-29"
    assert caught.parse(["這隻 超夢 是在 2023/02/29 捉到的"]).caught_date is None
    assert "caught_date_not_resolved" in caught.parse(
        ["這隻 超夢 是在 2023/02/29 捉到的"]
    ).warnings


def test_unresolved_species_keeps_review_candidates_and_other_fields() -> None:
    result = parser().parse(
        ["這隻 班基拉土 是在 2019/01/03 捉到的台灣，高雄市旗津區附近"]
    )

    assert result.species_match is None
    assert result.fuzzy_candidates[0] == "班基拉斯"
    assert result.caught_date == "2019-01-03"
    assert result.caught_location_raw == "台灣，高雄市旗津區附近"
    assert "species_name_not_resolved" in result.warnings


def test_partial_summary_does_not_discard_raw_location() -> None:
    result = parser().parse(["捉到的台灣，台南市中西區附近"])

    assert result.species_candidate is None
    assert result.caught_date is None
    assert result.caught_location_raw == "台灣，台南市中西區附近"
    assert result.caught_city == "台南市"
    assert result.caught_district == "中西區"
