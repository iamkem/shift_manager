-- Security audit hardening:
-- 1) event-trigger helper must never be callable through the Data API;
-- 2) raw shift reads must honor marketplace restriction just like public RPCs.

revoke all on function public.rls_auto_enable()
from public, anon, authenticated;

drop policy if exists "shifts_read_open_or_member" on public.shifts;

create policy "shifts_read_open_or_member"
on public.shifts for select
to anon, authenticated
using (
  (
    status = 'open'
    and starts_at > now()
    and exists (
      select 1
      from public.businesses b
      where b.id = shifts.business_id
        and b.marketplace_status = 'active'
    )
  )
  or exists (
    select 1
    from public.business_members bm
    where bm.business_id = shifts.business_id
      and bm.user_id = auth.uid()
  )
);
