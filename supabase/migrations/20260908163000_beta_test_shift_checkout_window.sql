-- Move only the currently checked-in beta-test shift into the active-work window
-- so checkout can be exercised immediately without touching other shifts.

update public.shifts
set
  starts_at = now() - interval '5 minutes',
  ends_at = now() + interval '4 hours 25 minutes',
  updated_at = now()
where id = (
  select sb.shift_id
  from public.shift_bookings sb
  where sb.status = 'checked_in'
    and sb.checked_out_at is null
  order by sb.checked_in_at desc nulls last
  limit 1
);
