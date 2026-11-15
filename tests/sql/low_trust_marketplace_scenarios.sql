-- Local disposable database only. Statements commit separately so a hold
-- opened during publish is still visible afterwards. RPCs run as
-- authenticated. Recorded timestamps are moved between statements so the
-- slow-attacker and reporter-age cases do not share one frozen now().
-- Run: node scripts/run-local-trust-scenarios.mjs

\set ON_ERROR_STOP on

DELETE FROM public.businesses
WHERE name LIKE 'Qa %';
DELETE FROM auth.users
WHERE email LIKE '%@trust-hold.example'
   OR email = 'owner@qa-abuse.test';
DELETE FROM private.marketplace_abuse_email_domains
WHERE domain = 'qa-abuse.test';

-- Disposable local key only. The migration does not create this secret.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM vault.decrypted_secrets WHERE name = 'listing_report_ip_hmac_key'
  ) THEN
    PERFORM vault.create_secret(
      'qa-local-listing-report-hmac',
      'listing_report_ip_hmac_key',
      'disposable local replay only'
    );
  END IF;
END $$;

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

-- Phone OTP releases a shared-IP hold.
UPDATE auth.users SET created_at = now() - interval '3 hours' WHERE email LIKE '%@trust-hold.example';
UPDATE public.businesses SET created_at = now() - interval '3 hours' WHERE name LIKE 'Qa %';
UPDATE private.business_creation_signals SET created_at = now() - interval '3 hours'
WHERE business_id IN (SELECT id FROM public.businesses WHERE name LIKE 'Qa %');
SELECT pg_temp.qa_make('otp-a', 'otp-a@trust-hold.example', '198.51.100.40'::inet, null);
SELECT pg_temp.qa_bind('otp-a');
SET ROLE authenticated;
SELECT public.create_business('Qa Otp Anchor', '40 Le Loi', 'An', '0904000040');
RESET ROLE;
SELECT pg_temp.qa_make('otp-b', 'otp-b@trust-hold.example', '198.51.100.40'::inet, null);
SELECT pg_temp.qa_bind('otp-b');
SET ROLE authenticated;
SELECT public.create_business('Qa Otp Shared', '41 Le Loi', 'Binh', '0904000041');
RESET ROLE;
UPDATE auth.users
SET phone = '0904000041', phone_confirmed_at = now()
WHERE email = 'otp-b@trust-hold.example';
DO $$
BEGIN
  IF (SELECT marketplace_status FROM public.businesses WHERE name = 'Qa Otp Shared') <> 'active' THEN
    RAISE EXCEPTION 'FAIL: phone OTP did not release the shared-IP hold';
  END IF;
  IF EXISTS (
    SELECT 1 FROM private.marketplace_holds h
    JOIN public.businesses b ON b.id = h.business_id
    WHERE b.name = 'Qa Otp Shared'
      AND h.reason = 'shared_session_ip'
      AND h.cleared_at IS NULL
  ) THEN
    RAISE EXCEPTION 'FAIL: shared-IP hold stayed open after phone OTP';
  END IF;
  RAISE NOTICE 'phone OTP released shared IP';
END $$;

-- Phone OTP releases a missing-session hold.
SELECT pg_temp.qa_make('otp-miss', 'otp-miss@trust-hold.example', null, null);
SELECT pg_temp.qa_bind('otp-miss');
SET ROLE authenticated;
SELECT public.create_business('Qa Otp Missing', '42 Le Loi', 'Cam', '0904000042');
RESET ROLE;
UPDATE auth.users
SET phone = '0904000042', phone_confirmed_at = now()
WHERE email = 'otp-miss@trust-hold.example';
DO $$
BEGIN
  IF (SELECT marketplace_status FROM public.businesses WHERE name = 'Qa Otp Missing') <> 'active' THEN
    RAISE EXCEPTION 'FAIL: phone OTP did not release the missing-session hold';
  END IF;
  IF EXISTS (
    SELECT 1 FROM private.marketplace_holds h
    JOIN public.businesses b ON b.id = h.business_id
    WHERE b.name = 'Qa Otp Missing'
      AND h.reason = 'missing_session_signal'
      AND h.cleared_at IS NULL
  ) THEN
    RAISE EXCEPTION 'FAIL: missing-session hold stayed open after phone OTP';
  END IF;
  RAISE NOTICE 'phone OTP released missing session';
END $$;

