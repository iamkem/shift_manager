begin;

-- ShiftHuế local-only UI audit fixture.
-- This file is intentionally outside supabase/migrations and is loaded only by npm run qa:seed.

-- Remove only prior fixture-owned analytics and marketplace rows so reseeding is deterministic.
delete from public.analytics_events
where user_id in (
  'e1000000-0000-4000-8000-000000000001'::uuid,
  'e1000000-0000-4000-8000-000000000002'::uuid,
  'e1000000-0000-4000-8000-000000000003'::uuid,
  'e1000000-0000-4000-8000-000000000004'::uuid,
  'e1000000-0000-4000-8000-000000000005'::uuid,
  'e1000000-0000-4000-8000-000000000006'::uuid,
  'e1000000-0000-4000-8000-000000000007'::uuid
)
or shift_id in (
  'c1000000-0000-4000-8000-000000000001'::uuid,
  'c1000000-0000-4000-8000-000000000002'::uuid,
  'c1000000-0000-4000-8000-000000000003'::uuid,
  'c1000000-0000-4000-8000-000000000004'::uuid,
  'c1000000-0000-4000-8000-000000000005'::uuid,
  'c1000000-0000-4000-8000-000000000006'::uuid,
  'c1000000-0000-4000-8000-000000000007'::uuid,
  'c1000000-0000-4000-8000-000000000008'::uuid,
  'c1000000-0000-4000-8000-000000000009'::uuid,
  'c1000000-0000-4000-8000-000000000010'::uuid,
  'c1000000-0000-4000-8000-000000000011'::uuid,
  'c1000000-0000-4000-8000-000000000012'::uuid,
  'c1000000-0000-4000-8000-000000000013'::uuid,
  'c1000000-0000-4000-8000-000000000014'::uuid,
  'c1000000-0000-4000-8000-000000000015'::uuid,
  'c1000000-0000-4000-8000-000000000016'::uuid,
  'c1000000-0000-4000-8000-000000000017'::uuid,
  'c1000000-0000-4000-8000-000000000018'::uuid,
  'c1000000-0000-4000-8000-000000000019'::uuid
);

delete from public.businesses
where id in (
  'b1000000-0000-4000-8000-000000000001'::uuid,
  'b1000000-0000-4000-8000-000000000002'::uuid,
  'b1000000-0000-4000-8000-000000000003'::uuid,
  'b1000000-0000-4000-8000-000000000004'::uuid,
  'b1000000-0000-4000-8000-000000000005'::uuid,
  'b1000000-0000-4000-8000-000000000006'::uuid
);

-- Keep persona identities deterministic even if a local developer created the same QA email manually.
delete from auth.users
where lower(email) in (
  'qa.worker@shifthue.local',
  'qa.worker-unverified@shifthue.local',
  'qa.owner@shifthue.local',
  'qa.manager@shifthue.local',
  'qa.admin@shifthue.local',
  'qa.roster-two@shifthue.local',
  'qa.roster-three@shifthue.local'
)
and id not in (
  'e1000000-0000-4000-8000-000000000001'::uuid,
  'e1000000-0000-4000-8000-000000000002'::uuid,
  'e1000000-0000-4000-8000-000000000003'::uuid,
  'e1000000-0000-4000-8000-000000000004'::uuid,
  'e1000000-0000-4000-8000-000000000005'::uuid,
  'e1000000-0000-4000-8000-000000000006'::uuid,
  'e1000000-0000-4000-8000-000000000007'::uuid
);

insert into auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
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
    'e1000000-0000-4000-8000-000000000001'::uuid,
    'authenticated', 'authenticated', 'qa.worker@shifthue.local',
    extensions.crypt('ShiftHue-QA-2026!', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"display_name":"QA Worker","qa_persona":true}'::jsonb,
    now(), now(), '+84900000101', now()
  ),
  (
    '00000000-0000-0000-0000-000000000000'::uuid,
    'e1000000-0000-4000-8000-000000000002'::uuid,
    'authenticated', 'authenticated', 'qa.worker-unverified@shifthue.local',
    extensions.crypt('ShiftHue-QA-2026!', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"display_name":"QA Worker Chưa Xác Minh","qa_persona":true}'::jsonb,
    now(), now(), '+84900000102', null
  ),
  (
    '00000000-0000-0000-0000-000000000000'::uuid,
    'e1000000-0000-4000-8000-000000000003'::uuid,
    'authenticated', 'authenticated', 'qa.owner@shifthue.local',
    extensions.crypt('ShiftHue-QA-2026!', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"display_name":"QA Owner","qa_persona":true}'::jsonb,
    now(), now(), '+84900000103', now()
  ),
  (
    '00000000-0000-0000-0000-000000000000'::uuid,
    'e1000000-0000-4000-8000-000000000004'::uuid,
    'authenticated', 'authenticated', 'qa.manager@shifthue.local',
    extensions.crypt('ShiftHue-QA-2026!', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"display_name":"QA Manager","qa_persona":true}'::jsonb,
    now(), now(), '+84900000104', now()
  ),
  (
    '00000000-0000-0000-0000-000000000000'::uuid,
    'e1000000-0000-4000-8000-000000000005'::uuid,
    'authenticated', 'authenticated', 'qa.admin@shifthue.local',
    extensions.crypt('ShiftHue-QA-2026!', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"display_name":"QA Admin","qa_persona":true}'::jsonb,
    now(), now(), '+84900000105', now()
  ),
  (
    '00000000-0000-0000-0000-000000000000'::uuid,
    'e1000000-0000-4000-8000-000000000006'::uuid,
    'authenticated', 'authenticated', 'qa.roster-two@shifthue.local',
    extensions.crypt('ShiftHue-QA-2026!', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"display_name":"QA Minh Anh","qa_persona":true}'::jsonb,
    now(), now(), '+84900000106', now()
  ),
  (
    '00000000-0000-0000-0000-000000000000'::uuid,
    'e1000000-0000-4000-8000-000000000007'::uuid,
    'authenticated', 'authenticated', 'qa.roster-three@shifthue.local',
    extensions.crypt('ShiftHue-QA-2026!', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"display_name":"QA Quốc Bảo","qa_persona":true}'::jsonb,
    now(), now(), '+84900000107', now()
  )
on conflict (id) do update
set
  aud = excluded.aud,
  role = excluded.role,
  email = excluded.email,
  encrypted_password = excluded.encrypted_password,
  email_confirmed_at = excluded.email_confirmed_at,
  raw_app_meta_data = excluded.raw_app_meta_data,
  raw_user_meta_data = excluded.raw_user_meta_data,
  updated_at = now(),
  phone = excluded.phone,
  phone_confirmed_at = excluded.phone_confirmed_at,
  deleted_at = null,
  banned_until = null;

