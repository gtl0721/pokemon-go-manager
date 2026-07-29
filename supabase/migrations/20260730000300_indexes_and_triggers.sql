create index pokemon_species_name_zh_tw_idx
  on public.pokemon_species (name_zh_tw);
create index pokemon_species_canonical_name_idx
  on public.pokemon_species (canonical_name);
create index pokemon_species_name_zh_tw_trgm_idx
  on public.pokemon_species using gin (name_zh_tw gin_trgm_ops);
create index pokemon_species_canonical_name_trgm_idx
  on public.pokemon_species using gin (canonical_name gin_trgm_ops);

create index uploads_user_created_at_idx
  on public.uploads (user_id, created_at desc);
create index uploads_user_status_idx
  on public.uploads (user_id, upload_status);
create index uploads_screen_type_idx
  on public.uploads (screen_type);
create unique index uploads_user_image_hash_unique_idx
  on public.uploads (user_id, image_hash)
  where image_hash is not null;

create index recognition_jobs_status_created_at_idx
  on public.recognition_jobs (status, created_at);
create index recognition_jobs_upload_created_at_idx
  on public.recognition_jobs (upload_id, created_at desc);
create index recognition_jobs_active_queue_idx
  on public.recognition_jobs (status, created_at)
  where status in ('queued', 'processing');

create index recognition_fields_job_id_idx
  on public.recognition_fields (job_id);
create index recognition_fields_job_confirmed_idx
  on public.recognition_fields (job_id, is_confirmed);

create index pokemon_instances_user_species_idx
  on public.pokemon_instances (user_id, species_id);
create index pokemon_instances_user_status_idx
  on public.pokemon_instances (user_id, status);
create index pokemon_instances_user_created_at_idx
  on public.pokemon_instances (user_id, created_at desc);
create index pokemon_instances_user_cp_idx
  on public.pokemon_instances (user_id, cp desc);
create index pokemon_instances_active_user_species_idx
  on public.pokemon_instances (user_id, species_id)
  where status = 'active';

create index pokemon_instance_moves_instance_id_idx
  on public.pokemon_instance_moves (pokemon_instance_id);

create index pokemon_observations_instance_observed_at_idx
  on public.pokemon_observations (pokemon_instance_id, observed_at desc);
create index pokemon_observations_upload_id_idx
  on public.pokemon_observations (upload_id);

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger pokemon_species_set_updated_at
before update on public.pokemon_species
for each row execute function public.set_updated_at();

create trigger uploads_set_updated_at
before update on public.uploads
for each row execute function public.set_updated_at();

create trigger recognition_jobs_set_updated_at
before update on public.recognition_jobs
for each row execute function public.set_updated_at();

create trigger recognition_fields_set_updated_at
before update on public.recognition_fields
for each row execute function public.set_updated_at();

create trigger pokemon_instances_set_updated_at
before update on public.pokemon_instances
for each row execute function public.set_updated_at();

create trigger pokemon_instance_moves_set_updated_at
before update on public.pokemon_instance_moves
for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  insert into public.profiles (id, display_name, locale)
  values (
    new.id,
    new.raw_user_meta_data ->> 'display_name',
    'zh-TW'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();
