from app.domain.level_estimator import BaseStats, calculate_cp, calculate_hp, estimate_level


def test_sample_domain_values_resolve_unique_level_without_arc_guessing() -> None:
    result = estimate_level(
        stats=BaseStats(attack=251, defense=207, stamina=225),
        cp=3274,
        hp_max=175,
        ivs=(14, 15, 15),
        arc_progress=0.8639,
        is_best_buddy=None,
    )

    assert result.selected_level == 30.0
    assert result.selection_reason == "unique_cp_hp_match"
    assert result.candidates[0].calculated_cp == 3274
    assert result.candidates[0].calculated_hp == 175
    assert result.best_buddy_ambiguity is True


def test_cp_and_hp_formula_known_level() -> None:
    stats = BaseStats(attack=251, defense=207, stamina=225)
    cpm = 0.7317

    assert calculate_cp(stats, (14, 15, 15), cpm) == 3274
    assert calculate_hp(stats, 15, cpm) == 175


def test_missing_domain_input_stays_null() -> None:
    result = estimate_level(
        stats=None,
        cp=3274,
        hp_max=175,
        ivs=(14, 15, 15),
        arc_progress=0.86,
    )

    assert result.selected_level is None
    assert result.selection_reason == "insufficient_domain_inputs"


def test_multiple_candidates_require_cap_before_arc_can_disambiguate() -> None:
    without_cap = estimate_level(
        stats=BaseStats(attack=10, defense=10, stamina=10),
        cp=10,
        hp_max=10,
        ivs=(0, 0, 0),
        arc_progress=0.5,
    )
    with_cap = estimate_level(
        stats=BaseStats(attack=10, defense=10, stamina=10),
        cp=10,
        hp_max=10,
        ivs=(0, 0, 0),
        arc_progress=0.5,
        trainer_level_cap=20,
    )

    assert len(without_cap.candidates) > 1
    assert without_cap.selected_level is None
    assert without_cap.selection_reason == "multiple_candidates_without_trainer_cap"
    assert with_cap.selected_level is not None
    assert with_cap.selection_reason == "arc_ranked_cp_hp_candidates"
