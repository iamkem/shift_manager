-- Security audit hardening:
-- * reduce exposed legacy/internal RPC surface;
-- * bound push-subscription fan-out per authenticated account.

revoke all on function public.is_business_operator(uuid)
from public, anon, authenticated;

revoke all on function public.save_business_shift(
  uuid, uuid, public.job_type, text, text, timestamptz, timestamptz,
  integer, integer, text, text[], text[], boolean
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
  v_user_id uuid := auth.uid();
  v_subscription_id uuid;
  v_existing_user_id uuid;
  v_active_count integer := 0;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  if nullif(trim(coalesce(p_endpoint, '')), '') is null
    or nullif(trim(coalesce(p_p256dh, '')), '') is null
    or nullif(trim(coalesce(p_auth, '')), '') is null
    or char_length(trim(p_endpoint)) > 4096
    or char_length(trim(p_p256dh)) > 512
    or char_length(trim(p_auth)) > 256
    or (p_expiration_time is not null and p_expiration_time <= now()) then
    raise exception using errcode = 'P0001', message = 'PUSH_SUBSCRIPTION_INVALID';
  end if;

  -- Serialize new device registrations for one account so parallel requests
  -- cannot race past the per-account fan-out limit.
  perform pg_advisory_xact_lock(
    hashtextextended('shifthue-push-subscription:' || v_user_id::text, 0)
  );

  select ps.id, ps.user_id
  into v_subscription_id, v_existing_user_id
  from public.push_subscriptions ps
  where ps.endpoint = trim(p_endpoint)
  for update;

  if not found or v_existing_user_id is distinct from v_user_id then
    select count(*)::integer
    into v_active_count
    from public.push_subscriptions ps
    where ps.user_id = v_user_id
      and ps.disabled_at is null
      and (ps.expiration_time is null or ps.expiration_time > now());

    if v_active_count >= 10 then
      raise exception using errcode = 'P0001', message = 'PUSH_SUBSCRIPTION_LIMIT';
    end if;
  end if;

  if found then
    if v_existing_user_id is distinct from v_user_id then
      update public.push_jobs
      set status = 'cancelled',
          last_error = 'subscription rebound',
          updated_at = now()
      where subscription_id = v_subscription_id
        and status in ('pending', 'retry');
    end if;

    update public.push_subscriptions
    set user_id = v_user_id,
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
      v_user_id, trim(p_endpoint), trim(p_p256dh), trim(p_auth), p_expiration_time,
      now(), null, now()
    );
  end if;
end;
$$;

revoke all on function public.register_push_subscription(text, text, text, timestamptz)
from public, anon, authenticated;
grant execute on function public.register_push_subscription(text, text, text, timestamptz)
to authenticated;
