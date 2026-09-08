create type public.user_role as enum ('worker', 'business', 'admin');
create type public.job_type as enum ('service', 'kitchen_support', 'event_setup', 'event_staff');
create type public.shift_status as enum ('draft', 'open', 'filled', 'in_progress', 'completed', 'cancelled');
create type public.booking_status as enum ('booked', 'confirmed', 'cancelled', 'checked_in', 'completed', 'no_show');

create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  role public.user_role not null default 'worker',
  display_name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.worker_profiles (
  id uuid primary key references public.users(id) on delete cascade,
  school text,
  skills public.job_type[] not null default '{}',
  completed_shifts integer not null default 0 check (completed_shifts >= 0),
  punctuality_rate numeric(5,2) check (punctuality_rate between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  is_verified boolean not null default false,
  address text not null,
  contact_name text not null,
  contact_phone text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.business_members (
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  member_role text not null default 'member' check (member_role in ('owner', 'manager', 'member')),
  created_at timestamptz not null default now(),
  primary key (business_id, user_id)
);

create table public.shifts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  job_type public.job_type not null,
  title text not null,
  description text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  slots_total integer not null check (slots_total > 0),
  pay_amount_vnd integer not null check (pay_amount_vnd >= 0),
  address text not null,
  requirements text[] not null default '{}',
  benefits text[] not null default '{}',
  status public.shift_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create table public.shift_bookings (
  id uuid primary key default gen_random_uuid(),
  shift_id uuid not null references public.shifts(id) on delete cascade,
  worker_id uuid not null references public.users(id) on delete cascade,
  status public.booking_status not null default 'booked',
  booked_at timestamptz not null default now(),
  confirmed_at timestamptz,
  checked_in_at timestamptz,
  checked_out_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index shift_bookings_one_non_cancelled_per_worker
  on public.shift_bookings (shift_id, worker_id)
  where status <> 'cancelled';

create index shift_bookings_shift_status_idx on public.shift_bookings (shift_id, status);
create index shift_bookings_worker_idx on public.shift_bookings (worker_id, booked_at desc);
create index shifts_open_start_idx on public.shifts (starts_at) where status = 'open';

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, role, display_name)
  values (
    new.id,
    'worker',
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(coalesce(new.email, 'worker'), '@', 1))
  );

  insert into public.worker_profiles (id)
  values (new.id);

  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_auth_user();

alter table public.users enable row level security;
alter table public.worker_profiles enable row level security;
alter table public.businesses enable row level security;
alter table public.business_members enable row level security;
alter table public.shifts enable row level security;
alter table public.shift_bookings enable row level security;

create policy "users_read_self"
on public.users for select
to authenticated
using (id = auth.uid());

create policy "users_update_self"
on public.users for update
to authenticated
using (id = auth.uid())
with check (id = auth.uid());

create policy "worker_profiles_read_self"
on public.worker_profiles for select
to authenticated
using (id = auth.uid());

create policy "worker_profiles_update_self"
on public.worker_profiles for update
to authenticated
using (id = auth.uid())
with check (id = auth.uid());

create policy "businesses_read_verified_or_member"
on public.businesses for select
to anon, authenticated
using (
  is_verified
  or exists (
    select 1
    from public.business_members bm
    where bm.business_id = businesses.id
      and bm.user_id = auth.uid()
  )
);

create policy "business_members_read_self"
on public.business_members for select
to authenticated
using (user_id = auth.uid());

create policy "shifts_read_open_or_member"
on public.shifts for select
to anon, authenticated
using (
  (status = 'open' and starts_at > now())
  or exists (
    select 1
    from public.business_members bm
    where bm.business_id = shifts.business_id
      and bm.user_id = auth.uid()
  )
);

create policy "shift_bookings_read_own_or_business"
on public.shift_bookings for select
to authenticated
using (
  worker_id = auth.uid()
  or exists (
    select 1
    from public.shifts s
    join public.business_members bm on bm.business_id = s.business_id
    where s.id = shift_bookings.shift_id
      and bm.user_id = auth.uid()
  )
);

create or replace function public.get_open_shifts()
returns table (
  shift_id uuid,
  business_id uuid,
  job_type public.job_type,
  title text,
  description text,
  starts_at timestamptz,
  ends_at timestamptz,
  slots_total integer,
  pay_amount_vnd integer,
  shift_address text,
  requirements text[],
  benefits text[],
  status public.shift_status,
  business_name text,
  business_verified boolean,
  business_address text,
  remaining_slots integer
)
language sql
stable
security definer
set search_path = public
as $$
  select
    s.id,
    s.business_id,
    s.job_type,
    s.title,
    s.description,
    s.starts_at,
    s.ends_at,
    s.slots_total,
    s.pay_amount_vnd,
    s.address,
    s.requirements,
    s.benefits,
    s.status,
    b.name,
    b.is_verified,
    b.address,
    greatest(
      s.slots_total - (count(sb.id) filter (
        where sb.status in ('booked', 'confirmed', 'checked_in')
      ))::integer,
      0
    ) as remaining_slots
  from public.shifts s
  join public.businesses b on b.id = s.business_id
  left join public.shift_bookings sb on sb.shift_id = s.id
  where s.status = 'open'
    and s.starts_at > now()
    and b.is_verified
  group by s.id, b.id
  order by s.starts_at asc;
$$;

create or replace function public.get_my_bookings()
returns table (
  booking_id uuid,
  booking_status public.booking_status,
  booked_at timestamptz,
  confirmed_at timestamptz,
  checked_in_at timestamptz,
  checked_out_at timestamptz,
  cancelled_at timestamptz,
  shift_id uuid,
  business_id uuid,
  job_type public.job_type,
  title text,
  description text,
  starts_at timestamptz,
  ends_at timestamptz,
  slots_total integer,
  pay_amount_vnd integer,
  shift_address text,
  requirements text[],
  benefits text[],
  status public.shift_status,
  business_name text,
  business_verified boolean,
  business_address text,
  remaining_slots integer
)
language sql
stable
security definer
set search_path = public
as $$
  select
    sb.id,
    sb.status,
    sb.booked_at,
    sb.confirmed_at,
    sb.checked_in_at,
    sb.checked_out_at,
    sb.cancelled_at,
    s.id,
    s.business_id,
    s.job_type,
    s.title,
    s.description,
    s.starts_at,
    s.ends_at,
    s.slots_total,
    s.pay_amount_vnd,
    s.address,
    s.requirements,
    s.benefits,
    s.status,
    b.name,
    b.is_verified,
    b.address,
    greatest(
      s.slots_total - (
        select count(*)::integer
        from public.shift_bookings occupied
        where occupied.shift_id = s.id
          and occupied.status in ('booked', 'confirmed', 'checked_in')
      ),
      0
    )
  from public.shift_bookings sb
  join public.shifts s on s.id = sb.shift_id
  join public.businesses b on b.id = s.business_id
  where sb.worker_id = auth.uid()
  order by s.starts_at desc;
$$;

create or replace function public.book_shift(p_shift_id uuid)
returns public.shift_bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_shift public.shifts%rowtype;
  v_booking public.shift_bookings%rowtype;
  v_occupied integer;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  if not exists (select 1 from public.worker_profiles where id = v_user_id) then
    raise exception using errcode = 'P0001', message = 'WORKER_PROFILE_REQUIRED';
  end if;

  select * into v_shift
  from public.shifts
  where id = p_shift_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'SHIFT_NOT_FOUND';
  end if;

  if v_shift.status <> 'open' then
    raise exception using errcode = 'P0001', message = 'SHIFT_UNAVAILABLE';
  end if;

  if v_shift.starts_at <= now() then
    raise exception using errcode = 'P0001', message = 'SHIFT_STARTED';
  end if;

  if exists (
    select 1
    from public.shift_bookings
    where shift_id = p_shift_id
      and worker_id = v_user_id
      and status <> 'cancelled'
  ) then
    raise exception using errcode = 'P0001', message = 'ALREADY_BOOKED';
  end if;

  select count(*)::integer into v_occupied
  from public.shift_bookings
  where shift_id = p_shift_id
    and status in ('booked', 'confirmed', 'checked_in');

  if v_occupied >= v_shift.slots_total then
    raise exception using errcode = 'P0001', message = 'SHIFT_FULL';
  end if;

  insert into public.shift_bookings (shift_id, worker_id, status)
  values (p_shift_id, v_user_id, 'booked')
  returning * into v_booking;

  if v_occupied + 1 >= v_shift.slots_total then
    update public.shifts
    set status = 'filled', updated_at = now()
    where id = p_shift_id;
  end if;

  return v_booking;
end;
$$;

revoke all on table public.users from anon, authenticated;
revoke all on table public.worker_profiles from anon, authenticated;
revoke all on table public.businesses from anon, authenticated;
revoke all on table public.business_members from anon, authenticated;
revoke all on table public.shifts from anon, authenticated;
revoke all on table public.shift_bookings from anon, authenticated;

revoke all on function public.handle_new_auth_user() from public, anon, authenticated;
revoke all on function public.get_open_shifts() from public, anon, authenticated;
revoke all on function public.get_my_bookings() from public, anon, authenticated;
revoke all on function public.book_shift(uuid) from public, anon, authenticated;

grant select on table public.users to authenticated;
grant update (display_name) on table public.users to authenticated;
grant select on table public.worker_profiles to authenticated;
grant update (school, skills) on table public.worker_profiles to authenticated;
grant select on table public.businesses to anon, authenticated;
grant select on table public.business_members to authenticated;
grant select on table public.shifts to anon, authenticated;
grant select on table public.shift_bookings to authenticated;

grant execute on function public.get_open_shifts() to anon, authenticated;
grant execute on function public.get_my_bookings() to authenticated;
grant execute on function public.book_shift(uuid) to authenticated;

insert into public.businesses (id, name, is_verified, address, contact_name, contact_phone)
values
  ('11111111-1111-4111-8111-111111111111', 'Mây Coffee', true, '12 Võ Thị Sáu, Thuận Hóa, Huế', 'Chị Hân', '0900000001'),
  ('12222222-2222-4222-8222-222222222222', 'Bếp Nhà Gạo', true, '34 Nguyễn Công Trứ, Thuận Hóa, Huế', 'Anh Nam', '0900000002'),
  ('13333333-3333-4333-8333-333333333333', 'Huế Event Crew', true, 'Đường Lê Lợi, Thuận Hóa, Huế', 'Chị Trâm', '0900000003')
on conflict (id) do nothing;

insert into public.shifts (
  id, business_id, job_type, title, description, starts_at, ends_at, slots_total,
  pay_amount_vnd, address, requirements, benefits, status
)
values
  (
    '21111111-1111-4111-8111-111111111111',
    '11111111-1111-4111-8111-111111111111',
    'service',
    'Phục vụ ca tối',
    'Đón khách, nhận món và dọn bàn trong khung giờ cao điểm. Ca có quản lý hướng dẫn đầu ca, phù hợp cả với người mới có thái độ nhanh nhẹn.',
    now() + interval '1 day',
    now() + interval '1 day 4 hours 30 minutes',
    3,
    150000,
    '12 Võ Thị Sáu, Thuận Hóa, Huế',
    array['Có mặt trước ca 10 phút', 'Mặc quần dài tối màu', 'Giao tiếp lịch sự với khách'],
    array['Có nước uống trong ca', 'Được hướng dẫn công việc đầu ca'],
    'open'
  ),
  (
    '22222222-2222-4222-8222-222222222222',
    '12222222-2222-4222-8222-222222222222',
    'kitchen_support',
    'Phụ bếp ca sáng',
    'Hỗ trợ sơ chế nguyên liệu, chuẩn bị khu vực bếp và vệ sinh dụng cụ sau giờ phục vụ sáng.',
    now() + interval '2 days',
    now() + interval '2 days 5 hours',
    2,
    170000,
    '34 Nguyễn Công Trứ, Thuận Hóa, Huế',
    array['Tóc gọn gàng', 'Mang giày kín mũi', 'Có thể làm việc liên tục 5 giờ'],
    array['Có bữa ăn sau ca'],
    'open'
  ),
  (
    '23333333-3333-4333-8333-333333333333',
    '13333333-3333-4333-8333-333333333333',
    'event_setup',
    'Setup sự kiện bên sông Hương',
    'Hỗ trợ dựng bàn ghế, khu vực check-in và thu dọn vật dụng sau chương trình theo phân công của trưởng nhóm.',
    now() + interval '3 days',
    now() + interval '3 days 5 hours',
    6,
    200000,
    'Khu vực đường Lê Lợi, Thuận Hóa, Huế',
    array['Có thể mang vật dụng nhẹ', 'Ưu tiên đến đúng giờ vì làm theo nhóm'],
    array['Có áo đồng phục dùng trong ca', 'Có nước uống'],
    'open'
  ),
  (
    '24444444-4444-4444-8444-444444444444',
    '13333333-3333-4333-8333-333333333333',
    'event_staff',
    'Nhân sự check-in sự kiện',
    'Đón khách, kiểm tra danh sách và hướng dẫn khách vào khu vực chương trình. Không yêu cầu kinh nghiệm sự kiện trước đó.',
    now() + interval '4 days',
    now() + interval '4 days 4 hours 30 minutes',
    4,
    190000,
    'Khu vực trung tâm Thuận Hóa, Huế',
    array['Trang phục gọn gàng', 'Giao tiếp rõ ràng', 'Có mặt trước ca 15 phút'],
    array['Được brief trước khi bắt đầu'],
    'open'
  )
on conflict (id) do nothing;
