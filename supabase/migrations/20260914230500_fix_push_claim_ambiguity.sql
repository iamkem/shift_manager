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
  update public.push_jobs pj
  set status = 'cancelled',
      last_error = coalesce(pj.last_error, 'push expired'),
      updated_at = now()
  where pj.status in ('pending', 'retry')
    and pj.expires_at <= now();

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
