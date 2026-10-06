-- Tighten the remaining admin-facing surfaces.
-- Admin access requires DB role + AAL2 + exactly the pinned verified MFA factor.
-- Analytics admin uses the same gate, and client-side direct updates to public.users are removed.

create or replace function public.is_trusted_admin_session()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select
    coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    and exists (
      select 1
      from public.users u
      join public.admin_trusted_mfa_factors trusted
        on trusted.user_id = u.id
      join auth.mfa_factors factor
        on factor.id = trusted.factor_id
       and factor.user_id = u.id
      where u.id = auth.uid()
        and u.role = 'admin'
        and factor.status::text = 'verified'
        and factor.factor_type::text = 'totp'
        and (
          select count(*)
          from auth.mfa_factors verified_factor
          where verified_factor.user_id = u.id
            and verified_factor.status::text = 'verified'
        ) = 1
    );
$$;

revoke all on function public.is_trusted_admin_session()
from public, anon, authenticated;

create or replace function public.require_analytics_admin()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.require_verification_admin_aal2();
end;
$$;

revoke all on function public.require_analytics_admin()
from public, anon, authenticated;

drop policy if exists "users_update_self" on public.users;
revoke update on table public.users from authenticated;
revoke update (display_name) on table public.users from authenticated;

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
  v_untrusted_factor_type text;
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
      and f.status::text = 'verified';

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

    select f.id, f.factor_type::text
    into v_untrusted_factor_id, v_untrusted_factor_type
    from auth.mfa_factors f
    where f.user_id = v_admin.id
      and f.status::text = 'verified'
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
        jsonb_build_object(
          'reason', 'additional_verified_factor',
          'factor_type', v_untrusted_factor_type
        ),
        'Cảnh báo: xuất hiện MFA quản trị lạ',
        'Tài khoản quản trị có thêm một phương thức MFA đã xác minh không nằm trong danh sách tin cậy.'
      );
    end if;
  end loop;
end;
$$;

revoke all on function public.scan_admin_mfa_anomalies()
from public, anon, authenticated;
