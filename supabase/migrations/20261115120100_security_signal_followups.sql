-- Listing reports, expanded security alerts, analytics ingest hardening,
-- profile privacy, feed pagination, push short-circuit, FK indexes and
-- initplan RLS. New helpers use search_path = ''. Rewritten product RPCs
-- pin search_path to pg_catalog, public. Remaining SECURITY DEFINER functions
-- stay for a later pass (L3).

-- H4: a shift listing can be reported without a booking.
alter table public.reports alter column booking_id drop not null;
alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports add constraint reports_target_type_check
  check (target_type in ('worker', 'business', 'shift'));
alter table public.reports add column if not exists shift_id uuid references public.shifts(id) on delete cascade;
alter table public.reports drop constraint if exists reports_shift_target_shape;
alter table public.reports add constraint reports_shift_target_shape
  check (
    (target_type = 'shift' and shift_id is not null and booking_id is null)
    or (target_type in ('worker', 'business') and booking_id is not null and shift_id is null)
  );
create unique index if not exists reports_reporter_shift_uidx
  on public.reports (reporter_id, shift_id)
  where shift_id is not null;
create index if not exists reports_shift_created_idx
  on public.reports (shift_id, created_at)
  where target_type = 'shift';

create or replace function public.report_listing(
  p_shift_id uuid,
  p_category text,
  p_details text
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_user_id uuid := auth.uid();
  v_business_id uuid;
  v_status public.shift_status;
  v_marketplace text;
  v_report_id uuid;
  v_details text := nullif(left(trim(coalesce(p_details, '')), 2000), '');
  v_reporters integer := 0;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  if not private.owner_phone_verified(v_user_id) then
    raise exception using errcode = 'P0001', message = 'PHONE_VERIFICATION_REQUIRED';
  end if;

  if p_category is null or p_category not in (
    'deposit_request', 'safety', 'work_mismatch', 'behavior', 'other'
  ) then
    raise exception using errcode = 'P0001', message = 'INVALID_REPORT_CATEGORY';
  end if;

  if p_category = 'other' and v_details is null then
    raise exception using errcode = 'P0001', message = 'REPORT_DETAILS_REQUIRED';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('shifthue-listing-report:' || v_user_id::text, 0));

  if (
    select count(*)::integer
    from public.reports r
    where r.reporter_id = v_user_id
      and r.created_at >= now() - interval '24 hours'
  ) >= 5 then
    raise exception using errcode = 'P0001', message = 'REPORT_RATE_LIMIT';
  end if;

  select s.business_id, s.status, b.marketplace_status
  into v_business_id, v_status, v_marketplace
  from public.shifts s
  join public.businesses b on b.id = s.business_id
  where s.id = p_shift_id;

  if not found then
    raise exception using errcode = 'P0001', message = 'SHIFT_NOT_FOUND';
  end if;

  if v_status <> 'open' or v_marketplace <> 'active' then
    raise exception using errcode = 'P0001', message = 'SHIFT_NOT_REPORTABLE';
  end if;

  if exists (
    select 1
    from public.business_members bm
    where bm.business_id = v_business_id
      and bm.user_id = v_user_id
      and bm.member_role in ('owner', 'manager')
  ) then
    raise exception using errcode = 'P0001', message = 'REPORT_OWN_LISTING';
  end if;

  if exists (
    select 1
    from public.reports existing_report
    where existing_report.reporter_id = v_user_id
      and existing_report.shift_id = p_shift_id
  ) then
    raise exception using errcode = 'P0001', message = 'REPORT_ALREADY_SUBMITTED';
  end if;

  insert into public.reports (booking_id, shift_id, reporter_id, target_type, category, details)
  values (null, p_shift_id, v_user_id, 'shift', p_category, v_details)
  returning id into v_report_id;

  if p_category in ('deposit_request', 'safety') then
    perform public.record_security_alert(
      'listing_safety_report',
      'critical',
      'listing_safety_report:' || v_report_id::text,
      1,
      1,
      10,
      null,
      jsonb_build_object('category', p_category, 'businessId', v_business_id),
      'Cảnh báo: báo cáo an toàn hoặc đặt cọc',
      'Có báo cáo tin đăng về an toàn hoặc yêu cầu đặt cọc. Mở trang quản trị để xem.'
    );
  end if;

  select count(distinct r.reporter_id)::integer
  into v_reporters
  from public.reports r
  join public.shifts s on s.id = r.shift_id
  where r.target_type = 'shift'
    and s.business_id = v_business_id
    and r.created_at >= now() - interval '24 hours';

  if v_reporters >= 2 then
    perform private.open_marketplace_review_hold(v_business_id, v_user_id, 'listing_reports');
    perform public.record_security_alert(
      'listing_report_cluster',
      'critical',
      'listing_report_cluster:' || v_business_id::text || ':' || to_char(now() at time zone 'UTC', 'YYYY-MM-DD'),
      v_reporters,
      2,
      1440,
      null,
      jsonb_build_object('businessId', v_business_id),
      'Cảnh báo: một nơi làm việc có nhiều báo cáo',
      'Một nơi làm việc vừa có từ hai người báo cáo trong 24 giờ và đang chờ duyệt.'
    );
  end if;

  return v_report_id;
