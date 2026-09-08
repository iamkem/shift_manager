create or replace function public.confirm_booking(p_booking_id uuid)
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
    and worker_id = v_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'BOOKING_NOT_FOUND';
  end if;

  if v_booking.status = 'confirmed' then
    return v_booking;
  end if;

  if v_booking.status <> 'booked' then
    raise exception using errcode = 'P0001', message = 'INVALID_BOOKING_STATUS';
  end if;

  select * into v_shift
  from public.shifts
  where id = v_booking.shift_id;

  if not found or v_shift.status = 'cancelled' then
    raise exception using errcode = 'P0001', message = 'SHIFT_UNAVAILABLE';
  end if;

  if v_shift.starts_at <= now() then
    raise exception using errcode = 'P0001', message = 'SHIFT_STARTED';
  end if;

  if now() < v_shift.starts_at - interval '24 hours' then
    raise exception using errcode = 'P0001', message = 'CONFIRM_TOO_EARLY';
  end if;

  update public.shift_bookings
  set
    status = 'confirmed',
    confirmed_at = coalesce(confirmed_at, now())
  where id = p_booking_id
  returning * into v_booking;

  return v_booking;
end;
$$;

create or replace function public.check_in_booking(p_booking_id uuid)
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
    and worker_id = v_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'BOOKING_NOT_FOUND';
  end if;

  if v_booking.status = 'checked_in' then
    return v_booking;
  end if;

  if v_booking.status <> 'confirmed' then
    raise exception using errcode = 'P0001', message = 'INVALID_BOOKING_STATUS';
  end if;

  select * into v_shift
  from public.shifts
  where id = v_booking.shift_id;

  if not found or v_shift.status = 'cancelled' then
    raise exception using errcode = 'P0001', message = 'SHIFT_UNAVAILABLE';
  end if;

  if now() < v_shift.starts_at - interval '30 minutes' then
    raise exception using errcode = 'P0001', message = 'CHECK_IN_TOO_EARLY';
  end if;

  if now() >= v_shift.ends_at then
    raise exception using errcode = 'P0001', message = 'SHIFT_ENDED';
  end if;

  update public.shift_bookings
  set
    status = 'checked_in',
    checked_in_at = coalesce(checked_in_at, now())
  where id = p_booking_id
  returning * into v_booking;

  return v_booking;
end;
$$;

create or replace function public.check_out_booking(p_booking_id uuid)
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
    and worker_id = v_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'BOOKING_NOT_FOUND';
  end if;

  if v_booking.checked_out_at is not null then
    return v_booking;
  end if;

  if v_booking.status <> 'checked_in' then
    raise exception using errcode = 'P0001', message = 'INVALID_BOOKING_STATUS';
  end if;

  select * into v_shift
  from public.shifts
  where id = v_booking.shift_id;

  if not found then
    raise exception using errcode = 'P0001', message = 'SHIFT_UNAVAILABLE';
  end if;

  if now() < v_shift.starts_at then
    raise exception using errcode = 'P0001', message = 'CHECK_OUT_TOO_EARLY';
  end if;

  update public.shift_bookings
  set checked_out_at = coalesce(checked_out_at, now())
  where id = p_booking_id
  returning * into v_booking;

  return v_booking;
end;
$$;

revoke all on function public.confirm_booking(uuid) from public, anon, authenticated;
revoke all on function public.check_in_booking(uuid) from public, anon, authenticated;
revoke all on function public.check_out_booking(uuid) from public, anon, authenticated;

grant execute on function public.confirm_booking(uuid) to authenticated;
grant execute on function public.check_in_booking(uuid) to authenticated;
grant execute on function public.check_out_booking(uuid) to authenticated;
