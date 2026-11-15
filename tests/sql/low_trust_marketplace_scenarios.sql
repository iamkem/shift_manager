-- Local disposable database only. Statements commit separately so a hold
-- opened during publish is still visible afterwards. RPCs run as
-- authenticated. Recorded timestamps are moved between statements so the
-- slow-attacker and reporter-age cases do not share one frozen now().
-- Run: node scripts/run-local-trust-scenarios.mjs

\set ON_ERROR_STOP on

DELETE FROM public.businesses
WHERE name LIKE 'Qa %';
DELETE FROM auth.users
WHERE email LIKE '%@trust-hold.example';

CREATE TEMP TABLE IF NOT EXISTS qa_actor (
  label text primary key,
  user_id uuid not null,
  session_id uuid not null
);
TRUNCATE qa_actor;

CREATE OR REPLACE FUNCTION pg_temp.qa_make(
  p_label text,
  p_email text,
  p_ip inet,
  p_phone text default null
)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  v_user uuid := gen_random_uuid();
  v_session uuid := gen_random_uuid();
BEGIN
  INSERT INTO auth.users (
    id, instance_id, aud, role, email, email_confirmed_at,
    phone, phone_confirmed_at, created_at, updated_at
  ) VALUES (
    v_user,
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    p_email,
    now(),
    p_phone,
    CASE WHEN p_phone IS NULL THEN NULL ELSE now() END,
    now(),
    now()
  );
  INSERT INTO auth.sessions (id, user_id, created_at, updated_at, ip)
  VALUES (v_session, v_user, now(), now(), p_ip);
  INSERT INTO qa_actor (label, user_id, session_id)
  VALUES (p_label, v_user, v_session)
  ON CONFLICT (label) DO UPDATE
  SET user_id = excluded.user_id, session_id = excluded.session_id;
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.qa_bind(p_label text)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  v_user uuid;
  v_session uuid;
BEGIN
  SELECT user_id, session_id INTO v_user, v_session
  FROM qa_actor WHERE label = p_label;
  PERFORM set_config('request.jwt.claim.sub', v_user::text, false);
  PERFORM set_config('request.jwt.claim.session_id', v_session::text, false);
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_user, 'session_id', v_session, 'aal', 'aal1')::text,
    false
  );
END;
$$;

-- Normal café, unique session IP, no phone: publishes.
SELECT pg_temp.qa_make('normal', 'normal-cafe@trust-hold.example', '198.51.100.10'::inet, null);
SELECT pg_temp.qa_bind('normal');
SET ROLE authenticated;
SELECT public.create_business('Qa Normal Cafe', '12 Le Loi Hue', 'Chu quan', '0900000101') AS normal_business \gset
SELECT public.save_business_shift_v2(
  :'normal_business'::uuid, null, 'service'::public.job_type,
  'Ca sang', 'Pha che va phuc vu tai quay',
  now() + interval '2 days', now() + interval '2 days 4 hours',
  2, 150000, '12 Le Loi Hue', null, null, null, '{}'::text[], '{}'::text[], true
) AS normal_shift \gset
RESET ROLE;

DO $$
BEGIN
  IF (SELECT marketplace_status FROM public.businesses WHERE name = 'Qa Normal Cafe') <> 'active' THEN
    RAISE EXCEPTION 'FAIL: normal café was held';
  END IF;
  IF (SELECT s.status FROM public.shifts s JOIN public.businesses b ON b.id = s.business_id WHERE b.name = 'Qa Normal Cafe' AND s.title = 'Ca sang') <> 'open' THEN
    RAISE EXCEPTION 'FAIL: normal café could not publish';
  END IF;
  RAISE NOTICE 'normal café published';
END $$;

