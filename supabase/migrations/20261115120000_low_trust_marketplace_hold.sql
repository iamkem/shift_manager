-- Low-trust marketplace hold.
-- A normal new Huế café on a clean session IP can create a shop and publish.
-- Drafts stay allowed. Phone OTP publishes immediately. Shared session IPs are
-- held (pending_review), not blocked, until the exact-IP hard cap.
-- Session IP comes from auth.sessions for the JWT session, never from a client header.

alter table public.businesses drop constraint if exists businesses_marketplace_status_check;
alter table public.businesses add constraint businesses_marketplace_status_check
  check (marketplace_status in ('active', 'pending_review', 'restricted'));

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
    'daily_security_digest'
  ));

create table if not exists private.business_creation_signals (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  owner_id uuid not null,
  session_ip inet,
  created_at timestamptz not null default pg_catalog.now()
);
create index if not exists business_creation_signals_ip_created_idx
  on private.business_creation_signals (session_ip, created_at);
create index if not exists business_creation_signals_owner_created_idx
  on private.business_creation_signals (owner_id, created_at);
create index if not exists business_creation_signals_v4_prefix_idx
  on private.business_creation_signals (pg_catalog.set_masklen(session_ip, 24), created_at)
  where session_ip is not null and pg_catalog.family(session_ip) = 4;
revoke all on table private.business_creation_signals from public, anon, authenticated;

create or replace function private.current_session_ip()
returns inet
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_session_id uuid;
  v_ip inet;
  v_session_text text;
begin
  if auth.uid() is null then
    return null;
  end if;

  begin
    v_session_text := nullif(coalesce(
      auth.jwt() ->> 'session_id',
      nullif(pg_catalog.current_setting('request.jwt.claim.session_id', true), '')
    ), '');
    if v_session_text is null then
      return null;
    end if;
    v_session_id := v_session_text::uuid;
  exception
    when others then
      return null;
  end;

  if v_session_id is null then
    return null;
  end if;

  select s.ip
  into v_ip
  from auth.sessions s
  where s.id = v_session_id
    and s.user_id = auth.uid();

  return v_ip;
end;
$$;

revoke all on function private.current_session_ip() from public, anon, authenticated;

comment on function private.current_session_ip() is
  'Gateway session IP from auth.sessions for the current JWT session. Not granted to client roles.';

create or replace function private.owner_phone_verified(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users au
    where au.id = p_user_id
      and nullif(au.phone, '') is not null
      and au.phone_confirmed_at is not null
  );
$$;

revoke all on function private.owner_phone_verified(uuid) from public, anon, authenticated;

create or replace function private.owner_has_google_identity(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.identities i
    where i.user_id = p_user_id
      and i.provider = 'google'
  );
$$;

revoke all on function private.owner_has_google_identity(uuid) from public, anon, authenticated;

-- exact_others: other owners on this exact session IP in 7 days.
-- prefix_others: other owners in the same IPv4 /24. IPv6 uses exact IP only.
-- prefix_others is the carrier-NAT signal: it can hold a shop, never hard-block it.
create or replace function private.session_ip_owner_counts(p_user_id uuid)
returns table(exact_others integer, prefix_others integer)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_ip inet;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('shifthue-cross-account-business-review', 0)
  );

  v_ip := private.current_session_ip();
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
  select c.exact_others, c.prefix_others
  into v_exact, v_prefix
  from private.session_ip_owner_counts(p_user_id) c;

  if coalesce(v_exact, 0) >= 5 then
    raise exception using errcode = 'P0001', message = 'BUSINESS_CREATION_RATE_LIMIT';
  end if;

  v_phone := private.owner_phone_verified(p_user_id);

  -- Clean IP (including Google signup with a clean IP) stays active so a
  -- normal new café can publish. Phone OTP stays active even on a shared IP
  -- below the hard cap. /24 density holds; it does not block.
  if v_phone or (coalesce(v_exact, 0) = 0 and coalesce(v_prefix, 0) < 8) then
    return 'active';
  end if;

  return 'pending_review';
end;
$$;

revoke all on function private.decide_new_business_status(uuid) from public, anon, authenticated;

