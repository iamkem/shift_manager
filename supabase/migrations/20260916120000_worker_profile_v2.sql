alter table public.worker_profiles
  add column if not exists avatar_path text,
  add column if not exists bio text,
  add column if not exists show_school boolean not null default false;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'worker-media',
  'worker-media',
  false,
  5242880,
  array['image/jpeg','image/png','image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

revoke all on table public.worker_profiles from public, anon, authenticated;

create or replace function public.get_my_worker_profile()
returns table (
  worker_id uuid,
  display_name text,
  avatar_path text,
  bio text,
  school text,
  show_school boolean,
  skills public.job_type[],
  completed_shifts integer,
  punctuality_rate numeric
)
language sql
stable
security definer
set search_path = public
as $$
  select
    wp.id,
    u.display_name,
    wp.avatar_path,
    wp.bio,
    wp.school,
    wp.show_school,
    wp.skills,
    wp.completed_shifts,
    wp.punctuality_rate
  from public.worker_profiles wp
  join public.users u on u.id = wp.id
  where wp.id = auth.uid();
$$;

create or replace function public.save_my_worker_profile(
  p_bio text,
  p_school text,
  p_show_school boolean,
  p_skills public.job_type[]
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  update public.worker_profiles
  set
    bio = nullif(trim(coalesce(p_bio, '')), ''),
    school = nullif(trim(coalesce(p_school, '')), ''),
    show_school = coalesce(p_show_school, false),
    skills = coalesce(p_skills, '{}'::public.job_type[]),
    updated_at = now()
  where id = v_user_id;

  if not found then
    raise exception using errcode = 'P0001', message = 'WORKER_PROFILE_NOT_FOUND';
  end if;
end;
$$;

create or replace function public.prepare_worker_avatar_upload()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  if not exists (
    select 1
    from public.worker_profiles wp
    where wp.id = v_user_id
  ) then
    raise exception using errcode = 'P0001', message = 'WORKER_PROFILE_NOT_FOUND';
  end if;

  return format('workers/%s/avatar/%s.webp', v_user_id, gen_random_uuid());
end;
$$;

create or replace function public.finalize_worker_avatar_upload(p_storage_path text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_old_path text;
  v_parts text[];
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  v_parts := string_to_array(coalesce(p_storage_path, ''), '/');
  if coalesce(array_length(v_parts, 1), 0) <> 4
    or v_parts[1] <> 'workers'
    or v_parts[2] <> v_user_id::text
    or v_parts[3] <> 'avatar'
    or v_parts[4] !~ '^[0-9a-f-]{36}\\.webp$' then
    raise exception using errcode = 'P0001', message = 'WORKER_AVATAR_PATH_INVALID';
  end if;

  if not exists (
    select 1
    from storage.objects o
    where o.bucket_id = 'worker-media'
      and o.name = p_storage_path
  ) then
    raise exception using errcode = 'P0001', message = 'WORKER_AVATAR_UPLOAD_NOT_FOUND';
  end if;

  select wp.avatar_path
  into v_old_path
  from public.worker_profiles wp
  where wp.id = v_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'WORKER_PROFILE_NOT_FOUND';
  end if;

  update public.worker_profiles
  set avatar_path = p_storage_path,
      updated_at = now()
  where id = v_user_id;

  return v_old_path;
end;
$$;

create or replace function public.clear_worker_avatar()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_old_path text;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  select wp.avatar_path
  into v_old_path
  from public.worker_profiles wp
  where wp.id = v_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'WORKER_PROFILE_NOT_FOUND';
  end if;

  update public.worker_profiles
  set avatar_path = null,
      updated_at = now()
  where id = v_user_id;

  return v_old_path;
end;
$$;

drop policy if exists "worker_media_insert_own" on storage.objects;
create policy "worker_media_insert_own"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'worker-media'
  and split_part(name, '/', 1) = 'workers'
  and split_part(name, '/', 2) = auth.uid()::text
  and split_part(name, '/', 3) = 'avatar'
);

drop policy if exists "worker_media_select_own" on storage.objects;
create policy "worker_media_select_own"
on storage.objects for select
to authenticated
using (
  bucket_id = 'worker-media'
  and split_part(name, '/', 1) = 'workers'
  and split_part(name, '/', 2) = auth.uid()::text
  and split_part(name, '/', 3) = 'avatar'
);

drop policy if exists "worker_media_delete_own" on storage.objects;
create policy "worker_media_delete_own"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'worker-media'
  and split_part(name, '/', 1) = 'workers'
  and split_part(name, '/', 2) = auth.uid()::text
  and split_part(name, '/', 3) = 'avatar'
);

revoke all on function public.get_my_worker_profile() from public, anon, authenticated;
revoke all on function public.save_my_worker_profile(text, text, boolean, public.job_type[]) from public, anon, authenticated;
revoke all on function public.prepare_worker_avatar_upload() from public, anon, authenticated;
revoke all on function public.finalize_worker_avatar_upload(text) from public, anon, authenticated;
revoke all on function public.clear_worker_avatar() from public, anon, authenticated;

grant execute on function public.get_my_worker_profile() to authenticated;
grant execute on function public.save_my_worker_profile(text, text, boolean, public.job_type[]) to authenticated;
grant execute on function public.prepare_worker_avatar_upload() to authenticated;
grant execute on function public.finalize_worker_avatar_upload(text) to authenticated;
grant execute on function public.clear_worker_avatar() to authenticated;
