-- Feedback/contact intake. Client users can submit but cannot read others' messages.
create table public.support_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  reply_email text not null,
  kind text not null check (kind in ('feedback', 'contact')),
  subject text not null check (char_length(subject) between 3 and 120 and subject = btrim(subject)),
  message text not null check (char_length(message) between 10 and 3000 and message = btrim(message)),
  created_at timestamptz not null default now()
);

create index support_requests_user_created_idx on public.support_requests (user_id, created_at desc);
create index support_requests_created_idx on public.support_requests (created_at desc);

alter table public.support_requests enable row level security;
revoke all on table public.support_requests from public, anon, authenticated;

create or replace function public.submit_support_request(
  p_kind text,
  p_subject text,
  p_message text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_email text;
  v_subject text := btrim(coalesce(p_subject, ''));
  v_message text := btrim(coalesce(p_message, ''));
  v_request_id uuid;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'SUPPORT_LOGIN_REQUIRED';
  end if;

  if p_kind is null or p_kind not in ('feedback', 'contact')
    or char_length(v_subject) not between 3 and 120
    or char_length(v_message) not between 10 and 3000 then
    raise exception using errcode = 'P0001', message = 'SUPPORT_INVALID';
  end if;

  select u.email into v_email from auth.users u where u.id = v_user_id;
  if coalesce(v_email, '') = '' then
    raise exception using errcode = 'P0001', message = 'SUPPORT_LOGIN_REQUIRED';
  end if;

  -- Serialize submissions for the same account so parallel requests cannot bypass the limit.
  perform pg_catalog.pg_advisory_xact_lock(60724, pg_catalog.hashtext(v_user_id::text));

  -- An authenticated account may send up to three requests per rolling hour.
  if (select count(*) from public.support_requests r
      where r.user_id = v_user_id and r.created_at > now() - interval '1 hour') >= 3 then
    raise exception using errcode = 'P0001', message = 'SUPPORT_RATE_LIMIT';
  end if;

  insert into public.support_requests (user_id, reply_email, kind, subject, message)
  values (v_user_id, v_email, p_kind, v_subject, v_message)
  returning id into v_request_id;

  return v_request_id;
end;
$$;

revoke all on function public.submit_support_request(text, text, text) from public, anon;
grant execute on function public.submit_support_request(text, text, text) to authenticated;
