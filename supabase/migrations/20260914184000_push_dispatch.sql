create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

create table public.push_jobs (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null references public.notifications(id) on delete cascade,
  subscription_id uuid not null references public.push_subscriptions(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'retry', 'sent', 'failed', 'cancelled')),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  next_attempt_at timestamptz not null default now(),
  last_error text,
  sent_at timestamptz,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (notification_id, subscription_id)
);

create index push_jobs_due_idx
  on public.push_jobs (next_attempt_at, created_at)
  where status in ('pending', 'retry');

alter table public.push_jobs enable row level security;
revoke all on table public.push_jobs from anon, authenticated;

create or replace function public.create_user_notification(
  p_user_id uuid,
  p_event_type text,
  p_title text,
  p_body text,
  p_action_url text,
  p_importance text,
  p_dedupe_key text,
  p_business_id uuid default null,
  p_shift_id uuid default null,
  p_booking_id uuid default null,
  p_push_expires_at timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_created boolean := false;
begin
  if p_user_id is null or not exists (select 1 from public.users where id = p_user_id) then
    raise exception using errcode = 'P0001', message = 'NOTIFICATION_RECIPIENT_INVALID';
  end if;

  if p_action_url is null or p_action_url !~ '^/[^/]' then
    raise exception using errcode = 'P0001', message = 'NOTIFICATION_ACTION_URL_INVALID';
  end if;

  insert into public.notifications (
    user_id, event_type, title, body, action_url, importance,
    business_id, shift_id, booking_id, dedupe_key
  ) values (
    p_user_id, p_event_type, p_title, p_body, p_action_url, p_importance,
    p_business_id, p_shift_id, p_booking_id, p_dedupe_key
  )
  on conflict (user_id, dedupe_key) do nothing
  returning id into v_id;

  if v_id is not null then
    v_created := true;
  else
    select id into v_id
    from public.notifications
    where user_id = p_user_id and dedupe_key = p_dedupe_key;
  end if;

  if v_created and p_importance = 'important' then
    insert into public.push_jobs (notification_id, subscription_id, expires_at)
    select v_id, ps.id, coalesce(p_push_expires_at, now() + interval '24 hours')
    from public.push_subscriptions ps
    where ps.user_id = p_user_id
      and ps.disabled_at is null
      and (ps.expiration_time is null or ps.expiration_time > now())
    on conflict (notification_id, subscription_id) do nothing;
  end if;

  return v_id;
end;
$$;

revoke all on function public.create_user_notification(
  uuid, text, text, text, text, text, text, uuid, uuid, uuid, timestamptz
) from public, anon, authenticated;

create or replace function public.register_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_expiration_time timestamptz default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_subscription_id uuid;
  v_existing_user_id uuid;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  if nullif(trim(coalesce(p_endpoint, '')), '') is null
    or nullif(trim(coalesce(p_p256dh, '')), '') is null
    or nullif(trim(coalesce(p_auth, '')), '') is null then
    raise exception using errcode = 'P0001', message = 'PUSH_SUBSCRIPTION_INVALID';
  end if;

  select ps.id, ps.user_id
  into v_subscription_id, v_existing_user_id
  from public.push_subscriptions ps
  where ps.endpoint = trim(p_endpoint)
  for update;

  if found then
    if v_existing_user_id is distinct from auth.uid() then
      update public.push_jobs
      set status = 'cancelled',
          last_error = 'subscription rebound',
          updated_at = now()
      where subscription_id = v_subscription_id
        and status in ('pending', 'retry');
    end if;

    update public.push_subscriptions
    set user_id = auth.uid(),
        p256dh = trim(p_p256dh),
        auth = trim(p_auth),
        expiration_time = p_expiration_time,
        last_seen_at = now(),
        disabled_at = null,
        updated_at = now()
    where id = v_subscription_id;
  else
    insert into public.push_subscriptions (
      user_id, endpoint, p256dh, auth, expiration_time,
      last_seen_at, disabled_at, updated_at
    ) values (
      auth.uid(), trim(p_endpoint), trim(p_p256dh), trim(p_auth), p_expiration_time,
      now(), null, now()
    );
  end if;
end;
$$;

create or replace function public.disable_push_subscription(p_endpoint text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_subscription_id uuid;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  update public.push_subscriptions
  set disabled_at = coalesce(disabled_at, now()),
      updated_at = now()
  where endpoint = p_endpoint
    and user_id = auth.uid()
  returning id into v_subscription_id;

  if v_subscription_id is not null then
    update public.push_jobs
    set status = 'cancelled',
        last_error = 'subscription disabled',
        updated_at = now()
    where subscription_id = v_subscription_id
      and status in ('pending', 'retry');
  end if;
end;
$$;

revoke all on function public.register_push_subscription(text, text, text, timestamptz) from public, anon, authenticated;
revoke all on function public.disable_push_subscription(text) from public, anon, authenticated;
grant execute on function public.register_push_subscription(text, text, text, timestamptz) to authenticated;
grant execute on function public.disable_push_subscription(text) to authenticated;

create or replace function public.claim_due_push_jobs(p_limit integer default 50)
returns table (
  job_id uuid,
  notification_id uuid,
  subscription_id uuid,
  attempt_count integer,
  expires_at timestamptz,
  title text,
  body text,
  action_url text,
  endpoint text,
  p256dh text,
  auth text
)
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.push_jobs
  set status = 'cancelled',
      last_error = coalesce(last_error, 'push expired'),
      updated_at = now()
  where status in ('pending', 'retry')
    and expires_at <= now();

  update public.push_jobs pj
  set status = 'cancelled',
      last_error = coalesce(pj.last_error, 'subscription unavailable'),
      updated_at = now()
  from public.push_subscriptions ps
  where ps.id = pj.subscription_id
    and pj.status in ('pending', 'retry')
    and (
      ps.disabled_at is not null
      or (ps.expiration_time is not null and ps.expiration_time <= now())
    );

  return query
  with due as (
    select pj.id
    from public.push_jobs pj
    join public.notifications n on n.id = pj.notification_id
    join public.push_subscriptions ps on ps.id = pj.subscription_id
    where pj.status in ('pending', 'retry')
      and pj.next_attempt_at <= now()
      and pj.expires_at > now()
      and ps.disabled_at is null
      and (ps.expiration_time is null or ps.expiration_time > now())
      and ps.user_id = n.user_id
    order by pj.next_attempt_at, pj.created_at
    for update of pj skip locked
    limit greatest(1, least(coalesce(p_limit, 50), 100))
  ), claimed as (
    update public.push_jobs pj
    set status = 'retry',
        attempt_count = pj.attempt_count + 1,
        next_attempt_at = now() + interval '2 minutes',
        updated_at = now()
    from due
    where pj.id = due.id
    returning pj.*
  )
  select
    c.id,
    c.notification_id,
    c.subscription_id,
    c.attempt_count,
    c.expires_at,
    n.title,
    n.body,
    n.action_url,
    ps.endpoint,
    ps.p256dh,
    ps.auth
  from claimed c
  join public.notifications n on n.id = c.notification_id
  join public.push_subscriptions ps on ps.id = c.subscription_id
  where ps.disabled_at is null
    and (ps.expiration_time is null or ps.expiration_time > now())
    and ps.user_id = n.user_id;
end;
$$;

revoke all on function public.claim_due_push_jobs(integer) from public, anon, authenticated;
grant execute on function public.claim_due_push_jobs(integer) to service_role;

create or replace function public.record_push_job_result(
  p_job_id uuid,
  p_outcome text,
  p_error text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.push_jobs%rowtype;
  v_next_attempt_at timestamptz;
  v_error text := case
    when p_error is null then null
    else left(p_error, least(500, length(p_error)))
  end;
begin
  if p_outcome not in ('sent', 'gone', 'transient', 'permanent') then
    raise exception using errcode = 'P0001', message = 'PUSH_OUTCOME_INVALID';
  end if;

  select * into v_job
  from public.push_jobs
  where id = p_job_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'PUSH_JOB_NOT_FOUND';
  end if;

  if v_job.status in ('sent', 'failed', 'cancelled') then
    return;
  end if;

  if p_outcome = 'sent' then
    update public.push_jobs
    set status = 'sent', sent_at = now(), last_error = null, updated_at = now()
    where id = p_job_id;
    return;
  end if;

  if p_outcome = 'gone' then
    update public.push_subscriptions
    set disabled_at = coalesce(disabled_at, now()), updated_at = now()
    where id = v_job.subscription_id;

    update public.push_jobs
    set status = 'cancelled',
        last_error = coalesce(v_error, 'subscription gone'),
        updated_at = now()
    where subscription_id = v_job.subscription_id
      and status in ('pending', 'retry');
    return;
  end if;

  if p_outcome = 'permanent' then
    update public.push_jobs
    set status = 'failed', last_error = v_error, updated_at = now()
    where id = p_job_id;
    return;
  end if;

  v_next_attempt_at := now() + case
    when v_job.attempt_count <= 1 then interval '1 minute'
    when v_job.attempt_count = 2 then interval '5 minutes'
    when v_job.attempt_count = 3 then interval '15 minutes'
    else interval '60 minutes'
  end;

  if v_job.expires_at <= v_next_attempt_at then
    update public.push_jobs
    set status = 'cancelled',
        last_error = coalesce(v_error, 'retry would expire'),
        updated_at = now()
    where id = p_job_id;
  else
    update public.push_jobs
    set status = 'retry',
        next_attempt_at = v_next_attempt_at,
        last_error = v_error,
        updated_at = now()
    where id = p_job_id;
  end if;
end;
$$;

revoke all on function public.record_push_job_result(uuid, text, text) from public, anon, authenticated;
grant execute on function public.record_push_job_result(uuid, text, text) to service_role;

create or replace function public.request_push_dispatch()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_secret text;
begin
  select decrypted_secret
  into v_secret
  from vault.decrypted_secrets
  where name = 'push_dispatch_secret'
  order by created_at desc
  limit 1;

  if nullif(v_secret, '') is null then
    return;
  end if;

  perform net.http_post(
    url := 'https://svzywsimibnedhamyhaq.supabase.co/functions/v1/dispatch-web-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-push-dispatch-secret', v_secret
    ),
    body := '{}'::jsonb
  );
end;
$$;

revoke all on function public.request_push_dispatch()
from public, anon, authenticated;

create or replace function public.enqueue_push_dispatch()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.request_push_dispatch();
  return null;
end;
$$;

revoke all on function public.enqueue_push_dispatch()
from public, anon, authenticated;

drop trigger if exists enqueue_push_dispatch on public.push_jobs;

create trigger enqueue_push_dispatch
after insert on public.push_jobs
for each statement
execute function public.enqueue_push_dispatch();

do $$
declare
  v_job_id bigint;
begin
  for v_job_id in
    select jobid
    from cron.job
    where jobname = 'dispatch-pending-web-push'
  loop
    perform cron.unschedule(v_job_id);
  end loop;

  perform cron.schedule(
    'dispatch-pending-web-push',
    '* * * * *',
    $job$
      select public.request_push_dispatch();
    $job$
  );
end;
$$;
