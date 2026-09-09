create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.shift_bookings(id) on delete cascade,
  reviewer_id uuid not null references public.users(id) on delete cascade,
  target_type text not null check (target_type in ('worker', 'business')),
  sentiment text not null check (sentiment in ('good', 'okay', 'problem')),
  tags text[] not null default '{}',
  comment text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (booking_id, reviewer_id, target_type)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.shift_bookings(id) on delete cascade,
  reporter_id uuid not null references public.users(id) on delete cascade,
  target_type text not null check (target_type in ('worker', 'business')),
  category text not null,
  details text,
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (booking_id, reporter_id, target_type)
);

create index reviews_booking_idx on public.reviews (booking_id);
create index reports_booking_status_idx on public.reports (booking_id, status);

alter table public.reviews enable row level security;
alter table public.reports enable row level security;

revoke all on table public.reviews from anon, authenticated;
revoke all on table public.reports from anon, authenticated;

create or replace function public.save_booking_review(
  p_booking_id uuid,
  p_actor_side text,
  p_sentiment text,
  p_tags text[],
  p_comment text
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
  v_allowed_tags text[];
  v_review_id uuid;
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

  if v_booking.status <> 'completed' then
    raise exception using errcode = 'P0001', message = 'BOOKING_NOT_COMPLETED';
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
    v_allowed_tags := array[
      'accurate_description',
      'paid_as_agreed',
      'easy_to_work_with',
      'work_changed',
      'payment_delayed'
    ];
  elsif p_actor_side = 'business' then
    select bm.member_role into v_member_role
    from public.business_members bm
    where bm.business_id = v_business_id
      and bm.user_id = v_user_id;

    if not found or v_member_role not in ('owner', 'manager') then
      raise exception using errcode = 'P0001', message = 'TRUST_ACCESS_DENIED';
    end if;

    v_target_type := 'worker';
    v_allowed_tags := array['on_time', 'good_work', 'proactive', 'late', 'needed_guidance'];
  else
    raise exception using errcode = 'P0001', message = 'TRUST_ACCESS_DENIED';
  end if;

  if p_sentiment not in ('good', 'okay', 'problem') then
    raise exception using errcode = 'P0001', message = 'INVALID_REVIEW_SENTIMENT';
  end if;

  if exists (
    select 1
    from unnest(coalesce(p_tags, '{}')) as submitted_tag
    where submitted_tag <> all(v_allowed_tags)
  ) then
    raise exception using errcode = 'P0001', message = 'INVALID_REVIEW_TAG';
  end if;

  insert into public.reviews (
    booking_id,
    reviewer_id,
    target_type,
    sentiment,
    tags,
    comment
  )
  values (
    p_booking_id,
    v_user_id,
    v_target_type,
    p_sentiment,
    coalesce(p_tags, '{}'),
    nullif(trim(coalesce(p_comment, '')), '')
  )
  on conflict (booking_id, reviewer_id, target_type)
  do update set
    sentiment = excluded.sentiment,
    tags = excluded.tags,
    comment = excluded.comment,
    updated_at = now()
  returning id into v_review_id;

  return v_review_id;
end;
$$;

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

  if v_booking.status <> 'completed' then
    raise exception using errcode = 'P0001', message = 'BOOKING_NOT_COMPLETED';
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
    v_allowed_categories := array['unpaid', 'work_mismatch', 'safety', 'behavior', 'other'];
  elsif p_actor_side = 'business' then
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
    )
    values (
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

drop function if exists public.get_my_bookings();

create function public.get_my_bookings()
returns table (
  booking_id uuid,
  booking_status public.booking_status,
  booked_at timestamptz,
  confirmed_at timestamptz,
  checked_in_at timestamptz,
  checked_out_at timestamptz,
  cancelled_at timestamptz,
  cancellation_source text,
  is_late_cancellation boolean,
  no_show_at timestamptz,
  review_sentiment text,
  review_tags text[],
  review_comment text,
  has_report boolean,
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
    sb.cancellation_source,
    sb.is_late_cancellation,
    sb.no_show_at,
    review.sentiment,
    review.tags,
    review.comment,
    exists (
      select 1
      from public.reports own_report
      where own_report.booking_id = sb.id
        and own_report.reporter_id = auth.uid()
        and own_report.target_type = 'business'
    ),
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
  left join public.reviews review
    on review.booking_id = sb.id
    and review.reviewer_id = auth.uid()
    and review.target_type = 'business'
  where sb.worker_id = auth.uid()
  order by s.starts_at desc;
$$;

drop function if exists public.get_business_shift_roster(uuid);

create function public.get_business_shift_roster(p_shift_id uuid)
returns table (
  booking_id uuid,
  booking_status public.booking_status,
  booked_at timestamptz,
  confirmed_at timestamptz,
  checked_in_at timestamptz,
  checked_out_at timestamptz,
  worker_id uuid,
  worker_display_name text,
  worker_completed_shifts integer,
  worker_school text,
  worker_recent_late_cancellations integer,
  worker_recent_no_shows integer,
  review_sentiment text,
  review_tags text[],
  review_comment text,
  has_report boolean
)
language plpgsql
stable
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
  ) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_ACCESS_DENIED';
  end if;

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
    review.sentiment,
    review.tags,
    review.comment,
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

revoke all on function public.save_booking_review(uuid, text, text, text[], text) from public, anon, authenticated;
revoke all on function public.create_booking_report(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.get_my_bookings() from public, anon, authenticated;
revoke all on function public.get_business_shift_roster(uuid) from public, anon, authenticated;

grant execute on function public.save_booking_review(uuid, text, text, text[], text) to authenticated;
grant execute on function public.create_booking_report(uuid, text, text, text) to authenticated;
grant execute on function public.get_my_bookings() to authenticated;
grant execute on function public.get_business_shift_roster(uuid) to authenticated;
