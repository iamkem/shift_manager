create extension if not exists pgcrypto with schema extensions;

do $$
declare
  v_mode text;
  v_auth_users bigint;
  v_public_users bigint;
  v_worker_profiles bigint;
  v_businesses bigint;
  v_business_members bigint;
  v_business_invites bigint;
  v_shifts bigint;
  v_shift_bookings bigint;
  v_reviews bigint;
  v_reports bigint;
  v_analytics_events bigint;
  v_verification_cases bigint;
  v_verification_submissions bigint;
  v_verification_evidence bigint;
  v_verification_submission_evidence bigint;
  v_verification_checks bigint;
  v_verification_flags bigint;
  v_verification_events bigint;
  v_auth_ids_hash text;
  v_public_ids_hash text;
  v_user_roles_hash text;
  v_business_ids_hash text;
  v_marketplace_state_hash text;
begin
  select count(*) into v_auth_users from auth.users;
  select count(*) into v_public_users from public.users;
  select count(*) into v_worker_profiles from public.worker_profiles;
  select count(*) into v_businesses from public.businesses;
  select count(*) into v_business_members from public.business_members;
  select count(*) into v_business_invites from public.business_invites;
  select count(*) into v_shifts from public.shifts;
  select count(*) into v_shift_bookings from public.shift_bookings;
  select count(*) into v_reviews from public.reviews;
  select count(*) into v_reports from public.reports;
  select count(*) into v_analytics_events from public.analytics_events;
  select count(*) into v_verification_cases from public.business_verification_cases;
  select count(*) into v_verification_submissions from public.business_verification_submissions;
  select count(*) into v_verification_evidence from public.business_verification_evidence;
  select count(*) into v_verification_submission_evidence from public.business_verification_submission_evidence;
  select count(*) into v_verification_checks from public.business_verification_checks;
  select count(*) into v_verification_flags from public.business_verification_flags;
  select count(*) into v_verification_events from public.business_verification_events;

  select encode(extensions.digest(coalesce(string_agg(id::text, ',' order by id), ''), 'sha256'), 'hex')
  into v_auth_ids_hash
  from auth.users;

  select encode(extensions.digest(coalesce(string_agg(id::text, ',' order by id), ''), 'sha256'), 'hex')
  into v_public_ids_hash
  from public.users;

  select encode(extensions.digest(coalesce(string_agg(id::text || ':' || role::text, ',' order by id), ''), 'sha256'), 'hex')
  into v_user_roles_hash
  from public.users;

  select encode(extensions.digest(coalesce(string_agg(id::text, ',' order by id), ''), 'sha256'), 'hex')
  into v_business_ids_hash
  from public.businesses;

  select encode(
    extensions.digest(
      jsonb_build_object(
        'analytics_events', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]'::jsonb) from public.analytics_events t),
        'businesses', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]'::jsonb) from public.businesses t),
        'business_members', (select coalesce(jsonb_agg(to_jsonb(t) order by t.business_id, t.user_id), '[]'::jsonb) from public.business_members t),
        'business_invites', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]'::jsonb) from public.business_invites t),
        'shifts', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]'::jsonb) from public.shifts t),
        'shift_bookings', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]'::jsonb) from public.shift_bookings t),
        'reviews', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]'::jsonb) from public.reviews t),
        'reports', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]'::jsonb) from public.reports t),
        'verification_cases', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]'::jsonb) from public.business_verification_cases t),
        'verification_submissions', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]'::jsonb) from public.business_verification_submissions t),
        'verification_evidence', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]'::jsonb) from public.business_verification_evidence t),
        'verification_submission_evidence', (select coalesce(jsonb_agg(to_jsonb(t) order by t.submission_id, t.evidence_id), '[]'::jsonb) from public.business_verification_submission_evidence t),
        'verification_checks', (select coalesce(jsonb_agg(to_jsonb(t) order by t.case_id, t.check_key), '[]'::jsonb) from public.business_verification_checks t),
        'verification_flags', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]'::jsonb) from public.business_verification_flags t),
        'verification_events', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]'::jsonb) from public.business_verification_events t)
      )::text,
      'sha256'
    ),
    'hex'
  ) into v_marketplace_state_hash;

  -- Mode A: exact linked pre-beta environment approved on 2026-09-12.
  if v_auth_users = 3
    and v_public_users = 3
    and v_worker_profiles = 3
    and v_businesses = 4
    and v_business_members = 3
    and v_business_invites = 1
    and v_shifts = 9
    and v_shift_bookings = 5
    and v_reviews = 2
    and v_reports = 0
    and v_analytics_events = 57
    and v_verification_cases = 1
    and v_verification_submissions = 2
    and v_verification_evidence = 1
    and v_verification_submission_evidence = 2
    and v_verification_checks = 4
    and v_verification_flags = 1
    and v_verification_events = 15
    and v_auth_ids_hash = '9ff37422ced14bfe9c69c22463ca9ac80ad53e0213eabf782ddea71ae8f7537a'
    and v_public_ids_hash = '9ff37422ced14bfe9c69c22463ca9ac80ad53e0213eabf782ddea71ae8f7537a'
    and v_user_roles_hash = 'f33065cc67b8ad1dfca784432a3961d907322bf32d3bb36e83f47f20cdcf33d0'
    and v_business_ids_hash = '78d865d53cfe82348e10a11c1f54613c6c365544b55741d5d7127d85fb89f99f'
    and v_marketplace_state_hash = '11186bf6442d4d1ddb1128ae79427548a5a105fc3ec52578b371e8159ccf4290'
    and (select count(*) from public.users where role = 'admin') = 1
    and not exists (
      select 1
      from public.users u
      full join auth.users au on au.id = u.id
      where u.id is null or au.id is null
    )
  then
    v_mode := 'linked_pre_beta';
  end if;

  -- Mode B: fresh replay. Historical fixed fixtures are permitted only here.
  if v_mode is null
    and v_auth_users = 0
    and v_public_users = 0
    and v_worker_profiles = 0
    and v_businesses = 3
    and v_business_members = 0
    and v_business_invites = 0
    and v_shifts = 4
    and v_shift_bookings = 0
    and v_reviews = 0
    and v_reports = 0
    and v_analytics_events = 0
    and v_verification_cases = 0
    and v_verification_submissions = 0
    and v_verification_evidence = 0
    and v_verification_submission_evidence = 0
    and v_verification_checks = 0
    and v_verification_flags = 0
    and v_verification_events = 0
    and not exists (
      select 1
      from public.businesses
      where id not in (
        '11111111-1111-4111-8111-111111111111'::uuid,
        '12222222-2222-4222-8222-222222222222'::uuid,
        '13333333-3333-4333-8333-333333333333'::uuid
      )
    )
    and not exists (
      select 1
      from public.shifts
      where id not in (
        '21111111-1111-4111-8111-111111111111'::uuid,
        '22222222-2222-4222-8222-222222222222'::uuid,
        '23333333-3333-4333-8333-333333333333'::uuid,
        '24444444-4444-4444-8444-444444444444'::uuid
      )
    )
  then
    v_mode := 'fresh_replay';
  end if;

  if v_mode is null then
    raise exception using errcode = 'P0001', message = 'PUBLIC_BETA_CLEANUP_ABORTED';
  end if;

  delete from public.analytics_events;
  delete from public.business_verification_submission_evidence;
  delete from public.business_verification_events;
  delete from public.business_verification_flags;
  delete from public.business_verification_checks;
  delete from public.business_verification_evidence;
  delete from public.business_verification_submissions;
  delete from public.business_verification_cases;
  delete from public.reviews;
  delete from public.reports;
  delete from public.shift_bookings;
  delete from public.shifts;
  delete from public.business_invites;
  delete from public.business_members;
  delete from public.businesses;

  update public.worker_profiles
  set completed_shifts = 0,
      punctuality_rate = null,
      updated_at = now();

  if exists (select 1 from public.analytics_events)
    or exists (select 1 from public.business_verification_submission_evidence)
    or exists (select 1 from public.business_verification_events)
    or exists (select 1 from public.business_verification_flags)
    or exists (select 1 from public.business_verification_checks)
    or exists (select 1 from public.business_verification_evidence)
    or exists (select 1 from public.business_verification_submissions)
    or exists (select 1 from public.business_verification_cases)
    or exists (select 1 from public.reviews)
    or exists (select 1 from public.reports)
    or exists (select 1 from public.shift_bookings)
    or exists (select 1 from public.shifts)
    or exists (select 1 from public.business_invites)
    or exists (select 1 from public.business_members)
    or exists (select 1 from public.businesses)
    or exists (select 1 from public.worker_profiles where completed_shifts <> 0)
    or exists (select 1 from public.worker_profiles where punctuality_rate is not null)
  then
    raise exception using errcode = 'P0001', message = 'PUBLIC_BETA_CLEANUP_ASSERTION_FAILED';
  end if;

  if v_mode = 'linked_pre_beta' then
    if (select count(*) from auth.users) <> 3
      or (select count(*) from public.users) <> 3
      or (select count(*) from public.worker_profiles) <> 3
      or (select count(*) from public.users where role = 'admin') <> 1
      or (select encode(extensions.digest(coalesce(string_agg(id::text, ',' order by id), ''), 'sha256'), 'hex') from auth.users)
        <> '9ff37422ced14bfe9c69c22463ca9ac80ad53e0213eabf782ddea71ae8f7537a'
      or (select encode(extensions.digest(coalesce(string_agg(id::text, ',' order by id), ''), 'sha256'), 'hex') from public.users)
        <> '9ff37422ced14bfe9c69c22463ca9ac80ad53e0213eabf782ddea71ae8f7537a'
      or (select encode(extensions.digest(coalesce(string_agg(id::text || ':' || role::text, ',' order by id), ''), 'sha256'), 'hex') from public.users)
        <> 'f33065cc67b8ad1dfca784432a3961d907322bf32d3bb36e83f47f20cdcf33d0'
    then
      raise exception using errcode = 'P0001', message = 'PUBLIC_BETA_CLEANUP_ASSERTION_FAILED';
    end if;
  elsif v_mode = 'fresh_replay' then
    if exists (select 1 from auth.users)
      or exists (select 1 from public.users)
      or exists (select 1 from public.worker_profiles)
    then
      raise exception using errcode = 'P0001', message = 'PUBLIC_BETA_CLEANUP_ASSERTION_FAILED';
    end if;
  end if;
end;
$$;
