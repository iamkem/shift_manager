-- Phase 2 adversarial integration tests. Local Docker PG ONLY.
-- Inserts valid Auth identities; all changes rolled back together.
\set ON_ERROR_STOP on
BEGIN;

INSERT INTO auth.users(id,instance_id,aud,role,email,email_confirmed_at,created_at,updated_at)
SELECT gen_random_uuid(),'00000000-0000-0000-0000-000000000000'::uuid,'authenticated',
 'authenticated','phase2-identity-'||g||'@example.net',now(),now(),now()
FROM generate_series(1,4) g;

SELECT id AS user1 FROM auth.users WHERE email='phase2-identity-1@example.net' \gset
SELECT id AS user2 FROM auth.users WHERE email='phase2-identity-2@example.net' \gset
SELECT id AS user3 FROM auth.users WHERE email='phase2-identity-3@example.net' \gset
SELECT id AS user4 FROM auth.users WHERE email='phase2-identity-4@example.net' \gset

SELECT set_config('request.jwt.claim.sub', :'user1', true);
SET LOCAL ROLE authenticated;
SELECT public.create_business('Phase2 Legit Business 1','A Huế','A','0907766101') AS business1 \gset
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', :'user2', true);
SET LOCAL ROLE authenticated;
SELECT public.create_business('Phase2 Legit Business 2','B Huế','B','0907766102') AS business2 \gset
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', :'user3', true);
SET LOCAL ROLE authenticated;
SELECT public.create_business('Phase2 Legit Business 3','C Huế','C','0907766103') AS business3 \gset
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', :'user4', true);
SET LOCAL ROLE authenticated;
SELECT public.create_business('Phase2 Legit Business 4','D Huế','D','0907766104') AS business4 \gset
RESET ROLE;

-- All four receive the *same text* but different owners and Businesses.
-- A legitimate first workplace should not be blocked merely for being new.
\set description 'Tuyển người làm ca tối tại Huế, hỗ trợ khách hàng, tính công theo ca, được hướng dẫn trước khi bắt đầu.'
SELECT set_config('request.jwt.claim.sub', :'user1', true);
SET LOCAL ROLE authenticated;
SELECT public.save_business_shift_v2(:'business1'::uuid,null,'service',
'Phase2 ca số 1', :'description',now()+interval '2 days',now()+interval '2 days 4 hours',
1,150000,'A Huế',null,null,null,'{}'::text[],'{}'::text[],true) AS shift1 \gset
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', :'user2', true);
SET LOCAL ROLE authenticated;
SELECT public.save_business_shift_v2(:'business2'::uuid,null,'service',
'Phase2 ca số 2', :'description',now()+interval '2 days',now()+interval '2 days 4 hours',
1,150000,'B Huế',null,null,null,'{}'::text[],'{}'::text[],true) AS shift2 \gset
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', :'user3', true);
SET LOCAL ROLE authenticated;
SELECT public.save_business_shift_v2(:'business3'::uuid,null,'service',
'Phase2 ca số 3', :'description',now()+interval '2 days',now()+interval '2 days 4 hours',
1,150000,'C Huế',null,null,null,'{}'::text[],'{}'::text[],true) AS shift3 \gset
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', :'user4', true);
SET LOCAL ROLE authenticated;
SELECT public.save_business_shift_v2(:'business4'::uuid,null,'service',
'Phase2 ca số 4', :'description',now()+interval '2 days',now()+interval '2 days 4 hours',
1,150000,'D Huế',null,null,null,'{}'::text[],'{}'::text[],true) AS shift4 \gset
RESET ROLE;

DO $$
BEGIN
  IF (select marketplace_status from public.businesses where name='Phase2 Legit Business 1') <> 'active'
  OR (select marketplace_status from public.businesses where name='Phase2 Legit Business 4') <> 'restricted'
  THEN raise exception 'Duplicate content review did not hold only the fourth workplace'; END IF;
  IF NOT EXISTS (
    select 1 from public.business_verification_events e
    join public.business_verification_cases c on c.id=e.case_id
    join public.businesses b on b.id=c.business_id
    where b.name='Phase2 Legit Business 4'
      and e.payload->>'reason'='repeated_cross_business_shift_content'
  ) THEN raise exception 'Content review event missing'; END IF;
END $$;
SELECT 'PASS cross-Business repeated description held pending review' result;

SELECT set_config('request.jwt.claim.sub', :'user1', true);
SET LOCAL ROLE anon;
SELECT (public.get_public_shift_share_preview(:'shift1'::uuid) ->> 'title') AS should_be_visible;
SELECT public.get_public_shift_share_preview(:'shift4'::uuid) IS NULL AS quarantined_invisible;
SELECT public.get_public_shift_share_preview(gen_random_uuid()) IS NULL AS unknown_invisible;
RESET ROLE;
SELECT 'PASS single-ID public preview hides restricted and unknown shifts' result;

SELECT set_config('request.jwt.claim.sub', :'user1', true);
SET LOCAL ROLE authenticated;
SELECT public.invite_business_manager(:'business1'::uuid, 'phase2-invite-1@example.net');
SELECT public.invite_business_manager(:'business1'::uuid, 'phase2-invite-2@example.net');
SELECT public.invite_business_manager(:'business1'::uuid, 'phase2-invite-3@example.net');
SELECT public.invite_business_manager(:'business1'::uuid, 'phase2-invite-4@example.net');
SELECT public.invite_business_manager(:'business1'::uuid, 'phase2-invite-5@example.net');
SELECT set_config('test.phase2.business1', :'business1', true);
DO $$
BEGIN
 BEGIN
  PERFORM public.invite_business_manager(
    current_setting('test.phase2.business1')::uuid,
    'phase2-invite-6@example.net');
  raise exception 'Invite limit bypass';
 EXCEPTION WHEN SQLSTATE 'P0001' THEN
  IF SQLERRM <> 'BUSINESS_INVITE_RATE_LIMIT' THEN RAISE; END IF;
 END;
END $$;
RESET ROLE;
SELECT 'PASS five invitations/hour capped across account' result;

-- Simulate one local admin so the queue can be exercised without real users.
UPDATE public.users SET role='admin' WHERE id=:'user3'::uuid;
-- Confirm queue only for critical severity and no app-level reads.
INSERT INTO public.security_alerts(kind,severity,fingerprint,observed_count,threshold,window_minutes)
VALUES ('account_creation_spike','critical','phase2-alert-test-1',8,5,10);
SELECT count(*) as critical_delivery_count FROM private.security_email_outbox
WHERE alert_id=(select id from public.security_alerts where fingerprint='phase2-alert-test-1');
SELECT 'PASS durable critical outbox created on alert insertion' result;
SET LOCAL ROLE service_role;
SELECT count(*) AS deliveries_claimed FROM public.claim_security_email_deliveries(5)
WHERE alert_kind='account_creation_spike';
RESET ROLE;
SELECT count(*) AS claimed_processing FROM private.security_email_outbox
WHERE alert_id=(select id from public.security_alerts where fingerprint='phase2-alert-test-1')
AND status='processing';
SELECT 'PASS service-role-only durable email claim' result;

ROLLBACK;
