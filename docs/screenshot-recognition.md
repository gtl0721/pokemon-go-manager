# Fixed-layout screenshot recognition

The supported input is a Pokémon GO detail screen with the Appraisal overlay.
All automatic values remain suggestions in `needs_review`; the confirmation RPC
is the only path that creates or updates a collection instance.

## Pipeline

1. One mobile PP-OCRv5 full-image pass.
2. At most one nickname ROI and one caught-summary ROI when the full pass lacks
   those facts.
3. Normalized fixed-layout geometry detectors run without another OCR pass:
   Appraisal bars, power-up arc marker, gender, and Favorite.
4. The caught-summary parser keeps nickname and species separate, validates an
   exact species against the local master, validates calendar dates, and keeps
   the raw location even when conservative region splitting fails.
5. The domain estimator enumerates legal 0.5 levels and accepts only candidates
   whose calculated CP and HP both match. Arc evidence ranks candidates only
   when the trainer cap is known; it is never a standalone linear Level guess.

IV percentage and appraisal stars are derived from all three IV bars. If any bar
is unresolved, neither derived field is emitted. Nickname digits and OCR
percentages are never IV evidence.

## Evidence and unknown values

- `gender`: fixed-layout icon edge geometry; absence stays null.
- `is_favorite`: solid-yellow star evidence; absence stays null.
- `is_lucky`: exact `亮晶晶寶可夢` OCR label.
- Shiny, Shadow, Purified, and Best Buddy currently stay null unless a future
  detector provides reliable evidence. Absence is not false.
- Shadow and Purified remain mutually exclusive through database constraints and
  Review validation.

## Level data

The estimator contains the standard Level 1–50 CPM table at 0.5-level
increments. Species base stats are a reviewed, local, nullable master-data
attribute. The initial reviewed entry is Tyranitar (251/207/225), traced to the
[PokeMiners GAME_MASTER mirror](https://github.com/PokeMiners/game_masters/blob/master/latest/latest.json)
and reviewed on 2026-07-31. Species without reviewed base stats produce a null
Level rather than a guess.

`estimated_level` represents the unboosted Level in the range 1–50. Best Buddy
effective Level is not written into it. When Best Buddy is unknown, metadata
retains `best_buddy_ambiguity`.

## Review and moves

Review exposes species, nickname, CP/HP, Level, gender, IVs, derived rating,
tri-state status controls, date, and location. Editing IVs recomputes the
displayed percentage and stars. The server derives authoritative rating fields
again after confirmation.

There is no reviewed move master yet. The existing move slots remain nullable,
the UI documents the future selection interface, and OCR never creates move
fields or fabricated move options.

## Read-only sample runner

The runner executes the production mobile/process-isolated pipeline and never
calls Supabase:

```powershell
D:\Python\env2\Scripts\python.exe `
  services\vision-worker\scripts\run_sample_recognition.py `
  D:\Python\pokemon-go-manager\test_pokemon_screenshot\IMG_1094.PNG
```

It prints each field's raw and normalized value, confidence, extraction method,
geometry summary, warnings, and phase timings. It does not modify the known job
or upload.
