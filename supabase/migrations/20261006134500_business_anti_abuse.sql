-- Harden Business activation against automated API abuse without restoring the first-shift OTP gate.
-- Policy:
--   * an account without a verified phone may own one workplace;
--   * an unverified-phone account may have at most three future open shifts across all workplaces it manages;
--   * creation bursts are rate-limited per authenticated account;
--   * the existing per-workplace three-open-shift limit remains for unverified workplaces.

create or replace function public.create_business(
  p_name text,
  p_address text,
  p_contact_name text,
  p_contact_phone text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_business_id uuid;
  v_phone_verified boolean := false;
  v_owned_business_count integer := 0;
  v_recent_business_count integer := 0;
  v_daily_business_count integer := 0;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  if nullif(trim(coalesce(p_name, '')), '') is null
    or nullif(trim(coalesce(p_address, '')), '') is null
    or nullif(trim(coalesce(p_contact_name, '')), '') is null
    or nullif(trim(coalesce(p_contact_phone, '')), '') is null then
    raise exception using errcode = 'P0001', message = 'BUSINESS_FIELDS_REQUIRED';
  end if;

  -- Serialize Business mutations for one account so parallel requests cannot race past limits.
  perform pg_advisory_xact_lock(
    hashtextextended('shifthue-business-mutation:' || v_user_id::text, 0)
  );

  select exists (
    select 1
    from auth.users au
    where au.id = v_user_id
      and nullif(au.phone, '') is not null
      and au.phone_confirmed_at is not null
  ) into v_phone_verified;

  select count(*)::integer
  into v_owned_business_count
  from public.business_members bm
  where bm.user_id = v_user_id
    and bm.member_role = 'owner';

  if not v_phone_verified and v_owned_business_count >= 1 then
    raise exception using errcode = 'P0001', message = 'ADDITIONAL_BUSINESS_PHONE_REQUIRED';
  end if;

  if v_owned_business_count >= 20 then
    raise exception using errcode = 'P0001', message = 'BUSINESS_ACCOUNT_LIMIT';
  end if;

  select count(*)::integer
  into v_recent_business_count
  from public.businesses b
  join public.business_members bm on bm.business_id = b.id
  where bm.user_id = v_user_id
    and bm.member_role = 'owner'
    and b.created_at >= now() - interval '1 hour';

  select count(*)::integer
  into v_daily_business_count
  from public.businesses b
  join public.business_members bm on bm.business_id = b.id
  where bm.user_id = v_user_id
    and bm.member_role = 'owner'
    and b.created_at >= now() - interval '24 hours';

  if v_recent_business_count >= 3 or v_daily_business_count >= 10 then
    raise exception using errcode = 'P0001', message = 'BUSINESS_CREATION_RATE_LIMIT';
  end if;

  insert into public.businesses (
    name,
    is_verified,
    address,
    contact_name,
    contact_phone
  )
  values (
    trim(p_name),
    false,
    trim(p_address),
    trim(p_contact_name),
    trim(p_contact_phone)
  )
  returning id into v_business_id;

  insert into public.business_members (business_id, user_id, member_role)
  values (v_business_id, v_user_id, 'owner');

  return v_business_id;
end;
$$;

revoke all on function public.create_business(text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.create_business(text, text, text, text)
  to authenticated;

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
  v_phone_verified boolean := false;
  v_existing public.shifts%rowtype;
  v_updated public.shifts%rowtype;
  v_booking public.shift_bookings%rowtype;
  v_occupied integer := 0;
  v_open_future_count integer := 0;
  v_account_open_future_count integer := 0;
  v_recent_shift_count integer := 0;
  v_daily_shift_count integer := 0;
  v_next_status public.shift_status;
  v_shift_id uuid;
  v_material_changed boolean := false;
  v_was_open boolean := false;
  v_location_note text := nullif(trim(coalesce(p_location_note, '')), '');
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  -- Serialize mutations made by one account so concurrent requests cannot race the account limits.
  perform pg_advisory_xact_lock(
    hashtextextended('shifthue-business-mutation:' || v_user_id::text, 0)
  );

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

  select exists (
    select 1
    from auth.users au
    where au.id = v_user_id
      and nullif(au.phone, '') is not null
      and au.phone_confirmed_at is not null
  ) into v_phone_verified;

  if p_shift_id is null then
    select count(distinct s.id)::integer
    into v_recent_shift_count
    from public.shifts s
    where s.created_at >= now() - interval '10 minutes'
      and exists (
        select 1
        from public.business_members bm
        where bm.business_id = s.business_id
          and bm.user_id = v_user_id
          and bm.member_role in ('owner', 'manager')
      );

    select count(distinct s.id)::integer
    into v_daily_shift_count
    from public.shifts s
    where s.created_at >= now() - interval '24 hours'
      and exists (
        select 1
        from public.business_members bm
        where bm.business_id = s.business_id
          and bm.user_id = v_user_id
          and bm.member_role in ('owner', 'manager')
      );

    if v_recent_shift_count >= 10 or v_daily_shift_count >= 30 then
      raise exception using errcode = 'P0001', message = 'SHIFT_CREATION_RATE_LIMIT';
    end if;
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
    and not v_phone_verified then
    select count(distinct s.id)::integer
    into v_account_open_future_count
    from public.shifts s
    where s.status = 'open'
      and s.starts_at > now()
      and s.id <> coalesce(p_shift_id, '00000000-0000-0000-0000-000000000000'::uuid)
      and exists (
        select 1
        from public.business_members bm
        where bm.business_id = s.business_id
          and bm.user_id = v_user_id
          and bm.member_role in ('owner', 'manager')
      );

    if v_account_open_future_count >= 3 then
      raise exception using errcode = 'P0001', message = 'UNVERIFIED_ACCOUNT_OPEN_SHIFT_LIMIT';
    end if;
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
