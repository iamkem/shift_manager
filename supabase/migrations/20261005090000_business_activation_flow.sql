-- Activation pass: creating a private workplace is not yet a marketplace commitment.
-- Phone verification remains required by the authoritative shift mutation RPC before a shift can be saved/published.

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

alter table public.analytics_events
  drop constraint if exists analytics_events_event_name_check;

alter table public.analytics_events
  add constraint analytics_events_event_name_check
  check (event_name in (
    'feed_viewed',
    'shift_viewed',
    'booking_cta_clicked',
    'public_home_viewed',
    'public_home_business_cta_clicked',
    'auth_signed_in',
    'business_onboarding_viewed',
    'business_create_started',
    'business_created',
    'business_shift_editor_viewed',
    'business_shift_published',
    'public_home_worker_cta_clicked',
    'workplace_profile_viewed'
  ));

create or replace function public.track_analytics_event(
  p_event_name text,
  p_session_id uuid,
  p_shift_id uuid default null,
  p_utm_source text default null,
  p_utm_medium text default null,
  p_utm_campaign text default null,
  p_utm_content text default null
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
    'public_home_business_cta_clicked',
    'auth_signed_in',
    'business_onboarding_viewed',
    'business_create_started',
    'business_created',
    'business_shift_editor_viewed',
    'business_shift_published',
    'public_home_worker_cta_clicked',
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
    'auth_signed_in',
    'business_onboarding_viewed',
    'business_create_started',
    'business_created',
    'business_shift_editor_viewed',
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
      select 1 from public.shifts s where s.id = p_shift_id
    ) then
      raise exception using errcode = 'P0001', message = 'SHIFT_NOT_FOUND';
    end if;
  end if;

  if p_event_name in (
    'auth_signed_in',
    'business_onboarding_viewed',
    'business_create_started',
    'business_created',
    'business_shift_editor_viewed',
    'business_shift_published'
  ) and auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  insert into public.analytics_events (
    event_name,
    session_id,
    user_id,
    shift_id,
    utm_source,
    utm_medium,
    utm_campaign,
    utm_content
  )
  values (
    p_event_name,
    p_session_id,
    auth.uid(),
    p_shift_id,
    nullif(left(trim(coalesce(p_utm_source, '')), 120), ''),
    nullif(left(trim(coalesce(p_utm_medium, '')), 120), ''),
    nullif(left(trim(coalesce(p_utm_campaign, '')), 160), ''),
    nullif(left(trim(coalesce(p_utm_content, '')), 160), '')
  );
end;
$$;