-- A missing session at publish holds the shop and saves a draft.
UPDATE auth.users SET created_at = now() - interval '3 hours' WHERE email LIKE '%@trust-hold.example';
UPDATE public.businesses SET created_at = now() - interval '3 hours' WHERE name LIKE 'Qa %';
UPDATE private.business_creation_signals SET created_at = now() - interval '3 hours'
WHERE business_id IN (SELECT id FROM public.businesses WHERE name LIKE 'Qa %');
SELECT pg_temp.qa_make('pub-miss', 'pub-miss@trust-hold.example', '198.51.100.60'::inet, null);
SELECT pg_temp.qa_bind('pub-miss');
SET ROLE authenticated;
SELECT public.create_business('Qa Publish Missing', '60 Le Loi', 'Dung', '0904000060');
RESET ROLE;
UPDATE auth.sessions
SET ip = null
WHERE id = (SELECT session_id FROM qa_actor WHERE label = 'pub-miss');
SELECT pg_temp.qa_bind('pub-miss');
SET ROLE authenticated;
SELECT public.save_business_shift_v2(
  (SELECT id FROM public.businesses WHERE name = 'Qa Publish Missing'),
  null, 'service'::public.job_type,
  'Ca mat tin hieu', 'Ca nay duoc luu nhap',
  now() + interval '2 days', now() + interval '2 days 4 hours',
  1, 100000, '60 Le Loi', null, null, null, '{}'::text[], '{}'::text[], true
);
RESET ROLE;
DO $$
BEGIN
  IF (SELECT marketplace_status FROM public.businesses WHERE name = 'Qa Publish Missing') <> 'pending_review' THEN
    RAISE EXCEPTION 'FAIL: missing session at publish was treated as clean';
  END IF;
  IF (SELECT s.status FROM public.shifts s JOIN public.businesses b ON b.id = s.business_id WHERE b.name = 'Qa Publish Missing' AND s.title = 'Ca mat tin hieu') <> 'draft' THEN
    RAISE EXCEPTION 'FAIL: missing-session publish was not saved as a draft';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM private.marketplace_holds h
    JOIN public.businesses b ON b.id = h.business_id
    WHERE b.name = 'Qa Publish Missing'
      AND h.reason = 'missing_session_signal'
      AND h.cleared_at IS NULL
  ) THEN
    RAISE EXCEPTION 'FAIL: missing session at publish did not record a hold';
  END IF;
  RAISE NOTICE 'missing session at publish held';
END $$;

-- Abuse domain escalates a shop that was already pending.
INSERT INTO private.marketplace_abuse_email_domains (domain, reason)
VALUES ('qa-abuse.test', 'local replay only')
ON CONFLICT (domain) DO NOTHING;
SELECT pg_temp.qa_make('abuse', 'owner@qa-abuse.test', null, null);
SELECT pg_temp.qa_bind('abuse');
SET ROLE authenticated;
SELECT public.create_business('Qa Abuse Cafe', '70 Le Loi', 'Giang', '0904000070');
RESET ROLE;
DO $$
BEGIN
  IF (SELECT marketplace_status FROM public.businesses WHERE name = 'Qa Abuse Cafe') <> 'restricted' THEN
    RAISE EXCEPTION 'FAIL: abuse domain did not restrict a pending shop';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.business_verification_events e
    JOIN public.business_verification_cases c ON c.id = e.case_id
    JOIN public.businesses b ON b.id = c.business_id
    WHERE b.name = 'Qa Abuse Cafe'
      AND e.payload->>'previousStatus' = 'pending_review'
      AND e.payload->>'reason' = 'previously_abused_email_domain'
  ) THEN
    RAISE EXCEPTION 'FAIL: abuse domain did not record the pending shop';
  END IF;
  RAISE NOTICE 'abuse domain escalated pending shop';
END $$;

-- A verified name change moves the case to under_review.
UPDATE auth.users SET created_at = now() - interval '3 hours' WHERE email LIKE '%@trust-hold.example';
UPDATE public.businesses SET created_at = now() - interval '3 hours' WHERE name LIKE 'Qa %';
UPDATE private.business_creation_signals SET created_at = now() - interval '3 hours'
WHERE business_id IN (SELECT id FROM public.businesses WHERE name LIKE 'Qa %');
SELECT pg_temp.qa_make('profile', 'profile@trust-hold.example', '198.51.100.71'::inet, null);
SELECT pg_temp.qa_bind('profile');
SET ROLE authenticated;
SELECT public.create_business('Qa Profile Cafe', '71 Le Loi', 'Ha', '0904000071');
RESET ROLE;
INSERT INTO public.business_verification_cases (business_id, status)
SELECT id, 'verified' FROM public.businesses WHERE name = 'Qa Profile Cafe'
ON CONFLICT (business_id) DO UPDATE SET status = 'verified';
UPDATE public.businesses SET is_verified = true WHERE name = 'Qa Profile Cafe';
SELECT pg_temp.qa_bind('profile');
SET ROLE authenticated;
SELECT public.save_business_workplace_profile(
  (SELECT id FROM public.businesses WHERE name = 'Qa Profile Cafe'),
  'Qa Profile Cafe Renamed',
  'cafe',
  '',
  '71 Le Loi',
  null,
  null,
  '',
  ''
);
RESET ROLE;
DO $$
BEGIN
  IF (SELECT c.status FROM public.business_verification_cases c JOIN public.businesses b ON b.id = c.business_id WHERE b.name = 'Qa Profile Cafe Renamed') <> 'under_review' THEN
    RAISE EXCEPTION 'FAIL: verified name change did not set under_review';
  END IF;
  RAISE NOTICE 'verified profile moved under review';
