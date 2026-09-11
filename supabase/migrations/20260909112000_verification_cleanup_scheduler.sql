create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

do $$
declare
  v_job_id bigint;
begin
  for v_job_id in
    select jobid
    from cron.job
    where jobname = 'cleanup-business-verification-evidence'
  loop
    perform cron.unschedule(v_job_id);
  end loop;

  perform cron.schedule(
    'cleanup-business-verification-evidence',
    '0 19 * * *',
    $job$
      select net.http_post(
        url := 'https://svzywsimibnedhamyhaq.supabase.co/functions/v1/cleanup-business-verification-evidence',
        headers := jsonb_build_object(
          'Authorization', 'Bearer ' || (
            select decrypted_secret
            from vault.decrypted_secrets
            where name = 'cleanup_scheduler_authorization'
            order by created_at desc
            limit 1
          ),
          'Content-Type', 'application/json',
          'x-cleanup-secret', (
            select decrypted_secret
            from vault.decrypted_secrets
            where name = 'cleanup_cron_secret'
            order by created_at desc
            limit 1
          )
        ),
        body := '{}'::jsonb
      );
    $job$
  );
end;
$$;