revoke all on function public.track_analytics_event(text, uuid, uuid, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.track_analytics_event(text, uuid, uuid, text, text, text, text)
  to anon, authenticated;


create or replace function public.get_business_validation_funnel(
  p_since timestamptz,
  p_until timestamptz
)
returns table (
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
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
    select distinct on (ae.session_id)
      ae.session_id,
      ae.occurred_at as first_home_at,
      ae.utm_source,
      ae.utm_medium,
      ae.utm_campaign,
      ae.utm_content
    from public.analytics_events ae
    where ae.event_name = 'public_home_viewed'
      and ae.occurred_at >= p_since
      and ae.occurred_at < p_until
    order by ae.session_id, ae.occurred_at asc
  ),
  steps as (
    select
      hs.session_id,
      hs.utm_source,
      hs.utm_medium,
      hs.utm_campaign,
      hs.utm_content,
      1 as step_order,
      'public_home_viewed'::text as step_name
    from home_sessions hs

    union all

    select distinct
      hs.session_id, hs.utm_source, hs.utm_medium, hs.utm_campaign, hs.utm_content,
      2, 'public_home_business_cta_clicked'
    from home_sessions hs
    join public.analytics_events ae on ae.session_id = hs.session_id
    where ae.event_name = 'public_home_business_cta_clicked'
      and ae.occurred_at >= hs.first_home_at
      and ae.occurred_at < p_until

    union all

    select distinct
      hs.session_id, hs.utm_source, hs.utm_medium, hs.utm_campaign, hs.utm_content,
      3, 'auth_signed_in'
    from home_sessions hs
    join public.analytics_events cta on cta.session_id = hs.session_id
      and cta.event_name = 'public_home_business_cta_clicked'
      and cta.occurred_at >= hs.first_home_at
    join public.analytics_events ae on ae.session_id = hs.session_id
      and ae.event_name = 'auth_signed_in'
      and ae.user_id is not null
      and ae.occurred_at >= cta.occurred_at
      and ae.occurred_at < p_until

    union all

    select distinct
      hs.session_id, hs.utm_source, hs.utm_medium, hs.utm_campaign, hs.utm_content,
      4, 'business_onboarding_viewed'
    from home_sessions hs
    join public.analytics_events cta on cta.session_id = hs.session_id
      and cta.event_name = 'public_home_business_cta_clicked'
      and cta.occurred_at >= hs.first_home_at
    join public.analytics_events ae on ae.session_id = hs.session_id
      and ae.event_name = 'business_onboarding_viewed'
      and ae.user_id is not null
      and ae.occurred_at >= cta.occurred_at
      and ae.occurred_at < p_until

    union all

    select distinct
      hs.session_id, hs.utm_source, hs.utm_medium, hs.utm_campaign, hs.utm_content,
      5, 'business_create_started'
    from home_sessions hs
    join public.analytics_events cta on cta.session_id = hs.session_id
      and cta.event_name = 'public_home_business_cta_clicked'
      and cta.occurred_at >= hs.first_home_at
    join public.analytics_events ae on ae.session_id = hs.session_id
      and ae.event_name = 'business_create_started'
      and ae.user_id is not null
      and ae.occurred_at >= cta.occurred_at
      and ae.occurred_at < p_until

    union all

    select distinct
      hs.session_id, hs.utm_source, hs.utm_medium, hs.utm_campaign, hs.utm_content,
      6, 'business_created'
    from home_sessions hs
    join public.analytics_events cta on cta.session_id = hs.session_id
      and cta.event_name = 'public_home_business_cta_clicked'
      and cta.occurred_at >= hs.first_home_at
    join public.analytics_events ae on ae.session_id = hs.session_id
      and ae.event_name = 'business_created'
      and ae.user_id is not null
      and ae.occurred_at >= cta.occurred_at
      and ae.occurred_at < p_until
    where exists (
      select 1
      from public.business_members bm
      join public.businesses b on b.id = bm.business_id
      where bm.user_id = ae.user_id
        and bm.member_role = 'owner'
        and b.created_at >= cta.occurred_at
        and b.created_at < p_until
    )

    union all

    select distinct
      hs.session_id, hs.utm_source, hs.utm_medium, hs.utm_campaign, hs.utm_content,
      7, 'business_shift_editor_viewed'
    from home_sessions hs
    join public.analytics_events cta on cta.session_id = hs.session_id
      and cta.event_name = 'public_home_business_cta_clicked'
      and cta.occurred_at >= hs.first_home_at
    join public.analytics_events ae on ae.session_id = hs.session_id
      and ae.event_name = 'business_shift_editor_viewed'
      and ae.user_id is not null
      and ae.occurred_at >= cta.occurred_at
      and ae.occurred_at < p_until

    union all

    select distinct
      hs.session_id, hs.utm_source, hs.utm_medium, hs.utm_campaign, hs.utm_content,
      8, 'business_shift_published'
    from home_sessions hs
    join public.analytics_events cta on cta.session_id = hs.session_id
      and cta.event_name = 'public_home_business_cta_clicked'
      and cta.occurred_at >= hs.first_home_at
    join public.analytics_events ae on ae.session_id = hs.session_id
      and ae.event_name = 'business_shift_published'
      and ae.user_id is not null
      and ae.shift_id is not null
      and ae.occurred_at >= cta.occurred_at
      and ae.occurred_at < p_until
    join public.shifts s on s.id = ae.shift_id
      and s.published_at is not null
      and s.published_at >= cta.occurred_at
      and s.published_at < p_until
    where exists (
      select 1
      from public.business_members bm
      where bm.business_id = s.business_id
        and bm.user_id = ae.user_id
        and bm.member_role in ('owner', 'manager')
    )
  )
  select
    st.utm_source,
    st.utm_medium,
    st.utm_campaign,
    st.utm_content,
    st.step_name,
    count(distinct st.session_id)::integer as session_count
  from steps st
  group by
    st.utm_source,
    st.utm_medium,
    st.utm_campaign,
    st.utm_content,
    st.step_order,
    st.step_name
  order by
    st.utm_campaign nulls first,
    st.utm_content nulls first,
    st.step_order;
end;
$$;

revoke all on function public.get_business_validation_funnel(timestamptz, timestamptz)
  from public, anon, authenticated;
grant execute on function public.get_business_validation_funnel(timestamptz, timestamptz)
  to authenticated;