-- GoTrue expects these legacy auth token columns to be strings when it loads a user.
-- Direct SQL fixture inserts otherwise leave them NULL and password login fails before credential checks.
update auth.users
set confirmation_token = coalesce(confirmation_token, ''),
    recovery_token = coalesce(recovery_token, ''),
    email_change_token_new = coalesce(email_change_token_new, ''),
    email_change = coalesce(email_change, '')
where id in (
  'e1000000-0000-4000-8000-000000000001'::uuid,
  'e1000000-0000-4000-8000-000000000002'::uuid,
  'e1000000-0000-4000-8000-000000000003'::uuid,
  'e1000000-0000-4000-8000-000000000004'::uuid,
  'e1000000-0000-4000-8000-000000000005'::uuid,
  'e1000000-0000-4000-8000-000000000006'::uuid,
  'e1000000-0000-4000-8000-000000000007'::uuid
);

insert into auth.identities (
  id,
  provider_id,
  user_id,
  identity_data,
  provider,
  last_sign_in_at,
  created_at,
  updated_at
)
values
  (
    'e1000000-0000-4000-8000-000000000001'::uuid,
    'e1000000-0000-4000-8000-000000000001',
    'e1000000-0000-4000-8000-000000000001'::uuid,
    '{"sub":"e1000000-0000-4000-8000-000000000001","email":"qa.worker@shifthue.local","email_verified":true,"phone_verified":true}'::jsonb,
    'email', now(), now(), now()
  ),
  (
    'e1000000-0000-4000-8000-000000000002'::uuid,
    'e1000000-0000-4000-8000-000000000002',
    'e1000000-0000-4000-8000-000000000002'::uuid,
    '{"sub":"e1000000-0000-4000-8000-000000000002","email":"qa.worker-unverified@shifthue.local","email_verified":true,"phone_verified":false}'::jsonb,
    'email', now(), now(), now()
  ),
  (
    'e1000000-0000-4000-8000-000000000003'::uuid,
    'e1000000-0000-4000-8000-000000000003',
    'e1000000-0000-4000-8000-000000000003'::uuid,
    '{"sub":"e1000000-0000-4000-8000-000000000003","email":"qa.owner@shifthue.local","email_verified":true,"phone_verified":true}'::jsonb,
    'email', now(), now(), now()
  ),
  (
    'e1000000-0000-4000-8000-000000000004'::uuid,
    'e1000000-0000-4000-8000-000000000004',
    'e1000000-0000-4000-8000-000000000004'::uuid,
    '{"sub":"e1000000-0000-4000-8000-000000000004","email":"qa.manager@shifthue.local","email_verified":true,"phone_verified":true}'::jsonb,
    'email', now(), now(), now()
  ),
  (
    'e1000000-0000-4000-8000-000000000005'::uuid,
    'e1000000-0000-4000-8000-000000000005',
    'e1000000-0000-4000-8000-000000000005'::uuid,
    '{"sub":"e1000000-0000-4000-8000-000000000005","email":"qa.admin@shifthue.local","email_verified":true,"phone_verified":true}'::jsonb,
    'email', now(), now(), now()
  )
on conflict (provider_id, provider) do update
set
  user_id = excluded.user_id,
  identity_data = excluded.identity_data,
  updated_at = now();

-- Normalize public personas even on reseed where the auth insert trigger does not fire.
insert into public.users (id, role, display_name)
values
  ('e1000000-0000-4000-8000-000000000001'::uuid, 'worker', 'QA Worker'),
  ('e1000000-0000-4000-8000-000000000002'::uuid, 'worker', 'QA Worker Chưa Xác Minh'),
  ('e1000000-0000-4000-8000-000000000003'::uuid, 'worker', 'QA Owner'),
  ('e1000000-0000-4000-8000-000000000004'::uuid, 'worker', 'QA Manager'),
  ('e1000000-0000-4000-8000-000000000005'::uuid, 'admin', 'QA Admin'),
  ('e1000000-0000-4000-8000-000000000006'::uuid, 'worker', 'QA Minh Anh'),
  ('e1000000-0000-4000-8000-000000000007'::uuid, 'worker', 'QA Quốc Bảo')
on conflict (id) do update
set role = excluded.role,
    display_name = excluded.display_name,
    updated_at = now();

insert into public.worker_profiles (id, school, skills, completed_shifts, punctuality_rate)
values
  (
    'e1000000-0000-4000-8000-000000000001'::uuid,
    'Đại học Huế',
    array['service','event_staff']::public.job_type[],
    7,
    86.00
  ),
  (
    'e1000000-0000-4000-8000-000000000002'::uuid,
    'Cao đẳng Du lịch Huế',
    array['service']::public.job_type[],
    0,
    null
  ),
  (
    'e1000000-0000-4000-8000-000000000003'::uuid,
    null,
    array['service']::public.job_type[],
    2,
    100.00
  ),
  (
    'e1000000-0000-4000-8000-000000000004'::uuid,
    null,
    array['event_setup','event_staff']::public.job_type[],
    1,
    100.00
  ),
  (
    'e1000000-0000-4000-8000-000000000005'::uuid,
    null,
    '{}'::public.job_type[],
    0,
    null
  ),
  (
    'e1000000-0000-4000-8000-000000000006'::uuid,
    'Đại học Kinh tế Huế',
    array['service','event_staff']::public.job_type[],
    4,
    100.00
  ),
  (
    'e1000000-0000-4000-8000-000000000007'::uuid,
    'Cao đẳng Du lịch Huế',
    array['service','event_setup']::public.job_type[],
    2,
    92.00
  )
on conflict (id) do update
set school = excluded.school,
    skills = excluded.skills,
    completed_shifts = excluded.completed_shifts,
    punctuality_rate = excluded.punctuality_rate,
    updated_at = now();

insert into public.businesses (id, name, is_verified, address, contact_name, contact_phone)
values
  (
    'b1000000-0000-4000-8000-000000000001'::uuid,
    'An Cựu Coffee',
    true,
    '18 Hùng Vương, Phú Nhuận, Huế',
    'Chị Lan',
    '0901000001'
  ),
  (
    'b1000000-0000-4000-8000-000000000002'::uuid,
    'QA · Nhà Hàng Vỹ Dạ',
    false,
    '42 Nguyễn Sinh Cung, Vỹ Dạ, Huế',
    'Anh Minh',
    '0901000002'
  ),
  (
    'b1000000-0000-4000-8000-000000000003'::uuid,
    'QA · Tiệm Bánh Đông Ba',
    false,
    '7 Trần Hưng Đạo, Phú Hòa, Huế',
    'Chị Hạnh',
    '0901000003'
  ),
  (
    'b1000000-0000-4000-8000-000000000004'::uuid,
    'QA · Sông Hương Event',
    false,
    '5 Lê Lợi, Vĩnh Ninh, Huế',
    'Anh Quân',
    '0901000004'
  ),
  (
    'b1000000-0000-4000-8000-000000000005'::uuid,
    'QA · Bếp Nhỏ Kim Long',
    false,
    '21 Kim Long, Kim Long, Huế',
    'Chị Mai',
    '0901000005'
  ),
  (
    'b1000000-0000-4000-8000-000000000006'::uuid,
    'Quán Mộc Phú Hội',
    true,
    '36 Bến Nghé, Phú Hội, Huế',
    'Anh Duy',
    '0901000006'
  );

