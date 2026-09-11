create or replace function public.create_booking_report(
  p_booking_id uuid,
  p_actor_side text,
  p_category text,
  p_details text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_booking public.shift_bookings%rowtype;
  v_business_id uuid;
  v_member_role text;
  v_target_type text;
  v_allowed_categories text[];
  v_report_id uuid;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  select * into v_booking
  from public.shift_bookings
  where id = p_booking_id;

  if not found then
    raise exception using errcode = 'P0001', message = 'BOOKING_NOT_FOUND';
  end if;

  select s.business_id into v_business_id
  from public.shifts s
  where s.id = v_booking.shift_id;

  if v_business_id is null then
    raise exception using errcode = 'P0001', message = 'BOOKING_NOT_FOUND';
  end if;

  if p_actor_side = 'worker' then
    if v_booking.worker_id <> v_user_id then
      raise exception using errcode = 'P0001', message = 'TRUST_ACCESS_DENIED';
    end if;

    v_target_type := 'business';
    v_allowed_categories := array[
      'unpaid',
      'work_mismatch',
      'safety',
      'behavior',
      'deposit_request',
      'other'
    ];
  elsif p_actor_side = 'business' then
    if v_booking.status <> 'completed' then
      raise exception using errcode = 'P0001', message = 'BOOKING_NOT_COMPLETED';
    end if;

    select bm.member_role into v_member_role
    from public.business_members bm
    where bm.business_id = v_business_id
      and bm.user_id = v_user_id;

    if not found or v_member_role not in ('owner', 'manager') then
      raise exception using errcode = 'P0001', message = 'TRUST_ACCESS_DENIED';
    end if;

    v_target_type := 'worker';
    v_allowed_categories := array['behavior', 'agreement_breach', 'damage', 'other'];
  else
    raise exception using errcode = 'P0001', message = 'TRUST_ACCESS_DENIED';
  end if;

  if p_category <> all(v_allowed_categories) then
    raise exception using errcode = 'P0001', message = 'INVALID_REPORT_CATEGORY';
  end if;

  if p_category = 'other' and nullif(trim(coalesce(p_details, '')), '') is null then
    raise exception using errcode = 'P0001', message = 'REPORT_DETAILS_REQUIRED';
  end if;

  if exists (
    select 1
    from public.reports existing_report
    where existing_report.booking_id = p_booking_id
      and existing_report.reporter_id = v_user_id
      and existing_report.target_type = v_target_type
  ) then
    raise exception using errcode = 'P0001', message = 'REPORT_ALREADY_SUBMITTED';
  end if;

  begin
    insert into public.reports (
      booking_id,
      reporter_id,
      target_type,
      category,
      details
    ) values (
      p_booking_id,
      v_user_id,
      v_target_type,
      p_category,
      nullif(trim(coalesce(p_details, '')), '')
    )
    returning id into v_report_id;
  exception
    when unique_violation then
      raise exception using errcode = 'P0001', message = 'REPORT_ALREADY_SUBMITTED';
  end;

  return v_report_id;
end;
$$;

revoke all on function public.create_booking_report(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.create_booking_report(uuid, text, text, text) to authenticated;
