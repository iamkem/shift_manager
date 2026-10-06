-- Require the pinned trusted MFA session for admin reads of private
-- business-verification Storage objects.
--
-- The existing public.is_trusted_admin_session() helper is intentionally not
-- executable by app roles. Keep that boundary by exposing a narrow predicate
-- from a non-Data-API schema for Storage RLS evaluation only.

create schema if not exists private;

revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create or replace function private.can_read_business_verification_as_trusted_admin()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select public.is_trusted_admin_session();
$$;

revoke all on function private.can_read_business_verification_as_trusted_admin()
from public, anon, authenticated;
grant execute on function private.can_read_business_verification_as_trusted_admin()
to authenticated;

drop policy if exists "business verification admin aal2 read evidence"
on storage.objects;

create policy "business verification trusted admin read evidence"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'business-verification'
  and private.can_read_business_verification_as_trusted_admin()
);
