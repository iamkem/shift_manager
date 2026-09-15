create or replace function public.get_my_account_summary()
returns table (
  display_name text,
  school text,
  completed_shifts integer,
  punctuality_rate numeric
)
language sql
security invoker
set search_path = public
as $$
  select
    u.display_name,
    wp.school,
    wp.completed_shifts,
    wp.punctuality_rate
  from public.users u
  join public.worker_profiles wp on wp.id = u.id
  where u.id = auth.uid();
$$;

revoke all on function public.get_my_account_summary() from public, anon;
grant execute on function public.get_my_account_summary() to authenticated;
