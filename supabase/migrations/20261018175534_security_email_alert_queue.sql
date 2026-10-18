-- Durable critical-incident email outbox; never call a third-party email API
-- inside a transaction that writes security alerts.
create table if not exists private.security_email_outbox (
  id uuid primary key default gen_random_uuid(),
  alert_id uuid not null references public.security_alerts(id) on delete cascade,
  admin_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','processing','sent','failed')),
  attempts integer not null default 0,
  locked_at timestamptz,
  sent_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  unique(alert_id,admin_id)
);
create index if not exists security_email_outbox_pending
 on private.security_email_outbox(status,created_at)
 where status in ('pending','processing');
revoke all on private.security_email_outbox from public,anon,authenticated;

create or replace function private.enqueue_critical_security_email()
returns trigger
language plpgsql security definer set search_path=''
as $$
begin
 if new.severity='critical' then
   insert into private.security_email_outbox(alert_id,admin_id)
   select new.id,u.id from public.users u where u.role='admin'
   on conflict(alert_id,admin_id) do nothing;
 end if;
 return new;
end;
$$;
revoke all on function private.enqueue_critical_security_email() from public,anon,authenticated;
drop trigger if exists enqueue_critical_security_email on public.security_alerts;
create trigger enqueue_critical_security_email
after insert on public.security_alerts
for each row execute function private.enqueue_critical_security_email();

create or replace function public.claim_security_email_deliveries(p_limit integer default 5)
returns table(delivery_id uuid,recipient text,alert_kind text,observed_count integer,occurred_at timestamptz)
language plpgsql security definer set search_path=''
as $$
begin
 return query
 with selected as (
  select o.id from private.security_email_outbox o
  where (o.status='pending' or (o.status='processing' and o.locked_at<now()-interval '5 minutes'))
    and o.attempts<4
  order by o.created_at
  for update skip locked
  limit least(greatest(coalesce(p_limit,5),1),10)
 ), claimed as (
  update private.security_email_outbox o
  set status='processing',attempts=o.attempts+1,locked_at=now()
  from selected s where s.id=o.id
  returning o.id,o.alert_id,o.admin_id
 )
 select c.id,au.email::text,sa.kind::text,sa.observed_count,sa.created_at
 from claimed c
 join auth.users au on au.id=c.admin_id
 join public.security_alerts sa on sa.id=c.alert_id
 where nullif(au.email,'') is not null;
end;
$$;
revoke all on function public.claim_security_email_deliveries(integer) from public,anon,authenticated;
grant execute on function public.claim_security_email_deliveries(integer) to service_role;

create or replace function public.finish_security_email_delivery(p_delivery_id uuid,p_success boolean,p_error text default null)
returns void language plpgsql security definer set search_path=''
as $$
begin
 update private.security_email_outbox o
 set status=case when p_success then 'sent' when o.attempts>=4 then 'failed' else 'pending' end,
     sent_at=case when p_success then now() else null end,
     locked_at=null,
     last_error=case when p_success then null else left(coalesce(p_error,'unknown'),300) end
 where o.id=p_delivery_id and o.status='processing';
end;
$$;
revoke all on function public.finish_security_email_delivery(uuid,boolean,text)
 from public,anon,authenticated;
grant execute on function public.finish_security_email_delivery(uuid,boolean,text)
 to service_role;
