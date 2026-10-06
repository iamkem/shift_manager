-- Fix post-hardening privilege regressions without re-opening raw table reads.
-- Storage policies delegate authorization to narrow SECURITY DEFINER predicates.
-- Account summary remains a self-only RPC over private profile tables.

create or replace function public.can_operator_access_workplace_media_object(
  p_storage_path text,
  p_require_pending boolean default false
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
    and exists (
      select 1
      from public.workplace_media wm
      join public.business_members bm
        on bm.business_id = wm.business_id
      where wm.storage_path = p_storage_path
        and bm.user_id = auth.uid()
        and bm.member_role in ('owner','manager')
        and (
          not p_require_pending
          or (
            wm.status = 'pending'
            and wm.created_by = auth.uid()
          )
        )
    );
$$;

create or replace function public.can_operator_access_shift_media_object(
  p_storage_path text,
  p_require_upload_intent boolean default false
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
    and exists (
      select 1
      from public.shifts s
      join public.business_members bm
        on bm.business_id = s.business_id
      where p_storage_path like 'shifts/' || s.id::text || '/%.webp'
        and bm.user_id = auth.uid()
        and bm.member_role in ('owner','manager')
        and (
          not p_require_upload_intent
          or exists (
            select 1
            from public.media_upload_intents i
            where i.user_id = auth.uid()
              and i.bucket_id = 'marketplace-media'
              and i.kind = 'shift_image'
              and i.resource_id = s.id
              and i.storage_path = p_storage_path
              and i.consumed_at is null
              and i.expires_at > now()
          )
        )
    );
$$;

revoke all on function public.can_operator_access_workplace_media_object(text, boolean)
from public, anon, authenticated;
revoke all on function public.can_operator_access_shift_media_object(text, boolean)
from public, anon, authenticated;

grant execute on function public.can_operator_access_workplace_media_object(text, boolean)
to authenticated;
grant execute on function public.can_operator_access_shift_media_object(text, boolean)
to authenticated;

drop policy if exists "marketplace media operator insert" on storage.objects;
create policy "marketplace media operator insert"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'marketplace-media'
  and public.can_operator_access_workplace_media_object(name, true)
);

drop policy if exists "marketplace media operator select" on storage.objects;
create policy "marketplace media operator select"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'marketplace-media'
  and public.can_operator_access_workplace_media_object(name, false)
);

drop policy if exists "marketplace media operator delete" on storage.objects;
create policy "marketplace media operator delete"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'marketplace-media'
  and public.can_operator_access_workplace_media_object(name, false)
);

drop policy if exists "marketplace shift media operator insert" on storage.objects;
create policy "marketplace shift media operator insert"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'marketplace-media'
  and public.can_operator_access_shift_media_object(name, true)
);

drop policy if exists "marketplace shift media operator select" on storage.objects;
create policy "marketplace shift media operator select"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'marketplace-media'
  and public.can_operator_access_shift_media_object(name, false)
);

drop policy if exists "marketplace shift media operator delete" on storage.objects;
create policy "marketplace shift media operator delete"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'marketplace-media'
  and public.can_operator_access_shift_media_object(name, false)
);

create or replace function public.get_my_account_summary()
returns table (
  display_name text,
  school text,
  completed_shifts integer,
  punctuality_rate numeric
)
language sql
stable
security definer
set search_path = public
as $$
  select
    u.display_name,
    wp.school,
    wp.completed_shifts,
    wp.punctuality_rate
  from public.users u
  join public.worker_profiles wp on wp.id = u.id
  where auth.uid() is not null
    and u.id = auth.uid();
$$;

revoke all on function public.get_my_account_summary()
from public, anon, authenticated;
grant execute on function public.get_my_account_summary()
to authenticated;
