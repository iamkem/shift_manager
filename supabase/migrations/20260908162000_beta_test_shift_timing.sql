-- Temporary beta-test timing adjustment for the single active worker booking.
-- This changes only the shift linked to the current non-cancelled booking so the
-- reconfirm -> check-in -> check-out flow can be exercised without changing
-- production attendance rules.

update public.shifts
set
  starts_at = now() + interval '1 minute',
  ends_at = now() + interval '4 hours 31 minutes',
  updated_at = now()
where id = (
  select sb.shift_id
  from public.shift_bookings sb
  where sb.status <> 'cancelled'
  order by sb.booked_at desc
  limit 1
);