create or replace function private.record_business_creation_signal(
  p_business_id uuid,
  p_owner_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.business_creation_signals (business_id, owner_id, session_ip)
  values (p_business_id, p_owner_id, private.current_session_ip())
  on conflict (business_id) do nothing;
end;
$$;

revoke all on function private.record_business_creation_signal(uuid, uuid) from public, anon, authenticated;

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
  v_case_id uuid;
begin
  select b.marketplace_status
  into v_status
  from public.businesses b
  where b.id = p_business_id
  for update;

  if v_status = 'restricted' then
    return v_status;
  end if;

  select c.exact_others, c.prefix_others
  into v_exact, v_prefix
  from private.session_ip_owner_counts(p_user_id) c;

  if coalesce(v_exact, 0) >= 5 then
    raise exception using errcode = 'P0001', message = 'BUSINESS_CREATION_RATE_LIMIT';
  end if;

  if private.owner_phone_verified(p_user_id) then
    if v_status = 'pending_review' then
      update public.businesses
      set marketplace_status = 'active',
          updated_at = pg_catalog.now()
      where id = p_business_id;

      v_case_id := public.ensure_business_marketplace_admin_case(p_business_id, p_user_id);
      insert into public.business_verification_events (case_id, actor_id, event_type, payload)
      values (
        v_case_id,
        p_user_id,
        'marketplace_phone_approved',
        pg_catalog.jsonb_build_object('previousStatus', 'pending_review', 'newStatus', 'active')
      );
    end if;
    return 'active';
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
  v_case_id uuid;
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
    update public.businesses
    set marketplace_status = 'active',
        updated_at = pg_catalog.now()
    where id = v_business_id;

    v_case_id := public.ensure_business_marketplace_admin_case(v_business_id, new.id);
    insert into public.business_verification_events (case_id, actor_id, event_type, payload)
    values (
      v_case_id,
      new.id,
      'marketplace_phone_approved',
      pg_catalog.jsonb_build_object('previousStatus', 'pending_review', 'newStatus', 'active')
    );
  end loop;

  return new;
end;
$$;

revoke all on function private.approve_owned_businesses_on_phone_verification() from public, anon, authenticated;

drop trigger if exists approve_owned_businesses_on_phone_verification on auth.users;
create trigger approve_owned_businesses_on_phone_verification
after update of phone, phone_confirmed_at on auth.users
for each row
execute function private.approve_owned_businesses_on_phone_verification();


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
    perform private.open_marketplace_review_hold(v_business_id, v_user_id, 'shared_session_ip');
  end if;

  return v_business_id;
end;
$$;

revoke all on function public.create_business(text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.create_business(text, text, text, text)
  to authenticated;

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

  if v_next_status = 'open' and not v_was_open then
    v_marketplace_status := private.refresh_marketplace_status_for_publish(p_business_id, v_user_id);
  end if;

  if v_next_status = 'open'
    and not v_was_open
    and v_marketplace_status = 'pending_review' then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_PENDING_REVIEW';
  end if;

  if p_publish and v_marketplace_status = 'pending_review' then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_PENDING_REVIEW';
  end if;

  if p_publish and v_marketplace_status <> 'active' then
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
      case when p_publish then now() else null end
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
      when p_publish then coalesce(v_existing.published_at, now())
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

create or replace function private.review_cross_business_shift_content()
returns trigger
language plpgsql
security definer
set search_path=''
as $$
declare
  v_normalized text;
  v_phone_verified boolean;
  v_business_created timestamptz;
  v_marketplace_status text;
  v_business_verified boolean;
  v_owner uuid;
  v_distinct integer;
  v_case_id uuid;
begin
  if new.status <> 'open' then return new; end if;

  select b.created_at,b.marketplace_status,b.is_verified,bm.user_id,
         au.phone_confirmed_at is not null and nullif(au.phone,'') is not null
  into v_business_created,v_marketplace_status,v_business_verified,v_owner,v_phone_verified
  from public.businesses b
  join public.business_members bm on bm.business_id=b.id and bm.member_role='owner'
  join auth.users au on au.id=bm.user_id
  where b.id=new.business_id
  limit 1;

  if v_owner is null or v_marketplace_status <> 'active' or
     coalesce(v_business_verified,false) or coalesce(v_phone_verified,false) or
     v_business_created < now()-interval '48 hours' then
    return new;
  end if;

  v_normalized := regexp_replace(lower(btrim(coalesce(new.description,''))),
    '[[:space:]]+',' ','g');
  if char_length(v_normalized)<35 then return new; end if;
  -- Account for simple enumerated slot prefixes (Ca 1 / Ca 2).
  v_normalized := regexp_replace(v_normalized,'^ca(o)?[[:space:]]+[0-9]+[[:space:]]+','', 'i');

  perform pg_advisory_xact_lock(hashtextextended('shift-content:'||v_normalized,0));

  select count(distinct s.business_id)::integer into v_distinct
  from public.shifts s
  where s.created_at >= now()-interval '48 hours'
    and s.business_id <> new.business_id
    and regexp_replace(
      regexp_replace(lower(btrim(coalesce(s.description,''))),
        '[[:space:]]+',' ','g'),
      '^ca(o)?[[:space:]]+[0-9]+[[:space:]]+','', 'i'
    )=v_normalized;

  if v_distinct<3 then return new; end if;

  update public.businesses b
     set marketplace_status='restricted',updated_at=now()
   where b.id=new.business_id and b.marketplace_status='active';
  if not found then return new; end if;

  v_case_id := public.ensure_business_marketplace_admin_case(new.business_id,v_owner);
  insert into public.business_verification_events
    (case_id,actor_id,event_type,payload)
  values
    (v_case_id,null,'marketplace_restricted',
     jsonb_build_object('source','automated_abuse_review',
       'reason','repeated_cross_business_shift_content',
       'matchingOtherBusinesses48h',v_distinct,
       'newStatus','restricted'));
  perform public.record_security_alert(
    'marketplace_automatic_hold',
    'critical',
    'marketplace_automatic_hold:' || new.business_id::text || ':repeated_cross_business_shift_content',
    1, 1, 10, v_owner,
    jsonb_build_object('reason', 'repeated_cross_business_shift_content', 'status', 'restricted'),
    'Cảnh báo: nơi làm việc bị hạn chế tự động',
    'Một nơi làm việc vừa bị hạn chế tự động. Mở trang quản trị để xem.'
  );
  return new;
end;
$$;


alter table public.business_verification_flags
  drop constraint if exists business_verification_flags_flag_type_check;
alter table public.business_verification_flags
  add constraint business_verification_flags_flag_type_check
  check (flag_type in (
    'identity_mismatch',
    'representation_unclear',
    'location_mismatch',
    'suspicious_document',
    'deposit_request',
    'brand_impersonation',
    'duplicate_business_claim',
    'verified_profile_changed',
    'other'
  ));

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

  select b.name, b.address, b.is_verified
  into v_old_name, v_old_address, v_was_verified
  from public.businesses b
  where b.id = p_business_id
  for update;

  v_changed := v_was_verified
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
