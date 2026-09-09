create table public.business_invites (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  invited_email text not null,
  role text not null default 'manager' check (role = 'manager'),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked', 'expired')),
  invited_by uuid not null references public.users(id) on delete cascade,
  expires_at timestamptz not null,
  accepted_by uuid references public.users(id) on delete set null,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index business_invites_one_pending_email
  on public.business_invites (business_id, invited_email)
  where status = 'pending';

create index business_invites_email_status_idx
  on public.business_invites (invited_email, status, expires_at);

alter table public.business_invites enable row level security;
revoke all on table public.business_invites from public, anon, authenticated;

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

create or replace function public.invite_business_manager(
  p_business_id uuid,
  p_email text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_caller_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  v_email text := lower(trim(coalesce(p_email, '')));
  v_invite_id uuid;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  if not exists (
    select 1
    from public.business_members bm
    where bm.business_id = p_business_id
      and bm.user_id = v_user_id
      and bm.member_role = 'owner'
  ) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_OWNER_REQUIRED';
  end if;

  if v_email = '' then
    raise exception using errcode = 'P0001', message = 'INVITE_EMAIL_REQUIRED';
  end if;

  if v_caller_email <> '' and v_email = v_caller_email then
    raise exception using errcode = 'P0001', message = 'INVITE_SELF_NOT_ALLOWED';
  end if;

  update public.business_invites
  set
    status = 'expired',
    updated_at = now()
  where business_id = p_business_id
    and invited_email = v_email
    and status = 'pending'
    and expires_at <= now();

  if exists (
    select 1
    from auth.users au
    join public.business_members bm on bm.user_id = au.id
    where bm.business_id = p_business_id
      and lower(coalesce(au.email, '')) = v_email
      and bm.member_role in ('owner', 'manager')
  ) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_MEMBER_ALREADY_EXISTS';
  end if;

  if exists (
    select 1
    from public.business_invites bi
    where bi.business_id = p_business_id
      and bi.invited_email = v_email
      and bi.status = 'pending'
      and bi.expires_at > now()
  ) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_INVITE_ALREADY_PENDING';
  end if;

  begin
    insert into public.business_invites (
      business_id,
      invited_email,
      role,
      status,
      invited_by,
      expires_at
    )
    values (
      p_business_id,
      v_email,
      'manager',
      'pending',
      v_user_id,
      now() + interval '7 days'
    )
    returning id into v_invite_id;
  exception
    when unique_violation then
      raise exception using errcode = 'P0001', message = 'BUSINESS_INVITE_ALREADY_PENDING';
  end;

  return v_invite_id;
end;
$$;

create or replace function public.get_my_business_invites()
returns table (
  invite_id uuid,
  business_id uuid,
  business_name text,
  business_address text,
  inviter_display_name text,
  expires_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  if v_email = '' then
    return;
  end if;

  update public.business_invites
  set
    status = 'expired',
    updated_at = now()
  where invited_email = v_email
    and status = 'pending'
    and expires_at <= now();

  return query
  select
    bi.id,
    bi.business_id,
    b.name,
    b.address,
    u.display_name,
    bi.expires_at
  from public.business_invites bi
  join public.businesses b on b.id = bi.business_id
  join public.users u on u.id = bi.invited_by
  where bi.invited_email = v_email
    and bi.status = 'pending'
    and bi.expires_at > now()
  order by bi.created_at desc;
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

create or replace function public.get_business_team(p_business_id uuid)
returns table (
  user_id uuid,
  display_name text,
  member_role text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  if not exists (
    select 1
    from public.business_members bm
    where bm.business_id = p_business_id
      and bm.user_id = v_user_id
      and bm.member_role = 'owner'
  ) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_OWNER_REQUIRED';
  end if;

  return query
  select
    bm.user_id,
    u.display_name,
    bm.member_role
  from public.business_members bm
  join public.users u on u.id = bm.user_id
  where bm.business_id = p_business_id
    and bm.member_role in ('owner', 'manager')
  order by
    case bm.member_role when 'owner' then 0 else 1 end,
    u.display_name asc;
end;
$$;

create or replace function public.get_business_pending_invites(p_business_id uuid)
returns table (
  invite_id uuid,
  invited_email text,
  expires_at timestamptz,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  if not exists (
    select 1
    from public.business_members bm
    where bm.business_id = p_business_id
      and bm.user_id = v_user_id
      and bm.member_role = 'owner'
  ) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_OWNER_REQUIRED';
  end if;

  update public.business_invites
  set
    status = 'expired',
    updated_at = now()
  where business_id = p_business_id
    and status = 'pending'
    and expires_at <= now();

  return query
  select
    bi.id,
    bi.invited_email,
    bi.expires_at,
    bi.created_at
  from public.business_invites bi
  where bi.business_id = p_business_id
    and bi.status = 'pending'
    and bi.expires_at > now()
  order by bi.created_at desc;
end;
$$;

create or replace function public.revoke_business_invite(p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_invite public.business_invites%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  select * into v_invite
  from public.business_invites
  where id = p_invite_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'BUSINESS_INVITE_NOT_FOUND';
  end if;

  if not exists (
    select 1
    from public.business_members bm
    where bm.business_id = v_invite.business_id
      and bm.user_id = v_user_id
      and bm.member_role = 'owner'
  ) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_OWNER_REQUIRED';
  end if;

  if v_invite.status <> 'pending' then
    raise exception using errcode = 'P0001', message = 'BUSINESS_INVITE_NOT_PENDING';
  end if;

  update public.business_invites
  set
    status = 'revoked',
    revoked_at = now(),
    updated_at = now()
  where id = p_invite_id;
end;
$$;

create or replace function public.remove_business_manager(
  p_business_id uuid,
  p_manager_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  if not exists (
    select 1
    from public.business_members bm
    where bm.business_id = p_business_id
      and bm.user_id = v_user_id
      and bm.member_role = 'owner'
  ) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_OWNER_REQUIRED';
  end if;

  delete from public.business_members
  where business_id = p_business_id
    and user_id = p_manager_user_id
    and member_role = 'manager';

  if not found then
    raise exception using errcode = 'P0001', message = 'BUSINESS_MANAGER_NOT_FOUND';
  end if;
end;
$$;

revoke all on function public.create_business(text, text, text, text) from public, anon, authenticated;
revoke all on function public.invite_business_manager(uuid, text) from public, anon, authenticated;
revoke all on function public.get_my_business_invites() from public, anon, authenticated;
revoke all on function public.accept_business_invite(uuid) from public, anon, authenticated;
revoke all on function public.get_business_team(uuid) from public, anon, authenticated;
revoke all on function public.get_business_pending_invites(uuid) from public, anon, authenticated;
revoke all on function public.revoke_business_invite(uuid) from public, anon, authenticated;
revoke all on function public.remove_business_manager(uuid, uuid) from public, anon, authenticated;

grant execute on function public.create_business(text, text, text, text) to authenticated;
grant execute on function public.invite_business_manager(uuid, text) to authenticated;
grant execute on function public.get_my_business_invites() to authenticated;
grant execute on function public.accept_business_invite(uuid) to authenticated;
grant execute on function public.get_business_team(uuid) to authenticated;
grant execute on function public.get_business_pending_invites(uuid) to authenticated;
grant execute on function public.revoke_business_invite(uuid) to authenticated;
grant execute on function public.remove_business_manager(uuid, uuid) to authenticated;
