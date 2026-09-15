alter table public.analytics_events
  drop constraint analytics_events_event_name_check;

alter table public.analytics_events
  add constraint analytics_events_event_name_check
  check (event_name in (
    'feed_viewed',
    'shift_viewed',
    'booking_cta_clicked',
    'public_home_viewed',
    'public_home_worker_cta_clicked',
    'public_home_business_cta_clicked'
  ));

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
  if p_event_name is null or p_event_name not in (
    'feed_viewed',
    'shift_viewed',
    'booking_cta_clicked',
    'public_home_viewed',
    'public_home_worker_cta_clicked',
    'public_home_business_cta_clicked'
  ) then
    raise exception using errcode = 'P0001', message = 'ANALYTICS_EVENT_INVALID';
  end if;

  if p_session_id is null then
    raise exception using errcode = 'P0001', message = 'ANALYTICS_EVENT_SHAPE_INVALID';
  end if;

  if p_event_name in (
    'feed_viewed',
    'public_home_viewed',
    'public_home_worker_cta_clicked',
    'public_home_business_cta_clicked'
  ) then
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

revoke all on function public.track_analytics_event(text, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.track_analytics_event(text, uuid, uuid)
  to anon, authenticated;

create or replace function public.get_public_home_funnel(
  p_since timestamptz,
  p_until timestamptz
)
returns table (
  step_name text,
  session_count integer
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
  with home_sessions as (
    select
      ae.session_id,
      min(ae.occurred_at) as first_home_at
    from public.analytics_events ae
    where ae.event_name = 'public_home_viewed'
      and ae.occurred_at >= p_since
      and ae.occurred_at < p_until
    group by ae.session_id
  ),
  step_counts as (
    select
      1 as step_order,
      'public_home_viewed'::text as step_name,
      count(*)::integer as session_count
    from home_sessions

    union all

    select
      2,
      'public_home_worker_cta_clicked',
      count(distinct ae.session_id)::integer
    from public.analytics_events ae
    join home_sessions hs on hs.session_id = ae.session_id
    where ae.event_name = 'public_home_worker_cta_clicked'
      and ae.occurred_at >= hs.first_home_at
      and ae.occurred_at < p_until

    union all

    select
      3,
      'public_home_business_cta_clicked',
      count(distinct ae.session_id)::integer
    from public.analytics_events ae
    join home_sessions hs on hs.session_id = ae.session_id
    where ae.event_name = 'public_home_business_cta_clicked'
      and ae.occurred_at >= hs.first_home_at
      and ae.occurred_at < p_until

    union all

    select
      4,
      'shift_viewed',
      count(distinct ae.session_id)::integer
    from public.analytics_events ae
    join home_sessions hs on hs.session_id = ae.session_id
    where ae.event_name = 'shift_viewed'
      and ae.occurred_at >= hs.first_home_at
      and ae.occurred_at < p_until

    union all

    select
      5,
      'booking_cta_clicked',
      count(distinct ae.session_id)::integer
    from public.analytics_events ae
    join home_sessions hs on hs.session_id = ae.session_id
    where ae.event_name = 'booking_cta_clicked'
      and ae.occurred_at >= hs.first_home_at
      and ae.occurred_at < p_until
  )
  select sc.step_name, sc.session_count
  from step_counts sc
  order by sc.step_order;
end;
$$;

revoke all on function public.get_public_home_funnel(timestamptz, timestamptz)
  from public, anon, authenticated;
grant execute on function public.get_public_home_funnel(timestamptz, timestamptz)
  to authenticated;
