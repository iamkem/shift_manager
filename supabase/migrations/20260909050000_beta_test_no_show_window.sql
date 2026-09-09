-- Beta-only fixture for immediately testing the business no-show flow.
-- Creates one dedicated started shift and one confirmed booking for an existing
-- owner/manager who also has a worker profile. It does not mutate prior test history.

do $$
declare
  v_user_id uuid;
  v_business_id uuid;
  v_shift_id uuid := '29999999-9999-4999-8999-999999999901';
  v_booking_id uuid := '39999999-9999-4999-8999-999999999901';
  v_business_address text;
begin
  select bm.user_id, bm.business_id, b.address
  into v_user_id, v_business_id, v_business_address
  from public.business_members bm
  join public.businesses b on b.id = bm.business_id
  join public.worker_profiles wp on wp.id = bm.user_id
  where bm.member_role in ('owner', 'manager')
  order by bm.created_at asc
  limit 1;

  if v_user_id is null or v_business_id is null then
    raise exception 'BETA_TEST_BUSINESS_MEMBER_NOT_FOUND';
  end if;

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
    status
  )
  values (
    v_shift_id,
    v_business_id,
    'service',
    'TEST · No-show sau 30 phút',
    'Ca beta riêng để kiểm tra thao tác ghi nhận worker vắng mặt.',
    now() - interval '35 minutes',
    now() + interval '3 hours 25 minutes',
    1,
    150000,
    v_business_address,
    array['Không check-in để kiểm tra no-show'],
    array['Dữ liệu beta test'],
    'in_progress'
  )
  on conflict (id) do update
  set
    starts_at = now() - interval '35 minutes',
    ends_at = now() + interval '3 hours 25 minutes',
    status = 'in_progress',
    updated_at = now();

  insert into public.shift_bookings (
    id,
    shift_id,
    worker_id,
    status,
    booked_at,
    confirmed_at
  )
  values (
    v_booking_id,
    v_shift_id,
    v_user_id,
    'confirmed',
    now() - interval '1 day',
    now() - interval '2 hours'
  )
  on conflict (id) do update
  set
    status = 'confirmed',
    confirmed_at = now() - interval '2 hours',
    checked_in_at = null,
    checked_out_at = null,
    cancelled_at = null,
    cancellation_source = null,
    is_late_cancellation = false,
    no_show_at = null;
end;
$$;
