create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  event_type text not null check (event_type in (
    'worker_booking_created',
    'business_booking_received',
    'worker_booking_cancelled',
    'business_shift_cancelled',
    'shift_materially_changed',
    'booking_reconfirm_due',
    'worker_booking_confirmed',
    'shift_start_soon',
    'worker_checked_in',
    'worker_checked_out',
    'booking_completed',
    'worker_no_show',
    'verification_info_requested',
    'verification_rejected',
    'verification_verified',
    'verification_under_review',
    'verification_revoked'
  )),
  title text not null,
  body text not null,
  action_url text not null,
  importance text not null default 'standard' check (importance in ('standard', 'important')),
  business_id uuid references public.businesses(id) on delete set null,
  shift_id uuid references public.shifts(id) on delete set null,
  booking_id uuid references public.shift_bookings(id) on delete set null,
  dedupe_key text not null,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key),
  check (action_url ~ '^/[^/]')
);

create index notifications_user_created_idx
  on public.notifications (user_id, created_at desc);

create index notifications_user_unread_idx
  on public.notifications (user_id, created_at desc)
  where read_at is null;

alter table public.notifications enable row level security;

revoke all on table public.notifications from anon, authenticated;

create or replace function public.create_user_notification(
  p_user_id uuid,
  p_event_type text,
  p_title text,
  p_body text,
  p_action_url text,
  p_importance text,
  p_dedupe_key text,
  p_business_id uuid default null,
  p_shift_id uuid default null,
  p_booking_id uuid default null,
  p_push_expires_at timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if p_user_id is null or not exists (
    select 1
    from public.users u
    where u.id = p_user_id
  ) then
    raise exception using errcode = 'P0001', message = 'NOTIFICATION_RECIPIENT_INVALID';
  end if;

  if p_action_url is null or p_action_url !~ '^/[^/]' then
    raise exception using errcode = 'P0001', message = 'NOTIFICATION_ACTION_URL_INVALID';
  end if;

  insert into public.notifications (
    user_id,
    event_type,
    title,
    body,
    action_url,
    importance,
    business_id,
    shift_id,
    booking_id,
    dedupe_key
  )
  values (
    p_user_id,
    p_event_type,
    p_title,
    p_body,
    p_action_url,
    p_importance,
    p_business_id,
    p_shift_id,
    p_booking_id,
    p_dedupe_key
  )
  on conflict (user_id, dedupe_key) do nothing
  returning id into v_id;

  if v_id is null then
    select n.id
    into v_id
    from public.notifications n
    where n.user_id = p_user_id
      and n.dedupe_key = p_dedupe_key;
  end if;

  return v_id;
end;
$$;

revoke all on function public.create_user_notification(
  uuid, text, text, text, text, text, text, uuid, uuid, uuid, timestamptz
) from public, anon, authenticated;

create or replace function public.get_my_notifications(
  p_limit integer default 50,
  p_before timestamptz default null
)
returns table (
  notification_id uuid,
  event_type text,
  title text,
  body text,
  action_url text,
  importance text,
  read_at timestamptz,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 100);
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  return query
  select
    n.id,
    n.event_type,
    n.title,
    n.body,
    n.action_url,
    n.importance,
    n.read_at,
    n.created_at
  from public.notifications n
  where n.user_id = auth.uid()
    and (p_before is null or n.created_at < p_before)
  order by n.created_at desc, n.id desc
  limit v_limit;
end;
$$;

create or replace function public.get_my_unread_notification_count()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  select count(*)::integer
  into v_count
  from public.notifications n
  where n.user_id = auth.uid()
    and n.read_at is null;

  return v_count;
end;
$$;

create or replace function public.mark_notification_read(p_notification_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  update public.notifications
  set read_at = coalesce(read_at, now())
  where id = p_notification_id
    and user_id = auth.uid();
end;
$$;

create or replace function public.mark_all_notifications_read()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  update public.notifications
  set read_at = now()
  where user_id = auth.uid()
    and read_at is null;
end;
$$;

revoke all on function public.get_my_notifications(integer, timestamptz) from public, anon, authenticated;
revoke all on function public.get_my_unread_notification_count() from public, anon, authenticated;
revoke all on function public.mark_notification_read(uuid) from public, anon, authenticated;
revoke all on function public.mark_all_notifications_read() from public, anon, authenticated;

grant execute on function public.get_my_notifications(integer, timestamptz) to authenticated;
grant execute on function public.get_my_unread_notification_count() to authenticated;
grant execute on function public.mark_notification_read(uuid) to authenticated;
grant execute on function public.mark_all_notifications_read() to authenticated;
