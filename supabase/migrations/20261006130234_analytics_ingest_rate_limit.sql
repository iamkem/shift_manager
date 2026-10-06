-- Bound public analytics ingestion so anonymous callers cannot flood or easily
-- poison validation data. Analytics remains best-effort for the client.
--
-- Limits are intentionally generous for shared cafe/school/workplace networks:
--   * 20 events / 10 minutes / analytics session
--   * 60 events / 10 minutes / authenticated account
--   * 120 events / 10 minutes / source IP
--
-- Only short-lived hashed rate keys are stored. No raw IP address is persisted.

create table if not exists private.analytics_ingest_rate_limits (
  scope text not null check (scope in ('session', 'user', 'ip')),
  key_hash bigint not null,
  bucket_start timestamptz not null,
  event_count integer not null check (event_count > 0),
  primary key (scope, key_hash, bucket_start)
);

revoke all on table private.analytics_ingest_rate_limits
from public, anon, authenticated;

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
set search_path = public, pg_catalog
as $$
declare
  v_user_id uuid := auth.uid();
  v_headers jsonb := coalesce(
    nullif(current_setting('request.headers', true), '')::jsonb,
    '{}'::jsonb
  );
  v_source_ip text := nullif(
    btrim(
      split_part(
        coalesce(
          v_headers ->> 'x-forwarded-for',
          v_headers ->> 'x-real-ip',
          ''
        ),
        ',',
        1
      )
    ),
    ''
  );
  v_bucket_start timestamptz :=
    date_trunc('hour', now())
    + floor(extract(minute from now()) / 10) * interval '10 minutes';
  v_count integer;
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
  ) and v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  -- Serialize and increment through UPSERT so concurrent requests cannot race
  -- past the fixed-window limits.
  insert into private.analytics_ingest_rate_limits (
    scope,
    key_hash,
    bucket_start,
    event_count
  )
  values (
    'session',
    hashtextextended('analytics-session:' || p_session_id::text, 0),
    v_bucket_start,
    1
  )
  on conflict (scope, key_hash, bucket_start)
  do update
    set event_count = private.analytics_ingest_rate_limits.event_count + 1
  returning event_count into v_count;

  if v_count > 20 then
    raise exception using errcode = 'P0001', message = 'ANALYTICS_RATE_LIMIT';
  end if;

  if v_user_id is not null then
    insert into private.analytics_ingest_rate_limits (
      scope,
      key_hash,
      bucket_start,
      event_count
    )
    values (
      'user',
      hashtextextended('analytics-user:' || v_user_id::text, 0),
      v_bucket_start,
      1
    )
    on conflict (scope, key_hash, bucket_start)
    do update
      set event_count = private.analytics_ingest_rate_limits.event_count + 1
    returning event_count into v_count;

    if v_count > 60 then
      raise exception using errcode = 'P0001', message = 'ANALYTICS_RATE_LIMIT';
    end if;
  end if;

  if v_source_ip is not null then
    insert into private.analytics_ingest_rate_limits (
      scope,
      key_hash,
      bucket_start,
      event_count
    )
    values (
      'ip',
      hashtextextended('analytics-ip:' || v_source_ip, 0),
      v_bucket_start,
      1
    )
    on conflict (scope, key_hash, bucket_start)
    do update
      set event_count = private.analytics_ingest_rate_limits.event_count + 1
    returning event_count into v_count;

    if v_count > 120 then
      raise exception using errcode = 'P0001', message = 'ANALYTICS_RATE_LIMIT';
    end if;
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
    v_user_id,
    p_shift_id,
    nullif(left(trim(coalesce(p_utm_source, '')), 120), ''),
    nullif(left(trim(coalesce(p_utm_medium, '')), 120), ''),
    nullif(left(trim(coalesce(p_utm_campaign, '')), 160), ''),
    nullif(left(trim(coalesce(p_utm_content, '')), 160), '')
  );
end;
$$;

revoke all on function public.track_analytics_event(
  text, uuid, uuid, text, text, text, text
) from public, anon, authenticated;

grant execute on function public.track_analytics_event(
  text, uuid, uuid, text, text, text, text
) to anon, authenticated;

do $$
declare
  v_job_id bigint;
begin
  for v_job_id in
    select jobid
    from cron.job
    where jobname = 'cleanup-analytics-ingest-rate-limits'
  loop
    perform cron.unschedule(v_job_id);
  end loop;

  perform cron.schedule(
    'cleanup-analytics-ingest-rate-limits',
    '17 * * * *',
    $job$
      delete from private.analytics_ingest_rate_limits
      where bucket_start < now() - interval '2 hours';
    $job$
  );
end;
$$;
