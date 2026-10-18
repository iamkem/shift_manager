-- Isolated DB/RPC integration test for marketplace abuse review.
-- Run ONLY on the local Supabase database. Every inserted test row is rolled back.
-- Run: docker exec -i supabase_db_shifthue psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 -f - < tests/sql/marketplace_automation_e2e.sql

\set ON_ERROR_STOP on
\set VERBOSITY verbose
BEGIN;

-- A normal new account can create its first business and publish immediately.
INSERT INTO auth.users (id,instance_id,aud,role,email,email_confirmed_at,created_at,updated_at)
VALUES (gen_random_uuid(),'00000000-0000-0000-0000-000000000000','authenticated','authenticated','legit-test-automation@valid-example.com',now(),now(),now())
RETURNING id AS legit_user \gset

SELECT set_config('request.jwt.claim.sub', :'legit_user', true);
SET LOCAL ROLE authenticated;
SELECT public.create_business(
  'Local Legit Test Business','123 Example Street Hue',
  'Test owner','0901234567'
) AS legit_business \gset

SELECT public.save_business_shift_v2(
  :'legit_business'::uuid, null, 'service'::public.job_type,
  'Local legit shift','This is a local-only test shift',
  now()+interval '2 days',now()+interval '2 days 4 hours',
  2, 150000, '123 Example Street Hue',
  null,null,null, '{}'::text[], '{}'::text[], true
) AS legit_shift \gset

RESET ROLE;
DO $$
BEGIN
  IF (SELECT marketplace_status FROM public.businesses WHERE id=(select id from public.businesses where name='Local Legit Test Business')) <> 'active' THEN
    RAISE EXCEPTION 'FAIL: isolated legitimate Business incorrectly held';
  END IF;
  IF (SELECT status FROM public.shifts WHERE id=(select s.id from public.shifts s join public.businesses b on b.id=s.business_id where b.name='Local Legit Test Business')) <> 'open' THEN
    RAISE EXCEPTION 'FAIL: isolated legitimate Business could not publish shift';
  END IF;
END
$$;

-- Flagged disposable domain: even after three hours account aging,
-- first Business is permitted but auto-restricted; draft remains allowed.
INSERT INTO auth.users (id,instance_id,aud,role,email,email_confirmed_at,created_at,updated_at)
VALUES (gen_random_uuid(),'00000000-0000-0000-0000-000000000000','authenticated','authenticated','aged-test-spam@bbjbinin.mn',now()-interval '3 hours',now()-interval '3 hours',now()-interval '3 hours')
RETURNING id AS flagged_user \gset

SELECT set_config('request.jwt.claim.sub', :'flagged_user', true);
SET LOCAL ROLE authenticated;
SELECT public.create_business(
  'Flagged Local Test Business','456 Example Street Hue',
  'Unverified owner','0901234568'
) AS flagged_business \gset

SELECT public.save_business_shift_v2(
  :'flagged_business'::uuid, null, 'service'::public.job_type,
  'Flagged draft shift','Should remain draft',
  now()+interval '3 days',now()+interval '3 days 4 hours',
  2, 150000,'456 Example Street Hue',null,null,null,
  '{}'::text[], '{}'::text[], false
) AS flagged_draft \gset

-- Publishing a restricted Business is not permitted, whether publishing
-- the saved draft or creating a new open shift.
SELECT set_config('test.e2e.flagged_business', :'flagged_business', true);
SELECT set_config('test.e2e.flagged_draft', :'flagged_draft', true);
DO $$
BEGIN
  BEGIN
    PERFORM public.save_business_shift_v2(
      current_setting('test.e2e.flagged_business')::uuid, current_setting('test.e2e.flagged_draft')::uuid, 'service'::public.job_type,
      'Flagged draft shift','Should not publish',
      now()+interval '3 days',now()+interval '3 days 4 hours',
      2,150000,'456 Example Street Hue',null,null,null,
      '{}'::text[], '{}'::text[],true
    );
    RAISE EXCEPTION 'FAIL: restricted draft published';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    IF SQLERRM <> 'WORKPLACE_RESTRICTED' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM public.restore_business_marketplace(
      current_setting('test.e2e.flagged_business')::uuid, 'local test'
    );
    RAISE EXCEPTION 'FAIL: non-admin restored restricted Business';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    IF SQLERRM <> 'ADMIN_ACCESS_DENIED' THEN RAISE; END IF;
  END;
