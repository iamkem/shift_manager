create or replace function public.get_or_create_business_verification_case(
  p_business_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_case_id uuid;
  v_created boolean := false;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  perform public.require_verified_phone();

  if not exists (
    select 1
    from public.business_members bm
    where bm.business_id = p_business_id
      and bm.user_id = v_user_id
      and bm.member_role = 'owner'
  ) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_OWNER_REQUIRED';
  end if;

  insert into public.business_verification_cases (business_id)
  values (p_business_id)
  on conflict (business_id) do nothing
  returning id into v_case_id;

  if v_case_id is not null then
    v_created := true;
  else
    select c.id into v_case_id
    from public.business_verification_cases c
    where c.business_id = p_business_id;
  end if;

  if v_created then
    insert into public.business_verification_checks (case_id, check_key)
    values
      (v_case_id, 'business_exists'),
      (v_case_id, 'contact_identity'),
      (v_case_id, 'representation_right'),
      (v_case_id, 'location_exists');

    insert into public.business_verification_events (case_id, actor_id, event_type)
    values (v_case_id, v_user_id, 'case_created');
  end if;

  return v_case_id;
end;
$$;

create or replace function public.get_business_verification_context(
  p_business_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_case public.business_verification_cases%rowtype;
  v_business public.businesses%rowtype;
  v_submission jsonb;
  v_evidence jsonb;
  v_account_email text;
  v_account_phone text;
  v_phone_confirmed_at timestamptz;
  v_masked_phone text;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  if not exists (
    select 1
    from public.business_members bm
    where bm.business_id = p_business_id
      and bm.user_id = v_user_id
      and bm.member_role = 'owner'
  ) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_OWNER_REQUIRED';
  end if;

  select b.* into v_business
  from public.businesses b
  where b.id = p_business_id;

  if not found then
    raise exception using errcode = 'P0001', message = 'BUSINESS_NOT_FOUND';
  end if;

  select c.* into v_case
  from public.business_verification_cases c
  where c.business_id = p_business_id;

  if not found then
    return null;
  end if;

  select au.email, au.phone, au.phone_confirmed_at
  into v_account_email, v_account_phone, v_phone_confirmed_at
  from auth.users au
  where au.id = v_user_id;

  if nullif(v_account_phone, '') is not null and v_phone_confirmed_at is not null then
    v_masked_phone := left(v_account_phone, 4)
      || repeat('•', greatest(length(v_account_phone) - 6, 0))
      || right(v_account_phone, 2);
  end if;

  if v_case.current_submission_id is not null then
    select jsonb_build_object(
      'id', s.id,
      'legal_name', s.legal_name,
      'organization_type', s.organization_type,
      'registration_id', s.registration_id,
      'operating_address', s.operating_address,
      'google_maps_url', s.google_maps_url,
      'website_url', s.website_url,
      'facebook_url', s.facebook_url,
      'representative_relationship', s.representative_relationship,
      'authority_proof_methods', s.authority_proof_methods,
      'explanation', s.explanation,
      'submitted_at', s.submitted_at
    )
    into v_submission
    from public.business_verification_submissions s
    where s.id = v_case.current_submission_id;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', e.id,
        'kind', e.kind,
        'storage_path', e.storage_path,
        'created_at', e.created_at,
        'deleted_at', e.deleted_at,
        'submitted', exists (
          select 1
          from public.business_verification_submission_evidence se
          where se.evidence_id = e.id
        )
      )
      order by e.created_at asc
    ),
    '[]'::jsonb
  )
  into v_evidence
  from public.business_verification_evidence e
  where e.case_id = v_case.id;

  return jsonb_build_object(
    'case_id', v_case.id,
    'status', v_case.status,
    'current_submission_id', v_case.current_submission_id,
    'decision_note', v_case.decision_note,
    'business_id', v_business.id,
    'business_name', v_business.name,
    'business_address', v_business.address,
    'contact_name', v_business.contact_name,
    'contact_phone', v_business.contact_phone,
    'account_email', v_account_email,
    'account_phone_masked', v_masked_phone,
    'account_phone_verified', (v_phone_confirmed_at is not null and nullif(v_account_phone, '') is not null),
    'latest_submission', v_submission,
    'evidence', v_evidence
  );
end;
$$;

