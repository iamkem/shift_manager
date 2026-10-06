-- Harden Storage uploads against authenticated object spam.
-- Worker avatars and shift images now require short-lived one-time upload intents.
-- Workplace and verification prepare RPCs receive account-level burst limits.

create table public.media_upload_intents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  bucket_id text not null check (bucket_id in ('worker-media', 'marketplace-media')),
  kind text not null check (kind in ('worker_avatar', 'shift_image')),
  resource_id uuid not null,
  storage_path text not null unique,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now(),
  check (expires_at > created_at)
);

create index media_upload_intents_user_created_idx
  on public.media_upload_intents (user_id, created_at desc);

create index media_upload_intents_active_path_idx
  on public.media_upload_intents (storage_path, expires_at)
  where consumed_at is null;

alter table public.media_upload_intents enable row level security;
revoke all on table public.media_upload_intents from public, anon, authenticated;

create or replace function public.has_active_media_upload_intent(
  p_bucket_id text,
  p_storage_path text,
  p_kind text,
  p_resource_id uuid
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
      from public.media_upload_intents i
      where i.user_id = auth.uid()
        and i.bucket_id = p_bucket_id
        and i.storage_path = p_storage_path
        and i.kind = p_kind
        and i.resource_id = p_resource_id
        and i.consumed_at is null
        and i.expires_at > now()
    );
$$;

revoke all on function public.has_active_media_upload_intent(text, text, text, uuid)
from public, anon, authenticated;
grant execute on function public.has_active_media_upload_intent(text, text, text, uuid)
to authenticated;

create or replace function public.prepare_worker_avatar_upload()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_path text;
  v_recent integer := 0;
  v_daily integer := 0;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  if not exists (
    select 1 from public.worker_profiles wp where wp.id = v_user_id
  ) then
    raise exception using errcode = 'P0001', message = 'WORKER_PROFILE_NOT_FOUND';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('shifthue-media-upload:' || v_user_id::text, 0)
  );

  select count(*)::integer into v_recent
  from public.media_upload_intents i
  where i.user_id = v_user_id
    and i.kind = 'worker_avatar'
    and i.created_at >= now() - interval '10 minutes';

  select count(*)::integer into v_daily
  from public.media_upload_intents i
  where i.user_id = v_user_id
    and i.kind = 'worker_avatar'
    and i.created_at >= now() - interval '24 hours';

  if v_recent >= 5 or v_daily >= 20 then
    raise exception using errcode = 'P0001', message = 'MEDIA_UPLOAD_RATE_LIMIT';
  end if;

  v_path := format('workers/%s/avatar/%s.webp', v_user_id, gen_random_uuid());

  insert into public.media_upload_intents (
    user_id, bucket_id, kind, resource_id, storage_path, expires_at
  ) values (
    v_user_id, 'worker-media', 'worker_avatar', v_user_id, v_path, now() + interval '10 minutes'
  );

  return v_path;
end;
$$;

