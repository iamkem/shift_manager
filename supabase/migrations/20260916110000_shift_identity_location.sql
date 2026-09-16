alter table public.shifts
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists location_note text,
  add column if not exists image_path text;

alter table public.shifts
  add constraint shifts_latitude_range
    check (latitude is null or latitude between -90 and 90),
  add constraint shifts_longitude_range
    check (longitude is null or longitude between -180 and 180),
  add constraint shifts_location_pair
    check ((latitude is null) = (longitude is null));

create or replace function public.save_business_shift_v2(
  p_business_id uuid,
  p_shift_id uuid,
  p_job_type public.job_type,
  p_title text,
  p_description text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_slots_total integer,
  p_pay_amount_vnd integer,
  p_address text,
  p_latitude double precision,
  p_longitude double precision,
  p_location_note text,
  p_requirements text[],
  p_benefits text[],
  p_publish boolean
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_member_role text;
  v_business_verified boolean;
  v_existing public.shifts%rowtype;
  v_updated public.shifts%rowtype;
  v_booking public.shift_bookings%rowtype;
  v_occupied integer := 0;
  v_next_status public.shift_status;
  v_shift_id uuid;
  v_material_changed boolean := false;
  v_location_note text := nullif(trim(coalesce(p_location_note, '')), '');
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  perform public.require_verified_phone();

  select bm.member_role, b.is_verified
  into v_member_role, v_business_verified
  from public.business_members bm
  join public.businesses b on b.id = bm.business_id
  where bm.business_id = p_business_id
    and bm.user_id = v_user_id;

  if not found or v_member_role not in ('owner', 'manager') then
    raise exception using errcode = 'P0001', message = 'BUSINESS_EDIT_DENIED';
  end if;

  if nullif(trim(p_title), '') is null
    or nullif(trim(p_description), '') is null
    or nullif(trim(p_address), '') is null then
    raise exception using errcode = 'P0001', message = 'SHIFT_FIELDS_REQUIRED';
  end if;

  if p_starts_at <= now() then
    raise exception using errcode = 'P0001', message = 'SHIFT_MUST_BE_FUTURE';
  end if;

  if p_ends_at <= p_starts_at then
    raise exception using errcode = 'P0001', message = 'SHIFT_TIME_INVALID';
  end if;

  if p_slots_total < 1 then
    raise exception using errcode = 'P0001', message = 'SHIFT_SLOTS_INVALID';
  end if;

  if p_pay_amount_vnd < 0 then
    raise exception using errcode = 'P0001', message = 'SHIFT_PAY_INVALID';
  end if;

  if (p_latitude is null) <> (p_longitude is null) then
    raise exception using errcode = 'P0001', message = 'SHIFT_LOCATION_INVALID';
  end if;

  if p_latitude is not null and (p_latitude < -90 or p_latitude > 90) then
    raise exception using errcode = 'P0001', message = 'SHIFT_LOCATION_INVALID';
  end if;

  if p_longitude is not null and (p_longitude < -180 or p_longitude > 180) then
    raise exception using errcode = 'P0001', message = 'SHIFT_LOCATION_INVALID';
  end if;

  if p_publish and not v_business_verified then
    raise exception using errcode = 'P0001', message = 'BUSINESS_NOT_VERIFIED';
  end if;

  if p_shift_id is null then
    v_next_status := case when p_publish then 'open'::public.shift_status else 'draft'::public.shift_status end;

    insert into public.shifts (
      business_id,
      job_type,
      title,
      description,
      starts_at,
      ends_at,
      slots_total,
      pay_amount_vnd,
      address,
      latitude,
      longitude,
      location_note,
      requirements,
      benefits,
      status,
      published_at
    )
    values (
      p_business_id,
      p_job_type,
      trim(p_title),
      trim(p_description),
      p_starts_at,
      p_ends_at,
      p_slots_total,
      p_pay_amount_vnd,
      trim(p_address),
      p_latitude,
      p_longitude,
      v_location_note,
      coalesce(p_requirements, '{}'),
      coalesce(p_benefits, '{}'),
      v_next_status,
      case when p_publish then now() else null end
    )
    returning id into v_shift_id;

    return v_shift_id;
  end if;

  select * into v_existing
  from public.shifts
  where id = p_shift_id
    and business_id = p_business_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'SHIFT_NOT_FOUND';
  end if;

  if v_existing.status in ('in_progress', 'completed', 'cancelled') then
    raise exception using errcode = 'P0001', message = 'SHIFT_EDIT_LOCKED';
  end if;

  if v_existing.status <> 'draft' and v_existing.starts_at <= now() then
    raise exception using errcode = 'P0001', message = 'SHIFT_ALREADY_STARTED';
  end if;

  select count(*)::integer into v_occupied
  from public.shift_bookings
  where shift_id = p_shift_id
    and status in ('booked', 'confirmed', 'checked_in', 'completed');

  if p_slots_total < v_occupied then
    raise exception using errcode = 'P0001', message = 'SLOTS_BELOW_BOOKED';
  end if;

  if v_existing.status = 'draft' and not p_publish then
    v_next_status := 'draft';
  else
    v_next_status := case
      when v_occupied >= p_slots_total then 'filled'::public.shift_status
      else 'open'::public.shift_status
    end;
  end if;

  update public.shifts
  set
    job_type = p_job_type,
    title = trim(p_title),
    description = trim(p_description),
    starts_at = p_starts_at,
    ends_at = p_ends_at,
    slots_total = p_slots_total,
    pay_amount_vnd = p_pay_amount_vnd,
    address = trim(p_address),
    latitude = p_latitude,
    longitude = p_longitude,
    location_note = v_location_note,
    requirements = coalesce(p_requirements, '{}'),
    benefits = coalesce(p_benefits, '{}'),
    status = v_next_status,
    published_at = case
      when p_publish then coalesce(v_existing.published_at, now())
      else v_existing.published_at
    end,
    updated_at = now()
  where id = p_shift_id
  returning * into v_updated;

  v_shift_id := v_updated.id;
  v_material_changed :=
    v_existing.starts_at is distinct from v_updated.starts_at
    or v_existing.ends_at is distinct from v_updated.ends_at
    or v_existing.address is distinct from v_updated.address
    or v_existing.latitude is distinct from v_updated.latitude
    or v_existing.longitude is distinct from v_updated.longitude
    or v_existing.location_note is distinct from v_updated.location_note
    or v_existing.pay_amount_vnd is distinct from v_updated.pay_amount_vnd;

  if v_material_changed
    and v_existing.published_at is not null
    and v_updated.status <> 'draft'
    and v_updated.starts_at > now() then
    for v_booking in
      select sb.*
      from public.shift_bookings sb
      where sb.shift_id = v_updated.id
        and sb.status not in ('cancelled', 'completed', 'no_show')
    loop
      perform public.create_user_notification(
        v_booking.worker_id,
        'shift_materially_changed',
        'Ca làm có thay đổi quan trọng',
        format(
          'Ca %s vừa được cập nhật giờ làm, địa điểm hoặc mức trả. Hãy kiểm tra lại trước khi đi.',
          v_updated.title
        ),
        format('/my-shifts/%s?tab=upcoming', v_updated.id),
        'important',
        'shift:' || v_updated.id::text || ':material:' || v_updated.updated_at::text,
        v_updated.business_id,
        v_updated.id,
        v_booking.id,
        v_updated.starts_at
      );
    end loop;
  end if;

  return v_shift_id;
end;
$$;

revoke all on function public.save_business_shift_v2(
  uuid, uuid, public.job_type, text, text, timestamptz, timestamptz,
  integer, integer, text, double precision, double precision, text, text[], text[], boolean
) from public, anon, authenticated;
grant execute on function public.save_business_shift_v2(
  uuid, uuid, public.job_type, text, text, timestamptz, timestamptz,
  integer, integer, text, double precision, double precision, text, text[], text[], boolean
) to authenticated;

create or replace function public.prepare_shift_image_upload(p_shift_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shift public.shifts%rowtype;
  v_path text;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  select s.* into v_shift
  from public.shifts s
  where s.id = p_shift_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'SHIFT_NOT_FOUND';
  end if;

  if not public.is_business_operator(v_shift.business_id) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_ACCESS_DENIED';
  end if;

  if v_shift.status in ('in_progress', 'completed', 'cancelled')
    or v_shift.starts_at <= now() then
    raise exception using errcode = 'P0001', message = 'SHIFT_EDIT_LOCKED';
  end if;

  v_path := format('shifts/%s/%s.webp', p_shift_id::text, gen_random_uuid()::text);
  return v_path;
end;
$$;

create or replace function public.finalize_shift_image_upload(
  p_shift_id uuid,
  p_storage_path text
)
returns text
language plpgsql
security definer
set search_path = public, storage
as $$
declare
  v_shift public.shifts%rowtype;
  v_previous_path text;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  select s.* into v_shift
  from public.shifts s
  where s.id = p_shift_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'SHIFT_NOT_FOUND';
  end if;

  if not public.is_business_operator(v_shift.business_id) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_ACCESS_DENIED';
  end if;

  if v_shift.status in ('in_progress', 'completed', 'cancelled')
    or v_shift.starts_at <= now() then
    raise exception using errcode = 'P0001', message = 'SHIFT_EDIT_LOCKED';
  end if;

  if p_storage_path is null
    or not (p_storage_path like 'shifts/' || p_shift_id::text || '/%.webp') then
    raise exception using errcode = 'P0001', message = 'SHIFT_IMAGE_PATH_INVALID';
  end if;

  if not exists (
    select 1
    from storage.objects o
    where o.bucket_id = 'marketplace-media'
      and o.name = p_storage_path
  ) then
    raise exception using errcode = 'P0001', message = 'SHIFT_IMAGE_OBJECT_NOT_FOUND';
  end if;

  v_previous_path := v_shift.image_path;

  update public.shifts
  set image_path = p_storage_path,
      updated_at = now()
  where id = p_shift_id;

  return v_previous_path;
end;
$$;

create or replace function public.clear_shift_image(p_shift_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shift public.shifts%rowtype;
  v_previous_path text;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  select s.* into v_shift
  from public.shifts s
  where s.id = p_shift_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'SHIFT_NOT_FOUND';
  end if;

  if not public.is_business_operator(v_shift.business_id) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_ACCESS_DENIED';
  end if;

  if v_shift.status in ('in_progress', 'completed', 'cancelled')
    or v_shift.starts_at <= now() then
    raise exception using errcode = 'P0001', message = 'SHIFT_EDIT_LOCKED';
  end if;

  v_previous_path := v_shift.image_path;

  update public.shifts
  set image_path = null,
      updated_at = now()
  where id = p_shift_id;

  return v_previous_path;
end;
$$;

revoke all on function public.prepare_shift_image_upload(uuid) from public, anon, authenticated;
revoke all on function public.finalize_shift_image_upload(uuid, text) from public, anon, authenticated;
revoke all on function public.clear_shift_image(uuid) from public, anon, authenticated;
grant execute on function public.prepare_shift_image_upload(uuid) to authenticated;
grant execute on function public.finalize_shift_image_upload(uuid, text) to authenticated;
grant execute on function public.clear_shift_image(uuid) to authenticated;

create policy "marketplace shift media operator insert"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'marketplace-media'
  and exists (
    select 1
    from public.shifts s
    join public.business_members bm on bm.business_id = s.business_id
    where name like 'shifts/' || s.id::text || '/%.webp'
      and bm.user_id = auth.uid()
      and bm.member_role in ('owner','manager')
  )
);

create policy "marketplace shift media operator select"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'marketplace-media'
  and exists (
    select 1
    from public.shifts s
    join public.business_members bm on bm.business_id = s.business_id
    where name like 'shifts/' || s.id::text || '/%.webp'
      and bm.user_id = auth.uid()
      and bm.member_role in ('owner','manager')
  )
);

create policy "marketplace shift media operator delete"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'marketplace-media'
  and exists (
    select 1
    from public.shifts s
    join public.business_members bm on bm.business_id = s.business_id
    where name like 'shifts/' || s.id::text || '/%.webp'
      and bm.user_id = auth.uid()
      and bm.member_role in ('owner','manager')
  )
);

