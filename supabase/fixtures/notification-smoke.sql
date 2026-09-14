begin;

-- Validate outbox rows only; never dispatch a network request from this local smoke.
alter table public.push_jobs disable trigger enqueue_push_dispatch;

insert into auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at,
  phone,
  phone_confirmed_at
)
values
  (
    '00000000-0000-0000-0000-000000000000'::uuid,
    'f1000000-0000-4000-8000-000000000001'::uuid,
    'authenticated', 'authenticated', 'smoke.worker@shifthue.local', now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"display_name":"Smoke Worker"}'::jsonb,
    now(), now(), '+84910000101', now()
  ),
  (
    '00000000-0000-0000-0000-000000000000'::uuid,
    'f1000000-0000-4000-8000-000000000002'::uuid,
    'authenticated', 'authenticated', 'smoke.owner@shifthue.local', now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"display_name":"Smoke Owner"}'::jsonb,
    now(), now(), '+84910000102', now()
  ),
  (
    '00000000-0000-0000-0000-000000000000'::uuid,
    'f1000000-0000-4000-8000-000000000003'::uuid,
    'authenticated', 'authenticated', 'smoke.manager@shifthue.local', now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"display_name":"Smoke Manager"}'::jsonb,
    now(), now(), '+84910000103', now()
  ),
  (
    '00000000-0000-0000-0000-000000000000'::uuid,
    'f1000000-0000-4000-8000-000000000004'::uuid,
    'authenticated', 'authenticated', 'smoke.member@shifthue.local', now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"display_name":"Smoke Member"}'::jsonb,
    now(), now(), '+84910000104', now()
  );

insert into public.businesses (
  id,
  name,
  is_verified,
  address,
  contact_name,
  contact_phone
)
values (
  'f2000000-0000-4000-8000-000000000001'::uuid,
  'Smoke Coffee',
  true,
  'Huế',
  'Smoke Owner',
  '+84910000102'
);

insert into public.business_members (business_id, user_id, member_role)
values
  ('f2000000-0000-4000-8000-000000000001'::uuid, 'f1000000-0000-4000-8000-000000000002'::uuid, 'owner'),
  ('f2000000-0000-4000-8000-000000000001'::uuid, 'f1000000-0000-4000-8000-000000000003'::uuid, 'manager'),
  ('f2000000-0000-4000-8000-000000000001'::uuid, 'f1000000-0000-4000-8000-000000000004'::uuid, 'member');

insert into public.shifts (
  id,
  business_id,
  job_type,
  title,
  description,
  starts_at,
  ends_at,
  slots_total,
  pay_amount_vnd,
  address,
  requirements,
  benefits,
  status,
  published_at
)
values
  (
    'f3000000-0000-4000-8000-000000000001'::uuid,
    'f2000000-0000-4000-8000-000000000001'::uuid,
    'service', 'Smoke Booking', 'Booking event smoke',
    now() + interval '48 hours', now() + interval '53 hours',
    3, 80000, 'Huế', '{}', '{}', 'open', now()
  ),
  (
    'f3000000-0000-4000-8000-000000000002'::uuid,
    'f2000000-0000-4000-8000-000000000001'::uuid,
    'service', 'Smoke Material', 'Material event smoke',
    now() + interval '72 hours', now() + interval '77 hours',
    2, 80000, 'Huế', '{}', '{}', 'open', now()
  ),
  (
    'f3000000-0000-4000-8000-000000000003'::uuid,
    'f2000000-0000-4000-8000-000000000001'::uuid,
    'service', 'Smoke Reconfirm', 'Reminder smoke',
    now() + interval '23 hours', now() + interval '28 hours',
    2, 80000, 'Huế', '{}', '{}', 'open', now()
  ),
  (
    'f3000000-0000-4000-8000-000000000004'::uuid,
    'f2000000-0000-4000-8000-000000000001'::uuid,
    'service', 'Smoke Start Soon', 'Start reminder smoke',
    now() + interval '20 minutes', now() + interval '5 hours 20 minutes',
    2, 80000, 'Huế', '{}', '{}', 'open', now()
  ),
  (
    'f3000000-0000-4000-8000-000000000005'::uuid,
    'f2000000-0000-4000-8000-000000000001'::uuid,
    'service', 'Smoke Cancelled Reminder', 'Terminal reminder smoke',
    now() + interval '10 hours', now() + interval '15 hours',
    2, 80000, 'Huế', '{}', '{}', 'open', now()
  ),
  (
    'f3000000-0000-4000-8000-000000000006'::uuid,
    'f2000000-0000-4000-8000-000000000001'::uuid,
    'service', 'Smoke Completed Reminder', 'Terminal reminder smoke',
    now() + interval '20 minutes', now() + interval '5 hours 20 minutes',
    2, 80000, 'Huế', '{}', '{}', 'open', now()
  );

