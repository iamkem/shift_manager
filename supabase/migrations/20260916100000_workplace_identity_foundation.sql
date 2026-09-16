alter table public.businesses
  add column if not exists category text,
  add column if not exists description text,
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists facebook_url text,
  add column if not exists website_url text,
  add column if not exists marketplace_status text not null default 'active'
    check (marketplace_status in ('active','restricted'));

alter table public.businesses
  add constraint businesses_latitude_range
    check (latitude is null or latitude between -90 and 90),
  add constraint businesses_longitude_range
    check (longitude is null or longitude between -180 and 180);

create table public.workplace_media (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  kind text not null check (kind in ('avatar','cover','gallery')),
  storage_path text not null unique,
  status text not null default 'pending'
    check (status in ('pending','active','replaced','removed')),
  sort_order integer not null default 0 check (sort_order >= 0),
  created_by uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index workplace_media_one_active_avatar
  on public.workplace_media (business_id)
  where kind = 'avatar' and status = 'active';

create unique index workplace_media_one_active_cover
  on public.workplace_media (business_id)
  where kind = 'cover' and status = 'active';

create index workplace_media_public_order
  on public.workplace_media (business_id, kind, sort_order, created_at)
  where status = 'active';

alter table public.workplace_media enable row level security;
revoke all on table public.workplace_media from public, anon, authenticated;

create or replace function public.is_business_operator(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.business_members bm
    where bm.business_id = p_business_id
      and bm.user_id = auth.uid()
      and bm.member_role in ('owner','manager')
  );
$$;

revoke all on function public.is_business_operator(uuid) from public, anon, authenticated;
grant execute on function public.is_business_operator(uuid) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'marketplace-media',
  'marketplace-media',
  true,
  5242880,
  array['image/jpeg','image/png','image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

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

create or replace function public.finalize_workplace_media_upload(p_media_id uuid)
returns text[]
language plpgsql
security definer
set search_path = public, storage
as $$
declare
  v_media public.workplace_media%rowtype;
  v_replaced_paths text[] := array[]::text[];
  v_gallery_count integer := 0;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  select wm.* into v_media
  from public.workplace_media wm
  where wm.id = p_media_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_MEDIA_NOT_FOUND';
  end if;

  perform 1
  from public.businesses b
  where b.id = v_media.business_id
  for update;

  if not public.is_business_operator(v_media.business_id) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_ACCESS_DENIED';
  end if;

  if v_media.status = 'active' then
    return array[]::text[];
  end if;

  if v_media.status <> 'pending' then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_MEDIA_STATE_INVALID';
  end if;

  if not exists (
    select 1
    from storage.objects o
    where o.bucket_id = 'marketplace-media'
      and o.name = v_media.storage_path
  ) then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_MEDIA_OBJECT_NOT_FOUND';
  end if;

  if v_media.kind = 'gallery' then
    select count(*)::integer into v_gallery_count
    from public.workplace_media wm
    where wm.business_id = v_media.business_id
      and wm.kind = 'gallery'
      and wm.status = 'active';

    if v_gallery_count >= 6 then
      raise exception using errcode = 'P0001', message = 'WORKPLACE_MEDIA_GALLERY_LIMIT';
    end if;
  end if;

  if v_media.kind in ('avatar','cover') then
    select coalesce(array_agg(wm.storage_path order by wm.created_at), array[]::text[])
    into v_replaced_paths
    from public.workplace_media wm
    where wm.business_id = v_media.business_id
      and wm.kind = v_media.kind
      and wm.status = 'active'
      and wm.id <> v_media.id;

    update public.workplace_media wm
    set status = 'replaced',
        updated_at = now()
    where wm.business_id = v_media.business_id
      and wm.kind = v_media.kind
      and wm.status = 'active'
      and wm.id <> v_media.id;
  end if;

  update public.workplace_media
  set status = 'active',
      updated_at = now()
  where id = v_media.id;

  return v_replaced_paths;
end;
$$;

create or replace function public.abort_workplace_media_upload(p_media_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_media public.workplace_media%rowtype;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  select wm.* into v_media
  from public.workplace_media wm
  where wm.id = p_media_id
  for update;

  if not found then
    return null;
  end if;

  if not public.is_business_operator(v_media.business_id) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_ACCESS_DENIED';
  end if;

  if v_media.status = 'active' then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_MEDIA_STATE_INVALID';
  end if;

  update public.workplace_media
  set status = 'removed',
      updated_at = now()
  where id = v_media.id;

  return v_media.storage_path;
end;
$$;

create or replace function public.remove_workplace_media(p_media_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_media public.workplace_media%rowtype;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  select wm.* into v_media
  from public.workplace_media wm
  where wm.id = p_media_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_MEDIA_NOT_FOUND';
  end if;

  if not public.is_business_operator(v_media.business_id) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_ACCESS_DENIED';
  end if;

  update public.workplace_media
  set status = 'removed',
      updated_at = now()
  where id = v_media.id;

  return v_media.storage_path;
end;
$$;

revoke all on function public.prepare_workplace_media_upload(uuid, text, text)
  from public, anon, authenticated;
revoke all on function public.finalize_workplace_media_upload(uuid)
  from public, anon, authenticated;
revoke all on function public.abort_workplace_media_upload(uuid)
  from public, anon, authenticated;
revoke all on function public.remove_workplace_media(uuid)
  from public, anon, authenticated;

grant execute on function public.prepare_workplace_media_upload(uuid, text, text)
  to authenticated;
grant execute on function public.finalize_workplace_media_upload(uuid)
  to authenticated;
grant execute on function public.abort_workplace_media_upload(uuid)
  to authenticated;
grant execute on function public.remove_workplace_media(uuid)
  to authenticated;

create policy "marketplace media operator insert"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'marketplace-media'
  and exists (
    select 1
    from public.workplace_media wm
    join public.business_members bm
      on bm.business_id = wm.business_id
    where wm.storage_path = name
      and wm.status = 'pending'
      and wm.created_by = auth.uid()
      and bm.business_id = wm.business_id
      and bm.user_id = auth.uid()
      and bm.member_role in ('owner','manager')
  )
);

create policy "marketplace media operator select"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'marketplace-media'
  and exists (
    select 1
    from public.workplace_media wm
    join public.business_members bm
      on bm.business_id = wm.business_id
    where wm.storage_path = name
      and bm.business_id = wm.business_id
      and bm.user_id = auth.uid()
      and bm.member_role in ('owner','manager')
  )
);

create policy "marketplace media operator delete"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'marketplace-media'
  and exists (
    select 1
    from public.workplace_media wm
    join public.business_members bm
      on bm.business_id = wm.business_id
    where wm.storage_path = name
      and bm.business_id = wm.business_id
      and bm.user_id = auth.uid()
      and bm.member_role in ('owner','manager')
  )
);

create or replace function public.get_public_workplace(p_business_id uuid)
returns table (
  business_id uuid,
  business_name text,
  category text,
  business_description text,
  business_address text,
  latitude double precision,
  longitude double precision,
  facebook_url text,
  website_url text,
  marketplace_status text,
  business_verified boolean,
  verification_status text,
  created_at timestamptz,
  avatar_path text,
  cover_path text,
  gallery jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  select
    b.id,
    b.name,
    b.category,
    b.description,
    b.address,
    b.latitude,
    b.longitude,
    b.facebook_url,
    b.website_url,
    b.marketplace_status,
    b.is_verified,
    vc.status,
    b.created_at,
    avatar.storage_path,
    cover.storage_path,
    coalesce(gallery.items, '[]'::jsonb)
  from public.businesses b
  left join public.business_verification_cases vc
    on vc.business_id = b.id
  left join lateral (
    select wm.storage_path
    from public.workplace_media wm
    where wm.business_id = b.id
      and wm.kind = 'avatar'
      and wm.status = 'active'
    order by wm.updated_at desc
    limit 1
  ) avatar on true
  left join lateral (
    select wm.storage_path
    from public.workplace_media wm
    where wm.business_id = b.id
      and wm.kind = 'cover'
      and wm.status = 'active'
    order by wm.updated_at desc
    limit 1
  ) cover on true
  left join lateral (
    select jsonb_agg(
      jsonb_build_object(
        'id', ordered.id,
        'kind', ordered.kind,
        'storage_path', ordered.storage_path,
        'sort_order', ordered.sort_order
      )
      order by ordered.sort_order, ordered.created_at
    ) as items
    from (
      select wm.id, wm.kind, wm.storage_path, wm.sort_order, wm.created_at
      from public.workplace_media wm
      where wm.business_id = b.id
        and wm.kind = 'gallery'
        and wm.status = 'active'
      order by wm.sort_order, wm.created_at
      limit 6
    ) ordered
  ) gallery on true
  where b.id = p_business_id
    and b.marketplace_status = 'active';
$$;

create or replace function public.get_public_workplace_open_shifts(p_business_id uuid)
returns table (
  shift_id uuid,
  business_id uuid,
  job_type public.job_type,
  title text,
  description text,
  starts_at timestamptz,
  ends_at timestamptz,
  slots_total integer,
  pay_amount_vnd integer,
  shift_address text,
  requirements text[],
  benefits text[],
  status public.shift_status,
  business_name text,
  business_verified boolean,
  business_address text,
  business_category text,
  business_verification_status text,
  business_avatar_path text,
  business_cover_path text,
  remaining_slots integer
)
language sql
stable
security definer
set search_path = public
as $$
  select
    s.id,
    s.business_id,
    s.job_type,
    s.title,
    s.description,
    s.starts_at,
    s.ends_at,
    s.slots_total,
    s.pay_amount_vnd,
    s.address,
    s.requirements,
    s.benefits,
    s.status,
    b.name,
    b.is_verified,
    b.address,
    b.category,
    vc.status,
    avatar.storage_path,
    cover.storage_path,
    greatest(
      s.slots_total - (
        select count(*)::integer
        from public.shift_bookings sb
        where sb.shift_id = s.id
          and sb.status in ('booked','confirmed','checked_in')
      ),
      0
    )
  from public.shifts s
  join public.businesses b on b.id = s.business_id
  left join public.business_verification_cases vc on vc.business_id = b.id
  left join lateral (
    select wm.storage_path
    from public.workplace_media wm
    where wm.business_id = b.id
      and wm.kind = 'avatar'
      and wm.status = 'active'
    order by wm.updated_at desc
    limit 1
  ) avatar on true
  left join lateral (
    select wm.storage_path
    from public.workplace_media wm
    where wm.business_id = b.id
      and wm.kind = 'cover'
      and wm.status = 'active'
    order by wm.updated_at desc
    limit 1
  ) cover on true
  where s.business_id = p_business_id
    and s.status = 'open'
    and s.starts_at > now()
    and b.marketplace_status = 'active'
    and b.is_verified
  order by s.starts_at asc;
$$;

create or replace function public.get_business_workplace_profile(p_business_id uuid)
returns table (
  business_id uuid,
  business_name text,
  category text,
  business_description text,
  business_address text,
  latitude double precision,
  longitude double precision,
  facebook_url text,
  website_url text,
  marketplace_status text,
  business_verified boolean,
  verification_status text,
  created_at timestamptz,
  avatar_id uuid,
  avatar_path text,
  cover_id uuid,
  cover_path text,
  gallery jsonb
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  if not public.is_business_operator(p_business_id) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_ACCESS_DENIED';
  end if;

  return query
  select
    b.id,
    b.name,
    b.category,
    b.description,
    b.address,
    b.latitude,
    b.longitude,
    b.facebook_url,
    b.website_url,
    b.marketplace_status,
    b.is_verified,
    vc.status,
    b.created_at,
    avatar.id,
    avatar.storage_path,
    cover.id,
    cover.storage_path,
    coalesce(gallery.items, '[]'::jsonb)
  from public.businesses b
  left join public.business_verification_cases vc
    on vc.business_id = b.id
  left join lateral (
    select wm.id, wm.storage_path
    from public.workplace_media wm
    where wm.business_id = b.id
      and wm.kind = 'avatar'
      and wm.status = 'active'
    order by wm.updated_at desc
    limit 1
  ) avatar on true
  left join lateral (
    select wm.id, wm.storage_path
    from public.workplace_media wm
    where wm.business_id = b.id
      and wm.kind = 'cover'
      and wm.status = 'active'
    order by wm.updated_at desc
    limit 1
  ) cover on true
  left join lateral (
    select jsonb_agg(
      jsonb_build_object(
        'id', ordered.id,
        'kind', ordered.kind,
        'storage_path', ordered.storage_path,
        'sort_order', ordered.sort_order
      )
      order by ordered.sort_order, ordered.created_at
    ) as items
    from (
      select wm.id, wm.kind, wm.storage_path, wm.sort_order, wm.created_at
      from public.workplace_media wm
      where wm.business_id = b.id
        and wm.kind = 'gallery'
        and wm.status = 'active'
      order by wm.sort_order, wm.created_at
      limit 6
    ) ordered
  ) gallery on true
  where b.id = p_business_id;
end;
$$;

create or replace function public.save_business_workplace_profile(
  p_business_id uuid,
  p_name text,
  p_category text,
  p_description text,
  p_address text,
  p_latitude double precision,
  p_longitude double precision,
  p_facebook_url text,
  p_website_url text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_category text := nullif(lower(trim(coalesce(p_category, ''))), '');
  v_facebook_url text := nullif(trim(coalesce(p_facebook_url, '')), '');
  v_website_url text := nullif(trim(coalesce(p_website_url, '')), '');
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  if not public.is_business_operator(p_business_id) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_ACCESS_DENIED';
  end if;

  if nullif(trim(coalesce(p_name, '')), '') is null then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_NAME_REQUIRED';
  end if;

  if nullif(trim(coalesce(p_address, '')), '') is null then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_ADDRESS_REQUIRED';
  end if;

  if v_category is not null
    and v_category not in ('cafe','restaurant','retail','event','hospitality','other') then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_CATEGORY_INVALID';
  end if;

  if (p_latitude is null) <> (p_longitude is null) then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_LOCATION_INCOMPLETE';
  end if;

  if p_latitude is not null and (p_latitude < -90 or p_latitude > 90) then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_LOCATION_INVALID';
  end if;

  if p_longitude is not null and (p_longitude < -180 or p_longitude > 180) then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_LOCATION_INVALID';
  end if;

  if v_facebook_url is not null and v_facebook_url !~* '^https?://[^[:space:]]+$' then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_URL_INVALID';
  end if;

  if v_website_url is not null and v_website_url !~* '^https?://[^[:space:]]+$' then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_URL_INVALID';
  end if;

  update public.businesses
  set name = trim(p_name),
      category = v_category,
      description = nullif(trim(coalesce(p_description, '')), ''),
      address = trim(p_address),
      latitude = p_latitude,
      longitude = p_longitude,
      facebook_url = v_facebook_url,
      website_url = v_website_url,
      updated_at = now()
  where id = p_business_id;

  if not found then
    raise exception using errcode = 'P0001', message = 'BUSINESS_NOT_FOUND';
  end if;
end;
$$;

drop function if exists public.get_my_businesses();
create function public.get_my_businesses()
returns table (
  business_id uuid,
  business_name text,
  business_verified boolean,
  business_address text,
  member_role text,
  business_category text,
  business_description text,
  latitude double precision,
  longitude double precision,
  facebook_url text,
  website_url text,
  marketplace_status text,
  verification_status text,
  avatar_path text,
  cover_path text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    b.id,
    b.name,
    b.is_verified,
    b.address,
    bm.member_role,
    b.category,
    b.description,
    b.latitude,
    b.longitude,
    b.facebook_url,
    b.website_url,
    b.marketplace_status,
    vc.status,
    avatar.storage_path,
    cover.storage_path
  from public.business_members bm
  join public.businesses b on b.id = bm.business_id
  left join public.business_verification_cases vc on vc.business_id = b.id
  left join lateral (
    select wm.storage_path
    from public.workplace_media wm
    where wm.business_id = b.id
      and wm.kind = 'avatar'
      and wm.status = 'active'
    order by wm.updated_at desc
    limit 1
  ) avatar on true
  left join lateral (
    select wm.storage_path
    from public.workplace_media wm
    where wm.business_id = b.id
      and wm.kind = 'cover'
      and wm.status = 'active'
    order by wm.updated_at desc
    limit 1
  ) cover on true
  where bm.user_id = auth.uid()
  order by b.name asc;
$$;

drop function if exists public.get_open_shifts();
create function public.get_open_shifts()
returns table (
  shift_id uuid,
  business_id uuid,
  job_type public.job_type,
  title text,
  description text,
  starts_at timestamptz,
  ends_at timestamptz,
  slots_total integer,
  pay_amount_vnd integer,
  shift_address text,
  requirements text[],
  benefits text[],
  status public.shift_status,
  business_name text,
  business_verified boolean,
  business_address text,
  business_category text,
  business_verification_status text,
  business_avatar_path text,
  business_cover_path text,
  remaining_slots integer
)
language sql
stable
security definer
set search_path = public
as $$
  select
    s.id,
    s.business_id,
    s.job_type,
    s.title,
    s.description,
    s.starts_at,
    s.ends_at,
    s.slots_total,
    s.pay_amount_vnd,
    s.address,
    s.requirements,
    s.benefits,
    s.status,
    b.name,
    b.is_verified,
    b.address,
    b.category,
    vc.status,
    avatar.storage_path,
    cover.storage_path,
    greatest(
      s.slots_total - (
        select count(*)::integer
        from public.shift_bookings sb
        where sb.shift_id = s.id
          and sb.status in ('booked','confirmed','checked_in')
      ),
      0
    )
  from public.shifts s
  join public.businesses b on b.id = s.business_id
  left join public.business_verification_cases vc on vc.business_id = b.id
  left join lateral (
    select wm.storage_path
    from public.workplace_media wm
    where wm.business_id = b.id
      and wm.kind = 'avatar'
      and wm.status = 'active'
    order by wm.updated_at desc
    limit 1
  ) avatar on true
  left join lateral (
    select wm.storage_path
    from public.workplace_media wm
    where wm.business_id = b.id
      and wm.kind = 'cover'
      and wm.status = 'active'
    order by wm.updated_at desc
    limit 1
  ) cover on true
  where s.status = 'open'
    and s.starts_at > now()
    and b.marketplace_status = 'active'
    and b.is_verified
    and not exists (
      select 1
      from public.business_members own_business
      where own_business.business_id = s.business_id
        and own_business.user_id = auth.uid()
        and own_business.member_role in ('owner','manager')
    )
  order by s.starts_at asc;
$$;

revoke all on function public.get_public_workplace(uuid) from public, anon, authenticated;
revoke all on function public.get_public_workplace_open_shifts(uuid) from public, anon, authenticated;
revoke all on function public.get_business_workplace_profile(uuid) from public, anon, authenticated;
revoke all on function public.save_business_workplace_profile(
  uuid, text, text, text, text, double precision, double precision, text, text
) from public, anon, authenticated;
revoke all on function public.get_my_businesses() from public, anon, authenticated;
revoke all on function public.get_open_shifts() from public, anon, authenticated;

grant execute on function public.get_public_workplace(uuid) to anon, authenticated;
grant execute on function public.get_public_workplace_open_shifts(uuid) to anon, authenticated;
grant execute on function public.get_business_workplace_profile(uuid) to authenticated;
grant execute on function public.save_business_workplace_profile(
  uuid, text, text, text, text, double precision, double precision, text, text
) to authenticated;
grant execute on function public.get_my_businesses() to authenticated;
grant execute on function public.get_open_shifts() to anon, authenticated;
