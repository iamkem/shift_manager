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

  if v_email = '' or char_length(v_email) > 320 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then
    raise exception using errcode = 'P0001', message = 'INVITE_EMAIL_REQUIRED';
  end if;

  if v_caller_email <> '' and v_email = v_caller_email then
    raise exception using errcode = 'P0001', message = 'INVITE_SELF_NOT_ALLOWED';
  end if;

  -- Lock at account scope across different workplaces so parallel calls cannot
  -- race past rolling invitations and pending-count caps.
  perform pg_advisory_xact_lock(hashtextextended('shifthue-invites:' || v_user_id::text,0));

  if (select count(*) from public.business_invites bi
      where bi.invited_by=v_user_id and bi.created_at>now()-interval '1 hour') >= 5
     or (select count(*) from public.business_invites bi
      where bi.invited_by=v_user_id and bi.created_at>now()-interval '24 hours') >= 12
     or (select count(*) from public.business_invites bi
      join public.business_members bm on bm.business_id=bi.business_id
      where bm.user_id=v_user_id and bm.member_role='owner'
        and bi.status='pending' and bi.expires_at>now()) >= 5 then
    raise exception using errcode='P0001', message='BUSINESS_INVITE_RATE_LIMIT';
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


revoke all on function public.invite_business_manager(uuid,text) from public,anon,authenticated;
grant execute on function public.invite_business_manager(uuid,text) to authenticated;
