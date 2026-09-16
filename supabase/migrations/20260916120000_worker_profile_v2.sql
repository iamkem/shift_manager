alter table public.worker_profiles
  add column if not exists avatar_path text,
  add column if not exists bio text,
  add column if not exists show_school boolean not null default false;

create table public.worker_media_access_grants (
  viewer_id uuid not null references public.users(id) on delete cascade,
  worker_id uuid not null references public.worker_profiles(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  primary key (viewer_id, worker_id)
);

alter table public.worker_media_access_grants enable row level security;
revoke all on table public.worker_media_access_grants from public, anon, authenticated;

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

drop function if exists public.get_business_shift_roster(uuid);
create function public.get_business_shift_roster(p_shift_id uuid)
returns table (
  booking_id uuid,
  booking_status public.booking_status,
  booked_at timestamptz,
  confirmed_at timestamptz,
  checked_in_at timestamptz,
  checked_out_at timestamptz,
  worker_id uuid,
  worker_display_name text,
  worker_avatar_path text,
  worker_completed_shifts integer,
  worker_school text,
  worker_recent_late_cancellations integer,
  worker_recent_no_shows integer,
  worker_phone_verified boolean,
  review_sentiment text,
  review_tags text[],
  review_comment text,
  review_created_at timestamptz,
  has_report boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_business_id uuid;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  select s.business_id into v_business_id
  from public.shifts s
  where s.id = p_shift_id;

  if v_business_id is null then
    raise exception using errcode = 'P0001', message = 'SHIFT_NOT_FOUND';
  end if;

  if not exists (
    select 1
    from public.business_members bm
    where bm.business_id = v_business_id
      and bm.user_id = auth.uid()
      and bm.member_role in ('owner', 'manager')
  ) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_ACCESS_DENIED';
  end if;

  insert into public.worker_media_access_grants (viewer_id, worker_id, expires_at)
  select distinct auth.uid(), sb.worker_id, now() + interval '15 minutes'
  from public.shift_bookings sb
  where sb.shift_id = p_shift_id
  on conflict (viewer_id, worker_id)
  do update set
    expires_at = excluded.expires_at,
    created_at = now();

  return query
  select
    sb.id,
    sb.status,
    sb.booked_at,
    sb.confirmed_at,
    sb.checked_in_at,
    sb.checked_out_at,
    sb.worker_id,
    u.display_name,
    wp.avatar_path,
    wp.completed_shifts,
    wp.school,
    (
      select count(*)::integer
      from public.shift_bookings recent_late
      where recent_late.worker_id = sb.worker_id
        and recent_late.cancellation_source = 'worker'
        and recent_late.is_late_cancellation
        and recent_late.cancelled_at >= now() - interval '90 days'
    ),
    (
      select count(*)::integer
      from public.shift_bookings recent_no_show
      where recent_no_show.worker_id = sb.worker_id
        and recent_no_show.status = 'no_show'
        and recent_no_show.no_show_at >= now() - interval '90 days'
    ),
    (au.phone_confirmed_at is not null and nullif(au.phone, '') is not null),
    review.sentiment,
    review.tags,
    review.comment,
    review.created_at,
    exists (
      select 1
      from public.reports own_report
      where own_report.booking_id = sb.id
        and own_report.reporter_id = auth.uid()
        and own_report.target_type = 'worker'
    )
  from public.shift_bookings sb
  join public.users u on u.id = sb.worker_id
  join public.worker_profiles wp on wp.id = sb.worker_id
  left join auth.users au on au.id = sb.worker_id
  left join public.reviews review
    on review.booking_id = sb.id
    and review.reviewer_id = auth.uid()
    and review.target_type = 'worker'
  where sb.shift_id = p_shift_id
  order by
    case sb.status
      when 'checked_in' then 1
      when 'confirmed' then 2
      when 'booked' then 3
      when 'completed' then 4
      when 'no_show' then 5
      else 6
    end,
    sb.booked_at asc;
end;
$$;

revoke all on function public.get_business_shift_roster(uuid) from public, anon, authenticated;
grant execute on function public.get_business_shift_roster(uuid) to authenticated;

create or replace function public.get_worker_profile_for_business(
  p_business_id uuid,
  p_worker_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_has_relationship boolean := false;
  v_result jsonb;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  if not exists (
    select 1
    from public.business_members bm
    where bm.business_id = p_business_id
      and bm.user_id = auth.uid()
      and bm.member_role in ('owner', 'manager')
  ) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_ACCESS_DENIED';
  end if;

  if not exists (
    select 1
    from public.worker_profiles wp
    where wp.id = p_worker_id
  ) then
    raise exception using errcode = 'P0001', message = 'WORKER_PROFILE_NOT_FOUND';
  end if;

  insert into public.worker_media_access_grants (viewer_id, worker_id, expires_at)
  values (auth.uid(), p_worker_id, now() + interval '15 minutes')
  on conflict (viewer_id, worker_id)
  do update set
    expires_at = excluded.expires_at,
    created_at = now();

  select exists (
    select 1
    from public.shift_bookings sb
    join public.shifts s on s.id = sb.shift_id
    where sb.worker_id = p_worker_id
      and s.business_id = p_business_id
  ) into v_has_relationship;

  select jsonb_build_object(
    'worker_id', wp.id,
    'display_name', u.display_name,
    'avatar_path', wp.avatar_path,
    'bio', wp.bio,
    'school', case when wp.show_school then wp.school else null end,
    'skills', to_jsonb(wp.skills),
    'has_relationship', v_has_relationship,
    'completed_shifts', case when v_has_relationship then wp.completed_shifts else null end,
    'recent_late_cancellations', case when v_has_relationship then (
      select count(*)::integer
      from public.shift_bookings recent_late
      join public.shifts s_late on s_late.id = recent_late.shift_id
      where recent_late.worker_id = p_worker_id
        and s_late.business_id = p_business_id
        and recent_late.cancellation_source = 'worker'
        and recent_late.is_late_cancellation
        and recent_late.cancelled_at >= now() - interval '90 days'
    ) else null end,
    'recent_no_shows', case when v_has_relationship then (
      select count(*)::integer
      from public.shift_bookings recent_no_show
      join public.shifts s_no_show on s_no_show.id = recent_no_show.shift_id
      where recent_no_show.worker_id = p_worker_id
        and s_no_show.business_id = p_business_id
        and recent_no_show.status = 'no_show'
        and recent_no_show.no_show_at >= now() - interval '90 days'
    ) else null end,
    'workplace_history', case when v_has_relationship then coalesce((
      select jsonb_agg(history_item.item order by history_item.starts_at desc)
      from (
        select
          jsonb_build_object(
            'shift_id', s.id,
            'title', s.title,
            'starts_at', s.starts_at,
            'booking_status', sb.status
          ) as item,
          s.starts_at
        from public.shift_bookings sb
        join public.shifts s on s.id = sb.shift_id
        where sb.worker_id = p_worker_id
          and s.business_id = p_business_id
        order by s.starts_at desc
        limit 10
      ) history_item
    ), '[]'::jsonb) else '[]'::jsonb end
  )
  into v_result
  from public.worker_profiles wp
  join public.users u on u.id = wp.id
  where wp.id = p_worker_id;

  return v_result;
end;
$$;

create or replace function public.can_business_read_worker_media(p_worker_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    auth.uid() is not null
    and exists (
      select 1
      from public.business_members bm
      where bm.user_id = auth.uid()
        and bm.member_role in ('owner', 'manager')
    )
    and exists (
      select 1
      from public.worker_media_access_grants g
      where g.viewer_id = auth.uid()
        and g.worker_id = p_worker_id
        and g.expires_at > now()
    );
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
drop policy if exists "worker_media_select_authorized" on storage.objects;
create policy "worker_media_select_authorized"
on storage.objects for select
to authenticated
using (
  bucket_id = 'worker-media'
  and split_part(name, '/', 1) = 'workers'
  and split_part(name, '/', 3) = 'avatar'
  and (
    split_part(name, '/', 2) = auth.uid()::text
    or public.can_business_read_worker_media(split_part(name, '/', 2)::uuid)
  )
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
revoke all on function public.get_worker_profile_for_business(uuid, uuid) from public, anon, authenticated;
revoke all on function public.can_business_read_worker_media(uuid) from public, anon, authenticated;

grant execute on function public.get_my_worker_profile() to authenticated;
grant execute on function public.save_my_worker_profile(text, text, boolean, public.job_type[]) to authenticated;
grant execute on function public.prepare_worker_avatar_upload() to authenticated;
grant execute on function public.finalize_worker_avatar_upload(text) to authenticated;
grant execute on function public.clear_worker_avatar() to authenticated;
grant execute on function public.get_worker_profile_for_business(uuid, uuid) to authenticated;
grant execute on function public.can_business_read_worker_media(uuid) to authenticated;
