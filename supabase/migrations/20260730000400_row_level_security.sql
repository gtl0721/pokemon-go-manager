alter table public.profiles enable row level security;
alter table public.pokemon_species enable row level security;
alter table public.uploads enable row level security;
alter table public.recognition_jobs enable row level security;
alter table public.recognition_fields enable row level security;
alter table public.pokemon_instances enable row level security;
alter table public.pokemon_instance_moves enable row level security;
alter table public.pokemon_observations enable row level security;

revoke all privileges
  on table
    public.profiles,
    public.pokemon_species,
    public.uploads,
    public.recognition_jobs,
    public.recognition_fields,
    public.pokemon_instances,
    public.pokemon_instance_moves,
    public.pokemon_observations
  from anon, authenticated;

grant select, update on table public.profiles to authenticated;
grant select on table public.pokemon_species to authenticated;
grant select, insert, update on table public.uploads to authenticated;
grant select on table public.recognition_jobs to authenticated;
grant select on table public.recognition_fields to authenticated;
grant select, insert, update on table public.pokemon_instances to authenticated;
grant select, insert, update, delete on table public.pokemon_instance_moves to authenticated;
grant select, insert on table public.pokemon_observations to authenticated;

create policy profiles_select_own
on public.profiles
for select
to authenticated
using ((select auth.uid()) = id);

create policy profiles_update_own
on public.profiles
for update
to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

create policy pokemon_species_select_authenticated
on public.pokemon_species
for select
to authenticated
using (true);

create policy uploads_select_own
on public.uploads
for select
to authenticated
using ((select auth.uid()) = user_id);

create policy uploads_insert_own
on public.uploads
for insert
to authenticated
with check ((select auth.uid()) = user_id);

create policy uploads_update_own
on public.uploads
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy recognition_jobs_select_own
on public.recognition_jobs
for select
to authenticated
using (
  exists (
    select 1
    from public.uploads as upload
    where upload.id = recognition_jobs.upload_id
      and upload.user_id = (select auth.uid())
  )
);

create policy recognition_fields_select_own
on public.recognition_fields
for select
to authenticated
using (
  exists (
    select 1
    from public.recognition_jobs as job
    join public.uploads as upload
      on upload.id = job.upload_id
    where job.id = recognition_fields.job_id
      and upload.user_id = (select auth.uid())
  )
);

create policy pokemon_instances_select_own
on public.pokemon_instances
for select
to authenticated
using ((select auth.uid()) = user_id);

create policy pokemon_instances_insert_own
on public.pokemon_instances
for insert
to authenticated
with check (
  (select auth.uid()) = user_id
  and (
    source_upload_id is null
    or exists (
      select 1
      from public.uploads as upload
      where upload.id = source_upload_id
        and upload.user_id = (select auth.uid())
    )
  )
);

create policy pokemon_instances_update_own
on public.pokemon_instances
for update
to authenticated
using ((select auth.uid()) = user_id)
with check (
  (select auth.uid()) = user_id
  and (
    source_upload_id is null
    or exists (
      select 1
      from public.uploads as upload
      where upload.id = source_upload_id
        and upload.user_id = (select auth.uid())
    )
  )
);

create policy pokemon_instance_moves_select_own
on public.pokemon_instance_moves
for select
to authenticated
using (
  exists (
    select 1
    from public.pokemon_instances as instance
    where instance.id = pokemon_instance_moves.pokemon_instance_id
      and instance.user_id = (select auth.uid())
  )
);

create policy pokemon_instance_moves_insert_own
on public.pokemon_instance_moves
for insert
to authenticated
with check (
  exists (
    select 1
    from public.pokemon_instances as instance
    where instance.id = pokemon_instance_moves.pokemon_instance_id
      and instance.user_id = (select auth.uid())
  )
);

create policy pokemon_instance_moves_update_own
on public.pokemon_instance_moves
for update
to authenticated
using (
  exists (
    select 1
    from public.pokemon_instances as instance
    where instance.id = pokemon_instance_moves.pokemon_instance_id
      and instance.user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1
    from public.pokemon_instances as instance
    where instance.id = pokemon_instance_moves.pokemon_instance_id
      and instance.user_id = (select auth.uid())
  )
);

create policy pokemon_instance_moves_delete_own
on public.pokemon_instance_moves
for delete
to authenticated
using (
  exists (
    select 1
    from public.pokemon_instances as instance
    where instance.id = pokemon_instance_moves.pokemon_instance_id
      and instance.user_id = (select auth.uid())
  )
);

create policy pokemon_observations_select_own
on public.pokemon_observations
for select
to authenticated
using (
  exists (
    select 1
    from public.pokemon_instances as instance
    where instance.id = pokemon_observations.pokemon_instance_id
      and instance.user_id = (select auth.uid())
  )
);

create policy pokemon_observations_insert_own
on public.pokemon_observations
for insert
to authenticated
with check (
  exists (
    select 1
    from public.pokemon_instances as instance
    where instance.id = pokemon_observations.pokemon_instance_id
      and instance.user_id = (select auth.uid())
  )
  and (
    upload_id is null
    or exists (
      select 1
      from public.uploads as upload
      where upload.id = upload_id
        and upload.user_id = (select auth.uid())
    )
  )
);