-- Missing session IP holds unless the phone is already verified.
SELECT pg_temp.qa_make('noip', 'no-ip@trust-hold.example', null, null);
SELECT pg_temp.qa_bind('noip');
SET ROLE authenticated;
SELECT public.create_business('Qa No Ip Cafe', '1 Hung Vuong', 'Bo', '0900000111') AS noip_business \gset
RESET ROLE;
DO $$
BEGIN
  IF (SELECT marketplace_status FROM public.businesses WHERE name = 'Qa No Ip Cafe') <> 'pending_review' THEN
    RAISE EXCEPTION 'FAIL: missing IP was treated as clean';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM private.marketplace_holds h
    JOIN public.businesses b ON b.id = h.business_id
    WHERE b.name = 'Qa No Ip Cafe'
      AND h.reason = 'missing_session_signal'
      AND h.cleared_at IS NULL
  ) THEN
    RAISE EXCEPTION 'FAIL: missing IP did not record a hold';
  END IF;
END $$;

SELECT pg_temp.qa_make('noip-phone', 'no-ip-phone@trust-hold.example', null, '+84900000112');
SELECT pg_temp.qa_bind('noip-phone');
SET ROLE authenticated;
SELECT public.create_business('Qa No Ip Phone Cafe', '2 Hung Vuong', 'Co', '0900000112') AS noip_phone_business \gset
RESET ROLE;
DO $$
BEGIN
  IF (SELECT marketplace_status FROM public.businesses WHERE name = 'Qa No Ip Phone Cafe') <> 'active' THEN
    RAISE EXCEPTION 'FAIL: phone-verified café without an IP was held';
  END IF;
END $$;

-- Publish-time IP hold must commit with the draft, not roll back.
-- Age earlier accounts so the 10-minute burst gate is not what this scenario measures.
UPDATE auth.users SET created_at = now() - interval '3 hours' WHERE email LIKE '%@trust-hold.example';
UPDATE public.businesses SET created_at = now() - interval '3 hours' WHERE name LIKE 'Qa %';
UPDATE private.business_creation_signals SET created_at = now() - interval '3 hours'
WHERE business_id IN (SELECT id FROM public.businesses WHERE name LIKE 'Qa %');
SELECT pg_temp.qa_make('holder', 'holder@trust-hold.example', '198.51.100.77'::inet, null);
SELECT pg_temp.qa_bind('holder');
SET ROLE authenticated;
SELECT public.create_business('Qa Hold Cafe', '4 Nguyen Hue', 'An', '0900000177') AS hold_business \gset
RESET ROLE;
SELECT pg_temp.qa_make('neighbor', 'neighbor@trust-hold.example', '198.51.100.77'::inet, null);
SELECT pg_temp.qa_bind('neighbor');
SET ROLE authenticated;
SELECT public.create_business('Qa Neighbor Cafe', '5 Nguyen Hue', 'Ba', '0900000178') AS neighbor_business \gset
RESET ROLE;
SELECT pg_temp.qa_bind('holder');
SET ROLE authenticated;
SELECT public.save_business_shift_v2(
  :'hold_business'::uuid, null, 'service'::public.job_type,
  'Ca bi giu', 'Ca nay phai thanh ban nhap khi bi giu',
  now() + interval '3 days', now() + interval '3 days 4 hours',
  1, 120000, '4 Nguyen Hue', null, null, null, '{}'::text[], '{}'::text[], true
) AS held_shift \gset
RESET ROLE;
DO $$
BEGIN
  IF (SELECT marketplace_status FROM public.businesses WHERE name = 'Qa Hold Cafe') <> 'pending_review' THEN
    RAISE EXCEPTION 'FAIL: publish hold did not persist';
  END IF;
  IF (SELECT s.status FROM public.shifts s JOIN public.businesses b ON b.id = s.business_id WHERE b.name = 'Qa Hold Cafe' AND s.title = 'Ca bi giu') <> 'draft' THEN
    RAISE EXCEPTION 'FAIL: newly held publish was not saved as a draft';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM private.marketplace_holds h
    JOIN public.businesses b ON b.id = h.business_id
    WHERE b.name = 'Qa Hold Cafe'
      AND h.reason = 'shared_session_ip_on_publish'
      AND h.cleared_at IS NULL
  ) THEN
    RAISE EXCEPTION 'FAIL: publish hold row is missing';
  END IF;
  RAISE NOTICE 'publish hold persisted';
END $$;

