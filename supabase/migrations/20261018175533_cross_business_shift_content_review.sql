-- Cross-business near-duplicate content detector.
-- Deliberately conservative: affects only NEW unverified workplaces and
-- repeated descriptions among 4+ distinct Businesses in a 48h window.
-- The newly published shift is retained, but hidden immediately with all
-- shifts of the restricted workplace; admin can approve or restore.
create or replace function private.review_cross_business_shift_content()
returns trigger
language plpgsql
security definer
set search_path=''
as $$
declare
  v_normalized text;
  v_phone_verified boolean;
  v_business_created timestamptz;
  v_marketplace_status text;
  v_business_verified boolean;
  v_owner uuid;
  v_distinct integer;
  v_case_id uuid;
begin
  if new.status <> 'open' then return new; end if;

  select b.created_at,b.marketplace_status,b.is_verified,bm.user_id,
         au.phone_confirmed_at is not null and nullif(au.phone,'') is not null
  into v_business_created,v_marketplace_status,v_business_verified,v_owner,v_phone_verified
  from public.businesses b
  join public.business_members bm on bm.business_id=b.id and bm.member_role='owner'
  join auth.users au on au.id=bm.user_id
  where b.id=new.business_id
  limit 1;

  if v_owner is null or v_marketplace_status <> 'active' or
     coalesce(v_business_verified,false) or coalesce(v_phone_verified,false) or
     v_business_created < now()-interval '48 hours' then
    return new;
  end if;

  v_normalized := regexp_replace(lower(btrim(coalesce(new.description,''))),
    '[[:space:]]+',' ','g');
  if char_length(v_normalized)<35 then return new; end if;
  -- Account for simple enumerated slot prefixes (Ca 1 / Ca 2).
  v_normalized := regexp_replace(v_normalized,'^ca(o)?[[:space:]]+[0-9]+[[:space:]]+','', 'i');

  perform pg_advisory_xact_lock(hashtextextended('shift-content:'||v_normalized,0));

  select count(distinct s.business_id)::integer into v_distinct
  from public.shifts s
  where s.created_at >= now()-interval '48 hours'
    and s.business_id <> new.business_id
    and regexp_replace(
      regexp_replace(lower(btrim(coalesce(s.description,''))),
        '[[:space:]]+',' ','g'),
      '^ca(o)?[[:space:]]+[0-9]+[[:space:]]+','', 'i'
    )=v_normalized;

  if v_distinct<3 then return new; end if;

  update public.businesses b
     set marketplace_status='restricted',updated_at=now()
   where b.id=new.business_id and b.marketplace_status='active';
  if not found then return new; end if;

  v_case_id := public.ensure_business_marketplace_admin_case(new.business_id,v_owner);
  insert into public.business_verification_events
    (case_id,actor_id,event_type,payload)
  values
    (v_case_id,null,'marketplace_restricted',
     jsonb_build_object('source','automated_abuse_review',
       'reason','repeated_cross_business_shift_content',
       'matchingOtherBusinesses48h',v_distinct,
       'newStatus','restricted'));
  return new;
end;
$$;
revoke all on function private.review_cross_business_shift_content() from public,anon,authenticated;
drop trigger if exists review_cross_business_shift_content on public.shifts;
create trigger review_cross_business_shift_content
after insert or update of status,description on public.shifts
for each row execute function private.review_cross_business_shift_content();
