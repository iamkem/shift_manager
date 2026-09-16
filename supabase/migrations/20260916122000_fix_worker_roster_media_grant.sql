create or replace function public.get_business_shift_roster(p_shift_id uuid)
returns table (
  booking_id uuid,
  booking_status public.booking_status,
  booked_at timestamptz,
  confirmed_at timestamptz,
  checked_in_at timestamptz,
  checked_out_at timestamptz,
  worker_id uuid,
  worker_display_name text,
  worker_avatar_path text,
  worker_completed_shifts integer,
  worker_school text,
  worker_recent_late_cancellations integer,
  worker_recent_no_shows integer,
  worker_phone_verified boolean,
  review_sentiment text,
  review_tags text[],
  review_comment text,
  review_created_at timestamptz,
  has_report boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_business_id uuid;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  select s.business_id into v_business_id
  from public.shifts s
  where s.id = p_shift_id;

  if v_business_id is null then
    raise exception using errcode = 'P0001', message = 'SHIFT_NOT_FOUND';
  end if;

  if not exists (
    select 1
    from public.business_members bm
    where bm.business_id = v_business_id
      and bm.user_id = auth.uid()
      and bm.member_role in ('owner', 'manager')
  ) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_ACCESS_DENIED';
  end if;

  insert into public.worker_media_access_grants (viewer_id, worker_id, expires_at)
  select distinct auth.uid(), sb.worker_id, now() + interval '15 minutes'
  from public.shift_bookings sb
  where sb.shift_id = p_shift_id
  on conflict on constraint worker_media_access_grants_pkey
  do update set
    expires_at = excluded.expires_at,
    created_at = now();

  return query
  select
    sb.id,
    sb.status,
    sb.booked_at,
    sb.confirmed_at,
    sb.checked_in_at,
    sb.checked_out_at,
    sb.worker_id,
    u.display_name,
    wp.avatar_path,
    wp.completed_shifts,
    wp.school,
    (
      select count(*)::integer
      from public.shift_bookings recent_late
      where recent_late.worker_id = sb.worker_id
        and recent_late.cancellation_source = 'worker'
        and recent_late.is_late_cancellation
        and recent_late.cancelled_at >= now() - interval '90 days'
    ),
    (
      select count(*)::integer
      from public.shift_bookings recent_no_show
      where recent_no_show.worker_id = sb.worker_id
        and recent_no_show.status = 'no_show'
        and recent_no_show.no_show_at >= now() - interval '90 days'
    ),
    (au.phone_confirmed_at is not null and nullif(au.phone, '') is not null),
    review.sentiment,
    review.tags,
    review.comment,
    review.created_at,
    exists (
      select 1
      from public.reports own_report
      where own_report.booking_id = sb.id
        and own_report.reporter_id = auth.uid()
        and own_report.target_type = 'worker'
    )
  from public.shift_bookings sb
  join public.users u on u.id = sb.worker_id
  join public.worker_profiles wp on wp.id = sb.worker_id
  left join auth.users au on au.id = sb.worker_id
  left join public.reviews review
    on review.booking_id = sb.id
    and review.reviewer_id = auth.uid()
    and review.target_type = 'worker'
  where sb.shift_id = p_shift_id
  order by
    case sb.status
      when 'checked_in' then 1
      when 'confirmed' then 2
      when 'booked' then 3
      when 'completed' then 4
      when 'no_show' then 5
      else 6
    end,
    sb.booked_at asc;
end;
$$;

revoke all on function public.get_business_shift_roster(uuid) from public, anon, authenticated;
grant execute on function public.get_business_shift_roster(uuid) to authenticated;