-- Report hold survives phone OTP. Reporters are aged in a later statement.
UPDATE auth.users SET created_at = now() - interval '3 hours' WHERE email LIKE '%@trust-hold.example';
UPDATE public.businesses SET created_at = now() - interval '3 hours' WHERE name LIKE 'Qa %';
UPDATE private.business_creation_signals SET created_at = now() - interval '3 hours'
WHERE business_id IN (SELECT id FROM public.businesses WHERE name LIKE 'Qa %');
SELECT pg_temp.qa_make('report-owner', 'report-owner@trust-hold.example', '198.51.100.90'::inet, null);
SELECT pg_temp.qa_bind('report-owner');
SET ROLE authenticated;
SELECT public.create_business('Qa Report Cafe', '8 Le Loi', 'Dung', '0900000190') AS report_business \gset
SELECT public.save_business_shift_v2(
  :'report_business'::uuid, null, 'service'::public.job_type,
  'Ca bi bao cao', 'Mo ta ca lam de nguoi khac bao cao',
  now() + interval '4 days', now() + interval '4 days 4 hours',
  1, 100000, '8 Le Loi', null, null, null, '{}'::text[], '{}'::text[], true
) AS report_shift \gset
RESET ROLE;

SELECT pg_temp.qa_make('rep1', 'rep1@trust-hold.example', '203.0.113.21'::inet, '+84900000201');
SELECT pg_temp.qa_make('rep2', 'rep2@trust-hold.example', '203.0.113.22'::inet, '+84900000202');
SELECT pg_temp.qa_make('rep3', 'rep3@trust-hold.example', '203.0.113.23'::inet, '+84900000203');
UPDATE auth.users
SET created_at = now() - interval '8 days',
    phone_confirmed_at = now() - interval '8 days'
WHERE email IN ('rep1@trust-hold.example', 'rep2@trust-hold.example', 'rep3@trust-hold.example');

SELECT pg_temp.qa_bind('rep1');
SET ROLE authenticated;
SELECT public.report_listing(:'report_shift'::uuid, 'safety', 'qa report one');
RESET ROLE;
SELECT pg_temp.qa_bind('rep2');
SET ROLE authenticated;
SELECT public.report_listing(:'report_shift'::uuid, 'work_mismatch', 'qa report two');
RESET ROLE;
SELECT pg_temp.qa_bind('rep3');
SET ROLE authenticated;
SELECT public.report_listing(:'report_shift'::uuid, 'behavior', 'qa report three');
RESET ROLE;

DO $$
BEGIN
  IF (SELECT marketplace_status FROM public.businesses WHERE name = 'Qa Report Cafe') <> 'pending_review' THEN
    RAISE EXCEPTION 'FAIL: three eligible reports did not hold the shop';
  END IF;
END $$;

UPDATE auth.users
SET phone = '+84900000190',
    phone_confirmed_at = now()
WHERE email = 'report-owner@trust-hold.example';

DO $$
BEGIN
  IF (SELECT marketplace_status FROM public.businesses WHERE name = 'Qa Report Cafe') <> 'pending_review' THEN
    RAISE EXCEPTION 'FAIL: phone OTP cleared a report hold';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM private.marketplace_holds h
    JOIN public.businesses b ON b.id = h.business_id
    WHERE b.name = 'Qa Report Cafe'
      AND h.reason = 'listing_reports'
      AND h.cleared_at IS NULL
  ) THEN
    RAISE EXCEPTION 'FAIL: report hold row was cleared';
  END IF;
  RAISE NOTICE 'report hold survived phone';
END $$;

-- A verified case is alerted, not held.
UPDATE auth.users SET created_at = now() - interval '3 hours' WHERE email LIKE '%@trust-hold.example';
UPDATE public.businesses SET created_at = now() - interval '3 hours' WHERE name LIKE 'Qa %';
UPDATE private.business_creation_signals SET created_at = now() - interval '3 hours'
WHERE business_id IN (SELECT id FROM public.businesses WHERE name LIKE 'Qa %');
SELECT pg_temp.qa_make('verified-owner', 'verified-owner@trust-hold.example', '198.51.100.91'::inet, null);
SELECT pg_temp.qa_bind('verified-owner');
SET ROLE authenticated;
SELECT public.create_business('Qa Verified Cafe', '9 Le Loi', 'Giang', '0900000191') AS verified_business \gset
SELECT public.save_business_shift_v2(
  :'verified_business'::uuid, null, 'service'::public.job_type,
  'Ca da xac minh', 'Mo ta ca lam cua noi da xac minh',
  now() + interval '5 days', now() + interval '5 days 4 hours',
  1, 100000, '9 Le Loi', null, null, null, '{}'::text[], '{}'::text[], true
) AS verified_shift \gset
RESET ROLE;
UPDATE public.business_verification_cases
SET status = 'verified'
WHERE business_id = :'verified_business'::uuid;

