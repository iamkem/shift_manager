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

  update public.business_invites bi
  set
    status = 'expired',
    updated_at = now()
  where bi.invited_email = v_email
    and bi.status = 'pending'
    and bi.expires_at <= now();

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

  update public.business_invites bi
  set
    status = 'expired',
    updated_at = now()
  where bi.business_id = p_business_id
    and bi.status = 'pending'
    and bi.expires_at <= now();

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

revoke all on function public.get_my_business_invites() from public, anon, authenticated;
revoke all on function public.get_business_pending_invites(uuid) from public, anon, authenticated;

grant execute on function public.get_my_business_invites() to authenticated;
grant execute on function public.get_business_pending_invites(uuid) to authenticated;
