create or replace function public.require_verified_phone()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  if not exists (
    select 1
    from auth.users au
    where au.id = auth.uid()
      and nullif(au.phone, '') is not null
      and au.phone_confirmed_at is not null
  ) then
    raise exception using errcode = 'P0001', message = 'PHONE_VERIFICATION_REQUIRED';
  end if;
end;
$$;

revoke all on function public.require_verified_phone() from public, anon, authenticated;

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

  perform public.require_verified_phone();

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

  if exists (
    select 1
    from public.business_members bm
    where bm.business_id = v_shift.business_id
      and bm.user_id = v_user_id
      and bm.member_role in ('owner', 'manager')
  ) then
    raise exception using errcode = 'P0001', message = 'SELF_BUSINESS_BOOKING_NOT_ALLOWED';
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

create or replace function public.create_business(
  p_name text,
  p_address text,
  p_contact_name text,
  p_contact_phone text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_business_id uuid;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  perform public.require_verified_phone();

  if nullif(trim(coalesce(p_name, '')), '') is null
    or nullif(trim(coalesce(p_address, '')), '') is null
    or nullif(trim(coalesce(p_contact_name, '')), '') is null
    or nullif(trim(coalesce(p_contact_phone, '')), '') is null then
    raise exception using errcode = 'P0001', message = 'BUSINESS_FIELDS_REQUIRED';
  end if;

  insert into public.businesses (
    name,
    is_verified,
    address,
    contact_name,
    contact_phone
  )
  values (
    trim(p_name),
    false,
    trim(p_address),
    trim(p_contact_name),
    trim(p_contact_phone)
  )
  returning id into v_business_id;

  insert into public.business_members (business_id, user_id, member_role)
  values (v_business_id, v_user_id, 'owner');

  return v_business_id;
end;
$$;

create or replace function public.accept_business_invite(p_invite_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  v_invite public.business_invites%rowtype;
  v_current_role text;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  perform public.require_verified_phone();

  select * into v_invite
  from public.business_invites
  where id = p_invite_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'BUSINESS_INVITE_NOT_FOUND';
  end if;

  if v_invite.status <> 'pending' then
    raise exception using errcode = 'P0001', message = 'BUSINESS_INVITE_NOT_PENDING';
  end if;

  if v_invite.expires_at <= now() then
    raise exception using errcode = 'P0001', message = 'BUSINESS_INVITE_EXPIRED';
  end if;

  if v_email = '' or v_email <> v_invite.invited_email then
    raise exception using errcode = 'P0001', message = 'BUSINESS_INVITE_EMAIL_MISMATCH';
  end if;

  select bm.member_role into v_current_role
  from public.business_members bm
  where bm.business_id = v_invite.business_id
    and bm.user_id = v_user_id
  for update;

  if found then
    if v_current_role = 'member' then
      update public.business_members
      set member_role = 'manager'
      where business_id = v_invite.business_id
        and user_id = v_user_id;
    end if;
  else
    insert into public.business_members (business_id, user_id, member_role)
    values (v_invite.business_id, v_user_id, 'manager');
  end if;

  update public.business_invites
  set
    status = 'accepted',
    accepted_by = v_user_id,
    accepted_at = now(),
    updated_at = now()
  where id = p_invite_id;

  return v_invite.business_id;
end;
$$;
