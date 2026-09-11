create or replace function public.get_admin_context()
returns table (
  is_admin boolean,
  aal text,
  can_review_verification boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select
    exists (
      select 1
      from public.users u
      where u.id = auth.uid()
        and u.role = 'admin'
    ) as is_admin,
    coalesce(auth.jwt() ->> 'aal', 'aal1') as aal,
    (
      exists (
        select 1
        from public.users u
        where u.id = auth.uid()
          and u.role = 'admin'
      )
      and coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    ) as can_review_verification;
$$;

create or replace function public.require_verification_admin_aal2()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not exists (
    select 1
    from public.users u
    where u.id = auth.uid()
      and u.role = 'admin'
  ) then
    raise exception using errcode = 'P0001', message = 'ADMIN_ACCESS_DENIED';
  end if;

  if coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2' then
    raise exception using errcode = 'P0001', message = 'ADMIN_MFA_REQUIRED';
  end if;
end;
$$;

create or replace function public.get_admin_business_verification_cases()
returns table (
  case_id uuid,
  business_id uuid,
  business_name text,
  business_address text,
  case_status text,
  latest_submitted_at timestamptz,
  owner_display_name text,
  owner_phone_verified boolean,
  open_report_count integer,
  has_open_deposit_report boolean,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.require_verification_admin_aal2();

  return query
  select
    c.id as case_id,
    c.business_id,
    b.name as business_name,
    b.address as business_address,
    c.status as case_status,
    latest_submission.submitted_at as latest_submitted_at,
    coalesce(owner_user.display_name, 'Chủ nơi làm việc') as owner_display_name,
    coalesce(owner_auth.phone_confirmed_at is not null and nullif(owner_auth.phone, '') is not null, false) as owner_phone_verified,
    (
      select count(*)::integer
      from public.reports r
      join public.shift_bookings sb on sb.id = r.booking_id
      join public.shifts s on s.id = sb.shift_id
      where s.business_id = c.business_id
        and r.target_type = 'business'
        and r.status = 'open'
    ) as open_report_count,
    exists (
      select 1
      from public.reports r
      join public.shift_bookings sb on sb.id = r.booking_id
      join public.shifts s on s.id = sb.shift_id
      where s.business_id = c.business_id
        and r.target_type = 'business'
        and r.status = 'open'
        and r.category = 'deposit_request'
    ) as has_open_deposit_report,
    c.created_at,
    c.updated_at
  from public.business_verification_cases c
  join public.businesses b on b.id = c.business_id
  left join lateral (
    select s.submitted_at
    from public.business_verification_submissions s
    where s.case_id = c.id
    order by s.submitted_at desc
    limit 1
  ) latest_submission on true
  left join lateral (
    select bm.user_id
    from public.business_members bm
    where bm.business_id = c.business_id
      and bm.member_role = 'owner'
    order by bm.created_at asc
    limit 1
  ) owner_member on true
  left join public.users owner_user on owner_user.id = owner_member.user_id
  left join auth.users owner_auth on owner_auth.id = owner_member.user_id
  order by
    case c.status
      when 'pending' then 1
      when 'under_review' then 2
      when 'needs_info' then 3
      when 'draft' then 4
      when 'verified' then 5
      when 'revoked' then 6
      else 7
    end,
    c.updated_at desc;
end;
$$;

create or replace function public.get_admin_business_verification_case(
  p_case_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_case public.business_verification_cases%rowtype;
  v_business public.businesses%rowtype;
  v_owner_id uuid;
  v_owner_display_name text;
  v_owner_email text;
  v_owner_phone text;
  v_owner_phone_confirmed_at timestamptz;
  v_owner_phone_masked text;
  v_submissions jsonb;
  v_evidence jsonb;
  v_checks jsonb;
  v_flags jsonb;
  v_events jsonb;
  v_reports jsonb;
begin
  perform public.require_verification_admin_aal2();

  select c.*
  into v_case
  from public.business_verification_cases c
  where c.id = p_case_id;

  if not found then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_CASE_NOT_FOUND';
  end if;

  select b.*
  into v_business
  from public.businesses b
  where b.id = v_case.business_id;

  select bm.user_id, u.display_name, au.email, au.phone, au.phone_confirmed_at
  into v_owner_id, v_owner_display_name, v_owner_email, v_owner_phone, v_owner_phone_confirmed_at
  from public.business_members bm
  join public.users u on u.id = bm.user_id
  left join auth.users au on au.id = bm.user_id
  where bm.business_id = v_case.business_id
    and bm.member_role = 'owner'
  order by bm.created_at asc
  limit 1;

  if nullif(v_owner_phone, '') is not null and v_owner_phone_confirmed_at is not null then
    v_owner_phone_masked := left(v_owner_phone, 4)
      || repeat('•', greatest(length(v_owner_phone) - 6, 0))
      || right(v_owner_phone, 2);
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', s.id,
      'legalName', s.legal_name,
      'organizationType', s.organization_type,
      'registrationId', s.registration_id,
      'operatingAddress', s.operating_address,
      'googleMapsUrl', s.google_maps_url,
      'websiteUrl', s.website_url,
      'facebookUrl', s.facebook_url,
      'representativeRelationship', s.representative_relationship,
      'authorityProofMethods', s.authority_proof_methods,
      'explanation', s.explanation,
      'submittedBy', s.submitted_by,
      'submittedAt', s.submitted_at
    ) order by s.submitted_at desc
  ), '[]'::jsonb)
  into v_submissions
  from public.business_verification_submissions s
  where s.case_id = v_case.id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', e.id,
      'kind', e.kind,
      'storagePath', e.storage_path,
      'isSensitiveIdentity', e.is_sensitive_identity,
      'createdAt', e.created_at,
      'deleteAfter', e.delete_after,
      'deletedAt', e.deleted_at,
      'preservationHold', e.preservation_hold,
      'submissionIds', coalesce((
        select jsonb_agg(se.submission_id order by se.submission_id)
        from public.business_verification_submission_evidence se
        where se.evidence_id = e.id
      ), '[]'::jsonb)
    ) order by e.created_at asc
  ), '[]'::jsonb)
  into v_evidence
  from public.business_verification_evidence e
  where e.case_id = v_case.id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'checkKey', vc.check_key,
      'status', vc.status,
      'submissionId', vc.submission_id,
      'evidenceNote', vc.evidence_note,
      'reviewerName', reviewer.display_name,
      'checkedAt', vc.checked_at
    ) order by vc.check_key
  ), '[]'::jsonb)
  into v_checks
  from public.business_verification_checks vc
  left join public.users reviewer on reviewer.id = vc.checked_by
  where vc.case_id = v_case.id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', f.id,
      'flagType', f.flag_type,
      'severity', f.severity,
      'status', f.status,
      'note', f.note,
      'createdByName', creator.display_name,
      'createdAt', f.created_at,
      'resolvedByName', resolver.display_name,
      'resolvedNote', f.resolved_note,
      'resolvedAt', f.resolved_at
    ) order by f.created_at desc
  ), '[]'::jsonb)
  into v_flags
  from public.business_verification_flags f
  left join public.users creator on creator.id = f.created_by
  left join public.users resolver on resolver.id = f.resolved_by
  where f.case_id = v_case.id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', ev.id,
      'eventType', ev.event_type,
      'actorDisplayName', actor.display_name,
      'payload', ev.payload,
      'createdAt', ev.created_at
    ) order by ev.created_at desc
  ), '[]'::jsonb)
  into v_events
  from public.business_verification_events ev
  left join public.users actor on actor.id = ev.actor_id
  where ev.case_id = v_case.id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', r.id,
      'bookingId', r.booking_id,
      'shiftTitle', s.title,
      'bookingStatus', sb.status,
      'reporterDisplayName', reporter.display_name,
      'category', r.category,
      'details', r.details,
      'status', r.status,
      'createdAt', r.created_at
    ) order by r.created_at desc
  ), '[]'::jsonb)
  into v_reports
  from public.reports r
  join public.shift_bookings sb on sb.id = r.booking_id
  join public.shifts s on s.id = sb.shift_id
  left join public.users reporter on reporter.id = r.reporter_id
  where s.business_id = v_case.business_id
    and r.target_type = 'business';

  return jsonb_build_object(
    'case', jsonb_build_object(
      'id', v_case.id,
      'businessId', v_case.business_id,
      'status', v_case.status,
      'currentSubmissionId', v_case.current_submission_id,
      'decisionNote', v_case.decision_note,
      'verifiedAt', v_case.verified_at,
      'verifiedBy', v_case.verified_by,
      'createdAt', v_case.created_at,
      'updatedAt', v_case.updated_at
    ),
    'business', jsonb_build_object(
      'id', v_business.id,
      'name', v_business.name,
      'address', v_business.address,
      'contactName', v_business.contact_name,
      'contactPhone', v_business.contact_phone
    ),
    'owner', jsonb_build_object(
      'id', v_owner_id,
      'displayName', v_owner_display_name,
      'email', v_owner_email,
      'phoneMasked', v_owner_phone_masked,
      'phoneVerified', (v_owner_phone_confirmed_at is not null and nullif(v_owner_phone, '') is not null)
    ),
    'submissions', v_submissions,
    'evidence', v_evidence,
    'checks', v_checks,
    'flags', v_flags,
    'events', v_events,
    'reports', v_reports
  );
end;
$$;

drop policy if exists "business verification admin aal2 read evidence" on storage.objects;
create policy "business verification admin aal2 read evidence"
on storage.objects for select
to authenticated
using (
  bucket_id = 'business-verification'
  and exists (
    select 1
    from public.users u
    where u.id = auth.uid()
      and u.role = 'admin'
  )
  and coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
);

revoke all on function public.get_admin_context() from public, anon, authenticated;
revoke all on function public.require_verification_admin_aal2() from public, anon, authenticated;
revoke all on function public.get_admin_business_verification_cases() from public, anon, authenticated;
revoke all on function public.get_admin_business_verification_case(uuid) from public, anon, authenticated;

grant execute on function public.get_admin_context() to authenticated;
grant execute on function public.get_admin_business_verification_cases() to authenticated;
grant execute on function public.get_admin_business_verification_case(uuid) to authenticated;
