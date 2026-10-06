-- Security monitoring for production abuse signals.
-- Keeps telemetry private, scans on a five-minute cadence, and notifies admin accounts
-- through the existing notification system when thresholds are crossed.

alter table public.notifications
  drop constraint if exists notifications_event_type_check;

alter table public.notifications
  add constraint notifications_event_type_check
  check (event_type in (
    'worker_booking_created',
    'business_booking_received',
    'worker_booking_cancelled',
    'business_shift_cancelled',
    'shift_materially_changed',
    'booking_reconfirm_due',
    'worker_booking_confirmed',
    'shift_start_soon',
    'worker_checked_in',
    'worker_checked_out',
    'booking_completed',
    'worker_no_show',
    'verification_info_requested',
    'verification_rejected',
    'verification_verified',
    'verification_under_review',
    'verification_revoked',
    'security_alert'
  ));

create table public.security_alerts (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in (
    'account_creation_spike',
    'business_creation_spike',
    'shift_creation_spike',
    'single_account_business_spike',
    'single_account_shift_spike'
  )),
  severity text not null check (severity in ('warning', 'critical')),
  fingerprint text not null unique,
  observed_count integer not null check (observed_count >= 0),
  threshold integer not null check (threshold > 0),
  window_minutes integer not null check (window_minutes > 0),
  subject_user_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index security_alerts_created_idx
  on public.security_alerts (created_at desc);

create index security_alerts_kind_created_idx
  on public.security_alerts (kind, created_at desc);

alter table public.security_alerts enable row level security;
revoke all on table public.security_alerts from public, anon, authenticated;

