create or replace function public.cancel_worker_booking(p_booking_id uuid)
returns public.shift_bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_booking public.shift_bookings%rowtype;
  v_shift public.shifts%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  select * into v_booking
  from public.shift_bookings
  where id = p_booking_id
    and worker_id = v_user_id;

  if not found then
    raise exception using errcode = 'P0001', message = 'BOOKING_NOT_FOUND';
  end if;

  select * into v_shift
  from public.shifts
  where id = v_booking.shift_id
  for update;

  if not found or v_shift.status = 'cancelled' then
    raise exception using errcode = 'P0001', message = 'SHIFT_UNAVAILABLE';
  end if;

  select * into v_booking
  from public.shift_bookings
  where id = p_booking_id
    and worker_id = v_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'BOOKING_NOT_FOUND';
  end if;

  if v_booking.status = 'cancelled' then
    return v_booking;
  end if;

  if v_booking.status not in ('booked', 'confirmed') then
    raise exception using errcode = 'P0001', message = 'CANCELLATION_LOCKED';
  end if;

  if v_shift.starts_at <= now() then
    raise exception using errcode = 'P0001', message = 'SHIFT_STARTED';
  end if;

  update public.shift_bookings
  set
    status = 'cancelled',
    cancelled_at = coalesce(cancelled_at, now())
  where id = p_booking_id
  returning * into v_booking;

  if v_shift.status = 'filled' then
    update public.shifts
    set status = 'open', updated_at = now()
    where id = v_shift.id;
  end if;

  return v_booking;
end;
$$;

create or replace function public.cancel_business_shift(p_shift_id uuid)
returns public.shifts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_member_role text;
  v_shift public.shifts%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  select * into v_shift
  from public.shifts
  where id = p_shift_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'SHIFT_NOT_FOUND';
  end if;

  select bm.member_role into v_member_role
  from public.business_members bm
  where bm.business_id = v_shift.business_id
    and bm.user_id = v_user_id;

  if not found or v_member_role not in ('owner', 'manager') then
    raise exception using errcode = 'P0001', message = 'BUSINESS_EDIT_DENIED';
  end if;

  if v_shift.status = 'draft' then
    raise exception using errcode = 'P0001', message = 'SHIFT_NOT_PUBLISHED';
  end if;

  if v_shift.status not in ('open', 'filled') or v_shift.starts_at <= now() then
    raise exception using errcode = 'P0001', message = 'SHIFT_CANCEL_LOCKED';
  end if;

  update public.shift_bookings
  set
    status = 'cancelled',
    cancelled_at = coalesce(cancelled_at, now())
  where shift_id = p_shift_id
    and status in ('booked', 'confirmed', 'checked_in');

  update public.shifts
  set status = 'cancelled', updated_at = now()
  where id = p_shift_id
  returning * into v_shift;

  return v_shift;
end;
$$;

revoke all on function public.cancel_worker_booking(uuid) from public, anon, authenticated;
revoke all on function public.cancel_business_shift(uuid) from public, anon, authenticated;

grant execute on function public.cancel_worker_booking(uuid) to authenticated;
grant execute on function public.cancel_business_shift(uuid) to authenticated;
