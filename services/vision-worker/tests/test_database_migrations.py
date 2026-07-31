import re
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[3]
MIGRATIONS_DIR = PROJECT_ROOT / "supabase" / "migrations"
EXPECTED_MIGRATIONS = [
    "20260730000100_extensions_and_functions.sql",
    "20260730000200_core_tables.sql",
    "20260730000300_indexes_and_triggers.sql",
    "20260730000400_row_level_security.sql",
    "20260730000500_storage_bucket_and_policies.sql",
    "20260730000600_confirm_recognition_rpc.sql",
    "20260730000700_upload_foundation.sql",
    "20260730000800_vision_worker_foundation.sql",
    "20260731000100_appraisal_recognition_fields.sql",
    "20260801000100_pokemon_species_master.sql",
    "20260801000200_pokemon_species_catalog.sql",
    "20260801000300_review_confirmation_hardening.sql",
]
PUBLIC_TABLES = {
    "profiles",
    "pokemon_species",
    "uploads",
    "recognition_jobs",
    "recognition_fields",
    "pokemon_instances",
    "pokemon_instance_moves",
    "pokemon_observations",
}


def load_migrations() -> dict[str, str]:
    return {
        path.name: path.read_text(encoding="utf-8") for path in sorted(MIGRATIONS_DIR.glob("*.sql"))
    }


def combined_sql() -> str:
    return "\n".join(load_migrations().values())


def test_migration_order_and_basic_structure() -> None:
    migrations = load_migrations()

    assert list(migrations) == EXPECTED_MIGRATIONS
    assert not (MIGRATIONS_DIR / ".gitkeep").exists()

    for sql in migrations.values():
        assert sql.strip().endswith(";")
        assert sql.count("$$") % 2 == 0


def test_schema_objects_and_rls_coverage() -> None:
    sql = combined_sql()
    created_tables = set(re.findall(r"create table public\.([a-z_]+)", sql, flags=re.IGNORECASE))

    assert created_tables == PUBLIC_TABLES
    assert len(re.findall(r"create (?:unique )?index ", sql, flags=re.IGNORECASE)) == 26
    assert len(re.findall(r"create trigger ", sql, flags=re.IGNORECASE)) == 10
    assert len(re.findall(r"create policy ", sql, flags=re.IGNORECASE)) == 22

    for table in PUBLIC_TABLES:
        assert f"alter table public.{table} enable row level security;" in sql


def test_security_definer_and_rpc_guards() -> None:
    sql = combined_sql().lower()
    function_sections = sql.split("create or replace function ")[1:]
    security_definer_sections = [
        section for section in function_sections if "security definer" in section
    ]

    assert len(security_definer_sections) == 15
    for section in security_definer_sections:
        assert "set search_path =" in section.split("as $$", maxsplit=1)[0]

    assert "p_user_id" not in sql
    assert "v_user_id uuid := auth.uid();" in sql
    assert "for update of job, upload;" in sql
    assert "v_job_status <> 'needs_review'" in sql
    assert "v_upload_status <> 'needs_review'" in sql
    assert "instance.user_id = v_user_id" in sql
    assert "from public, anon;" in sql
    assert "to authenticated;" in sql


def test_rls_and_storage_are_not_overly_permissive() -> None:
    sql = combined_sql().lower()

    assert sql.count("using (true)") == 1
    assert "create policy pokemon_species_select_authenticated" in sql
    assert "create policy pokemon_instances_delete" not in sql
    assert "create policy pokemon_observations_update" not in sql
    assert "create policy pokemon_observations_delete" not in sql

    assert "'pokemon-screenshots'" in sql
    assert '"public" = excluded."public"' in sql
    assert "file_size_limit = 10485760" in sql
    assert "allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']::text[]" in sql
    assert sql.count("(storage.foldername(name))[1] = (select auth.uid())::text") == 5


