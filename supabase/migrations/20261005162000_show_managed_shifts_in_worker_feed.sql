-- Show a user's own Business shifts in the Worker feed while keeping self-booking forbidden.
-- book_shift() remains the authoritative server-side guard for SELF_BUSINESS_BOOKING_NOT_ALLOWED.

drop function if exists public.get_open_shifts();

create function public.get_open_shifts()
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
  shift_latitude double precision,
  shift_longitude double precision,
  shift_location_note text,
  shift_image_path text,
  requirements text[],
  benefits text[],
  status public.shift_status,
  business_name text,
  business_verified boolean,
  business_address text,
  business_category text,
  business_verification_status text,
  business_avatar_path text,
  business_cover_path text,
  business_marketplace_status text,
  is_managed_by_current_user boolean,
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
    s.latitude,
    s.longitude,
    s.location_note,
    s.image_path,
    s.requirements,
    s.benefits,
    s.status,
    b.name,
    b.is_verified,
    b.address,
    b.category,
    vc.status,
    avatar.storage_path,
    cover.storage_path,
    b.marketplace_status,
    exists (
      select 1
      from public.business_members own_business
      where own_business.business_id = s.business_id
        and own_business.user_id = auth.uid()
        and own_business.member_role in ('owner','manager')
    ),
    greatest(
      s.slots_total - (
        select count(*)::integer
        from public.shift_bookings sb
        where sb.shift_id = s.id
          and sb.status in ('booked','confirmed','checked_in')
      ),
      0
    )
  from public.shifts s
  join public.businesses b on b.id = s.business_id
  left join public.business_verification_cases vc on vc.business_id = b.id
  left join lateral (
    select wm.storage_path
    from public.workplace_media wm
    where wm.business_id = b.id
      and wm.kind = 'avatar'
      and wm.status = 'active'
    order by wm.updated_at desc
    limit 1
  ) avatar on true
  left join lateral (
    select wm.storage_path
    from public.workplace_media wm
    where wm.business_id = b.id
      and wm.kind = 'cover'
      and wm.status = 'active'
    order by wm.updated_at desc
    limit 1
  ) cover on true
  where s.status = 'open'
    and s.starts_at > now()
    and b.marketplace_status = 'active'
  order by s.starts_at asc;
$$;

revoke all on function public.get_open_shifts() from public, anon, authenticated;
grant execute on function public.get_open_shifts() to anon, authenticated;