create or replace function public.notify_security_admins(
  p_alert_id uuid,
  p_title text,
  p_body text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid;
begin
  for v_admin_id in
    select u.id
    from public.users u
    where u.role = 'admin'
  loop
    perform public.create_user_notification(
      v_admin_id,
      'security_alert',
      p_title,
      p_body,
      '/admin/businesses',
      'important',
      'security-alert:' || p_alert_id::text,
      null,
      null,
      null,
      now() + interval '24 hours'
    );
  end loop;
end;
$$;

revoke all on function public.notify_security_admins(uuid, text, text)
from public, anon, authenticated;

create or replace function public.record_security_alert(
  p_kind text,
  p_severity text,
  p_fingerprint text,
  p_observed_count integer,
  p_threshold integer,
  p_window_minutes integer,
  p_subject_user_id uuid,
  p_metadata jsonb,
  p_title text,
  p_body text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_alert_id uuid;
begin
  insert into public.security_alerts (
    kind,
    severity,
    fingerprint,
    observed_count,
    threshold,
    window_minutes,
    subject_user_id,
    metadata
  )
  values (
    p_kind,
    p_severity,
    p_fingerprint,
    p_observed_count,
    p_threshold,
    p_window_minutes,
    p_subject_user_id,
    coalesce(p_metadata, '{}'::jsonb)
  )
  on conflict (fingerprint) do nothing
  returning id into v_alert_id;

  if v_alert_id is not null then
    perform public.notify_security_admins(v_alert_id, p_title, p_body);
  end if;

  return v_alert_id;
end;
$$;

revoke all on function public.record_security_alert(
  text, text, text, integer, integer, integer, uuid, jsonb, text, text
) from public, anon, authenticated;

create or replace function public.scan_security_anomalies()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_now timestamptz := now();
  v_bucket_10m bigint := floor(extract(epoch from now()) / 600)::bigint;
  v_bucket_60m bigint := floor(extract(epoch from now()) / 3600)::bigint;
  v_count integer;
  v_subject uuid;
begin
  -- 5+ accounts in ten minutes is exceptional for the current local MVP.
  select count(*)::integer
  into v_count
  from auth.users au
  where au.created_at >= v_now - interval '10 minutes';

  if v_count >= 5 then
    perform public.record_security_alert(
      'account_creation_spike',
      case when v_count >= 10 then 'critical' else 'warning' end,
      'account_creation_spike:' || v_bucket_10m::text,
      v_count,
      5,
      10,
      null,
      jsonb_build_object('window', '10m'),
      'Cảnh báo: tài khoản mới tăng nhanh',
      format('%s tài khoản được tạo trong 10 phút gần nhất. Hãy kiểm tra Auth và nguồn truy cập.', v_count)
    );
  end if;

  select count(*)::integer
  into v_count
  from public.businesses b
  where b.created_at >= v_now - interval '10 minutes';

  if v_count >= 5 then
    perform public.record_security_alert(
      'business_creation_spike',
      case when v_count >= 10 then 'critical' else 'warning' end,
      'business_creation_spike:' || v_bucket_10m::text,
      v_count,
      5,
      10,
      null,
      jsonb_build_object('window', '10m'),
      'Cảnh báo: nơi làm việc tăng nhanh',
      format('%s nơi làm việc được tạo trong 10 phút. Hãy kiểm tra dấu hiệu spam hoặc automation.', v_count)
    );
  end if;

  select count(*)::integer
  into v_count
  from public.shifts s
  where s.created_at >= v_now - interval '10 minutes';

  if v_count >= 10 then
    perform public.record_security_alert(
      'shift_creation_spike',
      case when v_count >= 20 then 'critical' else 'warning' end,
      'shift_creation_spike:' || v_bucket_10m::text,
      v_count,
      10,
      10,
      null,
      jsonb_build_object('window', '10m'),
      'Cảnh báo: số ca tăng đột biến',
      format('%s ca được tạo trong 10 phút. Hãy kiểm tra marketplace trước khi tiếp tục quảng cáo.', v_count)
    );
  end if;

  select x.user_id, x.business_count
  into v_subject, v_count
  from (
    select bm.user_id, count(distinct b.id)::integer as business_count
    from public.business_members bm
    join public.businesses b on b.id = bm.business_id
    where bm.member_role = 'owner'
      and b.created_at >= v_now - interval '1 hour'
    group by bm.user_id
    order by business_count desc
    limit 1
  ) x;

  if coalesce(v_count, 0) >= 3 then
    perform public.record_security_alert(
      'single_account_business_spike',
      case when v_count >= 5 then 'critical' else 'warning' end,
      'single_account_business_spike:' || coalesce(v_subject::text, 'none') || ':' || v_bucket_60m::text,
      v_count,
      3,
      60,
      v_subject,
      jsonb_build_object('window', '60m'),
      'Cảnh báo: một tài khoản tạo nhiều nơi làm việc',
      format('Một tài khoản đã tạo %s nơi làm việc trong 60 phút.', v_count)
    );
  end if;

  v_subject := null;
  v_count := 0;

  select x.user_id, x.shift_count
  into v_subject, v_count
  from (
    select bm.user_id, count(distinct s.id)::integer as shift_count
    from public.business_members bm
    join public.shifts s on s.business_id = bm.business_id
    where bm.member_role in ('owner', 'manager')
      and s.created_at >= v_now - interval '10 minutes'
    group by bm.user_id
    order by shift_count desc
    limit 1
  ) x;

  if coalesce(v_count, 0) >= 8 then
    perform public.record_security_alert(
      'single_account_shift_spike',
      case when v_count >= 10 then 'critical' else 'warning' end,
      'single_account_shift_spike:' || coalesce(v_subject::text, 'none') || ':' || v_bucket_10m::text,
      v_count,
      8,
      10,
      v_subject,
      jsonb_build_object('window', '10m'),
      'Cảnh báo: một tài khoản tạo ca quá nhanh',
      format('Một tài khoản đã tạo %s ca trong 10 phút.', v_count)
    );
  end if;
end;
$$;

revoke all on function public.scan_security_anomalies()
from public, anon, authenticated;

create or replace function public.get_admin_security_alerts(
  p_limit integer default 50
)
returns table (
  alert_id uuid,
  kind text,
  severity text,
  observed_count integer,
  threshold integer,
  window_minutes integer,
  subject_user_id uuid,
  metadata jsonb,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 100);
begin
  perform public.require_verification_admin_aal2();

  return query
  select
    a.id,
    a.kind,
    a.severity,
    a.observed_count,
    a.threshold,
    a.window_minutes,
    a.subject_user_id,
    a.metadata,
    a.created_at
  from public.security_alerts a
  order by a.created_at desc
  limit v_limit;
end;
$$;

revoke all on function public.get_admin_security_alerts(integer)
from public, anon, authenticated;
grant execute on function public.get_admin_security_alerts(integer)
to authenticated;

do $$
declare
  v_job_id bigint;
begin
  for v_job_id in
    select jobid
    from cron.job
    where jobname = 'scan-security-anomalies'
  loop
    perform cron.unschedule(v_job_id);
  end loop;

  perform cron.schedule(
    'scan-security-anomalies',
    '*/5 * * * *',
    $job$
      select public.scan_security_anomalies();
    $job$
  );
end;
$$;