insert into public.business_members (business_id, user_id, member_role)
values
  ('b1000000-0000-4000-8000-000000000001'::uuid, 'e1000000-0000-4000-8000-000000000003'::uuid, 'owner'),
  ('b1000000-0000-4000-8000-000000000002'::uuid, 'e1000000-0000-4000-8000-000000000003'::uuid, 'owner'),
  ('b1000000-0000-4000-8000-000000000003'::uuid, 'e1000000-0000-4000-8000-000000000003'::uuid, 'owner'),
  ('b1000000-0000-4000-8000-000000000004'::uuid, 'e1000000-0000-4000-8000-000000000003'::uuid, 'owner'),
  ('b1000000-0000-4000-8000-000000000005'::uuid, 'e1000000-0000-4000-8000-000000000003'::uuid, 'owner'),
  ('b1000000-0000-4000-8000-000000000006'::uuid, 'e1000000-0000-4000-8000-000000000006'::uuid, 'owner'),
  ('b1000000-0000-4000-8000-000000000001'::uuid, 'e1000000-0000-4000-8000-000000000004'::uuid, 'manager');

insert into public.business_invites (
  id, business_id, invited_email, role, status, invited_by, expires_at, created_at, updated_at
)
values
  (
    '96000000-0000-4000-8000-000000000001'::uuid,
    'b1000000-0000-4000-8000-000000000001'::uuid,
    'qa.invited@shifthue.local',
    'manager',
    'pending',
    'e1000000-0000-4000-8000-000000000003'::uuid,
    now() + interval '5 days',
    now() - interval '2 hours',
    now() - interval '2 hours'
  ),
  (
    '96000000-0000-4000-8000-000000000002'::uuid,
    'b1000000-0000-4000-8000-000000000001'::uuid,
    'qa.expired@shifthue.local',
    'manager',
    'expired',
    'e1000000-0000-4000-8000-000000000003'::uuid,
    now() - interval '1 day',
    now() - interval '8 days',
    now() - interval '1 day'
  );

