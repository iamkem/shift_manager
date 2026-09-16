create table public.worker_workplace_acknowledgements (
  worker_id uuid not null references public.users(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  acknowledged_at timestamptz not null default now(),
  primary key (worker_id, business_id)
);

alter table public.worker_workplace_acknowledgements enable row level security;
revoke all on table public.worker_workplace_acknowledgements from public, anon, authenticated;

create or replace function public.acknowledge_unverified_workplace(p_business_id uuid)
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

  if not exists (
    select 1
    from public.businesses b
    where b.id = p_business_id
      and b.marketplace_status = 'active'
  ) then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_UNAVAILABLE';
  end if;

  insert into public.worker_workplace_acknowledgements (worker_id, business_id)
  values (v_user_id, p_business_id)
  on conflict (worker_id, business_id)
  do update set acknowledged_at = excluded.acknowledged_at;
end;
$$;

revoke all on function public.acknowledge_unverified_workplace(uuid) from public, anon, authenticated;
grant execute on function public.acknowledge_unverified_workplace(uuid) to authenticated;

create or replace function public.ensure_business_marketplace_admin_case(
  p_business_id uuid,
  p_actor_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_case_id uuid;
  v_created boolean := false;
begin
  insert into public.business_verification_cases (business_id)
  values (p_business_id)
  on conflict (business_id) do nothing
  returning id into v_case_id;

  if v_case_id is null then
    select c.id into v_case_id
    from public.business_verification_cases c
    where c.business_id = p_business_id;
  else
    v_created := true;
  end if;

  if v_case_id is null then
    raise exception using errcode = 'P0001', message = 'BUSINESS_NOT_FOUND';
  end if;

  if v_created then
    insert into public.business_verification_checks (case_id, check_key)
    values
      (v_case_id, 'business_exists'),
      (v_case_id, 'contact_identity'),
      (v_case_id, 'representation_right'),
      (v_case_id, 'location_exists');

    insert into public.business_verification_events (case_id, actor_id, event_type, payload)
    values (
      v_case_id,
      p_actor_id,
      'case_created',
      jsonb_build_object('source', 'marketplace_participation')
    );
  end if;

  return v_case_id;
end;
$$;

revoke all on function public.ensure_business_marketplace_admin_case(uuid, uuid)
from public, anon, authenticated;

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
  v_marketplace_status text;
  v_existing public.shifts%rowtype;
  v_updated public.shifts%rowtype;
  v_booking public.shift_bookings%rowtype;
  v_occupied integer := 0;
  v_open_future_count integer := 0;
  v_next_status public.shift_status;
  v_shift_id uuid;
  v_material_changed boolean := false;
  v_was_open boolean := false;
  v_location_note text := nullif(trim(coalesce(p_location_note, '')), '');
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  perform public.require_verified_phone();

  select bm.member_role, b.is_verified, b.marketplace_status
  into v_member_role, v_business_verified, v_marketplace_status
  from public.business_members bm
  join public.businesses b on b.id = bm.business_id
  where bm.business_id = p_business_id
    and bm.user_id = v_user_id
  for update of b;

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

  if p_shift_id is null then
    v_next_status := case
      when p_publish then 'open'::public.shift_status
      else 'draft'::public.shift_status
    end;
  else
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

    v_was_open := v_existing.status = 'open';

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
  end if;

  if p_publish and v_marketplace_status <> 'active' then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_RESTRICTED';
  end if;

  if v_next_status = 'open'
    and not v_was_open
    and v_marketplace_status <> 'active' then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_RESTRICTED';
  end if;

  if v_next_status = 'open'
    and not v_was_open
    and not v_business_verified then
    select count(*)::integer into v_open_future_count
    from public.shifts s
    where s.business_id = p_business_id
      and s.status = 'open'
      and s.starts_at > now()
      and s.id <> coalesce(p_shift_id, '00000000-0000-0000-0000-000000000000'::uuid);

    if v_open_future_count >= 3 then
      raise exception using errcode = 'P0001', message = 'UNVERIFIED_OPEN_SHIFT_LIMIT';
    end if;

    perform public.ensure_business_marketplace_admin_case(p_business_id, v_user_id);
  end if;

  if p_shift_id is null then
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

create or replace function public.save_business_shift(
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
  v_latitude double precision;
  v_longitude double precision;
  v_location_note text;
begin
  if p_shift_id is not null then
    select s.latitude, s.longitude, s.location_note
    into v_latitude, v_longitude, v_location_note
    from public.shifts s
    where s.id = p_shift_id
      and s.business_id = p_business_id;
  end if;

  return public.save_business_shift_v2(
    p_business_id,
    p_shift_id,
    p_job_type,
    p_title,
    p_description,
    p_starts_at,
    p_ends_at,
    p_slots_total,
    p_pay_amount_vnd,
    p_address,
    v_latitude,
    v_longitude,
    v_location_note,
    p_requirements,
    p_benefits,
    p_publish
  );
end;
$$;

revoke all on function public.save_business_shift(
  uuid, uuid, public.job_type, text, text, timestamptz, timestamptz,
  integer, integer, text, text[], text[], boolean
) from public, anon, authenticated;
grant execute on function public.save_business_shift(
  uuid, uuid, public.job_type, text, text, timestamptz, timestamptz,
  integer, integer, text, text[], text[], boolean
) to authenticated;

drop function if exists public.get_open_shifts();
create function public.get_open_shifts()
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

drop function if exists public.get_public_workplace_open_shifts(uuid);
create function public.get_public_workplace_open_shifts(p_business_id uuid)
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
  where s.business_id = p_business_id
    and s.status = 'open'
    and s.starts_at > now()
    and b.marketplace_status = 'active'
  order by s.starts_at asc;
$$;

revoke all on function public.get_public_workplace_open_shifts(uuid) from public, anon, authenticated;
grant execute on function public.get_public_workplace_open_shifts(uuid) to anon, authenticated;

create or replace function public.book_shift(p_shift_id uuid)
returns public.shift_bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_shift public.shifts%rowtype;
  v_booking public.shift_bookings%rowtype;
  v_occupied integer;
  v_worker_name text;
  v_business_name text;
  v_business_verified boolean;
  v_marketplace_status text;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  perform public.require_verified_phone();

  if not exists (select 1 from public.worker_profiles where id = v_user_id) then
    raise exception using errcode = 'P0001', message = 'WORKER_PROFILE_REQUIRED';
  end if;

  select * into v_shift
  from public.shifts
  where id = p_shift_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'SHIFT_NOT_FOUND';
  end if;

  select b.is_verified, b.marketplace_status, b.name
  into v_business_verified, v_marketplace_status, v_business_name
  from public.businesses b
  where b.id = v_shift.business_id;

  if v_marketplace_status <> 'active' then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_RESTRICTED';
  end if;

  if exists (
    select 1
    from public.business_members bm
    where bm.business_id = v_shift.business_id
      and bm.user_id = v_user_id
      and bm.member_role in ('owner', 'manager')
  ) then
    raise exception using errcode = 'P0001', message = 'SELF_BUSINESS_BOOKING_NOT_ALLOWED';
  end if;

  if v_shift.status <> 'open' then
    raise exception using errcode = 'P0001', message = 'SHIFT_UNAVAILABLE';
  end if;

  if v_shift.starts_at <= now() then
    raise exception using errcode = 'P0001', message = 'SHIFT_STARTED';
  end if;

  if exists (
    select 1
    from public.shift_bookings
    where shift_id = p_shift_id
      and worker_id = v_user_id
      and status <> 'cancelled'
  ) then
    raise exception using errcode = 'P0001', message = 'ALREADY_BOOKED';
  end if;

  select count(*)::integer into v_occupied
  from public.shift_bookings
  where shift_id = p_shift_id
    and status in ('booked', 'confirmed', 'checked_in');

  if v_occupied >= v_shift.slots_total then
    raise exception using errcode = 'P0001', message = 'SHIFT_FULL';
  end if;

  if not v_business_verified and not exists (
    select 1
    from public.worker_workplace_acknowledgements a
    where a.worker_id = v_user_id
      and a.business_id = v_shift.business_id
  ) then
    raise exception using errcode = 'P0001', message = 'UNVERIFIED_WORKPLACE_ACK_REQUIRED';
  end if;

  insert into public.shift_bookings (shift_id, worker_id, status)
  values (p_shift_id, v_user_id, 'booked')
  returning * into v_booking;

  if v_occupied + 1 >= v_shift.slots_total then
    update public.shifts
    set status = 'filled', updated_at = now()
    where id = p_shift_id;
  end if;

  select u.display_name into v_worker_name
  from public.users u
  where u.id = v_user_id;

  perform public.create_user_notification(
    v_user_id,
    'worker_booking_created',
    'Đã đặt ca',
    format('Bạn đã đặt ca %s tại %s.', v_shift.title, v_business_name),
    format('/my-shifts/%s?tab=upcoming', v_shift.id),
    'standard',
    'booking:' || v_booking.id::text || ':worker-created',
    v_shift.business_id,
    v_shift.id,
    v_booking.id,
    null
  );

  perform public.notify_business_operators(
    v_shift.business_id,
    'business_booking_received',
    'Có người vừa đặt ca',
    format('%s vừa đặt ca %s.', v_worker_name, v_shift.title),
    format('/business/%s/shifts/%s', v_shift.business_id, v_shift.id),
    'important',
    'booking:' || v_booking.id::text || ':business-received',
    v_shift.id,
    v_booking.id,
    v_shift.starts_at
  );

  perform public.notify_booking_reconfirm_due(v_booking.id);

  return v_booking;
end;
$$;

revoke all on function public.book_shift(uuid) from public, anon, authenticated;
grant execute on function public.book_shift(uuid) to authenticated;

create or replace function public.get_admin_business_marketplace_status(p_business_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
begin
  perform public.require_verification_admin_aal2();

  select b.marketplace_status
  into v_status
  from public.businesses b
  where b.id = p_business_id;

  if not found then
    raise exception using errcode = 'P0001', message = 'BUSINESS_NOT_FOUND';
  end if;

  return v_status;
end;
$$;

create or replace function public.restrict_business_marketplace(
  p_business_id uuid,
  p_note text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_previous_status text;
  v_case_id uuid;
begin
  perform public.require_verification_admin_aal2();

  if v_note is null then
    raise exception using errcode = 'P0001', message = 'MARKETPLACE_NOTE_REQUIRED';
  end if;

  select b.marketplace_status
  into v_previous_status
  from public.businesses b
  where b.id = p_business_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'BUSINESS_NOT_FOUND';
  end if;

  if v_previous_status = 'restricted' then
    return;
  end if;

  v_case_id := public.ensure_business_marketplace_admin_case(p_business_id, v_user_id);

  update public.businesses
  set marketplace_status = 'restricted',
      updated_at = now()
  where id = p_business_id;

  insert into public.business_verification_events(case_id, actor_id, event_type, payload)
  values (
    v_case_id,
    v_user_id,
    'marketplace_restricted',
    jsonb_build_object(
      'note', v_note,
      'previousStatus', v_previous_status,
      'newStatus', 'restricted'
    )
  );
end;
$$;

create or replace function public.restore_business_marketplace(
  p_business_id uuid,
  p_note text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_previous_status text;
  v_case_id uuid;
begin
  perform public.require_verification_admin_aal2();

  if v_note is null then
    raise exception using errcode = 'P0001', message = 'MARKETPLACE_NOTE_REQUIRED';
  end if;

  select b.marketplace_status
  into v_previous_status
  from public.businesses b
  where b.id = p_business_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'BUSINESS_NOT_FOUND';
  end if;

  if v_previous_status = 'active' then
    return;
  end if;

  v_case_id := public.ensure_business_marketplace_admin_case(p_business_id, v_user_id);

  update public.businesses
  set marketplace_status = 'active',
      updated_at = now()
  where id = p_business_id;

  insert into public.business_verification_events(case_id, actor_id, event_type, payload)
  values (
    v_case_id,
    v_user_id,
    'marketplace_restored',
    jsonb_build_object(
      'note', v_note,
      'previousStatus', v_previous_status,
      'newStatus', 'active'
    )
  );
end;
$$;

revoke all on function public.get_admin_business_marketplace_status(uuid) from public, anon, authenticated;
revoke all on function public.restrict_business_marketplace(uuid, text) from public, anon, authenticated;
revoke all on function public.restore_business_marketplace(uuid, text) from public, anon, authenticated;
grant execute on function public.get_admin_business_marketplace_status(uuid) to authenticated;
grant execute on function public.restrict_business_marketplace(uuid, text) to authenticated;
grant execute on function public.restore_business_marketplace(uuid, text) to authenticated;