SELECT pg_temp.qa_make('vrep1', 'vrep1@trust-hold.example', '203.0.113.31'::inet, '+84900000301');
SELECT pg_temp.qa_make('vrep2', 'vrep2@trust-hold.example', '203.0.113.32'::inet, '+84900000302');
SELECT pg_temp.qa_make('vrep3', 'vrep3@trust-hold.example', '203.0.113.33'::inet, '+84900000303');
UPDATE auth.users
SET created_at = now() - interval '8 days',
    phone_confirmed_at = now() - interval '8 days'
WHERE email IN ('vrep1@trust-hold.example', 'vrep2@trust-hold.example', 'vrep3@trust-hold.example');
SELECT pg_temp.qa_bind('vrep1');
SET ROLE authenticated;
SELECT public.report_listing(:'verified_shift'::uuid, 'safety', 'verified report one');
RESET ROLE;
SELECT pg_temp.qa_bind('vrep2');
SET ROLE authenticated;
SELECT public.report_listing(:'verified_shift'::uuid, 'safety', 'verified report two');
RESET ROLE;
SELECT pg_temp.qa_bind('vrep3');
SET ROLE authenticated;
SELECT public.report_listing(:'verified_shift'::uuid, 'safety', 'verified report three');
RESET ROLE;
DO $$
BEGIN
  IF (SELECT marketplace_status FROM public.businesses WHERE name = 'Qa Verified Cafe') <> 'active' THEN
    RAISE EXCEPTION 'FAIL: verified shop was held by reports';
  END IF;
  IF EXISTS (
    SELECT 1 FROM private.marketplace_holds h
    JOIN public.businesses b ON b.id = h.business_id
    WHERE b.name = 'Qa Verified Cafe'
      AND h.reason = 'listing_reports'
      AND h.cleared_at IS NULL
  ) THEN
    RAISE EXCEPTION 'FAIL: verified shop has a report hold';
  END IF;
  RAISE NOTICE 'verified shop not held';
END $$;

-- Admin restore, then the same shared IP can publish without a new IP hold.
SELECT pg_temp.qa_make('admin', 'qa-admin@trust-hold.example', '198.51.100.5'::inet, null);
UPDATE public.users SET role = 'admin'
WHERE id = (SELECT user_id FROM qa_actor WHERE label = 'admin');
INSERT INTO auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
VALUES (
  '00000000-0000-4000-8000-0000000000a1',
  (SELECT user_id FROM qa_actor WHERE label = 'admin'),
  'qa',
  'totp'::auth.factor_type,
  'verified'::auth.factor_status,
  now(),
  now(),
  'qa-factor-secret'
);
UPDATE auth.sessions
SET aal = 'aal2'::auth.aal_level,
    factor_id = '00000000-0000-4000-8000-0000000000a1'
WHERE id = (SELECT session_id FROM qa_actor WHERE label = 'admin');
INSERT INTO public.admin_trusted_mfa_factors (user_id, factor_id)
VALUES (
  (SELECT user_id FROM qa_actor WHERE label = 'admin'),
  '00000000-0000-4000-8000-0000000000a1'
);

SELECT set_config('request.jwt.claim.sub', (SELECT user_id::text FROM qa_actor WHERE label = 'admin'), false);
SELECT set_config('request.jwt.claim.session_id', (SELECT session_id::text FROM qa_actor WHERE label = 'admin'), false);
SELECT set_config(
  'request.jwt.claims',
  json_build_object(
    'sub', (SELECT user_id FROM qa_actor WHERE label = 'admin'),
    'session_id', (SELECT session_id FROM qa_actor WHERE label = 'admin'),
    'aal', 'aal2'
  )::text,
  false
);
SET ROLE authenticated;
SELECT public.restore_business_marketplace(:'hold_business'::uuid, 'qa release after review');
RESET ROLE;

