from __future__ import annotations

from dataclasses import dataclass
from math import floor, sqrt
from typing import Any

CPM_BY_LEVEL = {
    1 + index * 0.5: value
    for index, value in enumerate(
        (
            0.094,
            0.135137432,
            0.16639787,
            0.192650919,
            0.21573247,
            0.236572661,
            0.25572005,
            0.273530381,
            0.29024988,
            0.306057377,
            0.3210876,
            0.335445036,
            0.34921268,
            0.362457751,
            0.37523559,
            0.387592406,
            0.39956728,
            0.411193551,
            0.42250001,
            0.432926419,
            0.44310755,
            0.453059958,
            0.46279839,
            0.472336083,
            0.48168495,
            0.4908558,
            0.49985844,
            0.508701765,
            0.51739395,
            0.525942511,
            0.53435433,
            0.542635767,
            0.55079269,
            0.558830576,
            0.56675452,
            0.574569153,
            0.58227891,
            0.589887917,
            0.59740001,
            0.604818814,
            0.61215729,
            0.619399365,
            0.62656713,
            0.633644533,
            0.64065295,
            0.647576426,
            0.65443563,
            0.661214806,
            0.667934,
            0.674577537,
            0.68116492,
            0.687680648,
            0.69414365,
            0.700538673,
            0.70688421,
            0.713164996,
            0.71939909,
            0.725571552,
            0.7317,
            0.734741009,
            0.73776948,
            0.740785574,
            0.74378943,
            0.746781211,
            0.74976104,
            0.752729087,
            0.75568551,
            0.758630378,
            0.76156384,
            0.764486065,
            0.76739717,
            0.770297266,
            0.7731865,
            0.776064962,
            0.77893275,
            0.781790055,
            0.78463697,
            0.787473578,
            0.7903,
            0.792803968,
            0.79530001,
            0.797800015,
            0.8003,
            0.802799995,
            0.8053,
            0.8078,
            0.81029999,
            0.812799985,
            0.81529999,
            0.81779999,
            0.82029999,
            0.82279999,
            0.82529999,
            0.82779999,
            0.83029999,
            0.83279999,
            0.83529999,
            0.83779999,
            0.84029999,
        )
    )
}


@dataclass(frozen=True)
class BaseStats:
    attack: int
    defense: int
    stamina: int


@dataclass(frozen=True)
class LevelCandidate:
    level: float
    calculated_cp: int
    calculated_hp: int
    arc_error: float | None


@dataclass(frozen=True)
class LevelEstimate:
    selected_level: float | None
    confidence: float
    candidates: tuple[LevelCandidate, ...]
    selection_reason: str
    best_buddy_ambiguity: bool

    def metadata(self) -> dict[str, Any]:
        return {
            "candidate_levels": [candidate.level for candidate in self.candidates],
            "cp_matches": [
                candidate.level
                for candidate in self.candidates
                if candidate.calculated_cp >= 10
            ],
            "hp_matches": [
                candidate.level
                for candidate in self.candidates
                if candidate.calculated_hp >= 10
            ],
            "selected_level": self.selected_level,
            "selection_reason": self.selection_reason,
            "best_buddy_ambiguity": self.best_buddy_ambiguity,
        }


def calculate_cp(
    stats: BaseStats,
    ivs: tuple[int, int, int],
    cpm: float,
) -> int:
    attack_iv, defense_iv, stamina_iv = ivs
    value = (
        (stats.attack + attack_iv)
        * sqrt(stats.defense + defense_iv)
        * sqrt(stats.stamina + stamina_iv)
        * cpm
        * cpm
        / 10
    )
    return max(10, floor(value))


def calculate_hp(stats: BaseStats, stamina_iv: int, cpm: float) -> int:
    return max(10, floor((stats.stamina + stamina_iv) * cpm))


def estimate_level(
    *,
    stats: BaseStats | None,
    cp: int | None,
    hp_max: int | None,
    ivs: tuple[int, int, int] | None,
    arc_progress: float | None,
    trainer_level_cap: float | None = None,
    is_best_buddy: bool | None = None,
) -> LevelEstimate:
    if stats is None or cp is None or hp_max is None or ivs is None:
        return LevelEstimate(None, 0.0, (), "insufficient_domain_inputs", is_best_buddy is None)
    if any(not 0 <= iv <= 15 for iv in ivs) or cp < 10 or hp_max < 10:
        return LevelEstimate(None, 0.0, (), "invalid_domain_inputs", is_best_buddy is None)

    candidates: list[LevelCandidate] = []
    for level, cpm in CPM_BY_LEVEL.items():
        calculated_cp = calculate_cp(stats, ivs, cpm)
        calculated_hp = calculate_hp(stats, ivs[2], cpm)
        if calculated_cp != cp or calculated_hp != hp_max:
            continue
        arc_error: float | None = None
        if arc_progress is not None and trainer_level_cap is not None:
            effective_cap = min(50.0, trainer_level_cap + 2.0)
            expected_progress = (level - 1.0) / max(effective_cap - 1.0, 0.5)
            arc_error = abs(expected_progress - arc_progress)
        candidates.append(LevelCandidate(level, calculated_cp, calculated_hp, arc_error))

    if not candidates:
        return LevelEstimate(None, 0.0, (), "no_cp_hp_match", is_best_buddy is None)
    if len(candidates) == 1:
        return LevelEstimate(
            candidates[0].level,
            0.98,
            tuple(candidates),
            "unique_cp_hp_match",
            is_best_buddy is None,
        )
    ranked = sorted(
        candidates,
        key=lambda candidate: (
            candidate.arc_error is None,
            candidate.arc_error if candidate.arc_error is not None else candidate.level,
        ),
    )
    if ranked[0].arc_error is None:
        return LevelEstimate(
            None,
            0.45,
            tuple(ranked),
            "multiple_candidates_without_trainer_cap",
            is_best_buddy is None,
        )
    return LevelEstimate(
        ranked[0].level,
        max(0.55, 0.9 - (ranked[0].arc_error or 0.0)),
        tuple(ranked),
        "arc_ranked_cp_hp_candidates",
        is_best_buddy is None,
    )