drop function if exists public.get_open_shifts();
create or replace function public.get_open_shifts()
returns table (
  shift_id uuid,
  business_id uuid,
  job_type public.job_type,
  title text,
  description text,
  starts_at timestamptz,
  ends_at timestamptz,
  slots_total integer,
  pay_amount_vnd integer,
  shift_address text,
  shift_latitude double precision,
  shift_longitude double precision,
  shift_location_note text,
  shift_image_path text,
  requirements text[],
  benefits text[],
  status public.shift_status,
  business_name text,
  business_verified boolean,
  business_address text,
  business_category text,
  business_verification_status text,
  business_avatar_path text,
  business_cover_path text,
  business_marketplace_status text,
  remaining_slots integer
)
language sql
stable
security definer
set search_path = public
as $$
  select
    s.id,
    s.business_id,
    s.job_type,
    s.title,
    s.description,
    s.starts_at,
    s.ends_at,
    s.slots_total,
    s.pay_amount_vnd,
    s.address,
    s.latitude,
    s.longitude,
    s.location_note,
    s.image_path,
    s.requirements,
    s.benefits,
    s.status,
    b.name,
    b.is_verified,
    b.address,
    b.category,
    vc.status,
    avatar.storage_path,
    cover.storage_path,
    b.marketplace_status,
    greatest(
      s.slots_total - (
        select count(*)::integer
        from public.shift_bookings sb
        where sb.shift_id = s.id
          and sb.status in ('booked','confirmed','checked_in')
      ),
      0
    )
  from public.shifts s
  join public.businesses b on b.id = s.business_id
  left join public.business_verification_cases vc on vc.business_id = b.id
  left join lateral (
    select wm.storage_path
    from public.workplace_media wm
    where wm.business_id = b.id
      and wm.kind = 'avatar'
      and wm.status = 'active'
    order by wm.updated_at desc
    limit 1
  ) avatar on true
  left join lateral (
    select wm.storage_path
    from public.workplace_media wm
    where wm.business_id = b.id
      and wm.kind = 'cover'
      and wm.status = 'active'
    order by wm.updated_at desc
    limit 1
  ) cover on true
  where s.status = 'open'
    and s.starts_at > now()
    and b.marketplace_status = 'active'
    and b.is_verified
    and not exists (
      select 1
      from public.business_members own_business
      where own_business.business_id = s.business_id
        and own_business.user_id = auth.uid()
        and own_business.member_role in ('owner','manager')
    )
  order by s.starts_at asc;