create or replace function public.prepare_business_verification_evidence(
  p_business_id uuid,
  p_kind text,
  p_extension text
)
returns table (
  evidence_id uuid,
  storage_path text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_case_id uuid;
  v_case_status text;
  v_kind text := lower(trim(coalesce(p_kind, '')));
  v_extension text := lower(trim(coalesce(p_extension, '')));
  v_evidence_id uuid := gen_random_uuid();
  v_object_id uuid := gen_random_uuid();
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  perform public.require_verified_phone();

  if not exists (
    select 1
    from public.business_members bm
    where bm.business_id = p_business_id
      and bm.user_id = v_user_id
      and bm.member_role = 'owner'
  ) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_OWNER_REQUIRED';
  end if;

  if v_kind not in ('business_registration','hiring_authority','location','identity','other') then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_EVIDENCE_KIND_INVALID';
  end if;

  if v_extension not in ('pdf','jpg','png') then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_EVIDENCE_FILE_INVALID';
  end if;

  v_case_id := public.get_or_create_business_verification_case(p_business_id);

  select c.status into v_case_status
  from public.business_verification_cases c
  where c.id = v_case_id
  for update;

  if v_case_status not in ('draft','needs_info','rejected') then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_CASE_NOT_EDITABLE';
  end if;

  if v_kind = 'identity' and v_case_status <> 'needs_info' then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_IDENTITY_NOT_REQUESTED';
  end if;

  storage_path := p_business_id::text || '/' || v_case_id::text || '/' || v_object_id::text || '.' || v_extension;
  evidence_id := v_evidence_id;

  insert into public.business_verification_evidence (
    id,
    case_id,
    kind,
    storage_path,
    is_sensitive_identity,
    uploaded_by,
    delete_after
  ) values (
    v_evidence_id,
    v_case_id,
    v_kind,
    storage_path,
    v_kind = 'identity',
    v_user_id,
    now() + interval '7 days'
  );

  return next;
end;
$$;

create or replace function public.mark_business_verification_evidence_deleted(
  p_evidence_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_evidence public.business_verification_evidence%rowtype;
  v_business_id uuid;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  perform public.require_verified_phone();

  select e.*
  into v_evidence
  from public.business_verification_evidence e
  where e.id = p_evidence_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_EVIDENCE_NOT_FOUND';
  end if;

  select c.business_id
  into v_business_id
  from public.business_verification_cases c
  where c.id = v_evidence.case_id;

  if not exists (
    select 1
    from public.business_members bm
    where bm.business_id = v_business_id
      and bm.user_id = v_user_id
      and bm.member_role = 'owner'
  ) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_OWNER_REQUIRED';
  end if;

  if exists (
    select 1
    from public.business_verification_submission_evidence se
    where se.evidence_id = p_evidence_id
  ) then
    raise exception using errcode = 'P0001', message = 'EVIDENCE_ALREADY_SUBMITTED';
  end if;

  if exists (
    select 1
    from storage.objects o
    where o.bucket_id = 'business-verification'
      and o.name = v_evidence.storage_path
  ) then
    raise exception using errcode = 'P0001', message = 'EVIDENCE_FILE_STILL_PRESENT';
  end if;

  update public.business_verification_evidence
  set deleted_at = now(), delete_after = null
  where id = p_evidence_id;
end;
$$;

create or replace function public.submit_business_verification(
  p_business_id uuid,
  p_legal_name text,
  p_organization_type text,
  p_registration_id text,
  p_operating_address text,
  p_google_maps_url text,
  p_website_url text,
  p_facebook_url text,
  p_representative_relationship text,
  p_authority_proof_methods text[],
  p_explanation text,
  p_evidence_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_case_id uuid;
  v_case_status text;
  v_submission_id uuid;
  v_requested_evidence_count integer;
  v_valid_evidence_count integer;
  v_evidence_ids uuid[] := coalesce(p_evidence_ids, array[]::uuid[]);
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  perform public.require_verified_phone();

  if not exists (
    select 1
    from public.business_members bm
    where bm.business_id = p_business_id
      and bm.user_id = v_user_id
      and bm.member_role = 'owner'
  ) then
    raise exception using errcode = 'P0001', message = 'BUSINESS_OWNER_REQUIRED';
  end if;

  if nullif(trim(coalesce(p_legal_name, '')), '') is null then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_LEGAL_NAME_REQUIRED';
  end if;

  if coalesce(p_organization_type, '') not in ('company','household_business','other') then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_ORGANIZATION_TYPE_REQUIRED';
  end if;

  if nullif(trim(coalesce(p_operating_address, '')), '') is null then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_ADDRESS_REQUIRED';
  end if;

  if coalesce(p_representative_relationship, '') not in ('owner','legal_representative','authorized_manager') then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_REPRESENTATIVE_REQUIRED';
  end if;

  if coalesce(cardinality(p_authority_proof_methods), 0) = 0
    or not (p_authority_proof_methods <@ array[
      'registered_owner',
      'official_contact_confirmation',
      'business_domain_email',
      'written_authorization',
      'other'
    ]::text[]) then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_AUTHORITY_PROOF_REQUIRED';
  end if;

  v_case_id := public.get_or_create_business_verification_case(p_business_id);

  select c.status into v_case_status
  from public.business_verification_cases c
  where c.id = v_case_id
  for update;

  if v_case_status not in ('draft','needs_info','rejected') then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_CASE_NOT_EDITABLE';
  end if;

  select count(distinct x.id)::integer
  into v_requested_evidence_count
  from unnest(v_evidence_ids) as x(id);

  select count(*)::integer
  into v_valid_evidence_count
  from public.business_verification_evidence e
  where e.case_id = v_case_id
    and e.id = any(v_evidence_ids)
    and e.deleted_at is null
    and exists (
      select 1
      from storage.objects o
      where o.bucket_id = 'business-verification'
        and o.name = e.storage_path
    );

  if v_valid_evidence_count <> v_requested_evidence_count then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_EVIDENCE_INVALID';
  end if;

  insert into public.business_verification_submissions (
    case_id,
    legal_name,
    organization_type,
    registration_id,
    operating_address,
    google_maps_url,
    website_url,
    facebook_url,
    representative_relationship,
    authority_proof_methods,
    explanation,
    submitted_by
  ) values (
    v_case_id,
    trim(p_legal_name),
    p_organization_type,
    nullif(trim(coalesce(p_registration_id, '')), ''),
    trim(p_operating_address),
    nullif(trim(coalesce(p_google_maps_url, '')), ''),
    nullif(trim(coalesce(p_website_url, '')), ''),
    nullif(trim(coalesce(p_facebook_url, '')), ''),
    p_representative_relationship,
    p_authority_proof_methods,
    nullif(trim(coalesce(p_explanation, '')), ''),
    v_user_id
  )
  returning id into v_submission_id;

  insert into public.business_verification_submission_evidence (submission_id, evidence_id)
  select v_submission_id, x.id
  from (
    select distinct unnest(v_evidence_ids) as id
  ) x;

  update public.business_verification_evidence
  set delete_after = null
  where case_id = v_case_id
    and id = any(v_evidence_ids);

  insert into public.business_verification_checks (
    case_id,
    check_key,
    status,
    submission_id,
    checked_by,
    checked_at,
    evidence_note,
    updated_at
  )
  values
    (v_case_id, 'business_exists', 'pending', v_submission_id, null, null, null, now()),
    (v_case_id, 'contact_identity', 'pending', v_submission_id, null, null, null, now()),
    (v_case_id, 'representation_right', 'pending', v_submission_id, null, null, null, now()),
    (v_case_id, 'location_exists', 'pending', v_submission_id, null, null, null, now())
  on conflict (case_id, check_key) do update
  set status = 'pending',
      submission_id = excluded.submission_id,
      checked_by = null,
      checked_at = null,
      evidence_note = null,
      updated_at = now();

  update public.business_verification_cases
  set status = 'pending',
      current_submission_id = v_submission_id,
      decision_note = null,
      updated_at = now()
  where id = v_case_id;

  insert into public.business_verification_events (
    case_id,
    actor_id,
    event_type,
    payload
  ) values (
    v_case_id,
    v_user_id,
    'submission_created',
    jsonb_build_object('submission_id', v_submission_id)
  );

  return v_submission_id;
end;
$$;

revoke all on function public.get_or_create_business_verification_case(uuid)
  from public, anon, authenticated;
revoke all on function public.get_business_verification_context(uuid)
  from public, anon, authenticated;
revoke all on function public.prepare_business_verification_evidence(uuid, text, text)
  from public, anon, authenticated;
revoke all on function public.mark_business_verification_evidence_deleted(uuid)
  from public, anon, authenticated;
revoke all on function public.submit_business_verification(
  uuid, text, text, text, text, text, text, text, text, text[], text, uuid[]
) from public, anon, authenticated;

grant execute on function public.get_or_create_business_verification_case(uuid) to authenticated;
grant execute on function public.get_business_verification_context(uuid) to authenticated;
grant execute on function public.prepare_business_verification_evidence(uuid, text, text) to authenticated;
grant execute on function public.mark_business_verification_evidence_deleted(uuid) to authenticated;
grant execute on function public.submit_business_verification(
  uuid, text, text, text, text, text, text, text, text, text[], text, uuid[]
) to authenticated;
