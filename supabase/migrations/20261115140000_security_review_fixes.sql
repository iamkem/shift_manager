-- Review fixes for the low-trust hold. Append-only: earlier migrations stay
-- as written and these replacements are what a fresh database ends on.
--
-- A publish that newly holds a shop saves the shift as a draft and commits.
-- Raising in that same transaction would roll the hold back.
-- Phone OTP clears only shared-IP and missing-session holds. Report holds and
-- abuse restrictions stay until restore_business_marketplace.

create table if not exists private.marketplace_holds (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  reason text not null,
  created_at timestamptz not null default pg_catalog.now(),
  cleared_at timestamptz,
  cleared_by uuid
);
create unique index if not exists marketplace_holds_open_reason_idx
  on private.marketplace_holds (business_id, reason)
  where cleared_at is null;
create index if not exists marketplace_holds_business_open_idx
  on private.marketplace_holds (business_id)
  where cleared_at is null;
revoke all on table private.marketplace_holds from public, anon, authenticated;

create table if not exists private.marketplace_ip_hold_exemptions (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  released_at timestamptz not null default pg_catalog.now(),
  released_by uuid
);
revoke all on table private.marketplace_ip_hold_exemptions from public, anon, authenticated;

alter table public.reports add column if not exists reporter_ip_hash text;

alter table private.security_telegram_outbox
  add column if not exists next_attempt_at timestamptz;
update private.security_telegram_outbox
set next_attempt_at = pg_catalog.now()
where next_attempt_at is null;
alter table private.security_telegram_outbox
  alter column next_attempt_at set default pg_catalog.now();
alter table private.security_telegram_outbox
  alter column next_attempt_at set not null;

alter table public.security_alerts drop constraint if exists security_alerts_kind_check;
alter table public.security_alerts add constraint security_alerts_kind_check
  check (kind in (
    'account_creation_spike',
    'business_creation_spike',
    'shift_creation_spike',
    'single_account_business_spike',
    'single_account_shift_spike',
    'admin_mfa_anomaly',
    'signup_ip_spike',
    'disposable_domain_signup_spike',
    'young_account_business_spike',
    'marketplace_automatic_hold',
    'verified_profile_changed',
    'listing_safety_report',
    'listing_report_cluster',
    'review_queue_aging',
    'outbox_delivery_stuck',
    'push_failure_rate',
    'dispatch_auth_failures',
    'daily_security_digest',
    'support_request_spike'
  ));

-- Historical shops join the 7-day IP window when a session IP still exists.
-- Rows with a null IP do not form a cluster. Shops created before any session
-- row existed stay outside the shared-IP count until a new signal is written.
insert into private.business_creation_signals (business_id, owner_id, session_ip, created_at)
select b.id,
       bm.user_id,
       (
         select s.ip
         from auth.sessions s
         where s.user_id = bm.user_id
           and s.ip is not null
         order by s.created_at asc
         limit 1
       ),
       b.created_at
from public.businesses b
join public.business_members bm
  on bm.business_id = b.id
 and bm.member_role = 'owner'
on conflict (business_id) do nothing;

create or replace function private.session_ip_owner_counts(p_user_id uuid)
returns table(exact_others integer, prefix_others integer)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_ip inet;
  v_lock_key text;
begin
  v_ip := private.current_session_ip();
  v_lock_key := case
    when v_ip is null then 'none'
    when pg_catalog.family(v_ip) = 4 then pg_catalog.set_masklen(v_ip, 24)::text
    else pg_catalog.set_masklen(v_ip, 64)::text
  end;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('shifthue-ip:' || v_lock_key, 0)
  );

  exact_others := 0;
  prefix_others := 0;

  if v_ip is null then
    return next;
    return;
  end if;

  select count(distinct s.owner_id)::integer
  into exact_others
  from private.business_creation_signals s
  where s.session_ip = v_ip
    and s.owner_id <> p_user_id
    and s.created_at >= pg_catalog.now() - interval '7 days';

  if pg_catalog.family(v_ip) = 4 then
    select count(distinct s.owner_id)::integer
    into prefix_others
    from private.business_creation_signals s
    where s.owner_id <> p_user_id
      and s.created_at >= pg_catalog.now() - interval '7 days'
      and s.session_ip is not null
      and pg_catalog.family(s.session_ip) = 4
      and pg_catalog.set_masklen(s.session_ip, 24) = pg_catalog.set_masklen(v_ip, 24);
  end if;

  return next;
end;
$$;

revoke all on function private.session_ip_owner_counts(uuid) from public, anon, authenticated;