insert into public.shifts (
  id, business_id, job_type, title, description, starts_at, ends_at, slots_total,
  pay_amount_vnd, address, requirements, benefits, status, published_at, created_at, updated_at
)
values
  (
    'c1000000-0000-4000-8000-000000000001'::uuid,
    'b1000000-0000-4000-8000-000000000001'::uuid,
    'service',
    'QA · Ca nháp phục vụ cuối tuần',
    'Ca nháp để kiểm tra giao diện chỉnh sửa trước khi đăng.',
    now() + interval '3 days', now() + interval '3 days 4 hours',
    2, 180000, '18 Hùng Vương, Phú Nhuận, Huế',
    array['Gọn gàng', 'Có mặt trước ca 10 phút'], array['Có nước uống'],
    'draft', null, now() - interval '3 hours', now() - interval '1 hour'
  ),
  (
    'c1000000-0000-4000-8000-000000000002'::uuid,
    'b1000000-0000-4000-8000-000000000001'::uuid,
    'service',
    'Phục vụ ca tối',
    'Đón khách, nhận món và dọn bàn trong khung giờ cao điểm.',
    now() + interval '1 day', now() + interval '1 day 4 hours',
    3, 180000, '18 Hùng Vương, Phú Nhuận, Huế',
    array['Giao tiếp lịch sự', 'Có mặt trước ca 10 phút'], array['Có nước uống', 'Được hướng dẫn đầu ca'],
    'open', now() - interval '1 day', now() - interval '2 days', now() - interval '1 day'
  ),
  (
    'c1000000-0000-4000-8000-000000000003'::uuid,
    'b1000000-0000-4000-8000-000000000001'::uuid,
    'kitchen_support',
    'Phụ bếp ca sáng',
    'Hỗ trợ sơ chế và vệ sinh khu vực bếp sau giờ phục vụ.',
    now() + interval '2 days', now() + interval '2 days 5 hours',
    2, 210000, '18 Hùng Vương, Phú Nhuận, Huế',
    array['Mang giày kín mũi'], array['Có bữa ăn sau ca'],
    'open', now() - interval '1 day', now() - interval '2 days', now() - interval '1 day'
  ),
  (
    'c1000000-0000-4000-8000-000000000004'::uuid,
    'b1000000-0000-4000-8000-000000000001'::uuid,
    'service',
    'Ca tối đã đủ người',
    'Ca một người để kiểm tra trạng thái đã đủ chỗ.',
    now() + interval '10 hours', now() + interval '14 hours',
    1, 170000, '18 Hùng Vương, Phú Nhuận, Huế',
    array['Đúng giờ'], array['Có nước uống'],
    'filled', now() - interval '2 days', now() - interval '3 days', now() - interval '2 days'
  ),
  (
    'c1000000-0000-4000-8000-000000000005'::uuid,
    'b1000000-0000-4000-8000-000000000001'::uuid,
    'event_staff',
    'Hỗ trợ đón khách sự kiện ngày mai',
    'Ca nằm trong 24 giờ tới để kiểm tra nhắc xác nhận tham gia.',
    now() + interval '18 hours', now() + interval '22 hours',
    2, 200000, '5 Lê Lợi, Vĩnh Ninh, Huế',
    array['Trang phục gọn gàng'], array['Được brief trước ca'],
    'open', now() - interval '1 day', now() - interval '2 days', now() - interval '1 day'
  ),
  (
    'c1000000-0000-4000-8000-000000000006'::uuid,
    'b1000000-0000-4000-8000-000000000001'::uuid,
    'service',
    'Ca sắp bắt đầu',
    'Ca bắt đầu trong 20 phút để kiểm tra thao tác đến nơi.',
    now() + interval '20 minutes', now() + interval '4 hours 20 minutes',
    1, 175000, '18 Hùng Vương, Phú Nhuận, Huế',
    array['Có mặt đúng giờ'], array['Có nước uống'],
    'filled', now() - interval '1 day', now() - interval '2 days', now() - interval '1 hour'
  ),
  (
    'c1000000-0000-4000-8000-000000000007'::uuid,
    'b1000000-0000-4000-8000-000000000001'::uuid,
    'event_setup',
    'Chuẩn bị sự kiện đang diễn ra',
    'Người làm đã đến nơi để kiểm tra thao tác kết thúc ca.',
    now() - interval '30 minutes', now() + interval '3 hours 30 minutes',
    1, 220000, '5 Lê Lợi, Vĩnh Ninh, Huế',
    array['Có thể mang vật dụng nhẹ'], array['Có nước uống'],
    'in_progress', now() - interval '2 days', now() - interval '3 days', now() - interval '30 minutes'
  ),
  (
    'c1000000-0000-4000-8000-000000000008'::uuid,
    'b1000000-0000-4000-8000-000000000001'::uuid,
    'service',
    'Ca đã hoàn thành gần đây',
    'Dữ liệu hoàn thành để kiểm tra đánh giá và tín hiệu uy tín.',
    now() - interval '2 days 5 hours', now() - interval '2 days 1 hour',
    1, 180000, '18 Hùng Vương, Phú Nhuận, Huế',
    array['Giao tiếp lịch sự'], array['Có nước uống'],
    'completed', now() - interval '5 days', now() - interval '6 days', now() - interval '2 days'
  ),
  (
    'c1000000-0000-4000-8000-000000000009'::uuid,
    'b1000000-0000-4000-8000-000000000001'::uuid,
    'service',
    'Ca đã bị nơi làm việc huỷ',
    'Dữ liệu để kiểm tra trạng thái ca đã hủy.',
    now() + interval '2 days 6 hours', now() + interval '2 days 10 hours',
    1, 170000, '18 Hùng Vương, Phú Nhuận, Huế',
    array['Đúng giờ'], array['Có nước uống'],
    'cancelled', now() - interval '2 days', now() - interval '4 days', now() - interval '2 hours'
  ),
  (
    'c1000000-0000-4000-8000-000000000010'::uuid,
    'b1000000-0000-4000-8000-000000000001'::uuid,
    'service',
    'Ca có người làm hủy sát giờ',
    'Dữ liệu để kiểm tra cảnh báo hủy muộn.',
    now() + interval '5 hours', now() + interval '9 hours',
    2, 180000, '18 Hùng Vương, Phú Nhuận, Huế',
    array['Đúng giờ'], array['Có nước uống'],
    'open', now() - interval '3 days', now() - interval '4 days', now() - interval '10 minutes'
  ),
  (
    'c1000000-0000-4000-8000-000000000011'::uuid,
    'b1000000-0000-4000-8000-000000000001'::uuid,
    'service',
    'Ca ghi nhận vắng mặt',
    'Dữ liệu để kiểm tra no-show sau giờ bắt đầu.',
    now() - interval '1 hour', now() + interval '3 hours',
    1, 180000, '18 Hùng Vương, Phú Nhuận, Huế',
    array['Đúng giờ'], array['Có nước uống'],
    'in_progress', now() - interval '3 days', now() - interval '4 days', now() - interval '20 minutes'
  ),
  (
    'c1000000-0000-4000-8000-000000000012'::uuid,
    'b1000000-0000-4000-8000-000000000001'::uuid,
    'event_staff',
    'Ca hoàn thành đã khóa chỉnh sửa đánh giá',
    'Dữ liệu cũ hơn 72 giờ để kiểm tra trạng thái đánh giá cố định.',
    now() - interval '7 days 5 hours', now() - interval '7 days 1 hour',
    1, 200000, '5 Lê Lợi, Vĩnh Ninh, Huế',
    array['Trang phục gọn gàng'], array['Có nước uống'],
    'completed', now() - interval '10 days', now() - interval '11 days', now() - interval '7 days'
  ),
  (
    'c1000000-0000-4000-8000-000000000013'::uuid,
    'b1000000-0000-4000-8000-000000000001'::uuid,
    'event_staff',
    'Ca test danh sách nhiều người',
    'Ca QA để kiểm tra bố cục danh sách khi có nhiều người cùng đặt ca.',
    now() + interval '1 day 6 hours', now() + interval '1 day 10 hours',
    4, 200000, '5 Lê Lợi, Vĩnh Ninh, Huế',
    array['Trang phục gọn gàng', 'Có mặt trước ca 10 phút'], array['Có nước uống'],
    'open', now() - interval '1 day', now() - interval '2 days', now() - interval '1 hour'
  ),
  (
    'c1000000-0000-4000-8000-000000000014'::uuid,
    'b1000000-0000-4000-8000-000000000006'::uuid,
    'service',
    'Phục vụ quán cà phê buổi tối',
    'Đón khách, mang món và giữ khu vực bàn ghế gọn gàng trong ca.',
    now() + interval '4 hours', now() + interval '8 hours',
    3, 180000, '36 Bến Nghé, Phú Hội, Huế',
    array['Giao tiếp lịch sự', 'Có mặt trước ca 10 phút'], array['Có nước uống', 'Được hướng dẫn đầu ca'],
    'open', now() - interval '6 hours', now() - interval '1 day', now() - interval '1 hour'
  ),
  (
    'c1000000-0000-4000-8000-000000000015'::uuid,
    'b1000000-0000-4000-8000-000000000006'::uuid,
    'kitchen_support',
    'Phụ bếp chuẩn bị ca trưa',
    'Hỗ trợ sơ chế nguyên liệu, chia phần và vệ sinh khu vực bếp.',
    now() + interval '1 day 1 hour', now() + interval '1 day 5 hours',
    2, 210000, '36 Bến Nghé, Phú Hội, Huế',
    array['Mang giày kín mũi'], array['Có bữa ăn sau ca'],
    'open', now() - interval '5 hours', now() - interval '1 day', now() - interval '1 hour'
  ),
  (
    'c1000000-0000-4000-8000-000000000016'::uuid,
    'b1000000-0000-4000-8000-000000000006'::uuid,
    'event_setup',
    'Chuẩn bị bàn ghế cho sự kiện',
    'Sắp xếp bàn ghế, bảng tên và vật dụng trước giờ đón khách.',
    now() + interval '1 day 6 hours', now() + interval '1 day 10 hours',
    4, 220000, '15 Lê Lợi, Vĩnh Ninh, Huế',
    array['Có thể mang vật dụng nhẹ', 'Đến đúng giờ'], array['Có nước uống'],
    'open', now() - interval '4 hours', now() - interval '1 day', now() - interval '1 hour'
  ),
  (
    'c1000000-0000-4000-8000-000000000017'::uuid,
    'b1000000-0000-4000-8000-000000000006'::uuid,
    'event_staff',
    'Hỗ trợ đón khách hội thảo',
    'Đón khách, hướng dẫn vị trí ngồi và hỗ trợ khu vực tiếp đón.',
    now() + interval '2 days', now() + interval '2 days 4 hours',
    5, 240000, '01 Điện Biên Phủ, Trường An, Huế',
    array['Trang phục gọn gàng', 'Giao tiếp lịch sự'], array['Được hướng dẫn trước ca'],
    'open', now() - interval '3 hours', now() - interval '1 day', now() - interval '1 hour'
  ),
  (
    'c1000000-0000-4000-8000-000000000018'::uuid,
    'b1000000-0000-4000-8000-000000000006'::uuid,
    'service',
    'Phục vụ tiệc nhỏ cuối tuần',
    'Phục vụ nước, dọn bàn và hỗ trợ khách trong buổi tiệc nhỏ.',
    now() + interval '3 days', now() + interval '3 days 5 hours',
    3, 230000, '22 Nguyễn Công Trứ, Phú Hội, Huế',
    array['Gọn gàng', 'Có mặt trước ca 10 phút'], array['Có bữa ăn nhẹ'],
    'open', now() - interval '2 hours', now() - interval '1 day', now() - interval '1 hour'
  ),
  (
    'c1000000-0000-4000-8000-000000000019'::uuid,
    'b1000000-0000-4000-8000-000000000006'::uuid,
    'event_staff',
    'Hỗ trợ khu vực trò chơi sự kiện',
    'Hướng dẫn khách tham gia trò chơi và giữ khu vực hoạt động gọn gàng.',
    now() + interval '4 days', now() + interval '4 days 5 hours',
    4, 250000, '03 Hà Nội, Vĩnh Ninh, Huế',
    array['Năng động', 'Giao tiếp rõ ràng'], array['Có nước uống'],
    'open', now() - interval '1 hour', now() - interval '1 day', now() - interval '30 minutes'
  );

