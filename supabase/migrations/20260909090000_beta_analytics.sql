alter table public.shift_bookings
add column completed_at timestamptz;

alter table public.shifts
add column published_at timestamptz;

update public.shift_bookings
set completed_at = checked_out_at
where status = 'completed'
  and completed_at is null
  and checked_out_at is not null;

update public.shifts
set published_at = created_at
where status <> 'draft'
  and published_at is null;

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
      coalesce(p_requirements, '{}'),
      coalesce(p_benefits, '{}'),
      v_next_status,
      case when p_publish then now() else null end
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
    published_at = case
      when p_publish then coalesce(v_shift.published_at, now())
      else v_shift.published_at
    end,
    updated_at = now()
  where id = p_shift_id
  returning id into v_shift_id;

  return v_shift_id;
end;
$$;

create table public.analytics_events (
  id uuid primary key default gen_random_uuid(),
  event_name text not null check (event_name in ('feed_viewed', 'shift_viewed', 'booking_cta_clicked')),
  session_id uuid not null,
  user_id uuid references public.users(id) on delete set null,
  shift_id uuid references public.shifts(id) on delete set null,
  occurred_at timestamptz not null default now()
);

create index analytics_events_name_time_idx
  on public.analytics_events (event_name, occurred_at);

create index analytics_events_user_shift_time_idx
  on public.analytics_events (user_id, shift_id, occurred_at);

alter table public.analytics_events enable row level security;

revoke all on table public.analytics_events from public, anon, authenticated;

