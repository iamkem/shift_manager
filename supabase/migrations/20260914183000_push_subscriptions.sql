create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  expiration_time timestamptz,
  last_seen_at timestamptz not null default now(),
  disabled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index push_subscriptions_user_active_idx
  on public.push_subscriptions (user_id, last_seen_at desc)
  where disabled_at is null;

alter table public.push_subscriptions enable row level security;

revoke all on table public.push_subscriptions from anon, authenticated;

create or replace function public.register_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_expiration_time timestamptz default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  if nullif(trim(coalesce(p_endpoint, '')), '') is null
    or nullif(trim(coalesce(p_p256dh, '')), '') is null
    or nullif(trim(coalesce(p_auth, '')), '') is null then
    raise exception using errcode = 'P0001', message = 'PUSH_SUBSCRIPTION_INVALID';
  end if;

  insert into public.push_subscriptions (
    user_id,
    endpoint,
    p256dh,
    auth,
    expiration_time,
    last_seen_at,
    disabled_at,
    updated_at
  )
  values (
    auth.uid(),
    trim(p_endpoint),
    trim(p_p256dh),
    trim(p_auth),
    p_expiration_time,
    now(),
    null,
    now()
  )
  on conflict (endpoint) do update
  set user_id = auth.uid(),
      p256dh = excluded.p256dh,
      auth = excluded.auth,
      expiration_time = excluded.expiration_time,
      last_seen_at = now(),
      disabled_at = null,
      updated_at = now();
end;
$$;

create or replace function public.disable_push_subscription(p_endpoint text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  update public.push_subscriptions
  set disabled_at = coalesce(disabled_at, now()),
      updated_at = now()
  where endpoint = p_endpoint
    and user_id = auth.uid();
end;
$$;

revoke all on function public.register_push_subscription(text, text, text, timestamptz) from public, anon, authenticated;
revoke all on function public.disable_push_subscription(text) from public, anon, authenticated;

grant execute on function public.register_push_subscription(text, text, text, timestamptz) to authenticated;
grant execute on function public.disable_push_subscription(text) to authenticated;