def test_sensitive_references_are_schema_qualified() -> None:
    sql = combined_sql()
    table_names = "|".join(sorted(PUBLIC_TABLES))
    unqualified_reference = re.compile(
        rf"\b(?:from|join|into|update|table|on)\s+(?:{table_names})\b",
        flags=re.IGNORECASE,
    )

    assert unqualified_reference.findall(sql) == []


def test_no_secrets_or_destructive_schema_statements() -> None:
    sql = combined_sql()
    seed_sql = (PROJECT_ROOT / "supabase" / "seed.sql").read_text(encoding="utf-8")
    reviewed_sql = f"{sql}\n{seed_sql}".lower()

    forbidden_patterns = [
        r"\bdrop\s+table\b",
        r"\bdrop\s+schema\b",
        r"\btruncate\s+table\b",
        r"\beyj[a-z0-9_-]+\.[a-z0-9_-]+\.[a-z0-9_-]+\b",
    ]

    for pattern in forbidden_patterns:
        assert re.search(pattern, reviewed_sql, flags=re.IGNORECASE) is None


def test_worker_rpcs_are_service_role_only() -> None:
    sql = load_migrations()["20260730000800_vision_worker_foundation.sql"].lower()
    rpc_names = (
        "claim_recognition_job",
        "heartbeat_recognition_job",
        "complete_recognition_job",
        "fail_recognition_job",
        "requeue_stale_recognition_jobs",
    )

    assert "for update of job skip locked" in sql
    assert "lease_expires_at" in sql
    assert "status = 'needs_review'" in sql
    assert "status = 'confirmed'" not in sql
    for name in rpc_names:
        assert f"public.{name}" in sql
    assert sql.count("to service_role;") == 5
    assert sql.count("from public, anon, authenticated;") >= 5


def test_worker_completion_rpc_restricts_extraction_scope() -> None:
    sql = load_migrations()["20260730000800_vision_worker_foundation.sql"].lower()
    completion = sql.split(
        "create or replace function public.complete_recognition_job", maxsplit=1
    )[1].split("create or replace function public.fail_recognition_job", maxsplit=1)[0]

    for allowed in (
        "displayed_name",
        "pokemon_species_name",
        "cp",
        "hp_current",
        "hp_max",
    ):
        assert f"'{allowed}'" in completion

    for forbidden in (
        "weight_kg",
        "height_m",
        "fast_move",
        "charged_move_1",
        "charged_move_2",
        "level",
    ):
        assert f"'{forbidden}'" not in completion


def test_appraisal_migration_extends_fields_without_weakening_rpc_security() -> None:
    sql = load_migrations()["20260731000100_appraisal_recognition_fields.sql"].lower()

    for field_name in (
        "estimated_level",
        "level_confidence",
        "gender",
        "attack_iv",
        "defense_iv",
        "hp_iv",
        "iv_percentage",
        "appraisal_stars",
        "caught_date",
        "caught_location_raw",
        "caught_country",
        "caught_city",
        "caught_district",
    ):
        assert f"'{field_name}'" in sql

    assert "rename to complete_recognition_job_v1" in sql
    assert "rename to confirm_recognition_job_v1" in sql
    assert "from public, anon, authenticated, service_role" in sql
    assert "from public, anon, authenticated;" in sql
    assert "v_user_id uuid := auth.uid();" in sql
    assert "jsonb_build_object('stamina_iv', p_pokemon_data -> 'hp_iv')" in sql
    assert "instance.attack_iv + instance.defense_iv + instance.stamina_iv" in sql
    assert "between 1 and 50" in sql
    assert "gender in ('male', 'female', 'genderless')" in sql


def test_review_confirmation_hardening_audits_fields_and_half_levels() -> None:
    sql = load_migrations()["20260801000300_review_confirmation_hardening.sql"].lower()

    assert "rename to confirm_recognition_job_v2" in sql
    assert "confirmed_field_not_allowed" in sql
    assert "on conflict (job_id, field_name) do update" in sql
    assert "extraction_method" in sql
    assert "'user_confirmed'" in sql
    assert "mod(estimated_level * 2, 1) = 0" in sql
    assert "from public, anon, authenticated;" in sql