END
$$;
RESET ROLE;

DO $$
BEGIN
  IF (SELECT marketplace_status FROM public.businesses WHERE id=(select id from public.businesses where name='Flagged Local Test Business')) <> 'restricted' THEN
    RAISE EXCEPTION 'FAIL: aged flagged-domain account evaded gate';
  END IF;
  IF (SELECT status FROM public.shifts WHERE id=(select s.id from public.shifts s join public.businesses b on b.id=s.business_id where b.name='Flagged Local Test Business')) <> 'draft' THEN
    RAISE EXCEPTION 'FAIL: restricted Business lost draft shift';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.business_verification_events e
    JOIN public.business_verification_cases c ON c.id=e.case_id
    WHERE c.business_id=(select id from public.businesses where name='Flagged Local Test Business')
      AND e.event_type='marketplace_restricted'
      AND e.payload->>'source'='automated_abuse_review'
  ) THEN
    RAISE EXCEPTION 'FAIL: review gate left no admin audit event';
  END IF;
END
$$;

-- Normal account churn across independent identities.
-- The gate must hold later workplaces once the 10-minute 5-account /
-- 4-Business thresholds are simultaneously exceeded.
INSERT INTO auth.users (id,instance_id,aud,role,email,email_confirmed_at,created_at,updated_at)
SELECT gen_random_uuid(), '00000000-0000-0000-0000-000000000000'::uuid,
 'authenticated','authenticated','burst-identity-'||g||'@valid-example.com',now(),now(),now()
FROM generate_series(1,5) g;

SELECT id AS burst_user_1 FROM auth.users WHERE email='burst-identity-1@valid-example.com' \gset
SELECT id AS burst_user_2 FROM auth.users WHERE email='burst-identity-2@valid-example.com' \gset
SELECT id AS burst_user_3 FROM auth.users WHERE email='burst-identity-3@valid-example.com' \gset
SELECT id AS burst_user_4 FROM auth.users WHERE email='burst-identity-4@valid-example.com' \gset

SELECT set_config('request.jwt.claim.sub', :'burst_user_1', true);
SET LOCAL ROLE authenticated;
SELECT public.create_business('Burst Local Business 1','A Hue','Worker 1','0901234501') AS burst_business_1 \gset
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', :'burst_user_2', true);
SET LOCAL ROLE authenticated;
SELECT public.create_business('Burst Local Business 2','B Hue','Worker 2','0901234502') AS burst_business_2 \gset
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', :'burst_user_3', true);
SET LOCAL ROLE authenticated;
SELECT public.create_business('Burst Local Business 3','C Hue','Worker 3','0901234503') AS burst_business_3 \gset
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', :'burst_user_4', true);
SET LOCAL ROLE authenticated;
SELECT public.create_business('Burst Local Business 4','D Hue','Worker 4','0901234504') AS burst_business_4 \gset
RESET ROLE;

DO $$
BEGIN
  IF (SELECT marketplace_status FROM public.businesses WHERE id=(select id from public.businesses where name='Burst Local Business 4')) <> 'restricted' THEN
    RAISE EXCEPTION 'FAIL: coordinated cross-account Business burst not held';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.business_verification_events e
    JOIN public.business_verification_cases c ON c.id=e.case_id
    WHERE c.business_id=(select id from public.businesses where name='Burst Local Business 4')
      AND e.payload->>'reason'='cross_account_signup_business_burst'
  ) THEN
    RAISE EXCEPTION 'FAIL: burst review event missing';
  END IF;
END
$$;

SELECT 'PASS local clean-account publish' AS result;
SELECT 'PASS known-domain aged-account hold + draft preservation + publish deny' AS result;
SELECT 'PASS cross-account Business burst hold' AS result;
SELECT 'PASS admin review event and non-admin restore denied' AS result;
SELECT count(*) AS local_fixture_accounts_rolled_back
FROM auth.users
WHERE email LIKE '%-test-%@%' OR email LIKE 'burst-identity-%@valid-example.com';

ROLLBACK;
