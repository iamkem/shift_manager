alter table public.shift_bookings
  add column if not exists cancellation_source text
    check (cancellation_source in ('worker', 'business', 'admin')),
  add column if not exists is_late_cancellation boolean not null default false,
  add column if not exists no_show_at timestamptz;

create index if not exists shift_bookings_worker_reliability_idx
  on public.shift_bookings (worker_id, cancelled_at, no_show_at);

create or replace function public.cancel_worker_booking(p_booking_id uuid)
returns public.shift_bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_shift_id uuid;
  v_booking public.shift_bookings%rowtype;
  v_shift public.shifts%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  select sb.shift_id into v_shift_id
  from public.shift_bookings sb
  where sb.id = p_booking_id
    and sb.worker_id = v_user_id;

  if v_shift_id is null then
    raise exception using errcode = 'P0001', message = 'BOOKING_NOT_FOUND';
  end if;

  select * into v_shift
  from public.shifts
  where id = v_shift_id
  for update;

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

  if v_shift.id is null or v_shift.status = 'cancelled' then
    raise exception using errcode = 'P0001', message = 'SHIFT_UNAVAILABLE';
  end if;

  if v_shift.starts_at <= now() then
    raise exception using errcode = 'P0001', message = 'SHIFT_STARTED';
  end if;

  update public.shift_bookings
  set
    status = 'cancelled',
    cancelled_at = coalesce(cancelled_at, now()),
    cancellation_source = 'worker',
    is_late_cancellation = (v_shift.starts_at - now()) < interval '12 hours'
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
    cancelled_at = coalesce(cancelled_at, now()),
    cancellation_source = 'business',
    is_late_cancellation = false
  where shift_id = p_shift_id
    and status in ('booked', 'confirmed', 'checked_in');

  update public.shifts
  set status = 'cancelled', updated_at = now()
  where id = p_shift_id
  returning * into v_shift;

  return v_shift;
end;
$$;

create or replace function public.mark_business_no_show(p_booking_id uuid)
returns public.shift_bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_shift_id uuid;
  v_member_role text;
  v_shift public.shifts%rowtype;
  v_booking public.shift_bookings%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  select sb.shift_id into v_shift_id
  from public.shift_bookings sb
  where sb.id = p_booking_id;

  if v_shift_id is null then
    raise exception using errcode = 'P0001', message = 'BOOKING_NOT_FOUND';
  end if;

  select * into v_shift
  from public.shifts
  where id = v_shift_id
  for update;

  if not found or v_shift.status = 'cancelled' then
    raise exception using errcode = 'P0001', message = 'SHIFT_NOT_FOUND';
  end if;

  select bm.member_role into v_member_role
  from public.business_members bm
  where bm.business_id = v_shift.business_id
    and bm.user_id = v_user_id;

  if not found or v_member_role not in ('owner', 'manager') then
    raise exception using errcode = 'P0001', message = 'BUSINESS_EDIT_DENIED';
  end if;

  select * into v_booking
  from public.shift_bookings
  where id = p_booking_id
    and shift_id = v_shift_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'BOOKING_NOT_FOUND';
  end if;

  if v_booking.status = 'no_show' then
    return v_booking;
  end if;

  if v_booking.status not in ('booked', 'confirmed') or v_booking.checked_in_at is not null then
    raise exception using errcode = 'P0001', message = 'NO_SHOW_LOCKED';
  end if;

  if now() < v_shift.starts_at + interval '30 minutes' then
    raise exception using errcode = 'P0001', message = 'NO_SHOW_TOO_EARLY';
  end if;

  update public.shift_bookings
  set
    status = 'no_show',
    no_show_at = coalesce(no_show_at, now())
  where id = p_booking_id
  returning * into v_booking;

  return v_booking;
end;
$$;

drop function if exists public.get_my_bookings();

create function public.get_my_bookings()
returns table (
  booking_id uuid,
  booking_status public.booking_status,
  booked_at timestamptz,
  confirmed_at timestamptz,
  checked_in_at timestamptz,
  checked_out_at timestamptz,
  cancelled_at timestamptz,
  cancellation_source text,
  is_late_cancellation boolean,
  no_show_at timestamptz,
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
  requirements text[],
  benefits text[],
  status public.shift_status,
  business_name text,
  business_verified boolean,
  business_address text,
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
    sb.cancellation_source,
    sb.is_late_cancellation,
    sb.no_show_at,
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
    s.requirements,
    s.benefits,
    s.status,
    b.name,
    b.is_verified,
    b.address,
    greatest(
      s.slots_total - (
        select count(*)::integer
        from public.shift_bookings occupied
        where occupied.shift_id = s.id
          and occupied.status in ('booked', 'confirmed', 'checked_in')
      ),
      0
    )
  from public.shift_bookings sb
  join public.shifts s on s.id = sb.shift_id
  join public.businesses b on b.id = s.business_id
  where sb.worker_id = auth.uid()
  order by s.starts_at desc;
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
  worker_completed_shifts integer,
  worker_school text,
  worker_recent_late_cancellations integer,
  worker_recent_no_shows integer
)
language plpgsql
stable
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
  ) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_ACCESS_DENIED';
  end if;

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
    )
  from public.shift_bookings sb
  join public.users u on u.id = sb.worker_id
  join public.worker_profiles wp on wp.id = sb.worker_id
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

revoke all on function public.cancel_worker_booking(uuid) from public, anon, authenticated;
revoke all on function public.cancel_business_shift(uuid) from public, anon, authenticated;
revoke all on function public.mark_business_no_show(uuid) from public, anon, authenticated;
revoke all on function public.get_my_bookings() from public, anon, authenticated;
revoke all on function public.get_business_shift_roster(uuid) from public, anon, authenticated;

grant execute on function public.cancel_worker_booking(uuid) to authenticated;
grant execute on function public.cancel_business_shift(uuid) to authenticated;
grant execute on function public.mark_business_no_show(uuid) to authenticated;
grant execute on function public.get_my_bookings() to authenticated;
grant execute on function public.get_business_shift_roster(uuid) to authenticated;