insert into public.shift_bookings (id, shift_id, worker_id, status, confirmed_at)
values
  ('f4000000-0000-4000-8000-000000000002'::uuid, 'f3000000-0000-4000-8000-000000000002'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'booked', null),
  ('f4000000-0000-4000-8000-000000000003'::uuid, 'f3000000-0000-4000-8000-000000000003'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'booked', null),
  ('f4000000-0000-4000-8000-000000000004'::uuid, 'f3000000-0000-4000-8000-000000000004'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'confirmed', now()),
  ('f4000000-0000-4000-8000-000000000005'::uuid, 'f3000000-0000-4000-8000-000000000005'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'cancelled', null),
  ('f4000000-0000-4000-8000-000000000006'::uuid, 'f3000000-0000-4000-8000-000000000006'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'completed', now());

do $$
declare
  v_worker uuid := 'f1000000-0000-4000-8000-000000000001'::uuid;
  v_owner uuid := 'f1000000-0000-4000-8000-000000000002'::uuid;
  v_manager uuid := 'f1000000-0000-4000-8000-000000000003'::uuid;
  v_member uuid := 'f1000000-0000-4000-8000-000000000004'::uuid;
  v_business uuid := 'f2000000-0000-4000-8000-000000000001'::uuid;
  v_booking_shift uuid := 'f3000000-0000-4000-8000-000000000001'::uuid;
  v_material_shift uuid := 'f3000000-0000-4000-8000-000000000002'::uuid;
  v_reconfirm_booking uuid := 'f4000000-0000-4000-8000-000000000003'::uuid;
  v_start_booking uuid := 'f4000000-0000-4000-8000-000000000004'::uuid;
  v_cancelled_booking uuid := 'f4000000-0000-4000-8000-000000000005'::uuid;
  v_completed_booking uuid := 'f4000000-0000-4000-8000-000000000006'::uuid;
  v_booking_id uuid;
  v_read_notification uuid;
  v_standard_notification uuid;
  v_important_notification uuid;
  v_count integer;
  v_before integer;
  v_after integer;
  v_material_starts_at timestamptz;
  v_material_ends_at timestamptz;
