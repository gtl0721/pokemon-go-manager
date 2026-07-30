from pathlib import Path

from app.parsers.pokemon import PokemonParser, deduplicate_tokens, normalize_text
from app.schemas.models import OCRToken

DATA_DIR = Path(__file__).resolve().parents[1] / "data"


IMAGE_WIDTH = 1206
IMAGE_HEIGHT = 2622


def token(
    text: str,
    confidence: float = 0.95,
    y: float = 10,
    *,
    x: float = 100,
    width: float = 300,
    index: int = 0,
) -> OCRToken:
    return OCRToken(
        text=text,
        normalized_text=text,
        confidence=confidence,
        polygon=[(x, y), (x + width, y), (x + width, y + 60), (x, y + 60)],
        bbox=(x, y, x + width, y + 60),
        source_variant="original",
        source_region="full",
        source_index=index,
    )


def parse(tokens: list[OCRToken]):
    return PokemonParser(DATA_DIR).parse(
        tokens,
        image_width=IMAGE_WIDTH,
        image_height=IMAGE_HEIGHT,
    )


def test_normalization_and_variant_deduplication() -> None:
    original = token("ＣＰ １,５００", 0.7)
    better = token("CP 1,500", 0.95)

    assert normalize_text(original.text) == "CP 1,500"
    result = deduplicate_tokens([original, better])
    assert len(result) == 1
    assert result[0].confidence == 0.95


def test_parser_extracts_core_fields_without_confirming() -> None:
    result = parse(
        [
            token("CP 1500", y=140),
            token("超夢100", y=1058, x=356),
            token("100 / 100 HP", y=1280, x=500),
            token("這隻 超夢 是在 2024/2/29 捉到的台灣，", y=2401, x=70, width=900),
            token("台北市 信義區 附近", y=2480, x=74, width=500),
        ]
    )
    values = {field.field_name: field.normalized_value for field in result.fields}

    assert values["displayed_name"] == "超夢100"
    assert values["pokemon_species_name"]["dex_number"] == 150
    assert values["cp"] == 1500
    assert values["hp_current"] == 100
    assert values["hp_max"] == 100
    assert result.confidence == "high"
    assert result.screenshot_type == "detail"
    assert result.supported_content is True
    cp_field = next(field for field in result.fields if field.field_name == "cp")
    species_field = next(
        field for field in result.fields if field.field_name == "pokemon_species_name"
    )
    assert cp_field.metadata["token"]["polygon"]
    assert species_field.metadata["source"] == "caught_summary"


def test_lucky_label_is_positive_evidence_without_defaulting_other_states() -> None:
    result = parse(
        [
            token("CP 1500", y=140),
            token("亮晶晶寶可夢", y=1180, x=480),
        ]
    )
    fields = {field.field_name: field for field in result.fields}

    assert fields["is_lucky"].normalized_value is True
    assert fields["is_lucky"].extraction_method == "ocr"
    assert "is_shiny" not in fields
    assert "is_shadow" not in fields
    assert "is_purified" not in fields
    assert "is_best_buddy" not in fields


def test_parser_preserves_unverified_text_without_claiming_a_species() -> None:
    result = parse([token("unrelated text", 0.99, y=1060, x=350)])
    values = {field.field_name: field.normalized_value for field in result.fields}

    assert values == {"displayed_name": "unrelated text"}
    assert result.confidence == "low"
    assert result.screenshot_type == "unknown"
    assert result.supported_content is False
    assert result.explicitly_unsupported is False
    assert "content_indeterminate" in result.warnings
    assert "species_name_not_resolved" in result.warnings


def test_custom_nickname_is_not_promoted_to_species_or_iv_values() -> None:
    result = parse(
        [
            token("Mewtwo100IV", 0.99, y=1060, x=350),
            token("CP 1500", y=140),
            token("15/15/15 100%", y=1900),
        ]
    )
    values = {field.field_name: field.normalized_value for field in result.fields}

    assert values["displayed_name"] == "Mewtwo100IV"
    assert "pokemon_species_name" not in values
    assert all(not field_name.startswith("iv_") for field_name in values)
    assert result.supported_content is True


def test_appraisal_marker_is_classified_without_inventing_ivs() -> None:
    result = parse(
        [
            token("整體來說，你的超夢非常強大", y=1800),
            token("15/15/15 100%", y=1900),
        ]
    )

    assert result.screenshot_type == "appraisal"
    assert result.supported_content is True
    assert result.fields == []
    assert all(not field.field_name.startswith("iv_") for field in result.fields)
    assert "iv_bar_recognition_not_implemented" in result.warnings


def test_regression_parser_never_emits_out_of_scope_fields() -> None:
    result = parse(
        [
            token("超夢", y=1060, x=350),
            token("CP 1500", y=140),
            token("100 / 100 HP", y=1280),
            token("122.0 kg", y=1600),
            token("2.0 m", y=1650),
            token("念力", y=1700),
            token("暗影球", y=1800),
            token("等級 50", y=1900),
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
    result = parse([token("GO Battle League", y=1800)])

    assert result.screenshot_type == "unknown"
    assert result.supported_content is False
    assert result.explicitly_unsupported is True
    assert "unsupported_content" in result.warnings


def test_sample_nickname_tokens_are_joined_and_status_bar_5g_is_ignored() -> None:
    result = parse(
        [
            token("5G", 0.97, y=78, x=928, width=74),
            token("基糕141515", 0.98, y=1058, x=356, width=433, index=1),
            token("98", 0.99, y=1063, x=784, width=62, index=2),
            token("CP 3274", y=140, x=400),
        ]
    )
    values = {field.field_name: field.normalized_value for field in result.fields}

    assert values["displayed_name"] == "基糕14151598"
    assert values["displayed_name"] != "5G"
    assert "attack_iv" not in values
    nickname = result.metadata["nickname"]
    assert nickname["raw_tokens"] == ["基糕141515", "98"]
