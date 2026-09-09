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
      s.slots_total - (count(sb.id) filter (
        where sb.status in ('booked', 'confirmed', 'checked_in')
      ))::integer,
      0
    ) as remaining_slots
  from public.shifts s
  join public.businesses b on b.id = s.business_id
  left join public.shift_bookings sb on sb.shift_id = s.id
  where s.status = 'open'
    and s.starts_at > now()
    and b.is_verified
    and not exists (
      select 1
      from public.business_members own_business
      where own_business.business_id = s.business_id
        and own_business.user_id = auth.uid()
        and own_business.member_role in ('owner', 'manager')
    )
  group by s.id, b.id
  order by s.starts_at asc;
$$;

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
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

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

  insert into public.shift_bookings (shift_id, worker_id, status)
  values (p_shift_id, v_user_id, 'booked')
  returning * into v_booking;

  if v_occupied + 1 >= v_shift.slots_total then
    update public.shifts
    set status = 'filled', updated_at = now()
    where id = p_shift_id;
  end if;

  return v_booking;
end;
$$;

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
  requirements text[],
  benefits text[],
  status public.shift_status,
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

  if not exists (
    select 1
    from public.business_members bm
    where bm.business_id = p_business_id
      and bm.user_id = auth.uid()
      and bm.member_role in ('owner', 'manager')
  ) then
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
    s.requirements,
    s.benefits,
    s.status,
    (count(sb.id) filter (where sb.status <> 'cancelled'))::integer as booked_workers,
    (count(sb.id) filter (where sb.status = 'completed'))::integer as completed_workers,
    (count(sb.id) filter (
      where sb.status = 'checked_in' and sb.checked_out_at is not null
    ))::integer as pending_completion_workers
  from public.shifts s
  left join public.shift_bookings sb on sb.shift_id = s.id
  where s.business_id = p_business_id
  group by s.id
  order by s.starts_at desc;
end;
$$;

create or replace function public.get_business_shift_roster(p_shift_id uuid)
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
  worker_recent_no_shows integer,
  review_sentiment text,
  review_tags text[],
  review_comment text,
  review_created_at timestamptz,
  has_report boolean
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
      and bm.member_role in ('owner', 'manager')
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
    ),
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

create or replace function public.complete_business_booking(p_booking_id uuid)
returns public.shift_bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_booking public.shift_bookings%rowtype;
  v_business_id uuid;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  select * into v_booking
  from public.shift_bookings
  where id = p_booking_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'BOOKING_NOT_FOUND';
  end if;

  select s.business_id into v_business_id
  from public.shifts s
  where s.id = v_booking.shift_id;

  if v_business_id is null then
    raise exception using errcode = 'P0001', message = 'SHIFT_NOT_FOUND';
  end if;

  if not exists (
    select 1
    from public.business_members bm
    where bm.business_id = v_business_id
      and bm.user_id = v_user_id
      and bm.member_role in ('owner', 'manager')
  ) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_ACCESS_DENIED';
  end if;

  if v_booking.status = 'completed' then
    return v_booking;
  end if;

  if v_booking.status <> 'checked_in' then
    raise exception using errcode = 'P0001', message = 'INVALID_BOOKING_STATUS';
  end if;

  if v_booking.checked_out_at is null then
    raise exception using errcode = 'P0001', message = 'CHECK_OUT_REQUIRED';
  end if;

  update public.shift_bookings
  set
    status = 'completed',
    completed_at = coalesce(completed_at, now())
  where id = p_booking_id
  returning * into v_booking;

  update public.worker_profiles
  set
    completed_shifts = completed_shifts + 1,
    updated_at = now()
  where id = v_booking.worker_id;

  return v_booking;
end;
$$;

revoke all on function public.get_open_shifts() from public, anon, authenticated;
revoke all on function public.book_shift(uuid) from public, anon, authenticated;
revoke all on function public.get_business_shifts(uuid) from public, anon, authenticated;
revoke all on function public.get_business_shift_roster(uuid) from public, anon, authenticated;
revoke all on function public.complete_business_booking(uuid) from public, anon, authenticated;

grant execute on function public.get_open_shifts() to anon, authenticated;
grant execute on function public.book_shift(uuid) to authenticated;
grant execute on function public.get_business_shifts(uuid) to authenticated;
grant execute on function public.get_business_shift_roster(uuid) to authenticated;
grant execute on function public.complete_business_booking(uuid) to authenticated;
