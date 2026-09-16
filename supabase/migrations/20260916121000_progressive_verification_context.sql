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
    'business_category', v_business.category,
    'business_description', v_business.description,
    'business_latitude', v_business.latitude,
    'business_longitude', v_business.longitude,
    'business_facebook_url', v_business.facebook_url,
    'business_website_url', v_business.website_url,
    'business_marketplace_status', v_business.marketplace_status,
    'account_email', v_account_email,
    'account_phone_masked', v_masked_phone,
    'account_phone_verified', (v_phone_confirmed_at is not null and nullif(v_account_phone, '') is not null),
    'latest_submission', v_submission,
    'evidence', v_evidence
  );
end;
$$;

revoke all on function public.get_business_verification_context(uuid) from public, anon, authenticated;
grant execute on function public.get_business_verification_context(uuid) to authenticated;
