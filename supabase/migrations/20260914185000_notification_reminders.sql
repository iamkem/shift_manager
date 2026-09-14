create extension if not exists pg_cron with schema pg_catalog;

create or replace function public.enqueue_due_shift_notifications()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking_id uuid;
begin
  for v_booking_id in
    select sb.id
    from public.shift_bookings sb
    join public.shifts s on s.id = sb.shift_id
    where sb.status = 'booked'
      and s.starts_at > now()
      and s.starts_at <= now() + interval '24 hours'
  loop
    perform public.notify_booking_reconfirm_due(v_booking_id);
  end loop;

  for v_booking_id in
    select sb.id
    from public.shift_bookings sb
    join public.shifts s on s.id = sb.shift_id
    where sb.status = 'confirmed'
      and s.starts_at > now()
      and s.starts_at <= now() + interval '30 minutes'
  loop
    perform public.notify_shift_start_soon(v_booking_id);
  end loop;
end;
$$;

revoke all on function public.enqueue_due_shift_notifications() from public, anon, authenticated;

do $$
declare
  v_job_id bigint;
begin
  for v_job_id in
    select jobid
    from cron.job
    where jobname = 'create-shift-notification-reminders'
  loop
    perform cron.unschedule(v_job_id);
  end loop;

  perform cron.schedule(
    'create-shift-notification-reminders',
    '*/5 * * * *',
    $job$
      select public.enqueue_due_shift_notifications();
    $job$
  );
end;
$$;