END $$;

-- Young and otherwise ineligible reporters do not hold a shop.
UPDATE auth.users SET created_at = now() - interval '3 hours' WHERE email LIKE '%@trust-hold.example';
UPDATE public.businesses SET created_at = now() - interval '3 hours' WHERE name LIKE 'Qa %';
UPDATE private.business_creation_signals SET created_at = now() - interval '3 hours'
WHERE business_id IN (SELECT id FROM public.businesses WHERE name LIKE 'Qa %');
SELECT pg_temp.qa_make('young-shop', 'young-shop@trust-hold.example', '198.51.100.80'::inet, null);
SELECT pg_temp.qa_bind('young-shop');
SET ROLE authenticated;
SELECT public.create_business('Qa Young Reports', '80 Le Loi', 'Ich', '0904000080') AS young_business \gset
SELECT public.save_business_shift_v2(
  :'young_business'::uuid, null, 'service'::public.job_type,
  'Ca tre', 'Ca mo de bao cao khong du dieu kien',
  now() + interval '2 days', now() + interval '2 days 4 hours',
  1, 100000, '80 Le Loi', null, null, null, '{}'::text[], '{}'::text[], true
) AS young_shift \gset
RESET ROLE;
SELECT pg_temp.qa_make('young-1', 'young-1@trust-hold.example', '198.51.100.81'::inet, '0904110001');
SELECT pg_temp.qa_make('young-2', 'young-2@trust-hold.example', '198.51.100.82'::inet, '0904110002');
SELECT pg_temp.qa_make('young-3', 'young-3@trust-hold.example', '198.51.100.83'::inet, '0904110003');
SELECT pg_temp.qa_make('ineligible', 'ineligible@trust-hold.example', '198.51.100.84'::inet, '0904110004');
UPDATE auth.users SET created_at = now() - interval '8 days' WHERE email = 'ineligible@trust-hold.example';
SELECT pg_temp.qa_bind('young-1');
SET ROLE authenticated;
SELECT public.report_listing(:'young_shift'::uuid, 'safety', 'young report one');
RESET ROLE;
SELECT pg_temp.qa_bind('young-2');
SET ROLE authenticated;
SELECT public.report_listing(:'young_shift'::uuid, 'safety', 'young report two');
RESET ROLE;
SELECT pg_temp.qa_bind('young-3');
SET ROLE authenticated;
SELECT public.report_listing(:'young_shift'::uuid, 'safety', 'young report three');
RESET ROLE;
SELECT pg_temp.qa_bind('ineligible');
SET ROLE authenticated;
SELECT public.report_listing(:'young_shift'::uuid, 'behavior', 'old account fresh phone');
RESET ROLE;
DO $$
BEGIN
  IF (SELECT marketplace_status FROM public.businesses WHERE name = 'Qa Young Reports') <> 'active' THEN
    RAISE EXCEPTION 'FAIL: ineligible reporters held the shop';
  END IF;
  IF EXISTS (
    SELECT 1 FROM private.marketplace_holds h
    JOIN public.businesses b ON b.id = h.business_id
    WHERE b.name = 'Qa Young Reports'
      AND h.reason = 'listing_reports'
      AND h.cleared_at IS NULL
  ) THEN
    RAISE EXCEPTION 'FAIL: ineligible reporters opened a listing hold';
  END IF;
  RAISE NOTICE 'ineligible reporters excluded';
END $$;