insert into public.shift_bookings (
  id, shift_id, worker_id, status, booked_at, confirmed_at, checked_in_at, checked_out_at,
  cancelled_at, cancellation_source, is_late_cancellation, no_show_at, completed_at, created_at
)
values
  (
    'd1000000-0000-4000-8000-000000000001'::uuid,
    'c1000000-0000-4000-8000-000000000004'::uuid,
    'e1000000-0000-4000-8000-000000000001'::uuid,
    'confirmed', now() - interval '1 day', now() - interval '6 hours', null, null,
    null, null, false, null, null, now() - interval '1 day'
  ),
  (
    'd1000000-0000-4000-8000-000000000002'::uuid,
    'c1000000-0000-4000-8000-000000000005'::uuid,
    'e1000000-0000-4000-8000-000000000001'::uuid,
    'booked', now() - interval '1 day', null, null, null,
    null, null, false, null, null, now() - interval '1 day'
  ),
  (
    'd1000000-0000-4000-8000-000000000003'::uuid,
    'c1000000-0000-4000-8000-000000000006'::uuid,
    'e1000000-0000-4000-8000-000000000001'::uuid,
    'confirmed', now() - interval '2 days', now() - interval '4 hours', null, null,
    null, null, false, null, null, now() - interval '2 days'
  ),
  (
    'd1000000-0000-4000-8000-000000000004'::uuid,
    'c1000000-0000-4000-8000-000000000007'::uuid,
    'e1000000-0000-4000-8000-000000000001'::uuid,
    'checked_in', now() - interval '3 days', now() - interval '1 day', now() - interval '25 minutes', null,
    null, null, false, null, null, now() - interval '3 days'
  ),
  (
    'd1000000-0000-4000-8000-000000000005'::uuid,
    'c1000000-0000-4000-8000-000000000008'::uuid,
    'e1000000-0000-4000-8000-000000000001'::uuid,
    'completed', now() - interval '4 days', now() - interval '3 days', now() - interval '2 days 5 hours 5 minutes', now() - interval '2 days 1 hour',
    null, null, false, null, now() - interval '2 days 50 minutes', now() - interval '4 days'
  ),
  (
    'd1000000-0000-4000-8000-000000000006'::uuid,
    'c1000000-0000-4000-8000-000000000009'::uuid,
    'e1000000-0000-4000-8000-000000000001'::uuid,
    'cancelled', now() - interval '3 days', now() - interval '2 days', null, null,
    now() - interval '4 hours', 'business', false, null, null, now() - interval '3 days'
  ),
  (
    'd1000000-0000-4000-8000-000000000007'::uuid,
    'c1000000-0000-4000-8000-000000000010'::uuid,
    'e1000000-0000-4000-8000-000000000001'::uuid,
    'cancelled', now() - interval '2 days', now() - interval '1 day', null, null,
    now() - interval '10 minutes', 'worker', true, null, null, now() - interval '2 days'
  ),
  (
    'd1000000-0000-4000-8000-000000000008'::uuid,
    'c1000000-0000-4000-8000-000000000011'::uuid,
    'e1000000-0000-4000-8000-000000000001'::uuid,
    'no_show', now() - interval '3 days', now() - interval '1 day', null, null,
    null, null, false, now() - interval '20 minutes', null, now() - interval '3 days'
  ),
  (
    'd1000000-0000-4000-8000-000000000009'::uuid,
    'c1000000-0000-4000-8000-000000000012'::uuid,
    'e1000000-0000-4000-8000-000000000001'::uuid,
    'completed', now() - interval '9 days', now() - interval '8 days', now() - interval '7 days 5 hours 5 minutes', now() - interval '7 days 1 hour',
    null, null, false, null, now() - interval '7 days 50 minutes', now() - interval '9 days'
  ),
  (
    'd1000000-0000-4000-8000-000000000010'::uuid,
    'c1000000-0000-4000-8000-000000000013'::uuid,
    'e1000000-0000-4000-8000-000000000001'::uuid,
    'booked', now() - interval '3 hours', null, null, null,
    null, null, false, null, null, now() - interval '3 hours'
  ),
  (
    'd1000000-0000-4000-8000-000000000011'::uuid,
    'c1000000-0000-4000-8000-000000000013'::uuid,
    'e1000000-0000-4000-8000-000000000006'::uuid,
    'confirmed', now() - interval '5 hours', now() - interval '2 hours', null, null,
    null, null, false, null, null, now() - interval '5 hours'
  ),
  (
    'd1000000-0000-4000-8000-000000000012'::uuid,
    'c1000000-0000-4000-8000-000000000013'::uuid,
    'e1000000-0000-4000-8000-000000000007'::uuid,
    'confirmed', now() - interval '7 hours', now() - interval '1 hour', null, null,
    null, null, false, null, null, now() - interval '7 hours'
  );

insert into public.reviews (
  id, booking_id, reviewer_id, target_type, sentiment, tags, comment, created_at, updated_at
)
values
  (
    'f1000000-0000-4000-8000-000000000001'::uuid,
    'd1000000-0000-4000-8000-000000000005'::uuid,
    'e1000000-0000-4000-8000-000000000001'::uuid,
    'business', 'good', array['accurate_description','paid_as_agreed'],
    'Công việc đúng mô tả, quản lý hướng dẫn rõ.', now() - interval '1 day', now() - interval '1 day'
  ),
  (
    'f1000000-0000-4000-8000-000000000002'::uuid,
    'd1000000-0000-4000-8000-000000000005'::uuid,
    'e1000000-0000-4000-8000-000000000003'::uuid,
    'worker', 'okay', array['on_time','needed_guidance'],
    'Đúng giờ, cần hướng dẫn thêm một chút.', now() - interval '1 day', now() - interval '1 day'
  ),
  (
    'f1000000-0000-4000-8000-000000000003'::uuid,
    'd1000000-0000-4000-8000-000000000009'::uuid,
    'e1000000-0000-4000-8000-000000000004'::uuid,
    'worker', 'problem', array['late'],
    'Có mặt muộn so với giờ đã xác nhận.', now() - interval '5 days', now() - interval '5 days'
  );