end;
$$;

revoke all on function public.report_listing(uuid, text, text) from public, anon, authenticated;
grant execute on function public.report_listing(uuid, text, text) to authenticated;

-- Dispatch 401 counters. Edge functions call this with the service role.
-- No source address is stored.
create table if not exists private.security_dispatch_auth_failures (
  endpoint text not null,
  bucket_start timestamptz not null,
  failure_count integer not null check (failure_count > 0),
  primary key (endpoint, bucket_start)
);
revoke all on table private.security_dispatch_auth_failures from public, anon, authenticated;

create or replace function public.record_security_dispatch_auth_failure(p_endpoint text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_bucket timestamptz := date_trunc('minute', pg_catalog.now());
begin
  if p_endpoint is null or p_endpoint not in (
    'dispatch-web-push',
    'security-email-alerts',
    'security-telegram-alerts',
    'cleanup-business-verification-evidence'
  ) then
    return;
  end if;

  insert into private.security_dispatch_auth_failures (endpoint, bucket_start, failure_count)
  values (p_endpoint, v_bucket, 1)
  on conflict (endpoint, bucket_start)
  do update set failure_count = private.security_dispatch_auth_failures.failure_count + 1;
end;
$$;

revoke all on function public.record_security_dispatch_auth_failure(text) from public, anon, authenticated;
grant execute on function public.record_security_dispatch_auth_failure(text) to service_role;

-- Telegram outbox. Warning and critical both enqueue. Email stays critical-only.
create table if not exists private.security_telegram_outbox (
  id uuid primary key default gen_random_uuid(),
  alert_id uuid not null references public.security_alerts(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'processing', 'sent', 'failed')),
  attempts integer not null default 0,
  locked_at timestamptz,
  sent_at timestamptz,
  last_error text,
  created_at timestamptz not null default pg_catalog.now(),
  unique (alert_id)
);
create index if not exists security_telegram_outbox_pending
  on private.security_telegram_outbox (status, created_at)
  where status in ('pending', 'processing');
revoke all on private.security_telegram_outbox from public, anon, authenticated;

create table if not exists private.security_telegram_dispatch_configuration (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false,
  updated_at timestamptz not null default pg_catalog.now()
);
insert into private.security_telegram_dispatch_configuration (singleton, enabled)
values (true, false)
on conflict (singleton) do nothing;
revoke all on private.security_telegram_dispatch_configuration from public, anon, authenticated;

create or replace function private.enqueue_security_telegram()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.severity in ('warning', 'critical') then
    insert into private.security_telegram_outbox (alert_id)
    values (new.id)
    on conflict (alert_id) do nothing;
  end if;
  return new;
end;
$$;

revoke all on function private.enqueue_security_telegram() from public, anon, authenticated;
drop trigger if exists enqueue_security_telegram on public.security_alerts;
create trigger enqueue_security_telegram
after insert on public.security_alerts
for each row execute function private.enqueue_security_telegram();