create or replace function public.track_analytics_event(
  p_event_name text,
  p_session_id uuid,
  p_shift_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_event_name is null or p_event_name not in ('feed_viewed', 'shift_viewed', 'booking_cta_clicked') then
    raise exception using errcode = 'P0001', message = 'ANALYTICS_EVENT_INVALID';
  end if;

  if p_session_id is null then
    raise exception using errcode = 'P0001', message = 'ANALYTICS_EVENT_SHAPE_INVALID';
  end if;

  if p_event_name = 'feed_viewed' then
    if p_shift_id is not null then
      raise exception using errcode = 'P0001', message = 'ANALYTICS_EVENT_SHAPE_INVALID';
    end if;
  else
    if p_shift_id is null then
      raise exception using errcode = 'P0001', message = 'ANALYTICS_EVENT_SHAPE_INVALID';
    end if;

    if not exists (
      select 1
      from public.shifts s
      where s.id = p_shift_id
    ) then
      raise exception using errcode = 'P0001', message = 'SHIFT_NOT_FOUND';
    end if;
  end if;

  insert into public.analytics_events (
    event_name,
    session_id,
    user_id,
    shift_id
  )
  values (
    p_event_name,
    p_session_id,
    auth.uid(),
    p_shift_id
  );
end;
$$;

create or replace function public.require_analytics_admin()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not exists (
    select 1
    from public.users u
    where u.id = auth.uid()
      and u.role = 'admin'
  ) then
    raise exception using errcode = 'P0001', message = 'ANALYTICS_ACCESS_DENIED';
  end if;
end;
$$;

create or replace function public.get_beta_funnel(
  p_since timestamptz,
  p_until timestamptz
)
returns table (
  step_name text,
  actor_count integer
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.require_analytics_admin();

  if p_since is null or p_until is null or p_until <= p_since then
    raise exception using errcode = 'P0001', message = 'ANALYTICS_WINDOW_INVALID';
  end if;

  return query
  with viewed as (
    select
      ae.user_id,
      ae.shift_id,
      min(ae.occurred_at) as first_view_at
    from public.analytics_events ae
    where ae.event_name = 'shift_viewed'
      and ae.user_id is not null
      and ae.shift_id is not null
      and ae.occurred_at >= p_since
      and ae.occurred_at < p_until
    group by ae.user_id, ae.shift_id
  ),
  cta_users as (
    select distinct
      v.user_id,
      v.shift_id
    from viewed v
    join public.analytics_events ae
      on ae.user_id = v.user_id
      and ae.shift_id = v.shift_id
      and ae.event_name = 'booking_cta_clicked'
      and ae.occurred_at >= v.first_view_at
      and ae.occurred_at < p_until
  ),
  matched_bookings as (
    select
      sb.id,
      sb.worker_id,
      sb.shift_id,
      sb.confirmed_at,
      sb.checked_in_at,
      sb.completed_at
    from public.shift_bookings sb
    join viewed v
      on v.user_id = sb.worker_id
      and v.shift_id = sb.shift_id
    where sb.booked_at >= v.first_view_at
      and sb.booked_at < p_until
  ),
  step_counts as (
    select 1 as step_order, 'feed_viewed'::text as step_name,
      count(distinct ae.user_id)::integer as actor_count
    from public.analytics_events ae
    where ae.event_name = 'feed_viewed'
      and ae.user_id is not null
      and ae.occurred_at >= p_since
      and ae.occurred_at < p_until

    union all

    select 2, 'shift_viewed', count(distinct v.user_id)::integer
    from viewed v

    union all

    select 3, 'booking_cta_clicked', count(distinct c.user_id)::integer
    from cta_users c

    union all

    select 4, 'booked', count(distinct mb.worker_id)::integer
    from matched_bookings mb

    union all

    select 5, 'confirmed', count(distinct mb.worker_id)::integer
    from matched_bookings mb
    where mb.confirmed_at is not null
      and mb.confirmed_at < p_until

    union all

    select 6, 'checked_in', count(distinct mb.worker_id)::integer
    from matched_bookings mb
    where mb.checked_in_at is not null
      and mb.checked_in_at < p_until

    union all

    select 7, 'completed', count(distinct mb.worker_id)::integer
    from matched_bookings mb
    where mb.completed_at is not null
      and mb.completed_at < p_until
  )
  select sc.step_name, sc.actor_count
  from step_counts sc
  order by sc.step_order;
end;
$$;

create or replace function public.get_beta_metrics(
  p_since timestamptz,
  p_until timestamptz
)
returns table (
  metric_name text,
  numerator numeric,
  denominator numeric,
  value numeric
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_completed numeric;
  v_published numeric;
  v_unique_workers numeric;
  v_unique_businesses numeric;
  v_viewers numeric;
  v_viewer_bookers numeric;
  v_bookings numeric;
  v_confirmed numeric;
  v_checked_in numeric;
  v_booking_completed numeric;
  v_terminal_attendance numeric;
  v_no_shows numeric;
  v_worker_cancellations numeric;
  v_late_cancellations numeric;
  v_fill_slots numeric;
  v_fill_bookings numeric;
  v_repeat_workers_den numeric;
  v_repeat_workers_num numeric;
  v_repeat_businesses_den numeric;
  v_repeat_businesses_num numeric;
begin
  perform public.require_analytics_admin();

  if p_since is null or p_until is null or p_until <= p_since then
    raise exception using errcode = 'P0001', message = 'ANALYTICS_WINDOW_INVALID';
  end if;

  select count(*)::numeric into v_completed
  from public.shift_bookings sb
  where sb.completed_at >= p_since
    and sb.completed_at < p_until;

  select count(*)::numeric into v_published
  from public.shifts s
  where s.published_at >= p_since
    and s.published_at < p_until;

  select count(distinct sb.worker_id)::numeric into v_unique_workers
  from public.shift_bookings sb
  where sb.booked_at >= p_since
    and sb.booked_at < p_until;

  select count(distinct s.business_id)::numeric into v_unique_businesses
  from public.shifts s
  where s.published_at >= p_since
    and s.published_at < p_until;

  with viewed as (
    select
      ae.user_id,
      ae.shift_id,
      min(ae.occurred_at) as first_view_at
    from public.analytics_events ae
    where ae.event_name = 'shift_viewed'
      and ae.user_id is not null
      and ae.shift_id is not null
      and ae.occurred_at >= p_since
      and ae.occurred_at < p_until
    group by ae.user_id, ae.shift_id
  )
  select
    count(distinct v.user_id)::numeric,
    count(distinct case when exists (
      select 1
      from public.shift_bookings sb
      where sb.worker_id = v.user_id
        and sb.shift_id = v.shift_id
        and sb.booked_at >= v.first_view_at
        and sb.booked_at < p_until
    ) then v.user_id end)::numeric
  into v_viewers, v_viewer_bookers
  from viewed v;

  select
    count(*)::numeric,
    count(*) filter (where sb.confirmed_at is not null and sb.confirmed_at < p_until)::numeric,
    count(*) filter (where sb.checked_in_at is not null and sb.checked_in_at < p_until)::numeric,
    count(*) filter (where sb.completed_at is not null and sb.completed_at < p_until)::numeric
  into v_bookings, v_confirmed, v_checked_in, v_booking_completed
  from public.shift_bookings sb
  where sb.booked_at >= p_since
    and sb.booked_at < p_until;

  select
    count(*)::numeric,
    count(*) filter (where sb.status = 'no_show')::numeric
  into v_terminal_attendance, v_no_shows
  from public.shift_bookings sb
  join public.shifts s on s.id = sb.shift_id
  where s.starts_at >= p_since
    and s.starts_at < p_until
    and sb.status in ('completed', 'no_show');

  select
    count(*)::numeric,
    count(*) filter (where sb.is_late_cancellation)::numeric
  into v_worker_cancellations, v_late_cancellations
  from public.shift_bookings sb
  where sb.cancellation_source = 'worker'
    and sb.cancelled_at >= p_since
    and sb.cancelled_at < p_until;

  select coalesce(sum(s.slots_total), 0)::numeric into v_fill_slots
  from public.shifts s
  where s.published_at is not null
    and s.starts_at >= p_since
    and s.starts_at < p_until;

  select count(*)::numeric into v_fill_bookings
  from public.shift_bookings sb
  join public.shifts s on s.id = sb.shift_id
  where s.published_at is not null
    and s.starts_at >= p_since
    and s.starts_at < p_until
    and sb.status in ('booked', 'confirmed', 'checked_in', 'completed', 'no_show');

  with worker_counts as (
    select sb.worker_id, count(*) as booking_count
    from public.shift_bookings sb
    where sb.booked_at >= p_since
      and sb.booked_at < p_until
    group by sb.worker_id
  )
  select
    count(*)::numeric,
    count(*) filter (where wc.booking_count >= 2)::numeric
  into v_repeat_workers_den, v_repeat_workers_num
  from worker_counts wc;

  with business_counts as (
    select s.business_id, count(*) as published_count
    from public.shifts s
    where s.published_at >= p_since
      and s.published_at < p_until
    group by s.business_id
  )
  select
    count(*)::numeric,
    count(*) filter (where bc.published_count >= 2)::numeric
  into v_repeat_businesses_den, v_repeat_businesses_num
  from business_counts bc;

  return query
  select
    metrics.metric_name,
    metrics.numerator,
    metrics.denominator,
    metrics.value
  from (
    values
      (1, 'completed_worker_shifts'::text, v_completed, null::numeric, v_completed),
      (2, 'published_shifts', v_published, null::numeric, v_published),
      (3, 'unique_workers_booked', v_unique_workers, null::numeric, v_unique_workers),
      (4, 'unique_businesses_published', v_unique_businesses, null::numeric, v_unique_businesses),
      (5, 'viewer_to_booking_rate', v_viewer_bookers, v_viewers,
        case when v_viewers = 0 then 0::numeric else v_viewer_bookers / v_viewers end),
      (6, 'booking_to_confirmed_rate', v_confirmed, v_bookings,
        case when v_bookings = 0 then 0::numeric else v_confirmed / v_bookings end),
      (7, 'booking_to_checkin_rate', v_checked_in, v_bookings,
        case when v_bookings = 0 then 0::numeric else v_checked_in / v_bookings end),
      (8, 'booking_to_completed_rate', v_booking_completed, v_bookings,
        case when v_bookings = 0 then 0::numeric else v_booking_completed / v_bookings end),
      (9, 'no_show_rate', v_no_shows, v_terminal_attendance,
        case when v_terminal_attendance = 0 then 0::numeric else v_no_shows / v_terminal_attendance end),
      (10, 'late_cancellation_rate', v_late_cancellations, v_worker_cancellations,
        case when v_worker_cancellations = 0 then 0::numeric else v_late_cancellations / v_worker_cancellations end),
      (11, 'slot_fill_rate', v_fill_bookings, v_fill_slots,
        case when v_fill_slots = 0 then 0::numeric else v_fill_bookings / v_fill_slots end),
      (12, 'repeat_worker_rate', v_repeat_workers_num, v_repeat_workers_den,
        case when v_repeat_workers_den = 0 then 0::numeric else v_repeat_workers_num / v_repeat_workers_den end),
      (13, 'repeat_business_rate', v_repeat_businesses_num, v_repeat_businesses_den,
        case when v_repeat_businesses_den = 0 then 0::numeric else v_repeat_businesses_num / v_repeat_businesses_den end)
  ) as metrics(metric_order, metric_name, numerator, denominator, value)
  order by metrics.metric_order;
end;
$$;

revoke all on function public.require_analytics_admin() from public, anon, authenticated;

revoke all on function public.track_analytics_event(text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.track_analytics_event(text, uuid, uuid) to anon, authenticated;

revoke all on function public.get_beta_funnel(timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function public.get_beta_metrics(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.get_beta_funnel(timestamptz, timestamptz) to authenticated;
grant execute on function public.get_beta_metrics(timestamptz, timestamptz) to authenticated;
