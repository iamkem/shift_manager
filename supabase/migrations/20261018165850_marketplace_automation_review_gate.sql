-- Abuse containment without mandatory first-shift OTP.
-- An AFTER INSERT owner-membership trigger runs inside create_business() even for
-- clients calling the RPC directly (no browser/analytics instrumentation required).
-- High-risk *new* workplaces remain owned by their users but are not public.
-- Admin can review and restore through the existing trusted-AAL2 marketplace UI.
-- No retroactive change to legacy or currently quarantined workplaces.

-- Keep incident-linked disposable domains configurable (future domains can be added
-- by a DB administrator without a code deployment). Not exposed via PostgREST.
create table if not exists private.marketplace_abuse_email_domains (
  domain text primary key,
  reason text not null,
  created_at timestamptz not null default now(),
  constraint marketplace_abuse_email_domain_normalized
    check (domain = lower(trim(domain)) and domain like '%.%')
);
revoke all on table private.marketplace_abuse_email_domains from public, anon, authenticated;

insert into private.marketplace_abuse_email_domains (domain, reason)
values
  ('bbjbinin.mn', '2026-10-18 coordinated temporary-email signup incident'),
  ('manornewtech.org', '2026-10-18 coordinated temporary-email signup incident')
on conflict (domain) do nothing;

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
     or v_created_at < now() - interval '2 hours'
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
  else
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

drop trigger if exists review_new_business_on_abuse on public.business_members;
create trigger review_new_business_on_abuse
after insert on public.business_members
for each row
execute function private.review_new_business_on_abuse();

comment on function private.review_new_business_on_abuse() is
  'Hold newly created unverified workplaces from known abused email domains or a cross-account signup/Business burst; admin MFA review can restore.';

-- The rest of the marketplace already requires business.marketplace_status='active'
-- for worker discovery/booking and for save_business_shift_v2() publication.
