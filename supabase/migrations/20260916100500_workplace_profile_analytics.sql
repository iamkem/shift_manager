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
    'public_home_business_cta_clicked',
    'workplace_profile_viewed'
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
    'public_home_business_cta_clicked',
    'workplace_profile_viewed'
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
    'public_home_business_cta_clicked',
    'workplace_profile_viewed'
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