-- Five other owners on the exact IP block the next publish.
UPDATE auth.users SET created_at = now() - interval '3 hours' WHERE email LIKE '%@trust-hold.example';
UPDATE public.businesses SET created_at = now() - interval '3 hours' WHERE name LIKE 'Qa %';
UPDATE private.business_creation_signals SET created_at = now() - interval '3 hours'
WHERE business_id IN (SELECT id FROM public.businesses WHERE name LIKE 'Qa %');
SELECT pg_temp.qa_make('cap', 'cap@trust-hold.example', '198.51.100.50'::inet, null);
SELECT pg_temp.qa_make('cap-1', 'cap-1@trust-hold.example', '198.51.100.51'::inet, null);
SELECT pg_temp.qa_make('cap-2', 'cap-2@trust-hold.example', '198.51.100.52'::inet, null);
SELECT pg_temp.qa_make('cap-3', 'cap-3@trust-hold.example', '198.51.100.53'::inet, null);
SELECT pg_temp.qa_make('cap-4', 'cap-4@trust-hold.example', '198.51.100.54'::inet, null);
SELECT pg_temp.qa_make('cap-5', 'cap-5@trust-hold.example', '198.51.100.55'::inet, null);
UPDATE auth.users SET created_at = now() - interval '3 hours'
WHERE email IN (
  'cap-1@trust-hold.example', 'cap-2@trust-hold.example', 'cap-3@trust-hold.example',
  'cap-4@trust-hold.example', 'cap-5@trust-hold.example'
);
SELECT pg_temp.qa_bind('cap');
SET ROLE authenticated;
SELECT public.create_business('Qa Cap Cafe', '50 Le Loi', 'Khue', '0904000050');
RESET ROLE;
SELECT pg_temp.qa_bind('cap-1');
SET ROLE authenticated;
SELECT public.create_business('Qa Cap Neighbor 1', '51 Le Loi', 'Mot', '0904000051');
RESET ROLE;
UPDATE public.businesses SET created_at = now() - interval '3 hours' WHERE name = 'Qa Cap Neighbor 1';
SELECT pg_temp.qa_bind('cap-2');
SET ROLE authenticated;
SELECT public.create_business('Qa Cap Neighbor 2', '52 Le Loi', 'Hai', '0904000052');
RESET ROLE;
UPDATE public.businesses SET created_at = now() - interval '3 hours' WHERE name = 'Qa Cap Neighbor 2';
SELECT pg_temp.qa_bind('cap-3');
SET ROLE authenticated;
SELECT public.create_business('Qa Cap Neighbor 3', '53 Le Loi', 'Ba', '0904000053');
RESET ROLE;
UPDATE public.businesses SET created_at = now() - interval '3 hours' WHERE name = 'Qa Cap Neighbor 3';
SELECT pg_temp.qa_bind('cap-4');
SET ROLE authenticated;
SELECT public.create_business('Qa Cap Neighbor 4', '54 Le Loi', 'Bon', '0904000054');
RESET ROLE;
UPDATE public.businesses SET created_at = now() - interval '3 hours' WHERE name = 'Qa Cap Neighbor 4';
SELECT pg_temp.qa_bind('cap-5');
SET ROLE authenticated;
SELECT public.create_business('Qa Cap Neighbor 5', '55 Le Loi', 'Nam', '0904000055');
RESET ROLE;
UPDATE public.businesses SET created_at = now() - interval '3 hours' WHERE name LIKE 'Qa Cap Neighbor %';
UPDATE private.business_creation_signals s
SET session_ip = '198.51.100.50'::inet,
    created_at = now() - interval '1 hour'
FROM public.businesses b
WHERE b.id = s.business_id
  AND b.name LIKE 'Qa Cap Neighbor %';
SELECT pg_temp.qa_bind('cap');
DO $$
DECLARE
  v_business uuid;
BEGIN
  SELECT id INTO v_business FROM public.businesses WHERE name = 'Qa Cap Cafe';
  EXECUTE 'SET LOCAL ROLE authenticated';
  BEGIN
    PERFORM public.save_business_shift_v2(
      v_business, null, 'service'::public.job_type,
      'Ca cap', 'Ca nay bi chan',
      now() + interval '2 days', now() + interval '2 days 4 hours',
      1, 100000, '50 Le Loi', null, null, null, '{}'::text[], '{}'::text[], true
    );
    RAISE EXCEPTION 'FAIL: publish IP cap did not fire';
  EXCEPTION
    WHEN OTHERS THEN
      IF SQLERRM NOT LIKE '%SHIFT_PUBLISH_IP_RATE_LIMIT%' THEN
        RAISE;
      END IF;
  END;
  EXECUTE 'RESET ROLE';
  IF (SELECT marketplace_status FROM public.businesses WHERE name = 'Qa Cap Cafe') <> 'active' THEN
    RAISE EXCEPTION 'FAIL: publish IP cap changed the shop status';
  END IF;
  RAISE NOTICE 'publish IP cap';
END $$;
RESET ROLE;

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
DELETE FROM auth.users
WHERE email LIKE '%@trust-hold.example'
   OR email = 'owner@qa-abuse.test';
DELETE FROM private.marketplace_abuse_email_domains WHERE domain = 'qa-abuse.test';