insert into public.reports (
  id, booking_id, reporter_id, target_type, category, details, status, created_at, updated_at
)
values (
  'a1000000-0000-4000-8000-000000000001'::uuid,
  'd1000000-0000-4000-8000-000000000003'::uuid,
  'e1000000-0000-4000-8000-000000000001'::uuid,
  'business',
  'deposit_request',
  'QA: kiểm tra cách hiển thị báo cáo khi nơi làm việc yêu cầu chuyển tiền trước ca.',
  'open',
  now() - interval '30 minutes',
  now() - interval '30 minutes'
);

insert into public.analytics_events (id, event_name, session_id, user_id, shift_id, occurred_at)
values
  ('aa000000-0000-4000-8000-000000000001'::uuid, 'feed_viewed', 'ab000000-0000-4000-8000-000000000001'::uuid, 'e1000000-0000-4000-8000-000000000001'::uuid, null, now() - interval '2 hours'),
  ('aa000000-0000-4000-8000-000000000002'::uuid, 'shift_viewed', 'ab000000-0000-4000-8000-000000000001'::uuid, 'e1000000-0000-4000-8000-000000000001'::uuid, 'c1000000-0000-4000-8000-000000000002'::uuid, now() - interval '110 minutes'),
  ('aa000000-0000-4000-8000-000000000003'::uuid, 'booking_cta_clicked', 'ab000000-0000-4000-8000-000000000001'::uuid, 'e1000000-0000-4000-8000-000000000001'::uuid, 'c1000000-0000-4000-8000-000000000002'::uuid, now() - interval '100 minutes');

-- Verification cases are inserted without current_submission_id first because submissions point back to cases.
insert into public.business_verification_cases (
  id, business_id, status, current_submission_id, reviewed_by, verified_at, verified_by,
  decision_note, created_at, updated_at
)
values
  (
    '91000000-0000-4000-8000-000000000001'::uuid,
    'b1000000-0000-4000-8000-000000000001'::uuid,
    'verified', null,
    'e1000000-0000-4000-8000-000000000005'::uuid,
    now() - interval '20 days',
    'e1000000-0000-4000-8000-000000000005'::uuid,
    'Đã kiểm tra đủ thông tin nơi làm việc và quyền tuyển dụng.',
    now() - interval '25 days', now() - interval '20 days'
  ),
  (
    '91000000-0000-4000-8000-000000000002'::uuid,
    'b1000000-0000-4000-8000-000000000002'::uuid,
    'pending', null, null, null, null, null,
    now() - interval '2 days', now() - interval '1 day'
  ),
  (
    '91000000-0000-4000-8000-000000000003'::uuid,
    'b1000000-0000-4000-8000-000000000003'::uuid,
    'needs_info', null,
    'e1000000-0000-4000-8000-000000000005'::uuid,
    null, null,
    'Cần bổ sung giấy tờ thể hiện quyền đại diện tuyển dụng.',
    now() - interval '4 days', now() - interval '6 hours'
  ),
  (
    '91000000-0000-4000-8000-000000000004'::uuid,
    'b1000000-0000-4000-8000-000000000004'::uuid,
    'under_review', null,
    'e1000000-0000-4000-8000-000000000005'::uuid,
    now() - interval '10 days',
    'e1000000-0000-4000-8000-000000000005'::uuid,
    'Đang kiểm tra lại thông tin hoạt động gần đây.',
    now() - interval '14 days', now() - interval '2 hours'
  ),
  (
    '91000000-0000-4000-8000-000000000005'::uuid,
    'b1000000-0000-4000-8000-000000000005'::uuid,
    'revoked', null,
    'e1000000-0000-4000-8000-000000000005'::uuid,
    now() - interval '15 days',
    'e1000000-0000-4000-8000-000000000005'::uuid,
    'Đã thu hồi xác minh để chờ làm rõ thông tin.',
    now() - interval '20 days', now() - interval '1 day'
  );

insert into public.business_verification_submissions (
  id, case_id, legal_name, organization_type, registration_id, operating_address,
  google_maps_url, website_url, facebook_url, representative_relationship,
  authority_proof_methods, explanation, submitted_by, submitted_at
)
values
  (
    '92000000-0000-4000-8000-000000000001'::uuid,
    '91000000-0000-4000-8000-000000000001'::uuid,
    'Hộ kinh doanh An Cựu Coffee', 'household_business', 'QA-HKD-001',
    '18 Hùng Vương, Phú Nhuận, Huế', 'https://maps.example/qa-an-cuu', null, null,
    'owner', array['registered_owner'], 'Thông tin đã được ShiftHuế kiểm tra và xác minh.',
    'e1000000-0000-4000-8000-000000000003'::uuid, now() - interval '22 days'
  ),
  (
    '92000000-0000-4000-8000-000000000002'::uuid,
    '91000000-0000-4000-8000-000000000002'::uuid,
    'Nhà Hàng Vỹ Dạ', 'company', 'QA-COMPANY-002',
    '42 Nguyễn Sinh Cung, Vỹ Dạ, Huế', 'https://maps.example/qa-vy-da', null, null,
    'owner', array['registered_owner'], 'Thông tin đang chờ ShiftHuế kiểm tra.',
    'e1000000-0000-4000-8000-000000000003'::uuid, now() - interval '1 day'
  ),
  (
    '92000000-0000-4000-8000-000000000003'::uuid,
    '91000000-0000-4000-8000-000000000003'::uuid,
    'Tiệm Bánh Đông Ba', 'household_business', 'QA-HKD-003',
    '7 Trần Hưng Đạo, Phú Hòa, Huế', 'https://maps.example/qa-dong-ba', null, null,
    'authorized_manager', array['written_authorization'], 'Cần bổ sung giấy tờ hoặc thông tin về quyền tuyển người.',
    'e1000000-0000-4000-8000-000000000003'::uuid, now() - interval '3 days'
  ),
  (
    '92000000-0000-4000-8000-000000000004'::uuid,
    '91000000-0000-4000-8000-000000000004'::uuid,
    'Công ty Sông Hương Event', 'company', 'QA-COMPANY-004',
    '5 Lê Lợi, Vĩnh Ninh, Huế', 'https://maps.example/qa-song-huong', null, null,
    'legal_representative', array['business_domain_email'], 'Thông tin đang được ShiftHuế kiểm tra lại.',
    'e1000000-0000-4000-8000-000000000003'::uuid, now() - interval '12 days'
  ),
  (
    '92000000-0000-4000-8000-000000000005'::uuid,
    '91000000-0000-4000-8000-000000000005'::uuid,
    'Bếp Nhỏ Kim Long', 'household_business', 'QA-HKD-005',
    '21 Kim Long, Kim Long, Huế', 'https://maps.example/qa-kim-long', null, null,
    'owner', array['registered_owner'], 'Trạng thái xác minh đã bị thu hồi để chờ làm rõ.',
    'e1000000-0000-4000-8000-000000000003'::uuid, now() - interval '18 days'
  );

