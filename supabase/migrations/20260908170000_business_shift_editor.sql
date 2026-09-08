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
  v_user_id uuid := auth.uid();
  v_member_role text;
  v_business_verified boolean;
  v_shift public.shifts%rowtype;
  v_occupied integer := 0;
  v_next_status public.shift_status;
  v_shift_id uuid;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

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
      requirements,
      benefits,
      status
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
      coalesce(p_requirements, '{}'),
      coalesce(p_benefits, '{}'),
      v_next_status
    )
    returning id into v_shift_id;

    return v_shift_id;
  end if;

  select * into v_shift
  from public.shifts
  where id = p_shift_id
    and business_id = p_business_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'SHIFT_NOT_FOUND';
  end if;

  if v_shift.status in ('in_progress', 'completed', 'cancelled') then
    raise exception using errcode = 'P0001', message = 'SHIFT_EDIT_LOCKED';
  end if;

  if v_shift.status <> 'draft' and v_shift.starts_at <= now() then
    raise exception using errcode = 'P0001', message = 'SHIFT_ALREADY_STARTED';
  end if;

  select count(*)::integer into v_occupied
  from public.shift_bookings
  where shift_id = p_shift_id
    and status in ('booked', 'confirmed', 'checked_in', 'completed');

  if p_slots_total < v_occupied then
    raise exception using errcode = 'P0001', message = 'SLOTS_BELOW_BOOKED';
  end if;

  if v_shift.status = 'draft' and not p_publish then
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
    requirements = coalesce(p_requirements, '{}'),
    benefits = coalesce(p_benefits, '{}'),
    status = v_next_status,
    updated_at = now()
  where id = p_shift_id
  returning id into v_shift_id;

  return v_shift_id;
end;
$$;

revoke all on function public.save_business_shift(
  uuid,
  uuid,
  public.job_type,
  text,
  text,
  timestamptz,
  timestamptz,
  integer,
  integer,
  text,
  text[],
  text[],
  boolean
) from public, anon, authenticated;

grant execute on function public.save_business_shift(
  uuid,
  uuid,
  public.job_type,
  text,
  text,
  timestamptz,
  timestamptz,
  integer,
  integer,
  text,
  text[],
  text[],
  boolean
) to authenticated;
