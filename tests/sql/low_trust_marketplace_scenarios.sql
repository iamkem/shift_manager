-- Local-only replay of the marketplace hold.
-- Rolls back every row. Do not point this file at a remote database.
-- Run: node scripts/run-local-trust-scenarios.mjs

\set ON_ERROR_STOP on
BEGIN;

CREATE OR REPLACE FUNCTION pg_temp.qa_user(p_email text, p_ip inet, p_phone text default null)
RETURNS uuid
LANGUAGE plpgsql
AS $$
DECLARE
  v_user uuid := gen_random_uuid();
  v_session uuid := gen_random_uuid();
BEGIN
  INSERT INTO auth.users (
    id, instance_id, aud, role, email, email_confirmed_at, phone, phone_confirmed_at, created_at, updated_at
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
  PERFORM set_config('request.jwt.claim.sub', v_user::text, true);
  PERFORM set_config('request.jwt.claim.session_id', v_session::text, true);
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_user, 'session_id', v_session)::text,
    true
  );
  RETURN v_user;
END;
$$;

DO $$
DECLARE
  v_user uuid;
  v_business uuid;
  v_shift uuid;
  v_status text;
  v_open integer;
  v_created integer := 0;
  v_limited integer := 0;
  v_i integer;
  v_error text;
BEGIN
  -- A normal new café on a clean IP publishes without a phone.
  v_user := pg_temp.qa_user('normal-cafe@trust-hold.example', '198.51.100.10');
  v_business := public.create_business('Cafe Sach', '12 Le Loi Hue', 'Chu quan', '0900000101');
  SELECT marketplace_status INTO v_status FROM public.businesses WHERE id = v_business;
  IF v_status <> 'active' THEN
    RAISE EXCEPTION 'FAIL: normal café was held (%).', v_status;
  END IF;
  v_shift := public.save_business_shift_v2(
    v_business, null, 'service', 'Ca sang', 'Pha che va phuc vu tai quay',
    now() + interval '2 days', now() + interval '2 days 4 hours',
    2, 150000, '12 Le Loi Hue', null, null, null, '{}', '{}', true
  );
  PERFORM public.save_business_shift_v2(
    v_business, null, 'service', 'Ca chieu', 'Pha che va phuc vu tai quay chieu',
    now() + interval '3 days', now() + interval '3 days 4 hours',
    2, 150000, '12 Le Loi Hue', null, null, null, '{}', '{}', true
  );
  IF (SELECT status FROM public.shifts WHERE id = v_shift) <> 'open' THEN
    RAISE EXCEPTION 'FAIL: normal café could not publish';
  END IF;
  RAISE NOTICE 'normal café published';

  -- Phone OTP publishes even when the exact IP is already shared.
  PERFORM pg_temp.qa_user('shared-neighbor@trust-hold.example', '198.51.100.20');
  PERFORM public.create_business('Quan Dau', '1 Nguyen Hue', 'Lan', '0900000102');
  v_user := pg_temp.qa_user('phone-cafe@trust-hold.example', '198.51.100.20', '+840900000103');
  v_business := public.create_business('Cafe Dien Thoai', '2 Nguyen Hue', 'Minh', '0900000103');
  SELECT marketplace_status INTO v_status FROM public.businesses WHERE id = v_business;
  IF v_status <> 'active' THEN
    RAISE EXCEPTION 'FAIL: phone-verified café on a shared IP was held (%).', v_status;
  END IF;

  -- The next no-phone owner on that IP is held and can still draft.
  PERFORM pg_temp.qa_user('held-cafe@trust-hold.example', '198.51.100.20');
  v_business := public.create_business('Cafe Cho Duyet', '3 Nguyen Hue', 'An', '0900000104');
  SELECT marketplace_status INTO v_status FROM public.businesses WHERE id = v_business;
  IF v_status <> 'pending_review' THEN
    RAISE EXCEPTION 'FAIL: shared IP without a phone stayed %.', v_status;
  END IF;
  v_shift := public.save_business_shift_v2(
    v_business, null, 'service', 'Nhap', 'Ban nhap cho ca sang',
    now() + interval '4 days', now() + interval '4 days 4 hours',
    1, 120000, '3 Nguyen Hue', null, null, null, '{}', '{}', false
  );
  IF (SELECT status FROM public.shifts WHERE id = v_shift) <> 'draft' THEN
    RAISE EXCEPTION 'FAIL: pending shop could not save a draft';
  END IF;
  BEGIN
    PERFORM public.save_business_shift_v2(
      v_business, v_shift, 'service', 'Nhap', 'Ban nhap cho ca sang',
      now() + interval '4 days', now() + interval '4 days 4 hours',
      1, 120000, '3 Nguyen Hue', null, null, null, '{}', '{}', true
    );
    RAISE EXCEPTION 'FAIL: pending shop published';
  EXCEPTION
    WHEN OTHERS THEN
      IF SQLERRM NOT LIKE '%WORKPLACE_PENDING_REVIEW%' THEN
        RAISE;
      END IF;
  END;

  -- Same-IP cohort: 35 accounts, one shop and two shifts each.
  v_open := 0;
  FOR v_i IN 1..35 LOOP
    BEGIN
      PERFORM pg_temp.qa_user('cohort-' || v_i || '@trust-hold.example', '203.0.113.10');
      v_business := public.create_business(
        'Cohort ' || v_i, v_i || ' Tran Phu', 'Owner', '0901000' || lpad(v_i::text, 3, '0')
      );
      v_created := v_created + 1;
      BEGIN
        PERFORM public.save_business_shift_v2(
          v_business, null, 'service', 'Ca 1', 'Mo ta ca lam thu nhat cho quan',
          now() + interval '5 days', now() + interval '5 days 4 hours',
          1, 100000, v_i || ' Tran Phu', null, null, null, '{}', '{}', true
        );
        PERFORM public.save_business_shift_v2(
          v_business, null, 'service', 'Ca 2', 'Mo ta ca lam thu hai cho quan',
          now() + interval '6 days', now() + interval '6 days 4 hours',
          1, 100000, v_i || ' Tran Phu', null, null, null, '{}', '{}', true
        );
      EXCEPTION
        WHEN OTHERS THEN
          IF SQLERRM NOT LIKE '%WORKPLACE_PENDING_REVIEW%'
             AND SQLERRM NOT LIKE '%BUSINESS_CREATION_RATE_LIMIT%' THEN
            RAISE;
          END IF;
      END;
    EXCEPTION
      WHEN OTHERS THEN
        GET STACKED DIAGNOSTICS v_error = MESSAGE_TEXT;
        IF v_error LIKE '%BUSINESS_CREATION_RATE_LIMIT%' THEN
          v_limited := v_limited + 1;
        ELSE
          RAISE;
        END IF;
    END;
  END LOOP;

  SELECT count(*) INTO v_open
  FROM public.shifts s
  JOIN public.businesses b ON b.id = s.business_id
  WHERE b.name LIKE 'Cohort %' AND s.status = 'open';

  IF v_created > 5 THEN
    RAISE EXCEPTION 'FAIL: cohort created % shops', v_created;
  END IF;
  IF v_open > 2 THEN
    RAISE EXCEPTION 'FAIL: cohort published % shifts', v_open;
  END IF;
  IF v_limited < 1 THEN
    RAISE EXCEPTION 'FAIL: cohort was not rate limited';
  END IF;

  -- Slow same-IP run: four earlier owners spaced 10 minutes apart do not
  -- trip the 10-minute signup burst, and the next owner is still held.
  FOR v_i IN 1..4 LOOP
    v_user := gen_random_uuid();
    INSERT INTO auth.users (
      id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at
    ) VALUES (
      v_user, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'slow-' || v_i || '@trust-hold.example', now(),
      now() - (v_i * interval '10 minutes'), now()
    );
    v_business := gen_random_uuid();
    INSERT INTO public.businesses (id, name, is_verified, address, contact_name, contact_phone, marketplace_status, created_at)
    VALUES (v_business, 'Slow ' || v_i, false, v_i || ' Bach Dang', 'Slow', '090200000' || v_i, 'active', now() - (v_i * interval '10 minutes'));
    INSERT INTO public.business_members (business_id, user_id, member_role)
    VALUES (v_business, v_user, 'owner');
    INSERT INTO private.business_creation_signals (business_id, owner_id, session_ip, created_at)
    VALUES (v_business, v_user, '203.0.113.80', now() - (v_i * interval '10 minutes'));
  END LOOP;

  PERFORM pg_temp.qa_user('slow-next@trust-hold.example', '203.0.113.80');
  v_business := public.create_business('Cafe Cham', '9 Bach Dang', 'Hoa', '0902000099');
  SELECT marketplace_status INTO v_status FROM public.businesses WHERE id = v_business;
  IF v_status <> 'pending_review' THEN
    RAISE EXCEPTION 'FAIL: slow attacker next shop was %', v_status;
  END IF;
  RAISE NOTICE 'slow attacker held';
END;
$$;

ROLLBACK;