-- Assign the correct deterministic current submission to each case.
update public.business_verification_cases c
set current_submission_id = s.id
from public.business_verification_submissions s
where s.case_id = c.id
  and c.id in (
    '91000000-0000-4000-8000-000000000001'::uuid,
    '91000000-0000-4000-8000-000000000002'::uuid,
    '91000000-0000-4000-8000-000000000003'::uuid,
    '91000000-0000-4000-8000-000000000004'::uuid,
    '91000000-0000-4000-8000-000000000005'::uuid
  );

insert into public.business_verification_evidence (
  id, case_id, kind, storage_path, is_sensitive_identity, uploaded_by, created_at,
  delete_after, preservation_hold, deleted_at, cleanup_claimed_at, cleanup_attempts
)
values
  (
    '93000000-0000-4000-8000-000000000001'::uuid,
    '91000000-0000-4000-8000-000000000001'::uuid,
    'business_registration', 'qa-ui-audit/verified/business-registration.pdf', false,
    'e1000000-0000-4000-8000-000000000003'::uuid, now() - interval '22 days',
    now() + interval '10 days', false, null, null, 0
  ),
  (
    '93000000-0000-4000-8000-000000000002'::uuid,
    '91000000-0000-4000-8000-000000000002'::uuid,
    'business_registration', 'qa-ui-audit/pending/business-registration.pdf', false,
    'e1000000-0000-4000-8000-000000000003'::uuid, now() - interval '1 day',
    null, true, null, null, 0
  ),
  (
    '93000000-0000-4000-8000-000000000003'::uuid,
    '91000000-0000-4000-8000-000000000003'::uuid,
    'hiring_authority', 'qa-ui-audit/needs-info/authority.pdf', false,
    'e1000000-0000-4000-8000-000000000003'::uuid, now() - interval '3 days',
    null, true, null, null, 0
  ),
  (
    '93000000-0000-4000-8000-000000000004'::uuid,
    '91000000-0000-4000-8000-000000000004'::uuid,
    'business_registration', 'qa-ui-audit/under-review/business-registration.pdf', false,
    'e1000000-0000-4000-8000-000000000003'::uuid, now() - interval '12 days',
    null, true, null, null, 0
  ),
  (
    '93000000-0000-4000-8000-000000000005'::uuid,
    '91000000-0000-4000-8000-000000000005'::uuid,
    'business_registration', 'qa-ui-audit/revoked/business-registration.pdf', false,
    'e1000000-0000-4000-8000-000000000003'::uuid, now() - interval '18 days',
    now() + interval '20 days', false, null, null, 0
  );

insert into public.business_verification_submission_evidence (submission_id, evidence_id)
values
  ('92000000-0000-4000-8000-000000000001'::uuid, '93000000-0000-4000-8000-000000000001'::uuid),
  ('92000000-0000-4000-8000-000000000002'::uuid, '93000000-0000-4000-8000-000000000002'::uuid),
  ('92000000-0000-4000-8000-000000000003'::uuid, '93000000-0000-4000-8000-000000000003'::uuid),
  ('92000000-0000-4000-8000-000000000004'::uuid, '93000000-0000-4000-8000-000000000004'::uuid),
  ('92000000-0000-4000-8000-000000000005'::uuid, '93000000-0000-4000-8000-000000000005'::uuid);

insert into public.business_verification_checks (
  case_id, check_key, status, submission_id, checked_by, checked_at, evidence_note, updated_at
)
values
  ('91000000-0000-4000-8000-000000000001'::uuid, 'business_exists', 'pass', '92000000-0000-4000-8000-000000000001'::uuid, 'e1000000-0000-4000-8000-000000000005'::uuid, now() - interval '20 days', 'Thông tin hoạt động khớp.', now() - interval '20 days'),
  ('91000000-0000-4000-8000-000000000001'::uuid, 'contact_identity', 'pass', '92000000-0000-4000-8000-000000000001'::uuid, 'e1000000-0000-4000-8000-000000000005'::uuid, now() - interval '20 days', 'Người liên hệ khớp.', now() - interval '20 days'),
  ('91000000-0000-4000-8000-000000000001'::uuid, 'representation_right', 'pass', '92000000-0000-4000-8000-000000000001'::uuid, 'e1000000-0000-4000-8000-000000000005'::uuid, now() - interval '20 days', 'Có quyền tuyển dụng.', now() - interval '20 days'),
  ('91000000-0000-4000-8000-000000000001'::uuid, 'location_exists', 'pass', '92000000-0000-4000-8000-000000000001'::uuid, 'e1000000-0000-4000-8000-000000000005'::uuid, now() - interval '20 days', 'Địa điểm hoạt động rõ.', now() - interval '20 days'),

  ('91000000-0000-4000-8000-000000000002'::uuid, 'business_exists', 'pass', '92000000-0000-4000-8000-000000000002'::uuid, 'e1000000-0000-4000-8000-000000000005'::uuid, now() - interval '2 hours', 'Đã đối chiếu thông tin hoạt động.', now() - interval '2 hours'),
  ('91000000-0000-4000-8000-000000000002'::uuid, 'contact_identity', 'pending', '92000000-0000-4000-8000-000000000002'::uuid, null, null, null, now() - interval '1 day'),
  ('91000000-0000-4000-8000-000000000002'::uuid, 'representation_right', 'pending', '92000000-0000-4000-8000-000000000002'::uuid, null, null, null, now() - interval '1 day'),
  ('91000000-0000-4000-8000-000000000002'::uuid, 'location_exists', 'pending', '92000000-0000-4000-8000-000000000002'::uuid, null, null, null, now() - interval '1 day'),

  ('91000000-0000-4000-8000-000000000003'::uuid, 'business_exists', 'pass', '92000000-0000-4000-8000-000000000003'::uuid, 'e1000000-0000-4000-8000-000000000005'::uuid, now() - interval '8 hours', 'Có hoạt động.', now() - interval '8 hours'),
  ('91000000-0000-4000-8000-000000000003'::uuid, 'contact_identity', 'pass', '92000000-0000-4000-8000-000000000003'::uuid, 'e1000000-0000-4000-8000-000000000005'::uuid, now() - interval '8 hours', 'Người liên hệ rõ.', now() - interval '8 hours'),
  ('91000000-0000-4000-8000-000000000003'::uuid, 'representation_right', 'fail', '92000000-0000-4000-8000-000000000003'::uuid, 'e1000000-0000-4000-8000-000000000005'::uuid, now() - interval '8 hours', 'Chưa đủ giấy tờ ủy quyền.', now() - interval '8 hours'),
  ('91000000-0000-4000-8000-000000000003'::uuid, 'location_exists', 'pending', '92000000-0000-4000-8000-000000000003'::uuid, null, null, null, now() - interval '8 hours'),

  ('91000000-0000-4000-8000-000000000004'::uuid, 'business_exists', 'pass', '92000000-0000-4000-8000-000000000004'::uuid, 'e1000000-0000-4000-8000-000000000005'::uuid, now() - interval '10 days', 'Có hoạt động.', now() - interval '10 days'),
  ('91000000-0000-4000-8000-000000000004'::uuid, 'contact_identity', 'pass', '92000000-0000-4000-8000-000000000004'::uuid, 'e1000000-0000-4000-8000-000000000005'::uuid, now() - interval '10 days', 'Đã xác nhận.', now() - interval '10 days'),
  ('91000000-0000-4000-8000-000000000004'::uuid, 'representation_right', 'pass', '92000000-0000-4000-8000-000000000004'::uuid, 'e1000000-0000-4000-8000-000000000005'::uuid, now() - interval '10 days', 'Đã xác nhận.', now() - interval '10 days'),
  ('91000000-0000-4000-8000-000000000004'::uuid, 'location_exists', 'pass', '92000000-0000-4000-8000-000000000004'::uuid, 'e1000000-0000-4000-8000-000000000005'::uuid, now() - interval '10 days', 'Địa điểm tồn tại.', now() - interval '10 days'),

  ('91000000-0000-4000-8000-000000000005'::uuid, 'business_exists', 'pass', '92000000-0000-4000-8000-000000000005'::uuid, 'e1000000-0000-4000-8000-000000000005'::uuid, now() - interval '15 days', 'Có hoạt động.', now() - interval '15 days'),
  ('91000000-0000-4000-8000-000000000005'::uuid, 'contact_identity', 'pass', '92000000-0000-4000-8000-000000000005'::uuid, 'e1000000-0000-4000-8000-000000000005'::uuid, now() - interval '15 days', 'Đã xác nhận.', now() - interval '15 days'),
  ('91000000-0000-4000-8000-000000000005'::uuid, 'representation_right', 'pass', '92000000-0000-4000-8000-000000000005'::uuid, 'e1000000-0000-4000-8000-000000000005'::uuid, now() - interval '15 days', 'Đã xác nhận trước khi thu hồi.', now() - interval '15 days'),
  ('91000000-0000-4000-8000-000000000005'::uuid, 'location_exists', 'pass', '92000000-0000-4000-8000-000000000005'::uuid, 'e1000000-0000-4000-8000-000000000005'::uuid, now() - interval '15 days', 'Địa điểm tồn tại.', now() - interval '15 days');

