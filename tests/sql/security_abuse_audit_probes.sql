-- Security audit probes: local database only, no production traffic.
-- This transaction intentionally confirms allowed and rejected RPC behavior.
\set ON_ERROR_STOP on
BEGIN;
INSERT INTO auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at)
VALUES (gen_random_uuid(), '00000000-0000-0000-0000-000000000000',
'authenticated','authenticated', 'audit-a-'||gen_random_uuid()||'@example.org', now(),now(),now())
RETURNING id AS user_a \gset
INSERT INTO auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at)
VALUES (gen_random_uuid(), '00000000-0000-0000-0000-000000000000',
'authenticated','authenticated', 'audit-b-'||gen_random_uuid()||'@example.org', now(),now(),now())
RETURNING id AS user_b \gset
SELECT set_config('request.jwt.claim.sub', :'user_a', true);
SET LOCAL ROLE authenticated;
SELECT public.create_business('Audit Business A','Audit 1 Hue', 'Audit A','0909988111') AS business_a \gset
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', :'user_b', true);
SET LOCAL ROLE authenticated;
SELECT public.create_business('Audit Business B','Audit 2 Hue', 'Audit B','0909988222') AS business_b \gset

-- Caller must never edit or publish another user's business.
SELECT set_config('audit.foreign_business', :'business_a', true);
DO $$
BEGIN
  BEGIN
    PERFORM public.save_business_shift_v2(
      current_setting('audit.foreign_business')::uuid,null,
      'service'::public.job_type,'Audit rejected','Not owned',
      now()+interval '1 day',now()+interval '1 day 4 hours',
      1,100000,'Some address',null,null,null,'{}'::text[],'{}'::text[],true
    );
    raise exception 'FAIL: ownership bypass succeeded';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    IF SQLERRM <> 'BUSINESS_EDIT_DENIED' THEN RAISE; END IF;
  END;
END
$$;
SELECT 'PASS cross-business mutation denied' AS result;

-- Ordinary user cannot acquire administrator context, even while providing
-- simulated AAL2 claims. Context must return no admin role or raise.
SELECT set_config('request.jwt.claims', json_build_object('sub',:'user_b', 'aal','aal2')::text, true);
DO $$
DECLARE v_result jsonb;
BEGIN
  BEGIN
    SELECT to_jsonb(x) INTO v_result FROM public.get_admin_context() x LIMIT 1;
    IF coalesce(v_result->>'is_admin','false')='true' THEN
      RAISE EXCEPTION 'FAIL: forged AAL2 admin accepted';
    END IF;
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    IF SQLERRM NOT IN ('ADMIN_ACCESS_DENIED','ADMIN_MFA_REQUIRED','ADMIN_TRUSTED_MFA_REQUIRED') THEN RAISE; END IF;
  END;
END
$$;
SELECT 'PASS admin role not gained via AAL2 claim' AS result;
RESET ROLE;

-- Web Push registration now rejects every non-HTTPS, non-provider origin.
-- All probes are within the same local ROLLBACK transaction.
DO $$
DECLARE v_url text;
BEGIN
  FOREACH v_url IN ARRAY ARRAY[
    'http://127.0.0.1:9055/injected-push-endpoint',
    'https://127.0.0.1/private',
    'https://evil.example.com/fcm.googleapis.com/',
    'https://fcm.googleapis.com@127.0.0.1/steal',
    'https://fcm.googleapis.com:8443/fcm/send/token'
  ]
  LOOP
    BEGIN
      PERFORM public.register_push_subscription(v_url,'audit-p256dh','audit-auth',null);
      raise exception 'FAIL: untrusted push endpoint admitted: %',v_url;
    EXCEPTION WHEN SQLSTATE 'P0001' THEN
      IF SQLERRM <> 'PUSH_ENDPOINT_UNTRUSTED' THEN RAISE; END IF;
    END;
  END LOOP;
END
$$;
SELECT 'PASS untrusted Push endpoints rejected' AS result;

-- Valid endpoints issued by Apple, Mozilla, and FCM remain supported.
SELECT public.register_push_subscription('https://web.push.apple.com/audit-apple','audit-p256dh','audit-auth',null);
SELECT public.register_push_subscription('https://updates.push.services.mozilla.com/wpush/v2/audit','audit-p256dh','audit-auth',null);
SELECT public.register_push_subscription('https://fcm.googleapis.com/fcm/send/audit','audit-p256dh','audit-auth',null);
SELECT 'PASS Apple/Mozilla/FCM endpoints admitted' AS result;
RESET ROLE;

-- Verify that direct reads of other users' basic profiles are denied.
SELECT set_config('request.jwt.claim.sub', :'user_b', true);
SET LOCAL ROLE authenticated;
SELECT count(*) AS should_be_zero FROM public.users WHERE id=:'user_a'::uuid;
RESET ROLE;

ROLLBACK;
