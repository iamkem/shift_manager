-- Targeted anonymous share preview. Never materialize the full public feed.
-- No owner-only/draft/restricted information is returned.
create or replace function public.get_public_shift_share_preview(p_shift_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'shift_id', s.id,
    'title', s.title,
    'starts_at', s.starts_at,
    'ends_at', s.ends_at,
    'pay_amount_vnd', s.pay_amount_vnd,
    'remaining_slots', greatest(
      s.slots_total - (select count(*)::integer from public.shift_bookings sb
        where sb.shift_id = s.id and sb.status in ('booked','confirmed','checked_in')),0),
    'shift_address', s.address,
    'shift_image_path', s.image_path,
    'business_name', b.name,
    'business_avatar_path', avatar.storage_path,
    'business_cover_path', cover.storage_path
  )
  from public.shifts s
  join public.businesses b on b.id=s.business_id
  left join lateral (
    select wm.storage_path from public.workplace_media wm
    where wm.business_id=b.id and wm.kind='avatar' and wm.status='active'
    order by wm.updated_at desc limit 1
  ) avatar on true
  left join lateral (
    select wm.storage_path from public.workplace_media wm
    where wm.business_id=b.id and wm.kind='cover' and wm.status='active'
    order by wm.updated_at desc limit 1
  ) cover on true
  where s.id=p_shift_id
    and s.status='open' and s.starts_at>now()
    and b.marketplace_status='active'
  limit 1;
$$;
revoke all on function public.get_public_shift_share_preview(uuid) from public, anon, authenticated;
grant execute on function public.get_public_shift_share_preview(uuid) to anon, authenticated;
