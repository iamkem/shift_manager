-- Pin admin access to the already-trusted MFA factor used by the session.
-- This prevents a stolen AAL1 admin session from enrolling a new TOTP factor
-- and using that new factor to satisfy the admin AAL2 gate.

create table if not exists public.admin_trusted_mfa_factors (
  user_id uuid primary key references public.users(id) on delete cascade,
  factor_id uuid not null unique,
  pinned_at timestamptz not null default now()
);

alter table public.admin_trusted_mfa_factors enable row level security;
revoke all on table public.admin_trusted_mfa_factors from public, anon, authenticated;

insert into public.admin_trusted_mfa_factors (user_id, factor_id)
select
  u.id,
  (array_agg(f.id order by f.created_at))[1]
from public.users u
join auth.mfa_factors f
  on f.user_id = u.id
where u.role = 'admin'
  and f.status::text = 'verified'
  and f.factor_type::text = 'totp'
group by u.id
having count(*) = 1
on conflict (user_id) do nothing;

create or replace function public.is_trusted_admin_session()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (
    select 1
    from public.users u
    join public.admin_trusted_mfa_factors trusted
      on trusted.user_id = u.id
    join auth.mfa_factors factor
      on factor.id = trusted.factor_id
     and factor.user_id = u.id
    join auth.sessions session
      on session.id = nullif(auth.jwt() ->> 'session_id', '')::uuid
     and session.user_id = u.id
    where u.id = auth.uid()
      and u.role = 'admin'
      and factor.status::text = 'verified'
      and factor.factor_type::text = 'totp'
      and session.aal::text = 'aal2'
      and session.factor_id = trusted.factor_id
  );
$$;

revoke all on function public.is_trusted_admin_session()
from public, anon, authenticated;

create or replace function public.get_admin_context()
returns table (
  is_admin boolean,
  aal text,
  can_review_verification boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select
    exists (
      select 1
      from public.users u
      where u.id = auth.uid()
        and u.role = 'admin'
    ) as is_admin,
    coalesce(auth.jwt() ->> 'aal', 'aal1') as aal,
    public.is_trusted_admin_session() as can_review_verification;
$$;

create or replace function public.require_verification_admin_aal2()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not exists (
    select 1
    from public.users u
    where u.id = auth.uid()
      and u.role = 'admin'
  ) then
    raise exception using errcode = 'P0001', message = 'ADMIN_ACCESS_DENIED';
  end if;

  if coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2' then
    raise exception using errcode = 'P0001', message = 'ADMIN_MFA_REQUIRED';
  end if;

  if not public.is_trusted_admin_session() then
    raise exception using errcode = 'P0001', message = 'ADMIN_TRUSTED_MFA_REQUIRED';
  end if;
end;
$$;

revoke all on function public.require_verification_admin_aal2()
from public, anon, authenticated;

alter table public.security_alerts
  drop constraint if exists security_alerts_kind_check;

alter table public.security_alerts
  add constraint security_alerts_kind_check
  check (kind in (
    'account_creation_spike',
    'business_creation_spike',
    'shift_creation_spike',
    'single_account_business_spike',
    'single_account_shift_spike',
    'admin_mfa_anomaly'
  ));

create or replace function public.scan_admin_mfa_anomalies()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_admin public.users%rowtype;
  v_trusted_factor_id uuid;
  v_verified_count integer;
  v_untrusted_factor_id uuid;
  v_day_bucket text := to_char(now() at time zone 'UTC', 'YYYY-MM-DD');
begin
  for v_admin in
    select u.*
    from public.users u
    where u.role = 'admin'
  loop
    select trusted.factor_id
    into v_trusted_factor_id
    from public.admin_trusted_mfa_factors trusted
    where trusted.user_id = v_admin.id;

    select count(*)::integer
    into v_verified_count
    from auth.mfa_factors f
    where f.user_id = v_admin.id
      and f.status::text = 'verified'
      and f.factor_type::text = 'totp';

    if v_trusted_factor_id is null
      or not exists (
        select 1
        from auth.mfa_factors f
        where f.id = v_trusted_factor_id
          and f.user_id = v_admin.id
          and f.status::text = 'verified'
          and f.factor_type::text = 'totp'
      )
    then
      perform public.record_security_alert(
        'admin_mfa_anomaly',
        'critical',
        'admin_mfa_trusted_missing:' || v_admin.id::text || ':' || v_day_bucket,
        v_verified_count,
        1,
        5,
        v_admin.id,
        jsonb_build_object('reason', 'trusted_factor_missing_or_unverified'),
        'Cảnh báo: MFA quản trị thay đổi',
        'Phương thức MFA đã ghim cho tài khoản quản trị không còn hợp lệ. Hãy kiểm tra Auth ngay.'
      );
    end if;

    select f.id
    into v_untrusted_factor_id
    from auth.mfa_factors f
    where f.user_id = v_admin.id
      and f.status::text = 'verified'
      and f.factor_type::text = 'totp'
      and (v_trusted_factor_id is null or f.id <> v_trusted_factor_id)
    order by f.created_at desc
    limit 1;

    if v_untrusted_factor_id is not null then
      perform public.record_security_alert(
        'admin_mfa_anomaly',
        'critical',
        'admin_mfa_untrusted_factor:' || v_admin.id::text || ':' || v_untrusted_factor_id::text,
        v_verified_count,
        1,
        5,
        v_admin.id,
        jsonb_build_object('reason', 'additional_verified_totp'),
        'Cảnh báo: xuất hiện MFA quản trị lạ',
        'Tài khoản quản trị có thêm một TOTP đã xác minh không nằm trong danh sách tin cậy.'
      );
    end if;
  end loop;
end;
$$;

revoke all on function public.scan_admin_mfa_anomalies()
from public, anon, authenticated;

do $$
declare
  v_job_id bigint;
begin
  for v_job_id in
    select jobid
    from cron.job
    where jobname = 'scan-admin-mfa-anomalies'
  loop
    perform cron.unschedule(v_job_id);
  end loop;

  perform cron.schedule(
    'scan-admin-mfa-anomalies',
    '*/5 * * * *',
    $job$
      select public.scan_admin_mfa_anomalies();
    $job$
  );
end;
$$;