create or replace function private.decide_new_business_status(p_user_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_exact integer := 0;
  v_prefix integer := 0;
  v_phone boolean := false;
begin
  v_phone := private.owner_phone_verified(p_user_id);

  -- A missing session or gateway IP is not treated as a clean network.
  -- Phone OTP is the fast path out of that hold.
  if not v_phone and private.current_session_ip() is null then
    return 'pending_review';
  end if;

  select c.exact_others, c.prefix_others
  into v_exact, v_prefix
  from private.session_ip_owner_counts(p_user_id) c;

  if coalesce(v_exact, 0) >= 5 then
    raise exception using errcode = 'P0001', message = 'BUSINESS_CREATION_RATE_LIMIT';
  end if;

  if v_phone or (coalesce(v_exact, 0) = 0 and coalesce(v_prefix, 0) < 8) then
    return 'active';
  end if;

  return 'pending_review';
end;
$$;

revoke all on function private.decide_new_business_status(uuid) from public, anon, authenticated;

create or replace function private.marketplace_hold_reason(p_user_id uuid)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_exact integer := 0;
  v_prefix integer := 0;
begin
  if private.current_session_ip() is null then
    return 'missing_session_signal';
  end if;

  select c.exact_others, c.prefix_others
  into v_exact, v_prefix
  from private.session_ip_owner_counts(p_user_id) c;

  if coalesce(v_exact, 0) >= 1 or coalesce(v_prefix, 0) >= 8 then
    return 'shared_session_ip';
  end if;

  return 'missing_session_signal';
end;
$$;

revoke all on function private.marketplace_hold_reason(uuid) from public, anon, authenticated;

create or replace function private.open_marketplace_review_hold(
  p_business_id uuid,
  p_owner_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_previous text;
  v_case_id uuid;
begin
  select b.marketplace_status
  into v_previous
  from public.businesses b
  where b.id = p_business_id
  for update;

  if v_previous is null or v_previous = 'restricted' then
    return;
  end if;

  if not exists (
    select 1
    from private.marketplace_holds h
    where h.business_id = p_business_id
      and h.reason = p_reason
      and h.cleared_at is null
  ) then
    insert into private.marketplace_holds (business_id, reason)
    values (p_business_id, p_reason);
  end if;

  if v_previous is distinct from 'pending_review' then
    update public.businesses
    set marketplace_status = 'pending_review',
        updated_at = pg_catalog.now()
    where id = p_business_id;

    v_case_id := public.ensure_business_marketplace_admin_case(p_business_id, p_owner_id);

    insert into public.business_verification_events (case_id, actor_id, event_type, payload)
    values (
      v_case_id,
      null,
      'marketplace_pending_review',
      pg_catalog.jsonb_build_object(
        'source', 'automated_abuse_review',
        'reason', p_reason,
        'previousStatus', v_previous,
        'newStatus', 'pending_review'
      )
    );
  else
    v_case_id := public.ensure_business_marketplace_admin_case(p_business_id, p_owner_id);
  end if;

  perform public.record_security_alert(
    'marketplace_automatic_hold',
    'critical',
    'marketplace_automatic_hold:' || p_business_id::text || ':' || p_reason,
    1,
    1,
    10,
    p_owner_id,
    pg_catalog.jsonb_build_object('reason', p_reason, 'status', 'pending_review'),
    'Cảnh báo: nơi làm việc đang chờ duyệt',
    'Một nơi làm việc vừa bị giữ để duyệt. Mở trang quản trị để xem.'
  );
end;
$$;

revoke all on function private.open_marketplace_review_hold(uuid, uuid, text) from public, anon, authenticated;

create or replace function private.release_automatic_marketplace_holds(
  p_business_id uuid,
  p_actor uuid
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_case_id uuid;
begin
  select b.marketplace_status
  into v_status
  from public.businesses b
  where b.id = p_business_id
  for update;

  if v_status is null or v_status = 'restricted' then
    return v_status;
  end if;

  update private.marketplace_holds h
  set cleared_at = pg_catalog.now(),
      cleared_by = p_actor
  where h.business_id = p_business_id
    and h.cleared_at is null
    and h.reason in (
      'shared_session_ip',
      'shared_session_ip_on_publish',
      'missing_session_signal'
    );

  if v_status = 'pending_review'
     and not exists (
       select 1
       from private.marketplace_holds h
       where h.business_id = p_business_id
         and h.cleared_at is null
     ) then
    update public.businesses
    set marketplace_status = 'active',
        updated_at = pg_catalog.now()
    where id = p_business_id;

    v_case_id := public.ensure_business_marketplace_admin_case(p_business_id, p_actor);
    insert into public.business_verification_events (case_id, actor_id, event_type, payload)
    values (
      v_case_id,
      p_actor,
      'marketplace_phone_approved',
      pg_catalog.jsonb_build_object('previousStatus', 'pending_review', 'newStatus', 'active')
    );
    return 'active';
  end if;

  return v_status;
end;
$$;

revoke all on function private.release_automatic_marketplace_holds(uuid, uuid) from public, anon, authenticated;

create or replace function private.refresh_marketplace_status_for_publish(
  p_business_id uuid,
  p_user_id uuid
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_exact integer := 0;
  v_prefix integer := 0;
  v_exempt boolean := false;
begin
  select b.marketplace_status
  into v_status
  from public.businesses b
  where b.id = p_business_id
  for update;

  if v_status = 'restricted' then
    return v_status;
  end if;

  select exists (
    select 1
    from private.marketplace_ip_hold_exemptions e
    where e.business_id = p_business_id
  ) into v_exempt;

  -- A restore exemption is permanent. It skips the exact-IP cap and the
  -- missing-session hold, and a later publish does not open a new IP hold.
  if v_exempt then
    if private.owner_phone_verified(p_user_id) then
      return private.release_automatic_marketplace_holds(p_business_id, p_user_id);
    end if;
    return v_status;
  end if;

  if private.current_session_ip() is null and not private.owner_phone_verified(p_user_id) then
    if v_status is distinct from 'pending_review' then
      perform private.open_marketplace_review_hold(p_business_id, p_user_id, 'missing_session_signal');
    end if;
    return 'pending_review';
  end if;

  select c.exact_others, c.prefix_others
  into v_exact, v_prefix
  from private.session_ip_owner_counts(p_user_id) c;

  if coalesce(v_exact, 0) >= 5 then
    raise exception using errcode = 'P0001', message = 'SHIFT_PUBLISH_IP_RATE_LIMIT';
  end if;

  if private.owner_phone_verified(p_user_id) then
    return private.release_automatic_marketplace_holds(p_business_id, p_user_id);
  end if;

  if coalesce(v_exact, 0) >= 1 or coalesce(v_prefix, 0) >= 8 then
    if v_status is distinct from 'pending_review' then
      perform private.open_marketplace_review_hold(p_business_id, p_user_id, 'shared_session_ip_on_publish');
    end if;
    return 'pending_review';
  end if;

  return coalesce(v_status, 'active');
end;
$$;

revoke all on function private.refresh_marketplace_status_for_publish(uuid, uuid) from public, anon, authenticated;

create or replace function private.approve_owned_businesses_on_phone_verification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_business_id uuid;
begin
  if new.phone_confirmed_at is null or nullif(new.phone, '') is null then
    return new;
  end if;

  if old.phone_confirmed_at is not null and old.phone is not distinct from new.phone then
    return new;
  end if;

  for v_business_id in
    select b.id
    from public.businesses b
    join public.business_members bm on bm.business_id = b.id
    where bm.user_id = new.id
      and bm.member_role = 'owner'
      and b.marketplace_status = 'pending_review'
    for update of b
  loop
    perform private.release_automatic_marketplace_holds(v_business_id, new.id);
  end loop;

  return new;
end;
$$;

revoke all on function private.approve_owned_businesses_on_phone_verification() from public, anon, authenticated;

-- An admin restore clears every open hold and stops a later publish from
-- putting the same shop back into an IP hold.
create or replace function public.restore_business_marketplace(
  p_business_id uuid,
  p_note text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_user_id uuid := auth.uid();
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_previous_status text;
  v_case_id uuid;
begin
  perform public.require_verification_admin_aal2();

  if v_note is null then
    raise exception using errcode = 'P0001', message = 'MARKETPLACE_NOTE_REQUIRED';
  end if;

  select b.marketplace_status
  into v_previous_status
  from public.businesses b
  where b.id = p_business_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'BUSINESS_NOT_FOUND';
  end if;

  update private.marketplace_holds h
  set cleared_at = now(),
      cleared_by = v_user_id
  where h.business_id = p_business_id
    and h.cleared_at is null;

  insert into private.marketplace_ip_hold_exemptions (business_id, released_at, released_by)
  values (p_business_id, now(), v_user_id)
  on conflict (business_id) do update
  set released_at = excluded.released_at,
      released_by = excluded.released_by;

  if v_previous_status = 'active' then
    return;
  end if;

  v_case_id := public.ensure_business_marketplace_admin_case(p_business_id, v_user_id);

  update public.businesses
  set marketplace_status = 'active',
      updated_at = now()
  where id = p_business_id;

  insert into public.business_verification_events (case_id, actor_id, event_type, payload)
  values (
    v_case_id,
    v_user_id,
    'marketplace_restored',
    jsonb_build_object(
      'note', v_note,
      'previousStatus', v_previous_status,
      'newStatus', 'active'
    )
  );
end;
$$;

revoke all on function public.restore_business_marketplace(uuid, text) from public, anon, authenticated;
grant execute on function public.restore_business_marketplace(uuid, text) to authenticated;

-- The users self-update policy is removed so a future UPDATE grant cannot
-- let an account change its own role.
drop policy if exists "users_update_self" on public.users;

create or replace function public.create_business(
  p_name text,
  p_address text,
  p_contact_name text,
  p_contact_phone text
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_user_id uuid := auth.uid();
  v_business_id uuid;
  v_phone_verified boolean := false;
  v_owned_business_count integer := 0;
  v_recent_business_count integer := 0;
  v_daily_business_count integer := 0;
  v_marketplace_status text;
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

  -- Serialize Business mutations for one account so parallel requests cannot race past limits.
  perform pg_advisory_xact_lock(
    hashtextextended('shifthue-business-mutation:' || v_user_id::text, 0)
  );

  select exists (
    select 1
    from auth.users au
    where au.id = v_user_id
      and nullif(au.phone, '') is not null
      and au.phone_confirmed_at is not null
  ) into v_phone_verified;

  select count(*)::integer
  into v_owned_business_count
  from public.business_members bm
  where bm.user_id = v_user_id
    and bm.member_role = 'owner';

  if not v_phone_verified and v_owned_business_count >= 1 then
    raise exception using errcode = 'P0001', message = 'ADDITIONAL_BUSINESS_PHONE_REQUIRED';
  end if;

  if v_owned_business_count >= 20 then
    raise exception using errcode = 'P0001', message = 'BUSINESS_ACCOUNT_LIMIT';
  end if;

  select count(*)::integer
  into v_recent_business_count
  from public.businesses b
  join public.business_members bm on bm.business_id = b.id
  where bm.user_id = v_user_id
    and bm.member_role = 'owner'
    and b.created_at >= now() - interval '1 hour';

  select count(*)::integer
  into v_daily_business_count
  from public.businesses b
  join public.business_members bm on bm.business_id = b.id
  where bm.user_id = v_user_id
    and bm.member_role = 'owner'
    and b.created_at >= now() - interval '24 hours';

  if v_recent_business_count >= 3 or v_daily_business_count >= 10 then
    raise exception using errcode = 'P0001', message = 'BUSINESS_CREATION_RATE_LIMIT';
  end if;

  -- Phone-verified owners and a clean session IP stay active.
  -- Shared IPs are held (pending_review). The exact-IP hard cap raises above.
  v_marketplace_status := private.decide_new_business_status(v_user_id);

  insert into public.businesses (
    name,
    is_verified,
    address,
    contact_name,
    contact_phone,
    marketplace_status
  )
  values (
    trim(p_name),
    false,
    trim(p_address),
    trim(p_contact_name),
    trim(p_contact_phone),
    v_marketplace_status
  )
  returning id into v_business_id;

  insert into public.business_members (business_id, user_id, member_role)
  values (v_business_id, v_user_id, 'owner');

  perform private.record_business_creation_signal(v_business_id, v_user_id);

  if v_marketplace_status = 'pending_review' then
    perform private.open_marketplace_review_hold(v_business_id, v_user_id, private.marketplace_hold_reason(v_user_id));
  end if;

  return v_business_id;
end;
$$;

revoke all on function public.create_business(text, text, text, text) from public, anon, authenticated;
grant execute on function public.create_business(text, text, text, text) to authenticated;

create or replace function public.save_business_shift_v2(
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
  p_latitude double precision,
  p_longitude double precision,
  p_location_note text,
  p_requirements text[],
  p_benefits text[],
  p_publish boolean
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_user_id uuid := auth.uid();
  v_member_role text;
  v_business_verified boolean;
  v_marketplace_status text;
  v_status_before_publish text;
  v_phone_verified boolean := false;
  v_existing public.shifts%rowtype;
  v_updated public.shifts%rowtype;
  v_booking public.shift_bookings%rowtype;
  v_occupied integer := 0;
  v_open_future_count integer := 0;
  v_account_open_future_count integer := 0;
  v_recent_shift_count integer := 0;
  v_daily_shift_count integer := 0;
  v_next_status public.shift_status;
  v_shift_id uuid;
  v_material_changed boolean := false;
  v_was_open boolean := false;
  v_location_note text := nullif(trim(coalesce(p_location_note, '')), '');
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  -- Serialize mutations made by one account so concurrent requests cannot race the account limits.
  perform pg_advisory_xact_lock(
    hashtextextended('shifthue-business-mutation:' || v_user_id::text, 0)
  );

  select bm.member_role, b.is_verified, b.marketplace_status
  into v_member_role, v_business_verified, v_marketplace_status
  from public.business_members bm
  join public.businesses b on b.id = bm.business_id
  where bm.business_id = p_business_id
    and bm.user_id = v_user_id
  for update of b;

  if not found or v_member_role not in ('owner', 'manager') then
    raise exception using errcode = 'P0001', message = 'BUSINESS_EDIT_DENIED';
  end if;

  select exists (
    select 1
    from auth.users au
    where au.id = v_user_id
      and nullif(au.phone, '') is not null
      and au.phone_confirmed_at is not null
  ) into v_phone_verified;

  if p_shift_id is null then
    select count(distinct s.id)::integer
    into v_recent_shift_count
    from public.shifts s
    where s.created_at >= now() - interval '10 minutes'
      and exists (
        select 1
        from public.business_members bm
        where bm.business_id = s.business_id
          and bm.user_id = v_user_id
          and bm.member_role in ('owner', 'manager')
      );

    select count(distinct s.id)::integer
    into v_daily_shift_count
    from public.shifts s
    where s.created_at >= now() - interval '24 hours'
      and exists (
        select 1
        from public.business_members bm
        where bm.business_id = s.business_id
          and bm.user_id = v_user_id
          and bm.member_role in ('owner', 'manager')
      );

    if v_recent_shift_count >= 10 or v_daily_shift_count >= 30 then
      raise exception using errcode = 'P0001', message = 'SHIFT_CREATION_RATE_LIMIT';
    end if;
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

  if (p_latitude is null) <> (p_longitude is null) then
    raise exception using errcode = 'P0001', message = 'SHIFT_LOCATION_INVALID';
  end if;

  if p_latitude is not null and (p_latitude < -90 or p_latitude > 90) then
    raise exception using errcode = 'P0001', message = 'SHIFT_LOCATION_INVALID';
  end if;

  if p_longitude is not null and (p_longitude < -180 or p_longitude > 180) then
    raise exception using errcode = 'P0001', message = 'SHIFT_LOCATION_INVALID';
  end if;

  if p_shift_id is null then
    v_next_status := case
      when p_publish then 'open'::public.shift_status
      else 'draft'::public.shift_status
    end;
  else
    select * into v_existing
    from public.shifts
    where id = p_shift_id
      and business_id = p_business_id
    for update;

    if not found then
      raise exception using errcode = 'P0001', message = 'SHIFT_NOT_FOUND';
    end if;

    if v_existing.status in ('in_progress', 'completed', 'cancelled') then
      raise exception using errcode = 'P0001', message = 'SHIFT_EDIT_LOCKED';
    end if;

    if v_existing.status <> 'draft' and v_existing.starts_at <= now() then
      raise exception using errcode = 'P0001', message = 'SHIFT_ALREADY_STARTED';
    end if;

    v_was_open := v_existing.status = 'open';

    select count(*)::integer into v_occupied
    from public.shift_bookings
    where shift_id = p_shift_id
      and status in ('booked', 'confirmed', 'checked_in', 'completed');

    if p_slots_total < v_occupied then
      raise exception using errcode = 'P0001', message = 'SLOTS_BELOW_BOOKED';
    end if;

    if v_existing.status = 'draft' and not p_publish then
      v_next_status := 'draft';
    else
      v_next_status := case
        when v_occupied >= p_slots_total then 'filled'::public.shift_status
        else 'open'::public.shift_status
      end;
    end if;
  end if;

  v_status_before_publish := v_marketplace_status;

  if v_next_status = 'open' and not v_was_open then
    v_marketplace_status := private.refresh_marketplace_status_for_publish(p_business_id, v_user_id);
  end if;

  -- Already-open shifts stay open so a hold does not strand people who booked.
  -- A hold created in this statement is committed by saving a draft. Raising
  -- here would roll that hold, its case and its alert back.
  if not v_was_open
     and v_next_status = 'open'
     and v_marketplace_status = 'pending_review' then
    if v_status_before_publish = 'pending_review' then
      raise exception using errcode = 'P0001', message = 'WORKPLACE_PENDING_REVIEW';
    end if;
    v_next_status := 'draft';
  end if;

  if v_was_open and p_publish and v_marketplace_status = 'restricted' then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_RESTRICTED';
  end if;

  if not v_was_open
     and v_next_status = 'open'
     and v_marketplace_status <> 'active' then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_RESTRICTED';
  end if;

  if v_next_status = 'open'
    and not v_was_open
    and v_marketplace_status <> 'active' then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_RESTRICTED';
  end if;

  if v_next_status = 'open'
    and not v_was_open
    and not v_phone_verified then
    select count(distinct s.id)::integer
    into v_account_open_future_count
    from public.shifts s
    where s.status = 'open'
      and s.starts_at > now()
      and s.id <> coalesce(p_shift_id, '00000000-0000-0000-0000-000000000000'::uuid)
      and exists (
        select 1
        from public.business_members bm
        where bm.business_id = s.business_id
          and bm.user_id = v_user_id
          and bm.member_role in ('owner', 'manager')
      );

    if v_account_open_future_count >= 3 then
      raise exception using errcode = 'P0001', message = 'UNVERIFIED_ACCOUNT_OPEN_SHIFT_LIMIT';
    end if;
  end if;

  if v_next_status = 'open'
    and not v_was_open
    and not v_business_verified then
    select count(*)::integer into v_open_future_count
    from public.shifts s
    where s.business_id = p_business_id
      and s.status = 'open'
      and s.starts_at > now()
      and s.id <> coalesce(p_shift_id, '00000000-0000-0000-0000-000000000000'::uuid);

    if v_open_future_count >= 3 then
      raise exception using errcode = 'P0001', message = 'UNVERIFIED_OPEN_SHIFT_LIMIT';
    end if;

    perform public.ensure_business_marketplace_admin_case(p_business_id, v_user_id);
  end if;

  if p_shift_id is null then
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
      latitude,
      longitude,
      location_note,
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
      p_latitude,
      p_longitude,
      v_location_note,
      coalesce(p_requirements, '{}'),
      coalesce(p_benefits, '{}'),
      v_next_status,
      case when v_next_status = 'open' then now() else null end
    )
    returning id into v_shift_id;

    return v_shift_id;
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
    latitude = p_latitude,
    longitude = p_longitude,
    location_note = v_location_note,
    requirements = coalesce(p_requirements, '{}'),
    benefits = coalesce(p_benefits, '{}'),
    status = v_next_status,
    published_at = case
      when v_next_status = 'open' then coalesce(v_existing.published_at, now())
      else v_existing.published_at
    end,
    updated_at = now()
  where id = p_shift_id
  returning * into v_updated;

  v_shift_id := v_updated.id;
  v_material_changed :=
    v_existing.starts_at is distinct from v_updated.starts_at
    or v_existing.ends_at is distinct from v_updated.ends_at
    or v_existing.address is distinct from v_updated.address
    or v_existing.latitude is distinct from v_updated.latitude
    or v_existing.longitude is distinct from v_updated.longitude
    or v_existing.location_note is distinct from v_updated.location_note
    or v_existing.pay_amount_vnd is distinct from v_updated.pay_amount_vnd;

  if v_material_changed
    and v_existing.published_at is not null
    and v_updated.status <> 'draft'
    and v_updated.starts_at > now() then
    for v_booking in
      select sb.*
      from public.shift_bookings sb
      where sb.shift_id = v_updated.id
        and sb.status not in ('cancelled', 'completed', 'no_show')
    loop
      perform public.create_user_notification(
        v_booking.worker_id,
        'shift_materially_changed',
        'Ca làm có thay đổi quan trọng',
        format(
          'Ca %s vừa được cập nhật giờ làm, địa điểm hoặc mức trả. Hãy kiểm tra lại trước khi đi.',
          v_updated.title
        ),
        format('/my-shifts/%s?tab=upcoming', v_updated.id),
        'important',
        'shift:' || v_updated.id::text || ':material:' || v_updated.updated_at::text,
        v_updated.business_id,
        v_updated.id,
        v_booking.id,
        v_updated.starts_at
      );
    end loop;
  end if;

  return v_shift_id;
end;
$$;

revoke all on function public.save_business_shift_v2(
  uuid, uuid, public.job_type, text, text, timestamptz, timestamptz,
  integer, integer, text, double precision, double precision, text, text[], text[], boolean
) from public, anon, authenticated;
grant execute on function public.save_business_shift_v2(
  uuid, uuid, public.job_type, text, text, timestamptz, timestamptz,
  integer, integer, text, double precision, double precision, text, text[], text[], boolean
) to authenticated;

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
     or v_marketplace_status not in ('active', 'pending_review')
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
    and b.marketplace_status in ('active', 'pending_review');

  if not found then
    return new;
  end if;

  if not exists (
    select 1 from private.marketplace_holds h
    where h.business_id = new.business_id
      and h.reason = v_reason
      and h.cleared_at is null
  ) then
    insert into private.marketplace_holds (business_id, reason)
    values (new.business_id, v_reason);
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
      'previousStatus', v_marketplace_status,
      'newStatus', 'restricted'
    )
  );

  perform public.record_security_alert(
    'marketplace_automatic_hold',
    'critical',
    'marketplace_automatic_hold:' || new.business_id::text || ':' || v_reason,
    1,
    1,
    10,
    new.user_id,
    jsonb_build_object('reason', v_reason, 'status', 'restricted'),
    'Cảnh báo: nơi làm việc bị hạn chế tự động',
    'Một nơi làm việc vừa bị hạn chế tự động. Mở trang quản trị để xem.'
  );

  return new;
end;
$$;
create or replace function public.save_business_workplace_profile(
  p_business_id uuid,
  p_name text,
  p_category text,
  p_description text,
  p_address text,
  p_latitude double precision,
  p_longitude double precision,
  p_facebook_url text,
  p_website_url text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_category text := nullif(lower(trim(coalesce(p_category, ''))), '');
  v_facebook_url text := nullif(trim(coalesce(p_facebook_url, '')), '');
  v_website_url text := nullif(trim(coalesce(p_website_url, '')), '');
  v_old_name text;
  v_old_address text;
  v_was_verified boolean := false;
  v_case_status text;
  v_case_id uuid;
  v_changed boolean := false;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  if not public.is_business_operator(p_business_id) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_ACCESS_DENIED';
  end if;

  if nullif(trim(coalesce(p_name, '')), '') is null then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_NAME_REQUIRED';
  end if;

  if nullif(trim(coalesce(p_address, '')), '') is null then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_ADDRESS_REQUIRED';
  end if;

  if v_category is not null
    and v_category not in ('cafe','restaurant','retail','event','hospitality','other') then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_CATEGORY_INVALID';
  end if;

  if (p_latitude is null) <> (p_longitude is null) then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_LOCATION_INCOMPLETE';
  end if;

  if p_latitude is not null and (p_latitude < -90 or p_latitude > 90) then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_LOCATION_INVALID';
  end if;

  if p_longitude is not null and (p_longitude < -180 or p_longitude > 180) then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_LOCATION_INVALID';
  end if;

  if v_facebook_url is not null and v_facebook_url !~* '^https?://[^[:space:]]+$' then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_URL_INVALID';
  end if;

  if v_website_url is not null and v_website_url !~* '^https?://[^[:space:]]+$' then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_URL_INVALID';
  end if;

  select b.name, b.address, b.is_verified, vc.status
  into v_old_name, v_old_address, v_was_verified, v_case_status
  from public.businesses b
  left join public.business_verification_cases vc on vc.business_id = b.id
  where b.id = p_business_id
  for update of b;

  v_changed := (v_was_verified or v_case_status = 'verified')
    and (
      v_old_name is distinct from trim(p_name)
      or v_old_address is distinct from trim(p_address)
    );

  update public.businesses
  set name = trim(p_name),
      is_verified = case when v_changed then false else is_verified end,
      category = v_category,
      description = nullif(trim(coalesce(p_description, '')), ''),
      address = trim(p_address),
      latitude = p_latitude,
      longitude = p_longitude,
      facebook_url = v_facebook_url,
      website_url = v_website_url,
      updated_at = now()
  where id = p_business_id;

  if not found then
    raise exception using errcode = 'P0001', message = 'BUSINESS_NOT_FOUND';
  end if;

  if v_changed then
    v_case_id := public.ensure_business_marketplace_admin_case(p_business_id, auth.uid());
    if not exists (
      select 1
      from public.business_verification_flags f
      where f.case_id = v_case_id
        and f.flag_type = 'verified_profile_changed'
        and f.status = 'open'
    ) then
      insert into public.business_verification_flags (case_id, flag_type, severity, note, created_by)
      values (
        v_case_id,
        'verified_profile_changed',
        'warning',
        'Tên hoặc địa chỉ thay đổi sau khi nơi làm việc đã được xác minh.',
        auth.uid()
      );
    end if;

    if v_case_status = 'verified' then
      update public.business_verification_cases
      set status = 'under_review',
          updated_at = now()
      where business_id = p_business_id
        and status = 'verified';

      insert into public.business_verification_events (case_id, actor_id, event_type, payload)
      values (
        v_case_id,
        auth.uid(),
        'under_review',
        jsonb_build_object(
          'source', 'verified_profile_changed',
          'previousStatus', 'verified',
          'newStatus', 'under_review'
        )
      );
    end if;

    perform public.record_security_alert(
      'verified_profile_changed',
      'warning',
      'verified_profile_changed:' || p_business_id::text || ':' || to_char(now() at time zone 'UTC', 'YYYY-MM-DD'),
      1,
      1,
      1440,
      auth.uid(),
      jsonb_build_object('businessId', p_business_id),
      'Cảnh báo: nơi làm việc đã xác minh đổi tên hoặc địa chỉ',
      'Một nơi làm việc đã xác minh vừa đổi tên hoặc địa chỉ. Huy hiệu xác minh đã được gỡ để kiểm tra lại.'
    );
  end if;
end;
$$;

revoke all on function public.save_business_workplace_profile(
  uuid, text, text, text, text, double precision, double precision, text, text
) from public, anon, authenticated;
grant execute on function public.save_business_workplace_profile(
  uuid, text, text, text, text, double precision, double precision, text, text
) to authenticated;

-- HMAC of the session IP. A missing Vault key, or a Vault read that fails,
-- returns null. The report is still stored and does not count toward the
-- cluster hold. This migration does not create the secret.
create or replace function private.listing_reporter_ip_hash(p_ip inet)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_secret text;
begin
  if p_ip is null then
    return null;
  end if;

  begin
    select s.decrypted_secret
    into v_secret
    from vault.decrypted_secrets s
    where s.name = 'listing_report_ip_hmac_key'
    order by s.created_at desc
    limit 1;
  exception
    when undefined_table or insufficient_privilege then
      return null;
  end;

  if nullif(v_secret, '') is null then
    return null;
  end if;

  return pg_catalog.encode(
    extensions.hmac(
      pg_catalog.convert_to(pg_catalog.host(p_ip), 'UTF8'),
      pg_catalog.convert_to(v_secret, 'UTF8'),
      'sha256'
    ),
    'hex'
  );
end;
$$;

revoke all on function private.listing_reporter_ip_hash(inet) from public, anon, authenticated;

create or replace function public.report_listing(
  p_shift_id uuid,
  p_category text,
  p_details text
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_user_id uuid := auth.uid();
  v_business_id uuid;
  v_status public.shift_status;
  v_marketplace text;
  v_report_id uuid;
  v_details text := nullif(left(trim(coalesce(p_details, '')), 2000), '');
  v_reporters integer := 0;
  v_ip inet;
  v_hash text;
  v_verified_case boolean := false;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  if not private.owner_phone_verified(v_user_id) then
    raise exception using errcode = 'P0001', message = 'PHONE_VERIFICATION_REQUIRED';
  end if;

  if p_category is null or p_category not in (
    'deposit_request', 'safety', 'work_mismatch', 'behavior', 'other'
  ) then
    raise exception using errcode = 'P0001', message = 'INVALID_REPORT_CATEGORY';
  end if;

  if p_category = 'other' and v_details is null then
    raise exception using errcode = 'P0001', message = 'REPORT_DETAILS_REQUIRED';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('shifthue-listing-report:' || v_user_id::text, 0));

  if (
    select count(*)::integer
    from public.reports r
    where r.reporter_id = v_user_id
      and r.created_at >= now() - interval '24 hours'
  ) >= 5 then
    raise exception using errcode = 'P0001', message = 'REPORT_RATE_LIMIT';
  end if;

  select s.business_id, s.status, b.marketplace_status
  into v_business_id, v_status, v_marketplace
  from public.shifts s
  join public.businesses b on b.id = s.business_id
  where s.id = p_shift_id;

  if not found then
    raise exception using errcode = 'P0001', message = 'SHIFT_NOT_FOUND';
  end if;

  if v_status <> 'open' or v_marketplace <> 'active' then
    raise exception using errcode = 'P0001', message = 'SHIFT_NOT_REPORTABLE';
  end if;

  if exists (
    select 1
    from public.business_members bm
    where bm.business_id = v_business_id
      and bm.user_id = v_user_id
      and bm.member_role in ('owner', 'manager')
  ) then
    raise exception using errcode = 'P0001', message = 'REPORT_OWN_LISTING';
  end if;

  if exists (
    select 1
    from public.reports existing_report
    where existing_report.reporter_id = v_user_id
      and existing_report.shift_id = p_shift_id
  ) then
    raise exception using errcode = 'P0001', message = 'REPORT_ALREADY_SUBMITTED';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('shifthue-listing-shop:' || v_business_id::text, 0));

  v_ip := private.current_session_ip();
  v_hash := private.listing_reporter_ip_hash(v_ip);

  insert into public.reports (
    booking_id, shift_id, reporter_id, target_type, category, details, reporter_ip_hash
  ) values (
    null, p_shift_id, v_user_id, 'shift', p_category, v_details, v_hash
  )
  returning id into v_report_id;

  if p_category in ('deposit_request', 'safety') then
    perform public.record_security_alert(
      'listing_safety_report',
      'critical',
      'listing_safety_report:' || v_report_id::text,
      1, 1, 10, null,
      jsonb_build_object('category', p_category, 'businessId', v_business_id),
      'Cảnh báo: báo cáo an toàn hoặc đặt cọc',
      'Có báo cáo tin đăng về an toàn hoặc yêu cầu đặt cọc. Mở trang quản trị để xem.'
    );
  end if;

  -- Eligible reporters are at least 7 days old, have a completed booking or a
  -- phone confirmed for 7 days, are not shop owners or managers, and count
  -- once per session-IP hash.
  select count(distinct r.reporter_ip_hash)::integer
  into v_reporters
  from public.reports r
  join public.shifts s on s.id = r.shift_id
  join auth.users au on au.id = r.reporter_id
  where r.target_type = 'shift'
    and s.business_id = v_business_id
    and r.created_at >= now() - interval '24 hours'
    and r.reporter_ip_hash is not null
    and au.created_at <= now() - interval '7 days'
    and (
      (
        au.phone_confirmed_at is not null
        and nullif(au.phone, '') is not null
        and au.phone_confirmed_at <= now() - interval '7 days'
      )
      or exists (
        select 1
        from public.shift_bookings sb
        where sb.worker_id = au.id
          and sb.status = 'completed'
      )
    )
    and not exists (
      select 1
      from public.business_members bm
      where bm.user_id = au.id
        and bm.member_role in ('owner', 'manager')
    );

  select coalesce(vc.status = 'verified', false)
  into v_verified_case
  from public.business_verification_cases vc
  where vc.business_id = v_business_id;

  if v_reporters >= 3 then
    if not coalesce(v_verified_case, false) then
      perform private.open_marketplace_review_hold(v_business_id, v_user_id, 'listing_reports');
    end if;
    perform public.record_security_alert(
      'listing_report_cluster',
      'critical',
      'listing_report_cluster:' || v_business_id::text || ':' || to_char(now() at time zone 'UTC', 'YYYY-MM-DD'),
      v_reporters, 3, 1440, null,
      jsonb_build_object('businessId', v_business_id, 'verifiedCase', coalesce(v_verified_case, false)),
      'Cảnh báo: một nơi làm việc có nhiều báo cáo',
      'Một nơi làm việc có từ ba người báo cáo đủ điều kiện trong 24 giờ.'
    );
  end if;

  return v_report_id;
end;
$$;

revoke all on function public.report_listing(uuid, text, text) from public, anon, authenticated;
grant execute on function public.report_listing(uuid, text, text) to authenticated;

create or replace function public.get_admin_business_verification_cases()
returns table (
  case_id uuid,
  business_id uuid,
  business_name text,
  business_address text,
  case_status text,
  latest_submitted_at timestamptz,
  owner_display_name text,
  owner_phone_verified boolean,
  open_report_count integer,
  has_open_deposit_report boolean,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  perform public.require_verification_admin_aal2();

  return query
  select
    c.id as case_id,
    c.business_id,
    b.name as business_name,
    b.address as business_address,
    c.status as case_status,
    latest_submission.submitted_at as latest_submitted_at,
    coalesce(owner_user.display_name, 'Chủ nơi làm việc') as owner_display_name,
    coalesce(owner_auth.phone_confirmed_at is not null and nullif(owner_auth.phone, '') is not null, false) as owner_phone_verified,
    (
      select count(*)::integer
      from public.reports r
      left join public.shift_bookings sb on sb.id = r.booking_id
      left join public.shifts s on s.id = coalesce(r.shift_id, sb.shift_id)
      where s.business_id = c.business_id
        and r.status = 'open'
        and r.target_type in ('business', 'shift')
    ) as open_report_count,
    exists (
      select 1
      from public.reports r
      left join public.shift_bookings sb on sb.id = r.booking_id
      left join public.shifts s on s.id = coalesce(r.shift_id, sb.shift_id)
      where s.business_id = c.business_id
        and r.status = 'open'
        and r.category = 'deposit_request'
        and r.target_type in ('business', 'shift')
    ) as has_open_deposit_report,
    c.created_at,
    c.updated_at
  from public.business_verification_cases c
  join public.businesses b on b.id = c.business_id
  left join lateral (
    select s.submitted_at
    from public.business_verification_submissions s
    where s.case_id = c.id
    order by s.submitted_at desc
    limit 1
  ) latest_submission on true
  left join lateral (
    select bm.user_id
    from public.business_members bm
    where bm.business_id = c.business_id
      and bm.member_role = 'owner'
    order by bm.created_at asc
    limit 1
  ) owner_member on true
  left join public.users owner_user on owner_user.id = owner_member.user_id
  left join auth.users owner_auth on owner_auth.id = owner_member.user_id
  order by
    case c.status
      when 'pending' then 1
      when 'under_review' then 2
      when 'needs_info' then 3
      when 'draft' then 4
      when 'verified' then 5
      when 'revoked' then 6
      else 7
    end,
    c.updated_at desc;
end;
$$;

revoke all on function public.get_admin_business_verification_cases() from public, anon, authenticated;
grant execute on function public.get_admin_business_verification_cases() to authenticated;

create or replace function public.get_admin_business_verification_case(
  p_case_id uuid
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_case public.business_verification_cases%rowtype;
  v_business public.businesses%rowtype;
  v_owner_id uuid;
  v_owner_display_name text;
  v_owner_email text;
  v_owner_phone text;
  v_owner_phone_confirmed_at timestamptz;
  v_owner_phone_masked text;
  v_submissions jsonb;
  v_evidence jsonb;
  v_checks jsonb;
  v_flags jsonb;
  v_events jsonb;
  v_reports jsonb;
  v_listing_reports jsonb;
begin
  perform public.require_verification_admin_aal2();

  select c.*
  into v_case
  from public.business_verification_cases c
  where c.id = p_case_id;

  if not found then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_CASE_NOT_FOUND';
  end if;

  select b.*
  into v_business
  from public.businesses b
  where b.id = v_case.business_id;

  select bm.user_id, u.display_name, au.email, au.phone, au.phone_confirmed_at
  into v_owner_id, v_owner_display_name, v_owner_email, v_owner_phone, v_owner_phone_confirmed_at
  from public.business_members bm
  join public.users u on u.id = bm.user_id
  left join auth.users au on au.id = bm.user_id
  where bm.business_id = v_case.business_id
    and bm.member_role = 'owner'
  order by bm.created_at asc
  limit 1;

  if nullif(v_owner_phone, '') is not null and v_owner_phone_confirmed_at is not null then
    v_owner_phone_masked := left(v_owner_phone, 4)
      || repeat('•', greatest(length(v_owner_phone) - 6, 0))
      || right(v_owner_phone, 2);
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', s.id,
      'legalName', s.legal_name,
      'organizationType', s.organization_type,
      'registrationId', s.registration_id,
      'operatingAddress', s.operating_address,
      'googleMapsUrl', s.google_maps_url,
      'websiteUrl', s.website_url,
      'facebookUrl', s.facebook_url,
      'representativeRelationship', s.representative_relationship,
      'authorityProofMethods', s.authority_proof_methods,
      'explanation', s.explanation,
      'submittedBy', s.submitted_by,
      'submittedAt', s.submitted_at
    ) order by s.submitted_at desc
  ), '[]'::jsonb)
  into v_submissions
  from public.business_verification_submissions s
  where s.case_id = v_case.id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', e.id,
      'kind', e.kind,
      'storagePath', e.storage_path,
      'isSensitiveIdentity', e.is_sensitive_identity,
      'createdAt', e.created_at,
      'deleteAfter', e.delete_after,
      'deletedAt', e.deleted_at,
      'preservationHold', e.preservation_hold,
      'submissionIds', coalesce((
        select jsonb_agg(se.submission_id order by se.submission_id)
        from public.business_verification_submission_evidence se
        where se.evidence_id = e.id
      ), '[]'::jsonb)
    ) order by e.created_at asc
  ), '[]'::jsonb)
  into v_evidence
  from public.business_verification_evidence e
  where e.case_id = v_case.id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'checkKey', vc.check_key,
      'status', vc.status,
      'submissionId', vc.submission_id,
      'evidenceNote', vc.evidence_note,
      'reviewerName', reviewer.display_name,
      'checkedAt', vc.checked_at
    ) order by vc.check_key
  ), '[]'::jsonb)
  into v_checks
  from public.business_verification_checks vc
  left join public.users reviewer on reviewer.id = vc.checked_by
  where vc.case_id = v_case.id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', f.id,
      'flagType', f.flag_type,
      'severity', f.severity,
      'status', f.status,
      'note', f.note,
      'createdByName', creator.display_name,
      'createdAt', f.created_at,
      'resolvedByName', resolver.display_name,
      'resolvedNote', f.resolved_note,
      'resolvedAt', f.resolved_at
    ) order by f.created_at desc
  ), '[]'::jsonb)
  into v_flags
  from public.business_verification_flags f
  left join public.users creator on creator.id = f.created_by
  left join public.users resolver on resolver.id = f.resolved_by
  where f.case_id = v_case.id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', ev.id,
      'eventType', ev.event_type,
      'actorDisplayName', actor.display_name,
      'payload', ev.payload,
      'createdAt', ev.created_at
    ) order by ev.created_at desc
  ), '[]'::jsonb)
  into v_events
  from public.business_verification_events ev
  left join public.users actor on actor.id = ev.actor_id
  where ev.case_id = v_case.id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', r.id,
      'bookingId', r.booking_id,
      'shiftTitle', s.title,
      'bookingStatus', sb.status,
      'reporterDisplayName', reporter.display_name,
      'category', r.category,
      'details', r.details,
      'status', r.status,
      'createdAt', r.created_at
    ) order by r.created_at desc
  ), '[]'::jsonb)
  into v_reports
  from public.reports r
  join public.shift_bookings sb on sb.id = r.booking_id
  join public.shifts s on s.id = sb.shift_id
  left join public.users reporter on reporter.id = r.reporter_id
  where s.business_id = v_case.business_id
    and r.target_type = 'business';

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', r.id,
      'shiftId', r.shift_id,
      'shiftTitle', s.title,
      'reporterDisplayName', reporter.display_name,
      'category', r.category,
      'details', r.details,
      'status', r.status,
      'createdAt', r.created_at
    ) order by r.created_at desc
  ), '[]'::jsonb)
  into v_listing_reports
  from public.reports r
  join public.shifts s on s.id = r.shift_id
  left join public.users reporter on reporter.id = r.reporter_id
  where s.business_id = v_case.business_id
    and r.target_type = 'shift';

  return jsonb_build_object(
    'case', jsonb_build_object(
      'id', v_case.id,
      'businessId', v_case.business_id,
      'status', v_case.status,
      'currentSubmissionId', v_case.current_submission_id,
      'decisionNote', v_case.decision_note,
      'verifiedAt', v_case.verified_at,
      'verifiedBy', v_case.verified_by,
      'createdAt', v_case.created_at,
      'updatedAt', v_case.updated_at
    ),
    'business', jsonb_build_object(
      'id', v_business.id,
      'name', v_business.name,
      'address', v_business.address,
      'contactName', v_business.contact_name,
      'contactPhone', v_business.contact_phone
    ),
    'owner', jsonb_build_object(
      'id', v_owner_id,
      'displayName', v_owner_display_name,
      'email', v_owner_email,
      'phoneMasked', v_owner_phone_masked,
      'phoneVerified', (v_owner_phone_confirmed_at is not null and nullif(v_owner_phone, '') is not null)
    ),
    'submissions', v_submissions,
    'evidence', v_evidence,
    'checks', v_checks,
    'flags', v_flags,
    'events', v_events,
    'reports', v_reports,
    'listingReports', v_listing_reports
  );
