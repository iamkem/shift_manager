alter table public.business_verification_evidence
  add column if not exists cleanup_claimed_at timestamptz,
  add column if not exists cleanup_attempts integer not null default 0;

create index if not exists business_verification_evidence_cleanup_idx
  on public.business_verification_evidence (delete_after, cleanup_claimed_at)
  where deleted_at is null and preservation_hold = false;

create or replace function public.claim_due_business_verification_evidence(
  p_limit integer default 100
)
returns table (
  id uuid,
  storage_path text
)
language sql
security definer
set search_path = public
as $$
  with due as (
    select e.id
    from public.business_verification_evidence e
    where e.delete_after <= now()
      and e.deleted_at is null
      and e.preservation_hold = false
      and (
        e.cleanup_claimed_at is null
        or e.cleanup_claimed_at < now() - interval '30 minutes'
      )
    order by e.delete_after asc
    for update skip locked
    limit least(greatest(coalesce(p_limit, 100), 1), 100)
  ), claimed as (
    update public.business_verification_evidence e
    set cleanup_claimed_at = now(),
        cleanup_attempts = e.cleanup_attempts + 1
    from due
    where e.id = due.id
    returning e.id, e.storage_path
  )
  select claimed.id, claimed.storage_path
  from claimed;
$$;

create or replace function public.mark_business_verification_evidence_storage_deleted(
  p_evidence_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.business_verification_evidence e
  set deleted_at = coalesce(e.deleted_at, now()),
      cleanup_claimed_at = null
  where e.id = p_evidence_id;

  if not found then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_EVIDENCE_NOT_FOUND';
  end if;
end;
$$;

revoke all on function public.claim_due_business_verification_evidence(integer)
  from public, anon, authenticated;
revoke all on function public.mark_business_verification_evidence_storage_deleted(uuid)
  from public, anon, authenticated;

grant execute on function public.claim_due_business_verification_evidence(integer)
  to service_role;
grant execute on function public.mark_business_verification_evidence_storage_deleted(uuid)
  to service_role;