insert into public.business_verification_flags (
  id, case_id, flag_type, severity, status, note, created_by, created_at,
  resolved_by, resolved_note, resolved_at
)
values
  (
    '94000000-0000-4000-8000-000000000001'::uuid,
    '91000000-0000-4000-8000-000000000003'::uuid,
    'representation_unclear', 'critical', 'open',
    'Chưa thấy giấy tờ ủy quyền đủ rõ.',
    'e1000000-0000-4000-8000-000000000005'::uuid,
    now() - interval '8 hours', null, null, null
  ),
  (
    '94000000-0000-4000-8000-000000000002'::uuid,
    '91000000-0000-4000-8000-000000000005'::uuid,
    'location_mismatch', 'warning', 'resolved',
    'Địa chỉ trên tài liệu cũ khác địa chỉ đang hoạt động.',
    'e1000000-0000-4000-8000-000000000005'::uuid,
    now() - interval '16 days',
    'e1000000-0000-4000-8000-000000000005'::uuid,
    'Đã đối chiếu lại trước khi thu hồi xác minh.',
    now() - interval '15 days'
  ),
  (
    '94000000-0000-4000-8000-000000000003'::uuid,
    '91000000-0000-4000-8000-000000000002'::uuid,
    'representation_unclear', 'warning', 'open',
    'Cần đối chiếu thêm thông tin về quyền tuyển người.',
    'e1000000-0000-4000-8000-000000000005'::uuid,
    now() - interval '90 minutes', null, null, null
  );

insert into public.business_verification_events (id, case_id, actor_id, event_type, payload, created_at)
values
  ('95000000-0000-4000-8000-000000000001'::uuid, '91000000-0000-4000-8000-000000000001'::uuid, 'e1000000-0000-4000-8000-000000000003'::uuid, 'submission_created', '{}'::jsonb, now() - interval '22 days'),
  ('95000000-0000-4000-8000-000000000002'::uuid, '91000000-0000-4000-8000-000000000001'::uuid, 'e1000000-0000-4000-8000-000000000005'::uuid, 'verified', '{"note":"Đã kiểm tra đủ thông tin."}'::jsonb, now() - interval '20 days'),
  ('95000000-0000-4000-8000-000000000003'::uuid, '91000000-0000-4000-8000-000000000002'::uuid, 'e1000000-0000-4000-8000-000000000003'::uuid, 'submission_created', '{}'::jsonb, now() - interval '1 day'),
  ('95000000-0000-4000-8000-000000000004'::uuid, '91000000-0000-4000-8000-000000000003'::uuid, 'e1000000-0000-4000-8000-000000000003'::uuid, 'submission_created', '{}'::jsonb, now() - interval '3 days'),
  ('95000000-0000-4000-8000-000000000005'::uuid, '91000000-0000-4000-8000-000000000003'::uuid, 'e1000000-0000-4000-8000-000000000005'::uuid, 'info_requested', '{"note":"Cần bổ sung quyền đại diện"}'::jsonb, now() - interval '6 hours'),
  ('95000000-0000-4000-8000-000000000006'::uuid, '91000000-0000-4000-8000-000000000004'::uuid, 'e1000000-0000-4000-8000-000000000005'::uuid, 'under_review', '{"note":"Kiểm tra lại"}'::jsonb, now() - interval '2 hours'),
  ('95000000-0000-4000-8000-000000000007'::uuid, '91000000-0000-4000-8000-000000000005'::uuid, 'e1000000-0000-4000-8000-000000000005'::uuid, 'revoked', '{"note":"Thu hồi để làm rõ thông tin hoạt động."}'::jsonb, now() - interval '1 day'),
  ('95000000-0000-4000-8000-000000000008'::uuid, '91000000-0000-4000-8000-000000000002'::uuid, 'e1000000-0000-4000-8000-000000000005'::uuid, 'check_updated', '{"checkKey":"business_exists","oldStatus":"pending","newStatus":"pass"}'::jsonb, now() - interval '2 hours'),
  ('95000000-0000-4000-8000-000000000009'::uuid, '91000000-0000-4000-8000-000000000002'::uuid, 'e1000000-0000-4000-8000-000000000005'::uuid, 'flag_created', '{"flagId":"94000000-0000-4000-8000-000000000003","flagType":"representation_unclear","severity":"warning"}'::jsonb, now() - interval '90 minutes');

commit;