end;
$$;

revoke all on function public.get_admin_business_verification_case(uuid) from public, anon, authenticated;
grant execute on function public.get_admin_business_verification_case(uuid) to authenticated;

create or replace function public.scan_security_anomalies()
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $$
declare
  v_now timestamptz := now();
  v_bucket_10m bigint := floor(extract(epoch from now()) / 600)::bigint;
  v_bucket_60m bigint := floor(extract(epoch from now()) / 3600)::bigint;
  v_count integer;
  v_failed integer;
  v_total integer;
  v_subject uuid;
  v_row record;
begin
  select count(*)::integer into v_count
  from auth.users au
  where au.created_at >= v_now - interval '10 minutes';

  if v_count >= 5 then
    perform public.record_security_alert(
      'account_creation_spike',
      case when v_count >= 10 then 'critical' else 'warning' end,
      'account_creation_spike:' || v_bucket_10m::text,
      v_count, 5, 10, null,
      jsonb_build_object('window', '10m'),
      'Cảnh báo: tài khoản mới tăng nhanh',
      format('%s tài khoản được tạo trong 10 phút gần nhất. Hãy kiểm tra Auth và nguồn truy cập.', v_count)
    );
  end if;

  for v_row in
    select s.ip as session_ip, count(distinct au.id)::integer as signup_count
    from auth.users au
    join auth.sessions s on s.user_id = au.id
    where au.created_at >= v_now - interval '1 hour'
      and s.ip is not null
    group by s.ip
    having count(distinct au.id) >= 3
    limit 20
  loop
    perform public.record_security_alert(
      'signup_ip_spike',
      case when v_row.signup_count >= 5 then 'critical' else 'warning' end,
      'signup_ip_spike:' || hashtextextended(v_row.session_ip::text, 0)::text || ':' || v_bucket_60m::text,
      v_row.signup_count, 3, 60, null,
      jsonb_build_object('window', '60m'),
      'Cảnh báo: nhiều tài khoản mới trên một kết nối',
      format('%s tài khoản mới dùng chung một kết nối trong 60 phút.', v_row.signup_count)
    );
  end loop;

  select count(*)::integer into v_count
  from auth.users au
  where au.created_at >= v_now - interval '1 hour'
    and lower(split_part(coalesce(au.email, ''), '@', 2)) in (
      select d.domain from private.marketplace_abuse_email_domains d
    );

  if v_count >= 2 then
    perform public.record_security_alert(
      'disposable_domain_signup_spike',
      case when v_count >= 5 then 'critical' else 'warning' end,
      'disposable_domain_signup_spike:' || v_bucket_60m::text,
      v_count, 2, 60, null,
      jsonb_build_object('window', '60m'),
      'Cảnh báo: đăng ký từ miền đã bị lạm dụng',
      format('%s tài khoản mới dùng miền trong danh sách lạm dụng trong 60 phút.', v_count)
    );
  end if;

  select count(*)::integer into v_count
  from public.businesses b
  where b.created_at >= v_now - interval '10 minutes';

  if v_count >= 3 then
    perform public.record_security_alert(
      'business_creation_spike',
      case when v_count >= 5 then 'critical' else 'warning' end,
      'business_creation_spike:' || v_bucket_10m::text,
      v_count, 3, 10, null,
      jsonb_build_object('window', '10m'),
      'Cảnh báo: nơi làm việc tăng nhanh',
      format('%s nơi làm việc được tạo trong 10 phút. Hãy kiểm tra dấu hiệu spam hoặc automation.', v_count)
    );
  end if;

  select count(*)::integer into v_count
  from public.businesses b
  join public.business_members bm on bm.business_id = b.id and bm.member_role = 'owner'
  join auth.users au on au.id = bm.user_id
  where b.created_at >= v_now - interval '1 hour'
    and au.created_at >= v_now - interval '24 hours';

  if v_count >= 3 then
    perform public.record_security_alert(
      'young_account_business_spike',
      'warning',
      'young_account_business_spike:' || v_bucket_60m::text,
      v_count, 3, 60, null,
      jsonb_build_object('window', '60m'),
      'Cảnh báo: nơi làm việc từ tài khoản rất mới',
      format('%s nơi làm việc được tạo trong 60 phút bởi tài khoản chưa đủ 24 giờ.', v_count)
    );
  end if;

  select count(*)::integer into v_count
  from public.shifts s
  where s.created_at >= v_now - interval '10 minutes';

  if v_count >= 10 then
    perform public.record_security_alert(
      'shift_creation_spike',
      case when v_count >= 20 then 'critical' else 'warning' end,
      'shift_creation_spike:' || v_bucket_10m::text,
      v_count, 10, 10, null,
      jsonb_build_object('window', '10m'),
      'Cảnh báo: số ca tăng đột biến',
      format('%s ca được tạo trong 10 phút. Hãy kiểm tra marketplace trước khi tiếp tục quảng cáo.', v_count)
    );
  end if;

  select x.user_id, x.business_count
  into v_subject, v_count
  from (
    select bm.user_id, count(distinct b.id)::integer as business_count
    from public.business_members bm
    join public.businesses b on b.id = bm.business_id
    where bm.member_role = 'owner'
      and b.created_at >= v_now - interval '1 hour'
    group by bm.user_id
    order by business_count desc
    limit 1
  ) x;

  if coalesce(v_count, 0) >= 3 then
    perform public.record_security_alert(
      'single_account_business_spike',
      case when v_count >= 5 then 'critical' else 'warning' end,
      'single_account_business_spike:' || coalesce(v_subject::text, 'none') || ':' || v_bucket_60m::text,
      v_count, 3, 60, v_subject,
      jsonb_build_object('window', '60m'),
      'Cảnh báo: một tài khoản tạo nhiều nơi làm việc',
      format('Một tài khoản đã tạo %s nơi làm việc trong 60 phút.', v_count)
    );
  end if;

  v_subject := null;
  v_count := 0;

  select x.user_id, x.shift_count
  into v_subject, v_count
  from (
    select bm.user_id, count(distinct s.id)::integer as shift_count
    from public.business_members bm
    join public.shifts s on s.business_id = bm.business_id
    where bm.member_role in ('owner', 'manager')
      and s.created_at >= v_now - interval '10 minutes'
    group by bm.user_id
    order by shift_count desc
    limit 1
  ) x;

  if coalesce(v_count, 0) >= 5 then
    perform public.record_security_alert(
      'single_account_shift_spike',
      case when v_count >= 8 then 'critical' else 'warning' end,
      'single_account_shift_spike:' || coalesce(v_subject::text, 'none') || ':' || v_bucket_10m::text,
      v_count, 5, 10, v_subject,
      jsonb_build_object('window', '10m'),
      'Cảnh báo: một tài khoản tạo ca quá nhanh',
      format('Một tài khoản đã tạo %s ca trong 10 phút.', v_count)
    );
  end if;

  for v_row in
    select b.id as business_id,
           floor(extract(epoch from (v_now - min(e.created_at))) / 3600)::integer as age_hours
    from public.businesses b
    join public.business_verification_cases c on c.business_id = b.id
    join public.business_verification_events e
      on e.case_id = c.id
     and e.event_type = 'marketplace_pending_review'
    where b.marketplace_status = 'pending_review'
    group by b.id
    having min(e.created_at) <= v_now - interval '12 hours'
    limit 50
  loop
    perform public.record_security_alert(
      'review_queue_aging',
      case when v_row.age_hours >= 24 then 'critical' else 'warning' end,
      'review_queue_aging:' || v_row.business_id::text || ':' || case when v_row.age_hours >= 24 then '24' else '12' end,
      v_row.age_hours,
      case when v_row.age_hours >= 24 then 24 else 12 end,
      10,
      null,
      jsonb_build_object('businessId', v_row.business_id),
      'Cảnh báo: hồ sơ chờ duyệt quá lâu',
      format('Một nơi làm việc đã chờ duyệt khoảng %s giờ.', v_row.age_hours)
    );
  end loop;

  select (
    select count(*) from private.security_email_outbox o
    where o.attempts >= 4 and o.created_at >= v_now - interval '1 hour'
  ) + (
    select count(*) from private.security_telegram_outbox o
    where o.attempts >= 4 and o.created_at >= v_now - interval '1 hour'
  ) into v_count;

  if coalesce(v_count, 0) >= 1 then
    perform public.record_security_alert(
      'outbox_delivery_stuck',
      'warning',
      'outbox_delivery_stuck:' || v_bucket_60m::text,
      v_count, 1, 60, null,
      jsonb_build_object('window', '60m'),
      'Cảnh báo: gửi cảnh báo bị kẹt',
      format('%s lượt gửi cảnh báo đã thử từ 4 lần trong 60 phút.', v_count)
    );
  end if;

  select
    count(*) filter (where pj.status = 'failed')::integer,
    count(*) filter (where pj.status in ('failed', 'sent'))::integer
  into v_failed, v_total
  from public.push_jobs pj
  where pj.updated_at >= v_now - interval '1 hour';

  if coalesce(v_total, 0) >= 4 and v_failed * 2 > v_total then
    perform public.record_security_alert(
      'push_failure_rate',
      'warning',
      'push_failure_rate:' || v_bucket_60m::text,
      v_failed, 1, 60, null,
      jsonb_build_object('sentOrFailed', v_total, 'window', '60m'),
      'Cảnh báo: đẩy thông báo lỗi nhiều',
      format('%s / %s lượt đẩy thông báo trong 60 phút bị lỗi.', v_failed, v_total)
    );
  end if;

  select coalesce(sum(f.failure_count), 0)::integer
  into v_count
  from private.security_dispatch_auth_failures f
  where f.bucket_start >= v_now - interval '1 hour';

  if v_count >= 20 then
    perform public.record_security_alert(
      'dispatch_auth_failures',
      'warning',
      'dispatch_auth_failures:' || v_bucket_60m::text,
      v_count, 20, 60, null,
      jsonb_build_object('window', '60m'),
      'Cảnh báo: nhiều lần từ chối ở cổng gửi',
      format('%s lần xác thực thất bại trên cổng gửi thông báo trong 60 phút.', v_count)
    );
  end if;

  -- Captcha failures are not scanned. The Auth audit table has no rows on
  -- this project, so a rule against it never fires. Those failures stay in
  -- the Auth log explorer. See the runbook.

  select count(*)::integer into v_count
  from public.support_requests sr
  where sr.created_at >= v_now - interval '1 hour';

  if v_count >= 5 then
    perform public.record_security_alert(
      'support_request_spike',
      case when v_count >= 10 then 'critical' else 'warning' end,
      'support_request_spike:' || v_bucket_60m::text,
      v_count, 5, 60, null,
      jsonb_build_object('window', '60m'),
      'Cảnh báo: yêu cầu hỗ trợ tăng',
      format('%s yêu cầu hỗ trợ trong 60 phút.', v_count)
    );
  end if;