SELECT pg_temp.qa_bind('holder');
SET ROLE authenticated;
SELECT public.save_business_shift_v2(
  :'hold_business'::uuid, :'held_shift'::uuid, 'service'::public.job_type,
  'Ca duoc duyet', 'Ca nay duoc dang sau khi quan tri vien mo lai',
  now() + interval '3 days', now() + interval '3 days 4 hours',
  1, 120000, '4 Nguyen Hue', null, null, null, '{}'::text[], '{}'::text[], true
);
RESET ROLE;
DO $$
BEGIN
  IF (SELECT marketplace_status FROM public.businesses WHERE name = 'Qa Hold Cafe') <> 'active' THEN
    RAISE EXCEPTION 'FAIL: restore then publish re-held the shop';
  END IF;
  IF (SELECT s.status FROM public.shifts s JOIN public.businesses b ON b.id = s.business_id WHERE b.name = 'Qa Hold Cafe' AND s.title = 'Ca duoc duyet') <> 'open' THEN
    RAISE EXCEPTION 'FAIL: restored shop could not publish';
  END IF;
  RAISE NOTICE 'restore then publish';
END $$;

-- Slow same-IP run: four owners are moved 10 minutes apart after they exist,
-- outside the 10-minute burst, and still inside the 7-day IP window.
UPDATE auth.users SET created_at = now() - interval '3 hours' WHERE email LIKE '%@trust-hold.example';
UPDATE public.businesses SET created_at = now() - interval '3 hours' WHERE name LIKE 'Qa %';
UPDATE private.business_creation_signals SET created_at = now() - interval '3 hours'
WHERE business_id IN (SELECT id FROM public.businesses WHERE name LIKE 'Qa %');
SELECT pg_temp.qa_make('slow1', 'slow-1@trust-hold.example', '203.0.113.80'::inet, null);
SELECT pg_temp.qa_make('slow2', 'slow-2@trust-hold.example', '203.0.113.80'::inet, null);
SELECT pg_temp.qa_make('slow3', 'slow-3@trust-hold.example', '203.0.113.80'::inet, null);
SELECT pg_temp.qa_make('slow4', 'slow-4@trust-hold.example', '203.0.113.80'::inet, null);
SELECT pg_temp.qa_bind('slow1');
SET ROLE authenticated;
SELECT public.create_business('Qa Slow 1', '1 Bach Dang', 'Mot', '0902000001');
RESET ROLE;
UPDATE auth.users SET created_at = now() - interval '40 minutes' WHERE email = 'slow-1@trust-hold.example';
UPDATE public.businesses SET created_at = now() - interval '40 minutes' WHERE name = 'Qa Slow 1';
UPDATE private.business_creation_signals s
SET created_at = now() - interval '40 minutes'
FROM public.businesses b
WHERE b.id = s.business_id AND b.name = 'Qa Slow 1';

SELECT pg_temp.qa_bind('slow2');
SET ROLE authenticated;
SELECT public.create_business('Qa Slow 2', '2 Bach Dang', 'Hai', '0902000002');
RESET ROLE;
UPDATE auth.users SET created_at = now() - interval '30 minutes' WHERE email = 'slow-2@trust-hold.example';
UPDATE public.businesses SET created_at = now() - interval '30 minutes' WHERE name = 'Qa Slow 2';
UPDATE private.business_creation_signals s
SET created_at = now() - interval '30 minutes'
FROM public.businesses b
WHERE b.id = s.business_id AND b.name = 'Qa Slow 2';

SELECT pg_temp.qa_bind('slow3');
SET ROLE authenticated;
SELECT public.create_business('Qa Slow 3', '3 Bach Dang', 'Ba', '0902000003');
RESET ROLE;
UPDATE auth.users SET created_at = now() - interval '20 minutes' WHERE email = 'slow-3@trust-hold.example';
UPDATE public.businesses SET created_at = now() - interval '20 minutes' WHERE name = 'Qa Slow 3';
UPDATE private.business_creation_signals s
SET created_at = now() - interval '20 minutes'
FROM public.businesses b
WHERE b.id = s.business_id AND b.name = 'Qa Slow 3';

