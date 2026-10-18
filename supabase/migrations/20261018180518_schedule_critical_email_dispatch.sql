-- Scheduler is installed, but disabled until RESEND_API_KEY and verified
-- sender are configured. Avoid noisy 503 jobs or false "email delivered".
create table if not exists private.security_email_dispatch_configuration (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into private.security_email_dispatch_configuration(singleton,enabled)
values (true,false) on conflict(singleton) do nothing;
revoke all on private.security_email_dispatch_configuration from public,anon,authenticated;

create or replace function public.request_security_email_dispatch()
returns void
language plpgsql security definer set search_path=''
as $$
declare v_secret text;
begin
 if not coalesce((select enabled from private.security_email_dispatch_configuration where singleton),false) then
   return;
 end if;
 select decrypted_secret into v_secret
 from vault.decrypted_secrets
 where name='security_alert_dispatch_secret'
 order by created_at desc limit 1;
 if nullif(v_secret,'') is null then return; end if;
 perform net.http_post(
   url:='https://svzywsimibnedhamyhaq.supabase.co/functions/v1/security-email-alerts',
   headers:=jsonb_build_object('Content-Type','application/json','x-security-dispatch-secret',v_secret),
   body:='{}'::jsonb
 );
end;
$$;
revoke all on function public.request_security_email_dispatch() from public,anon,authenticated;

select cron.schedule(
 'dispatch-critical-security-emails','*/5 * * * *',
 'select public.request_security_email_dispatch();'
);