end;
$$;

revoke all on function public.scan_security_anomalies() from public, anon, authenticated;

create or replace function private.enqueue_security_daily_digest()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_support integer := 0;
  v_alerts integer := 0;
  v_day text := pg_catalog.to_char(pg_catalog.now() at time zone 'Asia/Bangkok', 'YYYY-MM-DD');
begin
  select count(*)::integer
  into v_support
  from public.support_requests sr
  where sr.created_at >= pg_catalog.now() - interval '24 hours';

  select count(*)::integer
  into v_alerts
  from public.security_alerts sa
  where sa.created_at >= pg_catalog.now() - interval '24 hours'
    and sa.kind <> 'daily_security_digest';

  if coalesce(v_support, 0) = 0 and coalesce(v_alerts, 0) = 0 then
    return;
  end if;

  perform public.record_security_alert(
    'daily_security_digest',
    'warning',
    'daily_security_digest:' || v_day,
    v_support,
    1,
    1440,
    null,
    jsonb_build_object('supportRequestCount', v_support, 'alertCount', v_alerts),
    'Bản tin bảo mật hằng ngày',
    pg_catalog.format(
      'Có %s yêu cầu hỗ trợ và %s cảnh báo trong 24 giờ qua. Mở trang quản trị để xem.',
      v_support,
      v_alerts
    )
  );
