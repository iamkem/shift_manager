-- Fix account-aging evasion: a confirmed account on a domain already linked
-- to abuse cannot gain publication permission simply by waiting >2 hours.
-- Healthy-domain velocity screening remains restricted to newly created accounts.
-- Replace function in place; no trigger recreation or historical mutation needed.

create or replace function private.review_new_business_on_abuse()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $$
declare
  v_created_at timestamptz;
  v_business_created_at timestamptz;
  v_email_domain text;
  v_phone_verified boolean;
  v_email_verified boolean;
  v_business_verified boolean;
  v_marketplace_status text;
  v_known_abuse_domain boolean := false;
  v_recent_accounts integer := 0;
  v_recent_businesses integer := 0;
  v_case_id uuid;
  v_reason text;
begin
  if new.member_role <> 'owner' then
    return new;
  end if;

  -- A staff/manager invitation does not trigger the gate.
  -- Only a fresh account linking a freshly created workplace is evaluated.
  select au.created_at, lower(split_part(coalesce(au.email, ''), '@', 2)),
         au.phone_confirmed_at is not null and nullif(au.phone, '') is not null,
         au.email_confirmed_at is not null
  into v_created_at, v_email_domain, v_phone_verified, v_email_verified
  from auth.users au
  where au.id = new.user_id;

  select b.created_at, b.is_verified, b.marketplace_status
  into v_business_created_at, v_business_verified, v_marketplace_status
  from public.businesses b
  where b.id = new.business_id;

  if v_created_at is null
     or v_business_created_at is null
     or coalesce(v_phone_verified, false)
     or not coalesce(v_email_verified, false)
     or coalesce(v_business_verified, false)
     or v_marketplace_status <> 'active'
     or v_business_created_at < now() - interval '5 minutes' then
    return new;
  end if;

  -- Serialize checks across *different* new accounts: a per-user lock alone
  -- cannot prevent 35 users from each creating one Business and two shifts.
  perform pg_advisory_xact_lock(
    hashtextextended('shifthue-cross-account-business-review', 0)
  );

  select exists (
    select 1 from private.marketplace_abuse_email_domains d
    where d.domain = v_email_domain
  ) into v_known_abuse_domain;

  if v_known_abuse_domain then
    v_reason := 'previously_abused_email_domain';
  elsif v_created_at >= now() - interval '2 hours' then
    select count(*)::integer
    into v_recent_accounts
    from auth.users au
    where au.created_at >= now() - interval '10 minutes';

    select count(*)::integer
    into v_recent_businesses
    from public.businesses b
    where b.created_at >= now() - interval '10 minutes';

    -- Requires TWO signals, so a normal isolated new Business does not need
    -- to provide phone OTP. The owner insertion itself counts in Businesses.
    if v_recent_accounts >= 5 and v_recent_businesses >= 4 then
      v_reason := 'cross_account_signup_business_burst';
    end if;
  end if;

  if v_reason is null then
    return new;
  end if;

  update public.businesses b
  set marketplace_status = 'restricted',
      updated_at = now()
  where b.id = new.business_id
    and b.marketplace_status = 'active';

  if not found then
    return new;
  end if;

  -- The existing review-case list and admin restore flow are authoritative.
  -- Keep all evidence server-side; do not expose email/IP in a public status.
  v_case_id := public.ensure_business_marketplace_admin_case(
    new.business_id, new.user_id
  );

  insert into public.business_verification_events (
    case_id, actor_id, event_type, payload
  )
  values (
    v_case_id,
    null,
    'marketplace_restricted',
    jsonb_build_object(
      'source', 'automated_abuse_review',
      'reason', v_reason,
      'accountCount10m', v_recent_accounts,
      'businessCount10m', v_recent_businesses,
      'previousStatus', 'active',
      'newStatus', 'restricted'
    )
  );

  return new;
end;
$$;


revoke all on function private.review_new_business_on_abuse()
  from public, anon, authenticated;