create or replace function public.claim_security_telegram_deliveries(p_limit integer default 5)
returns table (
  delivery_id uuid,
  alert_kind text,
  severity text,
  observed_count integer,
  occurred_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  with selected as (
    select o.id
    from private.security_telegram_outbox o
    where (o.status = 'pending' or (o.status = 'processing' and o.locked_at < pg_catalog.now() - interval '5 minutes'))
      and o.attempts < 4
    order by o.created_at
    for update skip locked
    limit least(greatest(coalesce(p_limit, 5), 1), 10)
  ), claimed as (
    update private.security_telegram_outbox o
    set status = 'processing',
        attempts = o.attempts + 1,
        locked_at = pg_catalog.now()
    from selected s
    where s.id = o.id
    returning o.id, o.alert_id
  )
  select c.id, sa.kind::text, sa.severity::text, sa.observed_count, sa.created_at
  from claimed c
  join public.security_alerts sa on sa.id = c.alert_id;
end;
$$;

revoke all on function public.claim_security_telegram_deliveries(integer) from public, anon, authenticated;
grant execute on function public.claim_security_telegram_deliveries(integer) to service_role;

create or replace function public.finish_security_telegram_delivery(
  p_delivery_id uuid,
  p_success boolean,
  p_error text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update private.security_telegram_outbox o
  set status = case when p_success then 'sent' when o.attempts >= 4 then 'failed' else 'pending' end,
      sent_at = case when p_success then pg_catalog.now() else null end,
      locked_at = null,
      last_error = case when p_success then null else left(coalesce(p_error, 'unknown'), 300) end
  where o.id = p_delivery_id
    and o.status = 'processing';
end;
$$;

revoke all on function public.finish_security_telegram_delivery(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.finish_security_telegram_delivery(uuid, boolean, text) to service_role;

create or replace function public.request_security_telegram_dispatch()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text;
begin
  if not coalesce((
    select enabled
    from private.security_telegram_dispatch_configuration
    where singleton
  ), false) then
    return;
  end if;

  select decrypted_secret
  into v_secret
  from vault.decrypted_secrets
  where name = 'security_alert_dispatch_secret'
  order by created_at desc
  limit 1;

  if nullif(v_secret, '') is null then
    return;
  end if;

  perform net.http_post(
    url := 'https://svzywsimibnedhamyhaq.supabase.co/functions/v1/security-telegram-alerts',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-security-dispatch-secret', v_secret
    ),
    body := '{}'::jsonb
  );
end;
$$;

revoke all on function public.request_security_telegram_dispatch() from public, anon, authenticated;

create or replace function private.enqueue_security_daily_digest()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_support integer := 0;
  v_alerts integer := 0;
  v_day text := pg_catalog.to_char(pg_catalog.now() at time zone 'Asia/Bangkok', 'YYYY-MM-DD');
begin
  select count(*)::integer
  into v_support
  from public.support_requests sr
  where sr.created_at >= pg_catalog.now() - interval '24 hours';

  select count(*)::integer
  into v_alerts
  from public.security_alerts sa
  where sa.created_at >= pg_catalog.now() - interval '24 hours'
    and sa.kind <> 'daily_security_digest';

  perform public.record_security_alert(
    'daily_security_digest',
    'warning',
    'daily_security_digest:' || v_day,
    v_support,
    1,
    1440,
    null,
    jsonb_build_object('supportRequestCount', v_support, 'alertCount', v_alerts),
    'Bản tin bảo mật hằng ngày',
    pg_catalog.format(
      'Có %s yêu cầu hỗ trợ và %s cảnh báo trong 24 giờ qua. Mở trang quản trị để xem.',
      v_support,
      v_alerts
    )
  );
end;
$$;

revoke all on function private.enqueue_security_daily_digest() from public, anon, authenticated;

create or replace function public.scan_security_anomalies()
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $$
declare
  v_now timestamptz := now();
  v_bucket_10m bigint := floor(extract(epoch from now()) / 600)::bigint;
  v_bucket_60m bigint := floor(extract(epoch from now()) / 3600)::bigint;
  v_count integer;
  v_failed integer;
  v_total integer;
  v_subject uuid;
  v_row record;
begin
  select count(*)::integer into v_count
  from auth.users au
  where au.created_at >= v_now - interval '10 minutes';

  if v_count >= 5 then
    perform public.record_security_alert(
      'account_creation_spike',
      case when v_count >= 10 then 'critical' else 'warning' end,
      'account_creation_spike:' || v_bucket_10m::text,
      v_count, 5, 10, null,
      jsonb_build_object('window', '10m'),
      'Cảnh báo: tài khoản mới tăng nhanh',
      format('%s tài khoản được tạo trong 10 phút gần nhất. Hãy kiểm tra Auth và nguồn truy cập.', v_count)
    );
  end if;

  for v_row in
    select s.ip as session_ip, count(distinct au.id)::integer as signup_count
    from auth.users au
    join auth.sessions s on s.user_id = au.id
    where au.created_at >= v_now - interval '1 hour'
      and s.ip is not null
    group by s.ip
    having count(distinct au.id) >= 3
    limit 20
  loop
    perform public.record_security_alert(
      'signup_ip_spike',
      case when v_row.signup_count >= 5 then 'critical' else 'warning' end,
      'signup_ip_spike:' || hashtextextended(v_row.session_ip::text, 0)::text || ':' || v_bucket_60m::text,
      v_row.signup_count, 3, 60, null,
      jsonb_build_object('window', '60m'),
      'Cảnh báo: nhiều tài khoản mới trên một kết nối',
      format('%s tài khoản mới dùng chung một kết nối trong 60 phút.', v_row.signup_count)
    );
  end loop;

  select count(*)::integer into v_count
  from auth.users au
  where au.created_at >= v_now - interval '1 hour'
    and lower(split_part(coalesce(au.email, ''), '@', 2)) in (
      select d.domain from private.marketplace_abuse_email_domains d
    );

  if v_count >= 2 then
    perform public.record_security_alert(
      'disposable_domain_signup_spike',
      case when v_count >= 5 then 'critical' else 'warning' end,
      'disposable_domain_signup_spike:' || v_bucket_60m::text,
      v_count, 2, 60, null,
      jsonb_build_object('window', '60m'),
      'Cảnh báo: đăng ký từ miền đã bị lạm dụng',
      format('%s tài khoản mới dùng miền trong danh sách lạm dụng trong 60 phút.', v_count)
    );
  end if;

  select count(*)::integer into v_count
  from public.businesses b
  where b.created_at >= v_now - interval '10 minutes';

  if v_count >= 3 then
    perform public.record_security_alert(
      'business_creation_spike',
      case when v_count >= 5 then 'critical' else 'warning' end,
      'business_creation_spike:' || v_bucket_10m::text,
      v_count, 3, 10, null,
      jsonb_build_object('window', '10m'),
      'Cảnh báo: nơi làm việc tăng nhanh',
      format('%s nơi làm việc được tạo trong 10 phút. Hãy kiểm tra dấu hiệu spam hoặc automation.', v_count)
    );
  end if;

  select count(*)::integer into v_count
  from public.businesses b
  join public.business_members bm on bm.business_id = b.id and bm.member_role = 'owner'
  join auth.users au on au.id = bm.user_id
  where b.created_at >= v_now - interval '1 hour'
    and au.created_at >= v_now - interval '24 hours';

  if v_count >= 3 then
    perform public.record_security_alert(
      'young_account_business_spike',
      'warning',
      'young_account_business_spike:' || v_bucket_60m::text,
      v_count, 3, 60, null,
      jsonb_build_object('window', '60m'),
      'Cảnh báo: nơi làm việc từ tài khoản rất mới',
      format('%s nơi làm việc được tạo trong 60 phút bởi tài khoản chưa đủ 24 giờ.', v_count)
    );
  end if;

  select count(*)::integer into v_count
  from public.shifts s
  where s.created_at >= v_now - interval '10 minutes';

  if v_count >= 10 then
    perform public.record_security_alert(
      'shift_creation_spike',
      case when v_count >= 20 then 'critical' else 'warning' end,
      'shift_creation_spike:' || v_bucket_10m::text,
      v_count, 10, 10, null,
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
      v_count, 3, 60, v_subject,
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

  if coalesce(v_count, 0) >= 5 then
    perform public.record_security_alert(
      'single_account_shift_spike',
      case when v_count >= 8 then 'critical' else 'warning' end,
      'single_account_shift_spike:' || coalesce(v_subject::text, 'none') || ':' || v_bucket_10m::text,
      v_count, 5, 10, v_subject,
      jsonb_build_object('window', '10m'),
      'Cảnh báo: một tài khoản tạo ca quá nhanh',
      format('Một tài khoản đã tạo %s ca trong 10 phút.', v_count)
    );
  end if;

  for v_row in
    select b.id as business_id,
           floor(extract(epoch from (v_now - min(e.created_at))) / 3600)::integer as age_hours
    from public.businesses b
    join public.business_verification_cases c on c.business_id = b.id
    join public.business_verification_events e
      on e.case_id = c.id
     and e.event_type = 'marketplace_pending_review'
    where b.marketplace_status = 'pending_review'
    group by b.id
    having min(e.created_at) <= v_now - interval '12 hours'
    limit 50
  loop
    perform public.record_security_alert(
      'review_queue_aging',
      case when v_row.age_hours >= 24 then 'critical' else 'warning' end,
      'review_queue_aging:' || v_row.business_id::text || ':' || v_bucket_10m::text,
      v_row.age_hours,
      case when v_row.age_hours >= 24 then 24 else 12 end,
      10,
      null,
      jsonb_build_object('businessId', v_row.business_id),
      'Cảnh báo: hồ sơ chờ duyệt quá lâu',
      format('Một nơi làm việc đã chờ duyệt khoảng %s giờ.', v_row.age_hours)
    );
  end loop;

  select (
    select count(*) from private.security_email_outbox o
    where o.attempts >= 4 and o.created_at >= v_now - interval '1 hour'
  ) + (
    select count(*) from private.security_telegram_outbox o
    where o.attempts >= 4 and o.created_at >= v_now - interval '1 hour'
  ) into v_count;

  if coalesce(v_count, 0) >= 1 then
    perform public.record_security_alert(
      'outbox_delivery_stuck',
      'warning',
      'outbox_delivery_stuck:' || v_bucket_60m::text,
      v_count, 1, 60, null,
      jsonb_build_object('window', '60m'),
      'Cảnh báo: gửi cảnh báo bị kẹt',
      format('%s lượt gửi cảnh báo đã thử từ 4 lần trong 60 phút.', v_count)
    );
  end if;

  select
    count(*) filter (where pj.status = 'failed')::integer,
    count(*) filter (where pj.status in ('failed', 'sent'))::integer
  into v_failed, v_total
  from public.push_jobs pj
  where pj.updated_at >= v_now - interval '1 hour';

  if coalesce(v_total, 0) >= 4 and v_failed * 2 > v_total then
    perform public.record_security_alert(
      'push_failure_rate',
      'warning',
      'push_failure_rate:' || v_bucket_60m::text,
      v_failed, 1, 60, null,
      jsonb_build_object('sentOrFailed', v_total, 'window', '60m'),
      'Cảnh báo: đẩy thông báo lỗi nhiều',
      format('%s / %s lượt đẩy thông báo trong 60 phút bị lỗi.', v_failed, v_total)
    );
  end if;

  select coalesce(sum(f.failure_count), 0)::integer
  into v_count
  from private.security_dispatch_auth_failures f
  where f.bucket_start >= v_now - interval '1 hour';

  if v_count >= 20 then
    perform public.record_security_alert(
      'dispatch_auth_failures',
      'warning',
      'dispatch_auth_failures:' || v_bucket_60m::text,
      v_count, 20, 60, null,
      jsonb_build_object('window', '60m'),
      'Cảnh báo: nhiều lần từ chối ở cổng gửi',
      format('%s lần xác thực thất bại trên cổng gửi thông báo trong 60 phút.', v_count)
    );
  end if;
end;
$$;

revoke all on function public.scan_security_anomalies() from public, anon, authenticated;

do $$
declare
  v_job_id bigint;
begin
  for v_job_id in
    select jobid from cron.job where jobname = 'dispatch-security-telegram'
  loop
    perform cron.unschedule(v_job_id);
  end loop;

  perform cron.schedule(
    'dispatch-security-telegram',
    '*/5 * * * *',
    $job$select public.request_security_telegram_dispatch();$job$
  );

  for v_job_id in
    select jobid from cron.job where jobname = 'security-daily-digest'
  loop
    perform cron.unschedule(v_job_id);
  end loop;

  -- 01:00 UTC is 08:00 Asia/Bangkok (ICT).
  perform cron.schedule(
    'security-daily-digest',
    '0 1 * * *',
    $job$select private.enqueue_security_daily_digest();$job$
  );
end;
$$;

-- M3 analytics: gateway IP, global per-minute cap, drop sessions with no home view.
alter table private.analytics_ingest_rate_limits
  drop constraint if exists analytics_ingest_rate_limits_scope_check;
alter table private.analytics_ingest_rate_limits
  add constraint analytics_ingest_rate_limits_scope_check
  check (scope in ('session', 'user', 'ip', 'global'));

create index if not exists analytics_events_session_home_idx
  on public.analytics_events (session_id)
  where event_name = 'public_home_viewed';

-- L7
create or replace function public.request_push_dispatch()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text;
begin
  if not exists (
    select 1
    from public.push_jobs pj
    where pj.status in ('pending', 'retry')
      and pj.next_attempt_at <= pg_catalog.now()
  ) then
    return;
  end if;

  select decrypted_secret
  into v_secret
  from vault.decrypted_secrets
  where name = 'push_dispatch_secret'
  order by created_at desc
  limit 1;

  if nullif(v_secret, '') is null then
    return;
  end if;

  perform net.http_post(
    url := 'https://svzywsimibnedhamyhaq.supabase.co/functions/v1/dispatch-web-push',
    headers := pg_catalog.jsonb_build_object(
      'Content-Type', 'application/json',
      'x-push-dispatch-secret', v_secret
    ),
    body := '{}'::jsonb
  );
end;
$$;

revoke all on function public.request_push_dispatch() from public, anon, authenticated;

-- M6
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.users (id, role, display_name)
  values (
    new.id,
    'worker',
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
      'Người dùng ' || left(new.id::text, 4)
    )
  );

  insert into public.worker_profiles (id)
  values (new.id);

  return new;
end;
$$;

revoke all on function public.handle_new_auth_user() from public, anon, authenticated;

-- L8 indexes for foreign keys that have no non-partial leading index.
create index if not exists business_members_user_id_idx on public.business_members (user_id);
create index if not exists shifts_business_id_idx on public.shifts (business_id);
create index if not exists reviews_reviewer_id_idx on public.reviews (reviewer_id);
create index if not exists reports_reporter_id_idx on public.reports (reporter_id);
create index if not exists analytics_events_shift_id_idx on public.analytics_events (shift_id);
create index if not exists business_invites_business_id_idx on public.business_invites (business_id);
create index if not exists business_invites_invited_by_idx on public.business_invites (invited_by);
create index if not exists business_invites_accepted_by_idx on public.business_invites (accepted_by);
create index if not exists business_verification_cases_reviewed_by_idx on public.business_verification_cases (reviewed_by);
create index if not exists business_verification_cases_verified_by_idx on public.business_verification_cases (verified_by);
create index if not exists business_verification_cases_current_submission_idx on public.business_verification_cases (current_submission_id);
create index if not exists business_verification_submissions_submitted_by_idx on public.business_verification_submissions (submitted_by);
create index if not exists business_verification_evidence_case_id_idx on public.business_verification_evidence (case_id);
create index if not exists business_verification_evidence_uploaded_by_idx on public.business_verification_evidence (uploaded_by);
create index if not exists business_verification_submission_evidence_evidence_id_idx on public.business_verification_submission_evidence (evidence_id);
create index if not exists business_verification_checks_submission_id_idx on public.business_verification_checks (submission_id);
create index if not exists business_verification_checks_checked_by_idx on public.business_verification_checks (checked_by);
create index if not exists business_verification_flags_created_by_idx on public.business_verification_flags (created_by);
create index if not exists business_verification_flags_resolved_by_idx on public.business_verification_flags (resolved_by);
create index if not exists business_verification_events_actor_id_idx on public.business_verification_events (actor_id);
create index if not exists notifications_business_id_idx on public.notifications (business_id);
create index if not exists notifications_shift_id_idx on public.notifications (shift_id);
create index if not exists notifications_booking_id_idx on public.notifications (booking_id);
create index if not exists push_jobs_subscription_id_idx on public.push_jobs (subscription_id);
create index if not exists workplace_media_business_id_idx on public.workplace_media (business_id);
create index if not exists workplace_media_created_by_idx on public.workplace_media (created_by);
create index if not exists worker_workplace_acknowledgements_business_id_idx on public.worker_workplace_acknowledgements (business_id);
create index if not exists worker_media_access_grants_worker_id_idx on public.worker_media_access_grants (worker_id);
create index if not exists security_email_outbox_admin_id_idx on private.security_email_outbox (admin_id);

-- Wrap auth.uid() so the planner evaluates it once per statement.
drop policy if exists "users_read_self" on public.users;
create policy "users_read_self"
on public.users for select
to authenticated
using (id = (select auth.uid()));

drop policy if exists "users_update_self" on public.users;
create policy "users_update_self"
on public.users for update
to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

drop policy if exists "worker_profiles_read_self" on public.worker_profiles;
create policy "worker_profiles_read_self"
on public.worker_profiles for select
to authenticated
using (id = (select auth.uid()));

drop policy if exists "worker_profiles_update_self" on public.worker_profiles;
create policy "worker_profiles_update_self"
on public.worker_profiles for update
to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

drop policy if exists "businesses_read_verified_or_member" on public.businesses;
create policy "businesses_read_verified_or_member"
on public.businesses for select
to anon, authenticated
using (
  is_verified
  or exists (
    select 1
    from public.business_members bm
    where bm.business_id = businesses.id
      and bm.user_id = (select auth.uid())
  )
);

drop policy if exists "business_members_read_self" on public.business_members;
create policy "business_members_read_self"
on public.business_members for select
to authenticated
using (user_id = (select auth.uid()));

drop policy if exists "shift_bookings_read_own_or_business" on public.shift_bookings;
create policy "shift_bookings_read_own_or_business"
on public.shift_bookings for select
to authenticated
using (
  worker_id = (select auth.uid())
  or exists (
    select 1
    from public.shifts s
    join public.business_members bm on bm.business_id = s.business_id
    where s.id = shift_bookings.shift_id
      and bm.user_id = (select auth.uid())
  )
);

drop policy if exists "shifts_read_open_or_member" on public.shifts;
create policy "shifts_read_open_or_member"
on public.shifts for select
to anon, authenticated
using (
  (
    status = 'open'
    and starts_at > now()
    and exists (
      select 1
      from public.businesses b
      where b.id = shifts.business_id
        and b.marketplace_status = 'active'
    )
  )
  or exists (
    select 1
    from public.business_members bm
    where bm.business_id = shifts.business_id
      and bm.user_id = (select auth.uid())
  )
);

-- M2: no name, bio, avatar, or media grant without a booking relationship.
create or replace function public.get_worker_profile_for_business(
  p_business_id uuid,
  p_worker_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_has_relationship boolean := false;
  v_result jsonb;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  if not exists (
    select 1
    from public.business_members bm
    where bm.business_id = p_business_id
      and bm.user_id = auth.uid()
      and bm.member_role in ('owner', 'manager')
  ) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_ACCESS_DENIED';
  end if;

  if not exists (
    select 1
    from public.worker_profiles wp
    where wp.id = p_worker_id
  ) then
    raise exception using errcode = 'P0001', message = 'WORKER_PROFILE_NOT_FOUND';
  end if;

  select exists (
    select 1
    from public.shift_bookings sb
    join public.shifts s on s.id = sb.shift_id
    where sb.worker_id = p_worker_id
      and s.business_id = p_business_id
  ) into v_has_relationship;

  if not v_has_relationship then
    return jsonb_build_object(
      'worker_id', p_worker_id,
      'display_name', null,
      'avatar_path', null,
      'bio', null,
      'school', null,
      'skills', '[]'::jsonb,
      'has_relationship', false,
      'completed_shifts', null,
      'recent_late_cancellations', null,
      'recent_no_shows', null,
      'workplace_history', '[]'::jsonb
    );
  end if;

  insert into public.worker_media_access_grants (viewer_id, worker_id, expires_at)
  values (auth.uid(), p_worker_id, now() + interval '15 minutes')
  on conflict (viewer_id, worker_id)
  do update set
    expires_at = excluded.expires_at,
    created_at = now();

  select jsonb_build_object(
    'worker_id', wp.id,
    'display_name', u.display_name,
    'avatar_path', wp.avatar_path,
    'bio', wp.bio,
    'school', case when wp.show_school then wp.school else null end,
    'skills', to_jsonb(wp.skills),
    'has_relationship', v_has_relationship,
    'completed_shifts', case when v_has_relationship then wp.completed_shifts else null end,
    'recent_late_cancellations', case when v_has_relationship then (
      select count(*)::integer
      from public.shift_bookings recent_late
      join public.shifts s_late on s_late.id = recent_late.shift_id
      where recent_late.worker_id = p_worker_id
        and s_late.business_id = p_business_id
        and recent_late.cancellation_source = 'worker'
        and recent_late.is_late_cancellation
        and recent_late.cancelled_at >= now() - interval '90 days'
    ) else null end,
    'recent_no_shows', case when v_has_relationship then (
      select count(*)::integer
      from public.shift_bookings recent_no_show
      join public.shifts s_no_show on s_no_show.id = recent_no_show.shift_id
      where recent_no_show.worker_id = p_worker_id
        and s_no_show.business_id = p_business_id
        and recent_no_show.status = 'no_show'
        and recent_no_show.no_show_at >= now() - interval '90 days'
    ) else null end,
    'workplace_history', case when v_has_relationship then coalesce((
      select jsonb_agg(history_item.item order by history_item.starts_at desc)
      from (
        select
          jsonb_build_object(
            'shift_id', s.id,
            'title', s.title,
            'starts_at', s.starts_at,
            'booking_status', sb.status
          ) as item,
          s.starts_at
        from public.shift_bookings sb
        join public.shifts s on s.id = sb.shift_id
        where sb.worker_id = p_worker_id
          and s.business_id = p_business_id
        order by s.starts_at desc
        limit 10
      ) history_item
    ), '[]'::jsonb) else '[]'::jsonb end
  )
  into v_result
  from public.worker_profiles wp
  join public.users u on u.id = wp.id
  where wp.id = p_worker_id;

  return v_result;
end;
$$;

revoke all on function public.get_worker_profile_for_business(uuid, uuid) from public, anon, authenticated;
grant execute on function public.get_worker_profile_for_business(uuid, uuid) to authenticated;

create or replace function public.track_analytics_event(
  p_event_name text,
  p_session_id uuid,
  p_shift_id uuid default null,
  p_utm_source text default null,
  p_utm_medium text default null,
  p_utm_campaign text default null,
  p_utm_content text default null
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_user_id uuid := auth.uid();
  v_headers jsonb := coalesce(
    nullif(current_setting('request.headers', true), '')::jsonb,
    '{}'::jsonb
  );
  -- X-Real-IP is set by the Supabase API gateway from the connecting peer.
  -- The leftmost X-Forwarded-For value is client-controlled and is ignored.
  -- If X-Real-IP is absent, use only the rightmost forwarded hop.
  v_forwarded text := coalesce(v_headers ->> 'x-forwarded-for', '');
  v_source_ip text := nullif(btrim(coalesce(v_headers ->> 'x-real-ip', '')), '');
  v_bucket_start timestamptz :=
    date_trunc('hour', now())
    + floor(extract(minute from now()) / 10) * interval '10 minutes';
  v_count integer;
begin
  if p_event_name is null or p_event_name not in (
    'feed_viewed',
    'shift_viewed',
    'booking_cta_clicked',
    'public_home_viewed',
    'public_home_business_cta_clicked',
    'auth_signed_in',
    'business_onboarding_viewed',
    'business_create_started',
    'business_created',
    'business_shift_editor_viewed',
    'business_shift_published',
    'public_home_worker_cta_clicked',
    'workplace_profile_viewed'
  ) then
    raise exception using errcode = 'P0001', message = 'ANALYTICS_EVENT_INVALID';
  end if;

  if p_session_id is null then
    raise exception using errcode = 'P0001', message = 'ANALYTICS_EVENT_SHAPE_INVALID';
  end if;

  if p_event_name in (
    'feed_viewed',
    'public_home_viewed',
    'public_home_worker_cta_clicked',
    'public_home_business_cta_clicked',
    'auth_signed_in',
    'business_onboarding_viewed',
    'business_create_started',
    'business_created',
    'business_shift_editor_viewed',
    'workplace_profile_viewed'
  ) then
    if p_shift_id is not null then
      raise exception using errcode = 'P0001', message = 'ANALYTICS_EVENT_SHAPE_INVALID';
    end if;
  else
    if p_shift_id is null then
      raise exception using errcode = 'P0001', message = 'ANALYTICS_EVENT_SHAPE_INVALID';
    end if;

    if not exists (
      select 1 from public.shifts s where s.id = p_shift_id
    ) then
      raise exception using errcode = 'P0001', message = 'SHIFT_NOT_FOUND';
    end if;
  end if;

  if p_event_name in (
    'auth_signed_in',
    'business_onboarding_viewed',
    'business_create_started',
    'business_created',
    'business_shift_editor_viewed',
    'business_shift_published'
  ) and v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  if v_source_ip is null and btrim(v_forwarded) <> '' then
    v_source_ip := nullif(btrim(
      (regexp_split_to_array(v_forwarded, ','))[
        cardinality(regexp_split_to_array(v_forwarded, ','))
      ]
    ), '');
  end if;

  -- Serialize and increment through UPSERT so concurrent requests cannot race
  -- past the fixed-window limits.
  insert into private.analytics_ingest_rate_limits (
    scope,
    key_hash,
    bucket_start,
    event_count
  )
  values (
    'session',
    hashtextextended('analytics-session:' || p_session_id::text, 0),
    v_bucket_start,
    1
  )
  on conflict (scope, key_hash, bucket_start)
  do update
    set event_count = private.analytics_ingest_rate_limits.event_count + 1
  returning event_count into v_count;

  if v_count > 20 then
    raise exception using errcode = 'P0001', message = 'ANALYTICS_RATE_LIMIT';
  end if;

  if v_user_id is not null then
    insert into private.analytics_ingest_rate_limits (
      scope,
      key_hash,
      bucket_start,
      event_count
    )
    values (
      'user',
      hashtextextended('analytics-user:' || v_user_id::text, 0),
      v_bucket_start,
      1
    )
    on conflict (scope, key_hash, bucket_start)
    do update
      set event_count = private.analytics_ingest_rate_limits.event_count + 1
    returning event_count into v_count;

    if v_count > 60 then
      raise exception using errcode = 'P0001', message = 'ANALYTICS_RATE_LIMIT';
    end if;
  end if;

  if v_source_ip is not null then
    insert into private.analytics_ingest_rate_limits (
      scope,
      key_hash,
      bucket_start,
      event_count
    )
    values (
      'ip',
      hashtextextended('analytics-ip:' || v_source_ip, 0),
      v_bucket_start,
      1
    )
    on conflict (scope, key_hash, bucket_start)
    do update
      set event_count = private.analytics_ingest_rate_limits.event_count + 1
    returning event_count into v_count;

    if v_count > 120 then
      raise exception using errcode = 'P0001', message = 'ANALYTICS_RATE_LIMIT';
    end if;
  end if;

  insert into private.analytics_ingest_rate_limits (
    scope, key_hash, bucket_start, event_count
  )
  values (
    'global',
    0,
    date_trunc('minute', now()),
    1
  )
  on conflict (scope, key_hash, bucket_start)
  do update
    set event_count = private.analytics_ingest_rate_limits.event_count + 1
  returning event_count into v_count;

  if v_count > 300 then
    raise exception using errcode = 'P0001', message = 'ANALYTICS_RATE_LIMIT';
  end if;

  if p_event_name <> 'public_home_viewed' and not exists (
    select 1
    from public.analytics_events e
    where e.session_id = p_session_id
      and e.event_name = 'public_home_viewed'
  ) then
    return;
  end if;

  insert into public.analytics_events (
    event_name,
    session_id,
    user_id,
    shift_id,
    utm_source,
    utm_medium,
    utm_campaign,
    utm_content
  )
  values (
    p_event_name,
    p_session_id,
    v_user_id,
    p_shift_id,
    nullif(left(trim(coalesce(p_utm_source, '')), 120), ''),
    nullif(left(trim(coalesce(p_utm_medium, '')), 120), ''),
    nullif(left(trim(coalesce(p_utm_campaign, '')), 160), ''),
    nullif(left(trim(coalesce(p_utm_content, '')), 160), '')
  );
end;
$$;

revoke all on function public.track_analytics_event(
  text, uuid, uuid, text, text, text, text
) from public, anon, authenticated;
grant execute on function public.track_analytics_event(
  text, uuid, uuid, text, text, text, text
) to anon, authenticated;

-- L4
drop function if exists public.get_open_shifts();
create or replace function public.get_open_shifts(
  p_limit integer default 200,
  p_offset integer default 0
)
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
  shift_latitude double precision,
  shift_longitude double precision,
  shift_location_note text,
  shift_image_path text,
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
  business_marketplace_status text,
  is_managed_by_current_user boolean,
  remaining_slots integer
)
language sql
stable
security definer
set search_path = pg_catalog, public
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
    s.latitude,
    s.longitude,
    s.location_note,
    s.image_path,
    s.requirements,
    s.benefits,
    s.status,
    b.name,
    b.is_verified,
    b.address,
    b.category,
    case
      when vc.status = 'verified' then 'verified'
      when vc.status in ('pending','under_review','needs_info') then 'pending'
      else null
    end,
    avatar.storage_path,
    cover.storage_path,
    b.marketplace_status,
    exists (
      select 1
      from public.business_members own_business
      where own_business.business_id = s.business_id
        and own_business.user_id = auth.uid()
        and own_business.member_role in ('owner','manager')
    ),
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
  order by s.starts_at asc
  limit least(greatest(coalesce(p_limit, 200), 1), 200)
  offset least(greatest(coalesce(p_offset, 0), 0), 5000);
$$;

revoke all on function public.get_open_shifts(integer, integer) from public, anon, authenticated;
grant execute on function public.get_open_shifts(integer, integer) to anon, authenticated;

drop policy if exists "worker_media_insert_own" on storage.objects;
create policy "worker_media_insert_own"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'worker-media'
  and split_part(name, '/', 1) = 'workers'
  and split_part(name, '/', 2) = (select auth.uid())::text
  and split_part(name, '/', 3) = 'avatar'
  and public.has_active_media_upload_intent(
    'worker-media',
    name,
    'worker_avatar',
    (select auth.uid())
  )
);

drop policy if exists "worker_media_select_authorized" on storage.objects;
create policy "worker_media_select_authorized"
on storage.objects for select
to authenticated
using (
  bucket_id = 'worker-media'
  and split_part(name, '/', 1) = 'workers'
  and split_part(name, '/', 3) = 'avatar'
  and (
    split_part(name, '/', 2) = (select auth.uid())::text
    or public.can_business_read_worker_media(split_part(name, '/', 2)::uuid)
  )
);

drop policy if exists "worker_media_delete_own" on storage.objects;
create policy "worker_media_delete_own"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'worker-media'
  and split_part(name, '/', 1) = 'workers'
  and split_part(name, '/', 2) = (select auth.uid())::text
  and split_part(name, '/', 3) = 'avatar'
);