end;
$$;

revoke all on function private.enqueue_security_daily_digest() from public, anon, authenticated;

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
set search_path = pg_catalog, public
as $$
declare
  v_user_id uuid := auth.uid();
  v_headers jsonb := coalesce(
    nullif(current_setting('request.headers', true), '')::jsonb,
    '{}'::jsonb
  );
  -- X-Real-IP is set by the Supabase API gateway from the connecting peer.
  -- The leftmost X-Forwarded-For value is client-controlled and is ignored.
  -- If X-Real-IP is absent, use only the rightmost forwarded hop.
  v_forwarded text := coalesce(v_headers ->> 'x-forwarded-for', '');
  v_source_ip text := nullif(btrim(coalesce(v_headers ->> 'x-real-ip', '')), '');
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

  if v_source_ip is null and btrim(v_forwarded) <> '' then
    v_source_ip := nullif(btrim(
      (regexp_split_to_array(v_forwarded, ','))[
        cardinality(regexp_split_to_array(v_forwarded, ','))
      ]
    ), '');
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

  insert into private.analytics_ingest_rate_limits (
    scope, key_hash, bucket_start, event_count
  )
  values (
    'global',
    0,
    date_trunc('minute', now()),
    1
  )
  on conflict (scope, key_hash, bucket_start)
  do update
    set event_count = private.analytics_ingest_rate_limits.event_count + 1
  returning event_count into v_count;

  if v_count > 300 then
    raise exception using errcode = 'P0001', message = 'ANALYTICS_RATE_LIMIT';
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


