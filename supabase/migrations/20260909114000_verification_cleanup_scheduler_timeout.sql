do $$
declare
  v_job_id bigint;
begin
  select jobid
  into v_job_id
  from cron.job
  where jobname = 'cleanup-business-verification-evidence'
  limit 1;

  if v_job_id is null then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_CLEANUP_JOB_NOT_FOUND';
  end if;

  perform cron.alter_job(
    v_job_id,
    command => $job$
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
        body := '{}'::jsonb,
        timeout_milliseconds := 20000
      );
    $job$
  );
end;
$$;