SELECT pg_temp.qa_bind('slow4');
SET ROLE authenticated;
SELECT public.create_business('Qa Slow 4', '4 Bach Dang', 'Bon', '0902000004');
RESET ROLE;
UPDATE auth.users SET created_at = now() - interval '10 minutes' WHERE email = 'slow-4@trust-hold.example';
UPDATE public.businesses SET created_at = now() - interval '10 minutes' WHERE name = 'Qa Slow 4';
UPDATE private.business_creation_signals s
SET created_at = now() - interval '10 minutes'
FROM public.businesses b
WHERE b.id = s.business_id AND b.name = 'Qa Slow 4';

SELECT pg_temp.qa_make('slow-next', 'slow-next@trust-hold.example', '203.0.113.80'::inet, null);
SELECT pg_temp.qa_bind('slow-next');
SET ROLE authenticated;
SELECT public.create_business('Qa Slow Next', '9 Bach Dang', 'Hoa', '0902000099') AS slow_business \gset
RESET ROLE;
DO $$
BEGIN
  IF (SELECT marketplace_status FROM public.businesses WHERE name = 'Qa Slow Next') <> 'pending_review' THEN
    RAISE EXCEPTION 'FAIL: slow attacker next shop was not held';
  END IF;
  RAISE NOTICE 'slow attacker held';
END $$;

-- Cohort shape: many accounts, one IP. Later creates hit the exact-IP cap.
UPDATE auth.users SET created_at = now() - interval '3 hours' WHERE email LIKE '%@trust-hold.example';
UPDATE public.businesses SET created_at = now() - interval '3 hours' WHERE name LIKE 'Qa %';
UPDATE private.business_creation_signals SET created_at = now() - interval '3 hours'
WHERE business_id IN (SELECT id FROM public.businesses WHERE name LIKE 'Qa %');
DO $$
DECLARE
  v_i integer;
  v_user uuid;
  v_session uuid;
  v_created integer := 0;
  v_limited integer := 0;
  v_business uuid;
BEGIN
  FOR v_i IN 1..8 LOOP
    v_user := gen_random_uuid();
    v_session := gen_random_uuid();
    INSERT INTO auth.users (
      id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at
    ) VALUES (
      v_user, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'cohort-' || v_i || '@trust-hold.example', now(), now(), now()
    );
    INSERT INTO auth.sessions (id, user_id, created_at, updated_at, ip)
    VALUES (v_session, v_user, now(), now(), '203.0.113.10');
    PERFORM set_config('request.jwt.claim.sub', v_user::text, true);
    PERFORM set_config('request.jwt.claim.session_id', v_session::text, true);
    PERFORM set_config(
      'request.jwt.claims',
      json_build_object('sub', v_user, 'session_id', v_session, 'aal', 'aal1')::text,
      true
    );
    BEGIN
      EXECUTE 'SET LOCAL ROLE authenticated';
      v_business := public.create_business(
        'Qa Cohort ' || v_i, v_i || ' Tran Phu', 'Owner', '090100' || lpad(v_i::text, 4, '0')
      );
      EXECUTE 'RESET ROLE';
      v_created := v_created + 1;
    EXCEPTION
      WHEN OTHERS THEN
        EXECUTE 'RESET ROLE';
        IF SQLERRM LIKE '%BUSINESS_CREATION_RATE_LIMIT%' THEN
          v_limited := v_limited + 1;
        ELSE
          RAISE;
        END IF;
    END;
  END LOOP;
  IF v_created > 5 THEN
    RAISE EXCEPTION 'FAIL: cohort created % shops', v_created;
  END IF;
  IF v_limited < 1 THEN
    RAISE EXCEPTION 'FAIL: cohort was not rate limited';
  END IF;
END $$;

DELETE FROM public.businesses WHERE name LIKE 'Qa %';
DELETE FROM auth.users WHERE email LIKE '%@trust-hold.example';