$$;

revoke all on function public.get_open_shifts() from public, anon, authenticated;
grant execute on function public.get_open_shifts() to anon, authenticated;

drop function if exists public.get_my_bookings();
create or replace function public.get_my_bookings()
returns table (
  booking_id uuid,
  booking_status public.booking_status,
  booked_at timestamptz,
  confirmed_at timestamptz,
  checked_in_at timestamptz,
  checked_out_at timestamptz,
  cancelled_at timestamptz,
  shift_id uuid,
  business_id uuid,
  job_type public.job_type,
  title text,
  description text,
  starts_at timestamptz,
  ends_at timestamptz,
  slots_total integer,
  pay_amount_vnd integer,
  shift_address text,
  shift_latitude double precision,
  shift_longitude double precision,
  shift_location_note text,
  shift_image_path text,
  requirements text[],
  benefits text[],
  status public.shift_status,
  business_name text,
  business_verified boolean,
  business_address text,
  business_category text,
  business_verification_status text,
  business_avatar_path text,
  business_cover_path text,
  business_marketplace_status text,
  remaining_slots integer
)
language sql
stable
security definer
set search_path = public
as $$
  select
    sb.id,
    sb.status,
    sb.booked_at,
    sb.confirmed_at,
    sb.checked_in_at,
    sb.checked_out_at,
    sb.cancelled_at,
    s.id,
    s.business_id,
    s.job_type,
    s.title,
    s.description,
    s.starts_at,
    s.ends_at,
    s.slots_total,
    s.pay_amount_vnd,
    s.address,
    s.latitude,
    s.longitude,
    s.location_note,
    s.image_path,
    s.requirements,
    s.benefits,
    s.status,
    b.name,
    b.is_verified,
    b.address,
    b.category,
    vc.status,
    avatar.storage_path,
    cover.storage_path,
    b.marketplace_status,
    greatest(
      s.slots_total - (
        select count(*)::integer
        from public.shift_bookings occupied
        where occupied.shift_id = s.id
          and occupied.status in ('booked','confirmed','checked_in')
      ),
      0
    )
  from public.shift_bookings sb
  join public.shifts s on s.id = sb.shift_id
  join public.businesses b on b.id = s.business_id
  left join public.business_verification_cases vc on vc.business_id = b.id
  left join lateral (
    select wm.storage_path
    from public.workplace_media wm
    where wm.business_id = b.id
      and wm.kind = 'avatar'
      and wm.status = 'active'
    order by wm.updated_at desc
    limit 1
  ) avatar on true
  left join lateral (
    select wm.storage_path
    from public.workplace_media wm
    where wm.business_id = b.id
      and wm.kind = 'cover'
      and wm.status = 'active'
    order by wm.updated_at desc
    limit 1
  ) cover on true
  where sb.worker_id = auth.uid()
  order by s.starts_at desc;
