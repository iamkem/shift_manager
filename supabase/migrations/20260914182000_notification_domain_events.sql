create or replace function public.notify_business_operators(
  p_business_id uuid,
  p_event_type text,
  p_title text,
  p_body text,
  p_action_url text,
  p_importance text,
  p_dedupe_key text,
  p_shift_id uuid default null,
  p_booking_id uuid default null,
  p_push_expires_at timestamptz default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
begin
  for v_user_id in
    select bm.user_id
    from public.business_members bm
    where bm.business_id = p_business_id
      and bm.member_role in ('owner', 'manager')
  loop
    perform public.create_user_notification(
      v_user_id,
      p_event_type,
      p_title,
      p_body,
      p_action_url,
      p_importance,
      p_dedupe_key,
      p_business_id,
      p_shift_id,
      p_booking_id,
      p_push_expires_at
    );
  end loop;
end;
$$;

revoke all on function public.notify_business_operators(
  uuid, text, text, text, text, text, text, uuid, uuid, timestamptz
) from public, anon, authenticated;

create or replace function public.notify_booking_reconfirm_due(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_worker_id uuid;
  v_shift_id uuid;
  v_business_id uuid;
  v_title text;
  v_starts_at timestamptz;
  v_dedupe_key text;
begin
  select
    b.worker_id,
    b.shift_id,
    s.business_id,
    s.title,
    s.starts_at,
    'booking:' || b.id::text || ':start:' || s.starts_at::text || ':reconfirm-24h'
  into v_worker_id, v_shift_id, v_business_id, v_title, v_starts_at, v_dedupe_key
  from public.shift_bookings b
  join public.shifts s on s.id = b.shift_id
  where b.id = p_booking_id
    and b.status = 'booked'
    and s.status <> 'cancelled'
    and s.starts_at > now()
    and now() >= s.starts_at - interval '24 hours';

  if not found then
    return;
  end if;

  perform public.create_user_notification(
    v_worker_id,
    'booking_reconfirm_due',
    'Xác nhận bạn vẫn tham gia ca',
    format(
      'Ca %s bắt đầu lúc %s. Hãy xác nhận để nơi làm việc biết bạn vẫn tham gia.',
      v_title,
      to_char(v_starts_at at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM')
    ),
    format('/my-shifts/%s?tab=upcoming', v_shift_id),
    'important',
    v_dedupe_key,
    v_business_id,
    v_shift_id,
    p_booking_id,
    v_starts_at
  );
end;
$$;

revoke all on function public.notify_booking_reconfirm_due(uuid) from public, anon, authenticated;

create or replace function public.notify_shift_start_soon(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_worker_id uuid;
  v_shift_id uuid;
  v_business_id uuid;
  v_title text;
  v_starts_at timestamptz;
  v_dedupe_key text;
begin
  select
    b.worker_id,
    b.shift_id,
    s.business_id,
    s.title,
    s.starts_at,
    'booking:' || b.id::text || ':start:' || s.starts_at::text || ':start-30m'
  into v_worker_id, v_shift_id, v_business_id, v_title, v_starts_at, v_dedupe_key
  from public.shift_bookings b
  join public.shifts s on s.id = b.shift_id
  where b.id = p_booking_id
    and b.status = 'confirmed'
    and s.status <> 'cancelled'
    and s.starts_at > now()
    and now() >= s.starts_at - interval '30 minutes';

  if not found then
    return;
  end if;

  perform public.create_user_notification(
    v_worker_id,
    'shift_start_soon',
    'Ca của bạn sắp bắt đầu',
    format(
      'Ca %s bắt đầu lúc %s. Hãy chuẩn bị đến đúng giờ.',
      v_title,
      to_char(v_starts_at at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI')
    ),
    format('/my-shifts/%s?tab=upcoming', v_shift_id),
    'important',
    v_dedupe_key,
    v_business_id,
    v_shift_id,
    p_booking_id,
    v_starts_at
  );
end;
$$;

revoke all on function public.notify_shift_start_soon(uuid) from public, anon, authenticated;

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

  select u.display_name into v_worker_name
  from public.users u
  where u.id = v_user_id;

  select b.name into v_business_name
  from public.businesses b
  where b.id = v_shift.business_id;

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
  v_worker_name text;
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

  select u.display_name into v_worker_name
  from public.users u
  where u.id = v_user_id;

  perform public.notify_business_operators(
    v_shift.business_id,
    'worker_booking_cancelled',
    'Người làm đã huỷ ca',
    format('%s đã huỷ ca %s.', v_worker_name, v_shift.title),
    format('/business/%s/shifts/%s', v_shift.business_id, v_shift.id),
    'important',
    'booking:' || v_booking.id::text || ':worker-cancelled',
    v_shift.id,
    v_booking.id,
    v_shift.starts_at
  );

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
  v_booking public.shift_bookings%rowtype;
  v_business_name text;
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

  select b.name into v_business_name
  from public.businesses b
  where b.id = v_shift.business_id;

  for v_booking in
    select sb.*
    from public.shift_bookings sb
    where sb.shift_id = p_shift_id
      and sb.status in ('booked', 'confirmed', 'checked_in')
    for update
  loop
    update public.shift_bookings
    set
      status = 'cancelled',
      cancelled_at = coalesce(cancelled_at, now()),
      cancellation_source = 'business',
      is_late_cancellation = false
    where id = v_booking.id
    returning * into v_booking;

    perform public.create_user_notification(
      v_booking.worker_id,
      'business_shift_cancelled',
      'Ca làm đã bị huỷ',
      format('%s đã huỷ ca %s.', v_business_name, v_shift.title),
      format('/my-shifts/%s?tab=past', v_shift.id),
      'important',
      'booking:' || v_booking.id::text || ':business-cancelled',
      v_shift.business_id,
      v_shift.id,
      v_booking.id,
      v_shift.starts_at
    );
  end loop;

  update public.shifts
  set status = 'cancelled', updated_at = now()
  where id = p_shift_id
  returning * into v_shift;

  return v_shift;
end;
$$;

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
  v_worker_name text;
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

  select u.display_name into v_worker_name
  from public.users u
  where u.id = v_user_id;

  perform public.notify_business_operators(
    v_shift.business_id,
    'worker_booking_confirmed',
    'Người làm đã xác nhận tham gia',
    format('%s đã xác nhận sẽ tham gia ca %s.', v_worker_name, v_shift.title),
    format('/business/%s/shifts/%s', v_shift.business_id, v_shift.id),
    'standard',
    'booking:' || v_booking.id::text || ':worker-confirmed',
    v_shift.id,
    v_booking.id,
    null
  );

  perform public.notify_shift_start_soon(v_booking.id);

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
  v_worker_name text;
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

  select u.display_name into v_worker_name
  from public.users u
  where u.id = v_user_id;

  perform public.notify_business_operators(
    v_shift.business_id,
    'worker_checked_in',
    'Người làm đã đến',
    format('%s đã xác nhận có mặt cho ca %s.', v_worker_name, v_shift.title),
    format('/business/%s/shifts/%s', v_shift.business_id, v_shift.id),
    'standard',
    'booking:' || v_booking.id::text || ':worker-checked-in',
    v_shift.id,
    v_booking.id,
    null
  );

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
  v_worker_name text;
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

  select u.display_name into v_worker_name
  from public.users u
  where u.id = v_user_id;

  perform public.notify_business_operators(
    v_shift.business_id,
    'worker_checked_out',
    'Người làm đã kết thúc ca',
    format('%s đã xác nhận kết thúc ca %s. Hãy xác nhận hoàn thành khi phù hợp.', v_worker_name, v_shift.title),
    format('/business/%s/shifts/%s', v_shift.business_id, v_shift.id),
    'important',
    'booking:' || v_booking.id::text || ':worker-checked-out',
    v_shift.id,
    v_booking.id,
    greatest(v_shift.ends_at, now()) + interval '24 hours'
  );

  return v_booking;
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
  v_shift public.shifts%rowtype;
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

  select * into v_shift
  from public.shifts
  where id = v_booking.shift_id;

  if not found then
    raise exception using errcode = 'P0001', message = 'SHIFT_NOT_FOUND';
  end if;

  if not exists (
    select 1
    from public.business_members bm
    where bm.business_id = v_shift.business_id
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

  perform public.create_user_notification(
    v_booking.worker_id,
    'booking_completed',
    'Ca làm đã hoàn thành',
    format('Nơi làm việc đã xác nhận ca %s hoàn thành.', v_shift.title),
    format('/my-shifts/%s?tab=past', v_shift.id),
    'important',
    'booking:' || v_booking.id::text || ':completed',
    v_shift.business_id,
    v_shift.id,
    v_booking.id,
    now() + interval '7 days'
  );

  return v_booking;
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

  perform public.create_user_notification(
    v_booking.worker_id,
    'worker_no_show',
    'Ca được ghi nhận vắng mặt',
    format('Ca %s được nơi làm việc ghi nhận là vắng mặt.', v_shift.title),
    format('/my-shifts/%s?tab=past', v_shift.id),
    'important',
    'booking:' || v_booking.id::text || ':no-show',
    v_shift.business_id,
    v_shift.id,
    v_booking.id,
    now() + interval '7 days'
  );

  return v_booking;
end;
$$;

revoke all on function public.book_shift(uuid) from public, anon, authenticated;
revoke all on function public.cancel_worker_booking(uuid) from public, anon, authenticated;
revoke all on function public.cancel_business_shift(uuid) from public, anon, authenticated;
revoke all on function public.confirm_booking(uuid) from public, anon, authenticated;
revoke all on function public.check_in_booking(uuid) from public, anon, authenticated;
revoke all on function public.check_out_booking(uuid) from public, anon, authenticated;
revoke all on function public.complete_business_booking(uuid) from public, anon, authenticated;
revoke all on function public.mark_business_no_show(uuid) from public, anon, authenticated;

grant execute on function public.book_shift(uuid) to authenticated;
grant execute on function public.cancel_worker_booking(uuid) to authenticated;
grant execute on function public.cancel_business_shift(uuid) to authenticated;
grant execute on function public.confirm_booking(uuid) to authenticated;
grant execute on function public.check_in_booking(uuid) to authenticated;
grant execute on function public.check_out_booking(uuid) to authenticated;
grant execute on function public.complete_business_booking(uuid) to authenticated;
grant execute on function public.mark_business_no_show(uuid) to authenticated;
