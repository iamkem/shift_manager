create table public.business_verification_cases (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null unique references public.businesses(id) on delete cascade,
  status text not null default 'draft'
    check (status in ('draft','pending','needs_info','verified','under_review','revoked','rejected')),
  current_submission_id uuid,
  reviewed_by uuid references public.users(id) on delete set null,
  verified_at timestamptz,
  verified_by uuid references public.users(id) on delete set null,
  decision_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.business_verification_submissions (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.business_verification_cases(id) on delete cascade,
  legal_name text not null,
  organization_type text not null
    check (organization_type in ('company','household_business','other')),
  registration_id text,
  operating_address text not null,
  google_maps_url text,
  website_url text,
  facebook_url text,
  representative_relationship text not null
    check (representative_relationship in ('owner','legal_representative','authorized_manager')),
  authority_proof_methods text[] not null
    check (
      cardinality(authority_proof_methods) > 0
      and authority_proof_methods <@ array[
        'registered_owner',
        'official_contact_confirmation',
        'business_domain_email',
        'written_authorization',
        'other'
      ]::text[]
    ),
  explanation text,
  submitted_by uuid references public.users(id) on delete set null,
  submitted_at timestamptz not null default now()
);

alter table public.business_verification_cases
  add constraint business_verification_cases_current_submission_fkey
  foreign key (current_submission_id)
  references public.business_verification_submissions(id)
  on delete set null;

create table public.business_verification_evidence (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.business_verification_cases(id) on delete cascade,
  kind text not null
    check (kind in ('business_registration','hiring_authority','location','identity','other')),
  storage_path text not null unique,
  is_sensitive_identity boolean not null default false,
  uploaded_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  delete_after timestamptz,
  preservation_hold boolean not null default false,
  deleted_at timestamptz
);

create table public.business_verification_submission_evidence (
  submission_id uuid not null references public.business_verification_submissions(id) on delete cascade,
  evidence_id uuid not null references public.business_verification_evidence(id) on delete cascade,
  primary key (submission_id, evidence_id)
);

create table public.business_verification_checks (
  case_id uuid not null references public.business_verification_cases(id) on delete cascade,
  check_key text not null
    check (check_key in ('business_exists','contact_identity','representation_right','location_exists')),
  status text not null default 'pending'
    check (status in ('pending','pass','fail')),
  submission_id uuid references public.business_verification_submissions(id) on delete set null,
  checked_by uuid references public.users(id) on delete set null,
  checked_at timestamptz,
  evidence_note text,
  updated_at timestamptz not null default now(),
  primary key (case_id, check_key)
);

create table public.business_verification_flags (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.business_verification_cases(id) on delete cascade,
  flag_type text not null
    check (flag_type in ('identity_mismatch','representation_unclear','location_mismatch','suspicious_document','deposit_request','brand_impersonation','duplicate_business_claim','other')),
  severity text not null check (severity in ('warning','critical')),
  status text not null default 'open' check (status in ('open','resolved')),
  note text not null,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  resolved_by uuid references public.users(id) on delete set null,
  resolved_note text,
  resolved_at timestamptz
);

create table public.business_verification_events (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.business_verification_cases(id) on delete cascade,
  actor_id uuid references public.users(id) on delete set null,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index business_verification_cases_status_updated_idx
  on public.business_verification_cases (status, updated_at desc);

create index business_verification_submissions_case_submitted_idx
  on public.business_verification_submissions (case_id, submitted_at desc);

create index business_verification_events_case_created_idx
  on public.business_verification_events (case_id, created_at);

create index business_verification_flags_case_status_severity_idx
  on public.business_verification_flags (case_id, status, severity);

create index business_verification_evidence_due_idx
  on public.business_verification_evidence (delete_after)
  where deleted_at is null and preservation_hold = false and delete_after is not null;

alter table public.business_verification_cases enable row level security;
alter table public.business_verification_submissions enable row level security;
alter table public.business_verification_evidence enable row level security;
alter table public.business_verification_submission_evidence enable row level security;
alter table public.business_verification_checks enable row level security;
alter table public.business_verification_flags enable row level security;
alter table public.business_verification_events enable row level security;

revoke all on table public.business_verification_cases from public, anon, authenticated;
revoke all on table public.business_verification_submissions from public, anon, authenticated;
revoke all on table public.business_verification_evidence from public, anon, authenticated;
revoke all on table public.business_verification_submission_evidence from public, anon, authenticated;
revoke all on table public.business_verification_checks from public, anon, authenticated;
revoke all on table public.business_verification_flags from public, anon, authenticated;
revoke all on table public.business_verification_events from public, anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'business-verification',
  'business-verification',
  false,
  10485760,
  array['application/pdf','image/jpeg','image/png']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.can_owner_access_verification_storage_object(
  p_storage_path text,
  p_require_unsubmitted boolean default false
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.business_verification_evidence e
    join public.business_verification_cases c on c.id = e.case_id
    join public.business_members bm on bm.business_id = c.business_id
    where e.storage_path = p_storage_path
      and e.uploaded_by = auth.uid()
      and e.deleted_at is null
      and bm.user_id = auth.uid()
      and bm.member_role = 'owner'
      and (
        not p_require_unsubmitted
        or not exists (
          select 1
          from public.business_verification_submission_evidence se
          where se.evidence_id = e.id
        )
      )
  );
$$;

revoke all on function public.can_owner_access_verification_storage_object(text, boolean)
  from public, anon, authenticated;
grant execute on function public.can_owner_access_verification_storage_object(text, boolean)
  to authenticated;

create policy "business verification owner insert evidence"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'business-verification'
  and public.can_owner_access_verification_storage_object(name, false)
);

create policy "business verification owner read evidence"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'business-verification'
  and public.can_owner_access_verification_storage_object(name, false)
);

create policy "business verification owner delete unsubmitted evidence"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'business-verification'
  and public.can_owner_access_verification_storage_object(name, true)
);
