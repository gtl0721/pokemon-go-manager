from pathlib import Path

from app.parsers.pokemon import PokemonParser, deduplicate_tokens, normalize_text
from app.schemas.models import OCRToken

DATA_DIR = Path(__file__).resolve().parents[1] / "data"


def token(text: str, confidence: float = 0.95, y: float = 10) -> OCRToken:
    return OCRToken(
        text=text,
        normalized_text=text,
        confidence=confidence,
        polygon=[(0, y), (100, y), (100, y + 20), (0, y + 20)],
        bbox=(0, y, 100, y + 20),
        source_variant="original",
        source_region="full",
        source_index=0,
    )


def test_normalization_and_variant_deduplication() -> None:
    original = token("ＣＰ １,５００", 0.7)
    better = token("CP 1,500", 0.95)

    assert normalize_text(original.text) == "CP 1,500"
    result = deduplicate_tokens([original, better])
    assert len(result) == 1
    assert result[0].confidence == 0.95


def test_parser_extracts_core_fields_without_confirming() -> None:
    parser = PokemonParser(DATA_DIR)
    result = parser.parse(
        [
            token("超夢", y=10),
            token("CP 1500", y=40),
            token("100 / 100 HP", y=70),
            token("122.0 kg", y=100),
            token("2.0 m", y=130),
            token("暗影球", y=160),
        ]
    )
    values = {field.field_name: field.normalized_value for field in result.fields}

    assert values["displayed_name"] == "超夢"
    assert values["pokemon_species_name"]["dex_number"] == 150
    assert values["cp"] == 1500
    assert values["hp_current"] == 100
    assert values["hp_max"] == 100
    assert result.confidence == "high"
    assert result.screenshot_type == "detail"
    assert result.supported_content is True
    assert all(field.metadata["token"]["polygon"] for field in result.fields)


def test_parser_preserves_unverified_text_without_claiming_a_species() -> None:
    result = PokemonParser(DATA_DIR).parse([token("unrelated text", 0.99)])
    values = {field.field_name: field.normalized_value for field in result.fields}

    assert values == {"displayed_name": "unrelated text"}
    assert result.confidence == "low"
    assert result.screenshot_type == "unknown"
    assert result.supported_content is False
    assert result.explicitly_unsupported is False
    assert result.warnings == ["content_indeterminate"]


def test_custom_nickname_is_not_promoted_to_species_or_iv_values() -> None:
    result = PokemonParser(DATA_DIR).parse(
        [
            token("Mewtwo100IV", 0.99),
            token("CP 1500", y=40),
            token("15/15/15 100%", y=70),
        ]
    )
    values = {field.field_name: field.normalized_value for field in result.fields}

    assert values["displayed_name"] == "Mewtwo100IV"
    assert "pokemon_species_name" not in values
    assert all(not field_name.startswith("iv_") for field_name in values)
    assert result.supported_content is True


def test_appraisal_marker_is_classified_without_inventing_ivs() -> None:
    result = PokemonParser(DATA_DIR).parse(
        [
            token("整體來說，你的超夢非常強大"),
            token("15/15/15 100%", y=40),
        ]
    )

    assert result.screenshot_type == "appraisal"
    assert result.supported_content is True
    assert result.fields == []
    assert all(not field.field_name.startswith("iv_") for field in result.fields)
    assert "iv_bar_recognition_not_implemented" in result.warnings


def test_regression_parser_never_emits_out_of_scope_fields() -> None:
    result = PokemonParser(DATA_DIR).parse(
        [
            token("超夢"),
            token("CP 1500", y=40),
            token("100 / 100 HP", y=70),
            token("122.0 kg", y=100),
            token("2.0 m", y=130),
            token("念力", y=160),
            token("暗影球", y=190),
            token("等級 50", y=220),
        ]
    )
    emitted = {field.field_name for field in result.fields}
    forbidden = {
        "weight_kg",
        "height_m",
        "fast_move",
        "charged_move_1",
        "charged_move_2",
        "level",
    }

    assert emitted.isdisjoint(forbidden)


def test_known_out_of_scope_screen_is_explicitly_unsupported() -> None:
    result = PokemonParser(DATA_DIR).parse([token("GO Battle League")])

    assert result.screenshot_type == "unknown"
    assert result.supported_content is False
    assert result.explicitly_unsupported is True
    assert result.warnings == ["unsupported_content"]
