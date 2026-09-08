-- Keep the current beta-test booking safely inside the reconfirm/check-in window.
-- Check-in is allowed from 30 minutes before start, while reconfirmation still
-- requires the shift to be in the future.

update public.shifts
set
  starts_at = now() + interval '15 minutes',
  ends_at = now() + interval '4 hours 45 minutes',
  updated_at = now()
where id = (
  select sb.shift_id
  from public.shift_bookings sb
  where sb.status <> 'cancelled'
  order by sb.booked_at desc
  limit 1
);