create or replace function public.finalize_worker_avatar_upload(p_storage_path text)
returns text
language plpgsql
security definer
set search_path = public, storage
as $$
declare
  v_user_id uuid := auth.uid();
  v_old_path text;
  v_parts text[];
  v_intent public.media_upload_intents%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  v_parts := string_to_array(coalesce(p_storage_path, ''), '/');
  if coalesce(array_length(v_parts, 1), 0) <> 4
    or v_parts[1] <> 'workers'
    or v_parts[2] <> v_user_id::text
    or v_parts[3] <> 'avatar'
    or v_parts[4] !~ '^[0-9a-f-]{36}\.webp$' then
    raise exception using errcode = 'P0001', message = 'WORKER_AVATAR_PATH_INVALID';
  end if;

  select i.* into v_intent
  from public.media_upload_intents i
  where i.user_id = v_user_id
    and i.bucket_id = 'worker-media'
    and i.kind = 'worker_avatar'
    and i.resource_id = v_user_id
    and i.storage_path = p_storage_path
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'MEDIA_UPLOAD_NOT_PREPARED';
  end if;

  if v_intent.consumed_at is not null then
    if exists (
      select 1 from public.worker_profiles wp
      where wp.id = v_user_id and wp.avatar_path = p_storage_path
    ) then
      return null;
    end if;
    raise exception using errcode = 'P0001', message = 'MEDIA_UPLOAD_ALREADY_USED';
  end if;

  if v_intent.expires_at <= now() then
    raise exception using errcode = 'P0001', message = 'MEDIA_UPLOAD_EXPIRED';
  end if;

  if not exists (
    select 1
    from storage.objects o
    where o.bucket_id = 'worker-media'
      and o.name = p_storage_path
  ) then
    raise exception using errcode = 'P0001', message = 'WORKER_AVATAR_UPLOAD_NOT_FOUND';
  end if;

  select wp.avatar_path
  into v_old_path
  from public.worker_profiles wp
  where wp.id = v_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'WORKER_PROFILE_NOT_FOUND';
  end if;

  update public.worker_profiles
  set avatar_path = p_storage_path,
      updated_at = now()
  where id = v_user_id;

  update public.media_upload_intents
  set consumed_at = now()
  where id = v_intent.id;

  return v_old_path;
end;
$$;

create or replace function public.prepare_shift_image_upload(p_shift_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_shift public.shifts%rowtype;
  v_path text;
  v_recent integer := 0;
  v_daily integer := 0;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  select s.* into v_shift
  from public.shifts s
  where s.id = p_shift_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'SHIFT_NOT_FOUND';
  end if;

  if not public.is_business_operator(v_shift.business_id) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_ACCESS_DENIED';
  end if;

  if v_shift.status in ('in_progress', 'completed', 'cancelled')
    or v_shift.starts_at <= now() then
    raise exception using errcode = 'P0001', message = 'SHIFT_EDIT_LOCKED';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('shifthue-media-upload:' || v_user_id::text, 0)
  );

  select count(*)::integer into v_recent
  from public.media_upload_intents i
  where i.user_id = v_user_id
    and i.kind = 'shift_image'
    and i.created_at >= now() - interval '10 minutes';

  select count(*)::integer into v_daily
  from public.media_upload_intents i
  where i.user_id = v_user_id
    and i.kind = 'shift_image'
    and i.created_at >= now() - interval '24 hours';

  if v_recent >= 10 or v_daily >= 40 then
    raise exception using errcode = 'P0001', message = 'MEDIA_UPLOAD_RATE_LIMIT';
  end if;

  v_path := format('shifts/%s/%s.webp', p_shift_id::text, gen_random_uuid()::text);

  insert into public.media_upload_intents (
    user_id, bucket_id, kind, resource_id, storage_path, expires_at
  ) values (
    v_user_id, 'marketplace-media', 'shift_image', p_shift_id, v_path, now() + interval '10 minutes'
  );

  return v_path;
end;
$$;