$$;

revoke all on function public.get_my_bookings() from public, anon, authenticated;
grant execute on function public.get_my_bookings() to authenticated;

drop function if exists public.get_business_shifts(uuid);
create or replace function public.get_business_shifts(p_business_id uuid)
returns table (
  shift_id uuid,
  business_id uuid,
  job_type public.job_type,
  title text,
  description text,
  starts_at timestamptz,
  ends_at timestamptz,
  slots_total integer,
  pay_amount_vnd integer,
  shift_address text,
  shift_latitude double precision,
  shift_longitude double precision,
  shift_location_note text,
  shift_image_path text,
  requirements text[],
  benefits text[],
  status public.shift_status,
  business_name text,
  business_verified boolean,
  business_address text,
  business_category text,
  business_verification_status text,
  business_avatar_path text,
  business_cover_path text,
  business_marketplace_status text,
  booked_workers integer,
  completed_workers integer,
  pending_completion_workers integer
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  if not public.is_business_operator(p_business_id) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_ACCESS_DENIED';
  end if;

  return query
  select
    s.id,
    s.business_id,
    s.job_type,
    s.title,
    s.description,
    s.starts_at,
    s.ends_at,
    s.slots_total,
    s.pay_amount_vnd,
    s.address,
    s.latitude,
    s.longitude,
    s.location_note,
    s.image_path,
    s.requirements,
    s.benefits,
    s.status,
    b.name,
    b.is_verified,
    b.address,
    b.category,
    vc.status,
    avatar.storage_path,
    cover.storage_path,
    b.marketplace_status,
    (count(sb.id) filter (where sb.status <> 'cancelled'))::integer,
    (count(sb.id) filter (where sb.status = 'completed'))::integer,
    (count(sb.id) filter (
      where sb.status = 'checked_in' and sb.checked_out_at is not null
    ))::integer
  from public.shifts s
  join public.businesses b on b.id = s.business_id
  left join public.business_verification_cases vc on vc.business_id = b.id
  left join public.shift_bookings sb on sb.shift_id = s.id
  left join lateral (
    select wm.storage_path
    from public.workplace_media wm
    where wm.business_id = b.id
      and wm.kind = 'avatar'
      and wm.status = 'active'
    order by wm.updated_at desc
    limit 1
  ) avatar on true
  left join lateral (
    select wm.storage_path
    from public.workplace_media wm
    where wm.business_id = b.id
      and wm.kind = 'cover'
      and wm.status = 'active'
    order by wm.updated_at desc
    limit 1
  ) cover on true
  where s.business_id = p_business_id
  group by s.id, b.id, vc.status, avatar.storage_path, cover.storage_path
  order by s.starts_at desc;
end;
$$;

revoke all on function public.get_business_shifts(uuid) from public, anon, authenticated;
grant execute on function public.get_business_shifts(uuid) to authenticated;