create or replace function public.claim_security_telegram_deliveries(p_limit integer default 5)
returns table (
  delivery_id uuid,
  alert_kind text,
  severity text,
  observed_count integer,
  occurred_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  update private.security_telegram_outbox o
  set status = 'failed',
      locked_at = null,
      last_error = 'stale_processing'
  where o.status = 'processing'
    and o.attempts >= 4
    and o.locked_at < pg_catalog.now() - interval '5 minutes';

  return query
  with selected as (
    select o.id
    from private.security_telegram_outbox o
    where o.attempts < 4
      and o.next_attempt_at <= pg_catalog.now()
      and (
        o.status = 'pending'
        or (o.status = 'processing' and o.locked_at < pg_catalog.now() - interval '5 minutes')
      )
    order by o.created_at
    for update skip locked
    limit least(greatest(coalesce(p_limit, 5), 1), 10)
  ), claimed as (
    update private.security_telegram_outbox o
    set status = 'processing',
        attempts = o.attempts + 1,
        locked_at = pg_catalog.now()
    from selected s
    where s.id = o.id
    returning o.id, o.alert_id
  )
  select c.id, sa.kind::text, sa.severity::text, sa.observed_count, sa.created_at
  from claimed c
  join public.security_alerts sa on sa.id = c.alert_id;
end;
$$;

revoke all on function public.claim_security_telegram_deliveries(integer) from public, anon, authenticated;
grant execute on function public.claim_security_telegram_deliveries(integer) to service_role;

create or replace function public.finish_security_telegram_delivery(
  p_delivery_id uuid,
  p_success boolean,
  p_error text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update private.security_telegram_outbox o
  set status = case
        when p_success then 'sent'
        when o.attempts >= 4 then 'failed'
        else 'pending'
      end,
      sent_at = case when p_success then pg_catalog.now() else null end,
      locked_at = null,
      next_attempt_at = case
        when p_success then o.next_attempt_at
        else pg_catalog.now() + (power(2, least(o.attempts, 6))::integer * interval '1 minute')
      end,
      last_error = case when p_success then null else left(coalesce(p_error, 'unknown'), 300) end
  where o.id = p_delivery_id
    and o.status = 'processing';
end;
$$;

revoke all on function public.finish_security_telegram_delivery(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.finish_security_telegram_delivery(uuid, boolean, text) to service_role;