begin
  perform set_config('request.jwt.claim.sub', v_worker::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_worker::text, 'role', 'authenticated')::text, true);

  select id into v_booking_id
  from public.book_shift(v_booking_shift);

  select count(*)::integer into v_count
  from public.notifications
  where user_id = v_worker
    and booking_id = v_booking_id
    and event_type = 'worker_booking_created';
  if v_count <> 1 then
    raise exception 'SMOKE_WORKER_BOOKING_HISTORY_EXPECTED_ONE';
  end if;

  select count(*)::integer into v_count
  from public.notifications
  where user_id = v_owner
    and booking_id = v_booking_id
    and event_type = 'business_booking_received';
  if v_count <> 1 then
    raise exception 'SMOKE_OWNER_BOOKING_NOTIFICATION_EXPECTED_ONE';
  end if;

  select count(*)::integer into v_count
  from public.notifications
  where user_id = v_manager
    and booking_id = v_booking_id
    and event_type = 'business_booking_received';
  if v_count <> 1 then
    raise exception 'SMOKE_MANAGER_BOOKING_NOTIFICATION_EXPECTED_ONE';
  end if;

  select count(*)::integer into v_count
  from public.notifications
  where user_id = v_member
    and booking_id = v_booking_id
    and event_type = 'business_booking_received';
  if v_count <> 0 then
    raise exception 'SMOKE_LEGACY_MEMBER_MUST_NOT_RECEIVE_BOOKING_NOTIFICATION';
  end if;

  perform public.cancel_worker_booking(v_booking_id);

  select count(*)::integer into v_count
  from public.notifications
  where user_id = v_owner
    and booking_id = v_booking_id
    and event_type = 'worker_booking_cancelled';
  if v_count <> 1 then
    raise exception 'SMOKE_OWNER_CANCELLATION_EXPECTED_ONE';
  end if;

  select count(*)::integer into v_count
  from public.notifications
  where user_id = v_manager
    and booking_id = v_booking_id
    and event_type = 'worker_booking_cancelled';
  if v_count <> 1 then
    raise exception 'SMOKE_MANAGER_CANCELLATION_EXPECTED_ONE';
  end if;

  select count(*)::integer into v_count
  from public.notifications
  where user_id = v_member
    and booking_id = v_booking_id
    and event_type = 'worker_booking_cancelled';
  if v_count <> 0 then
    raise exception 'SMOKE_LEGACY_MEMBER_MUST_NOT_RECEIVE_CANCELLATION_NOTIFICATION';
  end if;

  select starts_at, ends_at
  into v_material_starts_at, v_material_ends_at
  from public.shifts
  where id = v_material_shift;

  perform set_config('request.jwt.claim.sub', v_owner::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_owner::text, 'role', 'authenticated')::text, true);

  perform public.save_business_shift(
    v_business, v_material_shift, 'service', 'Smoke Material', 'Description-only edit',
    v_material_starts_at, v_material_ends_at, 2, 80000, 'Huế',
    '{}'::text[], '{}'::text[], false
  );

  select count(*)::integer into v_count
  from public.notifications
  where user_id = v_worker
    and shift_id = v_material_shift
    and event_type = 'shift_materially_changed';
  if v_count <> 0 then
    raise exception 'SMOKE_DESCRIPTION_ONLY_EDIT_MUST_NOT_NOTIFY';
  end if;

  perform public.save_business_shift(
    v_business, v_material_shift, 'service', 'Smoke Material', 'Description-only edit',
    v_material_starts_at, v_material_ends_at, 2, 90000, 'Huế',
    '{}'::text[], '{}'::text[], false
  );

  select count(*)::integer into v_count
  from public.notifications
  where user_id = v_worker
    and shift_id = v_material_shift
    and event_type = 'shift_materially_changed';
  if v_count <> 1 then
    raise exception 'SMOKE_MATERIAL_EDIT_EXPECTED_ONE';
  end if;

  perform public.notify_booking_reconfirm_due(v_reconfirm_booking);
  perform public.notify_booking_reconfirm_due(v_reconfirm_booking);

  select count(*)::integer into v_count
  from public.notifications
  where user_id = v_worker
    and booking_id = v_reconfirm_booking
    and event_type = 'booking_reconfirm_due';
  if v_count <> 1 then
    raise exception 'SMOKE_RECONFIRM_REMINDER_MUST_BE_IDEMPOTENT';
  end if;

  perform public.notify_shift_start_soon(v_start_booking);
  perform public.notify_shift_start_soon(v_start_booking);

  select count(*)::integer into v_count
  from public.notifications
  where user_id = v_worker
    and booking_id = v_start_booking
    and event_type = 'shift_start_soon';
  if v_count <> 1 then
    raise exception 'SMOKE_START_REMINDER_MUST_BE_IDEMPOTENT';
  end if;

  perform public.notify_booking_reconfirm_due(v_cancelled_booking);
  perform public.notify_shift_start_soon(v_completed_booking);

  select count(*)::integer into v_count
  from public.notifications
  where booking_id in (v_cancelled_booking, v_completed_booking)
    and event_type in ('booking_reconfirm_due', 'shift_start_soon');
  if v_count <> 0 then
    raise exception 'SMOKE_TERMINAL_BOOKING_MUST_NOT_RECEIVE_REMINDER';
  end if;

  perform set_config('request.jwt.claim.sub', v_worker::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_worker::text, 'role', 'authenticated')::text, true);

  v_read_notification := public.create_user_notification(
    v_worker,
    'worker_booking_created',
    'Smoke read state',
    'Read-state smoke notification.',
    '/my-shifts',
    'standard',
    'smoke:read-state'
  );

  select public.get_my_unread_notification_count() into v_before;

  perform set_config('request.jwt.claim.sub', v_owner::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_owner::text, 'role', 'authenticated')::text, true);
  perform public.mark_notification_read(v_read_notification);

  if exists (
    select 1
    from public.notifications
    where id = v_read_notification
      and read_at is not null
  ) then
    raise exception 'SMOKE_CROSS_USER_MARK_READ_MUST_NOT_UPDATE';
  end if;

  perform set_config('request.jwt.claim.sub', v_worker::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_worker::text, 'role', 'authenticated')::text, true);
  perform public.mark_notification_read(v_read_notification);
  select public.get_my_unread_notification_count() into v_after;

  if v_after <> v_before - 1 then
    raise exception 'SMOKE_OWN_MARK_READ_MUST_DECREMENT_UNREAD';
  end if;

  perform public.register_push_subscription(
    'https://push.local/shifthue-smoke',
    'smoke-worker-p256dh',
    'smoke-worker-auth',
    null
  );

  if not exists (
    select 1
    from public.push_subscriptions
    where endpoint = 'https://push.local/shifthue-smoke'
      and user_id = v_worker
      and disabled_at is null
  ) then
    raise exception 'SMOKE_SUBSCRIPTION_MUST_BIND_CURRENT_USER';
  end if;

  v_standard_notification := public.create_user_notification(
    v_worker,
    'worker_booking_created',
    'Smoke standard',
    'Standard notification should not enqueue push.',
    '/my-shifts',
    'standard',
    'smoke:standard-no-job'
  );

  v_important_notification := public.create_user_notification(
    v_worker,
    'business_shift_cancelled',
    'Smoke important',
    'Important notification should enqueue push.',
    '/my-shifts',
    'important',
    'smoke:important-job',
    null,
    null,
    null,
    now() + interval '1 hour'
  );

  select count(*)::integer into v_count
  from public.push_jobs
  where notification_id = v_standard_notification;
  if v_count <> 0 then
    raise exception 'SMOKE_STANDARD_NOTIFICATION_MUST_NOT_CREATE_JOB';
  end if;

  select count(*)::integer into v_count
  from public.push_jobs
  where notification_id = v_important_notification
    and status = 'pending';
  if v_count <> 1 then
    raise exception 'SMOKE_IMPORTANT_NOTIFICATION_EXPECTED_ONE_JOB';
  end if;

  select count(*)::integer into v_count
  from public.claim_due_push_jobs(1)
  where notification_id = v_important_notification;
  if v_count <> 1 then
    raise exception 'SMOKE_PUSH_JOB_MUST_BE_CLAIMABLE';
  end if;

  perform set_config('request.jwt.claim.sub', v_owner::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_owner::text, 'role', 'authenticated')::text, true);
  perform public.register_push_subscription(
    'https://push.local/shifthue-smoke',
    'smoke-owner-p256dh',
    'smoke-owner-auth',
    null
  );

  if not exists (
    select 1
    from public.push_subscriptions
    where endpoint = 'https://push.local/shifthue-smoke'
      and user_id = v_owner
      and disabled_at is null
  ) then
    raise exception 'SMOKE_SUBSCRIPTION_REBIND_MUST_CHANGE_OWNER';
  end if;
end;
$$;

rollback;