create or replace function public.finalize_shift_image_upload(
  p_shift_id uuid,
  p_storage_path text
)
returns text
language plpgsql
security definer
set search_path = public, storage
as $$
declare
  v_user_id uuid := auth.uid();
  v_shift public.shifts%rowtype;
  v_previous_path text;
  v_intent public.media_upload_intents%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  select s.* into v_shift
  from public.shifts s
  where s.id = p_shift_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'SHIFT_NOT_FOUND';
  end if;

  if not public.is_business_operator(v_shift.business_id) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_ACCESS_DENIED';
  end if;

  if v_shift.status in ('in_progress', 'completed', 'cancelled')
    or v_shift.starts_at <= now() then
    raise exception using errcode = 'P0001', message = 'SHIFT_EDIT_LOCKED';
  end if;

  if p_storage_path is null
    or not (p_storage_path like 'shifts/' || p_shift_id::text || '/%.webp') then
    raise exception using errcode = 'P0001', message = 'SHIFT_IMAGE_PATH_INVALID';
  end if;

  select i.* into v_intent
  from public.media_upload_intents i
  where i.user_id = v_user_id
    and i.bucket_id = 'marketplace-media'
    and i.kind = 'shift_image'
    and i.resource_id = p_shift_id
    and i.storage_path = p_storage_path
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'MEDIA_UPLOAD_NOT_PREPARED';
  end if;

  if v_intent.consumed_at is not null then
    if v_shift.image_path = p_storage_path then
      return null;
    end if;
    raise exception using errcode = 'P0001', message = 'MEDIA_UPLOAD_ALREADY_USED';
  end if;

  if v_intent.expires_at <= now() then
    raise exception using errcode = 'P0001', message = 'MEDIA_UPLOAD_EXPIRED';
  end if;

  if not exists (
    select 1
    from storage.objects o
    where o.bucket_id = 'marketplace-media'
      and o.name = p_storage_path
  ) then
    raise exception using errcode = 'P0001', message = 'SHIFT_IMAGE_OBJECT_NOT_FOUND';
  end if;

  v_previous_path := v_shift.image_path;

  update public.shifts
  set image_path = p_storage_path,
      updated_at = now()
  where id = p_shift_id;

  update public.media_upload_intents
  set consumed_at = now()
  where id = v_intent.id;

  return v_previous_path;
end;
$$;

drop policy if exists "worker_media_insert_own" on storage.objects;
create policy "worker_media_insert_own"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'worker-media'
  and split_part(name, '/', 1) = 'workers'
  and split_part(name, '/', 2) = auth.uid()::text
  and split_part(name, '/', 3) = 'avatar'
  and public.has_active_media_upload_intent(
    'worker-media',
    name,
    'worker_avatar',
    auth.uid()
  )
);

drop policy if exists "marketplace shift media operator insert" on storage.objects;
create policy "marketplace shift media operator insert"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'marketplace-media'
  and exists (
    select 1
    from public.shifts s
    join public.business_members bm on bm.business_id = s.business_id
    where name like 'shifts/' || s.id::text || '/%.webp'
      and bm.user_id = auth.uid()
      and bm.member_role in ('owner','manager')
      and public.has_active_media_upload_intent(
        'marketplace-media',
        name,
        'shift_image',
        s.id
      )
  )
);

create or replace function public.prepare_workplace_media_upload(
  p_business_id uuid,
  p_kind text,
  p_extension text
)
returns table (
  media_id uuid,
  storage_path text
)
language plpgsql
security definer
set search_path = public, storage
as $$
declare
  v_user_id uuid := auth.uid();
  v_kind text := lower(trim(coalesce(p_kind, '')));
  v_extension text := lower(trim(coalesce(p_extension, '')));
  v_media_id uuid := gen_random_uuid();
  v_storage_path text;
  v_recent integer := 0;
  v_daily integer := 0;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  if v_kind not in ('avatar','cover','gallery') then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_MEDIA_KIND_INVALID';
  end if;

  if v_extension not in ('jpg','png','webp') then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_MEDIA_EXTENSION_INVALID';
  end if;

  perform 1
  from public.businesses b
  where b.id = p_business_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'BUSINESS_NOT_FOUND';
  end if;

  if not public.is_business_operator(p_business_id) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_ACCESS_DENIED';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('shifthue-media-upload:' || v_user_id::text, 0)
  );

  select count(*)::integer into v_recent
  from public.workplace_media wm
  where wm.created_by = v_user_id
    and wm.created_at >= now() - interval '10 minutes';

  select count(*)::integer into v_daily
  from public.workplace_media wm
  where wm.created_by = v_user_id
    and wm.created_at >= now() - interval '24 hours';

  if v_recent >= 10 or v_daily >= 40 then
    raise exception using errcode = 'P0001', message = 'MEDIA_UPLOAD_RATE_LIMIT';
  end if;

  v_storage_path := format(
    'workplaces/%s/%s/%s.%s',
    p_business_id::text,
    v_kind,
    v_media_id::text,
    v_extension
  );

  insert into public.workplace_media (
    id,
    business_id,
    kind,
    storage_path,
    status,
    created_by
  )
  values (
    v_media_id,
    p_business_id,
    v_kind,
    v_storage_path,
    'pending',
    v_user_id
  );

  return query select v_media_id, v_storage_path;
