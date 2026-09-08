-- Beta-only test setup: let the worker account used for the current end-to-end
-- test also operate the business that owns its latest booking. This keeps the
-- production authorization model unchanged: access still comes from
-- business_members, and no other account is granted access.

insert into public.business_members (business_id, user_id, member_role)
select
  s.business_id,
  sb.worker_id,
  'owner'
from public.shift_bookings sb
join public.shifts s on s.id = sb.shift_id
where sb.status <> 'cancelled'
order by sb.booked_at desc
limit 1
on conflict (business_id, user_id)
do update set member_role = excluded.member_role;