end;
$$;

create or replace function public.prepare_business_verification_evidence(
  p_business_id uuid,
  p_kind text,
  p_extension text
)
returns table (
  evidence_id uuid,
  storage_path text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_case_id uuid;
  v_case_status text;
  v_kind text := lower(trim(coalesce(p_kind, '')));
  v_extension text := lower(trim(coalesce(p_extension, '')));
  v_evidence_id uuid := gen_random_uuid();
  v_object_id uuid := gen_random_uuid();
  v_recent integer := 0;
  v_daily integer := 0;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  perform public.require_verified_phone();

  if not exists (
    select 1
    from public.business_members bm
    where bm.business_id = p_business_id
      and bm.user_id = v_user_id
      and bm.member_role = 'owner'
  ) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_OWNER_REQUIRED';
  end if;

  if v_kind not in ('business_registration','hiring_authority','location','identity','other') then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_EVIDENCE_KIND_INVALID';
  end if;

  if v_extension not in ('pdf','jpg','png') then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_EVIDENCE_FILE_INVALID';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('shifthue-verification-upload:' || v_user_id::text, 0)
  );

  select count(*)::integer into v_recent
  from public.business_verification_evidence e
  where e.uploaded_by = v_user_id
    and e.created_at >= now() - interval '10 minutes';

  select count(*)::integer into v_daily
  from public.business_verification_evidence e
  where e.uploaded_by = v_user_id
    and e.created_at >= now() - interval '24 hours';

  if v_recent >= 10 or v_daily >= 30 then
    raise exception using errcode = 'P0001', message = 'MEDIA_UPLOAD_RATE_LIMIT';
  end if;

  v_case_id := public.get_or_create_business_verification_case(p_business_id);

  select c.status into v_case_status
  from public.business_verification_cases c
  where c.id = v_case_id
  for update;

  if v_case_status not in ('draft','needs_info','rejected') then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_CASE_NOT_EDITABLE';
  end if;

  if v_kind = 'identity' and v_case_status <> 'needs_info' then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_IDENTITY_NOT_REQUESTED';
  end if;

  storage_path := p_business_id::text || '/' || v_case_id::text || '/' || v_object_id::text || '.' || v_extension;
  evidence_id := v_evidence_id;

  insert into public.business_verification_evidence (
    id,
    case_id,
    kind,
    storage_path,
    is_sensitive_identity,
    uploaded_by,
    delete_after
  ) values (
    v_evidence_id,
    v_case_id,
    v_kind,
    storage_path,
    v_kind = 'identity',
    v_user_id,
    now() + interval '7 days'
  );

  return next;
end;
$$;

revoke all on function public.prepare_worker_avatar_upload()
from public, anon, authenticated;
revoke all on function public.finalize_worker_avatar_upload(text)
from public, anon, authenticated;
revoke all on function public.prepare_shift_image_upload(uuid)
from public, anon, authenticated;
revoke all on function public.finalize_shift_image_upload(uuid, text)
from public, anon, authenticated;
revoke all on function public.prepare_workplace_media_upload(uuid, text, text)
from public, anon, authenticated;
revoke all on function public.prepare_business_verification_evidence(uuid, text, text)
from public, anon, authenticated;

grant execute on function public.prepare_worker_avatar_upload() to authenticated;
grant execute on function public.finalize_worker_avatar_upload(text) to authenticated;
grant execute on function public.prepare_shift_image_upload(uuid) to authenticated;
grant execute on function public.finalize_shift_image_upload(uuid, text) to authenticated;
grant execute on function public.prepare_workplace_media_upload(uuid, text, text) to authenticated;
grant execute on function public.prepare_business_verification_evidence(uuid, text, text) to authenticated;
