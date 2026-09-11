create or replace function public.set_business_verification_check(
  p_case_id uuid,
  p_check_key text,
  p_status text,
  p_evidence_note text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_case public.business_verification_cases%rowtype;
  v_old_status text;
begin
  perform public.require_verification_admin_aal2();

  if p_check_key not in ('business_exists','contact_identity','representation_right','location_exists') then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_CHECK_INVALID';
  end if;
  if p_status not in ('pass','fail') then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_CHECK_STATUS_INVALID';
  end if;
  if nullif(trim(coalesce(p_evidence_note, '')), '') is null then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_CHECK_NOTE_REQUIRED';
  end if;

  select c.* into v_case
  from public.business_verification_cases c
  where c.id = p_case_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_CASE_NOT_FOUND';
  end if;
  if v_case.current_submission_id is null then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_SUBMISSION_REQUIRED';
  end if;
  if v_case.status not in ('pending','under_review') then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_REVIEW_NOT_EDITABLE';
  end if;

  select vc.status into v_old_status
  from public.business_verification_checks vc
  where vc.case_id = p_case_id
    and vc.check_key = p_check_key;

  update public.business_verification_checks
  set status = p_status,
      submission_id = v_case.current_submission_id,
      checked_by = auth.uid(),
      checked_at = now(),
      evidence_note = trim(p_evidence_note),
      updated_at = now()
  where case_id = p_case_id
    and check_key = p_check_key;

  if not found then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_CHECK_INVALID';
  end if;

  insert into public.business_verification_events(case_id, actor_id, event_type, payload)
  values (
    p_case_id,
    auth.uid(),
    'check_updated',
    jsonb_build_object('checkKey', p_check_key, 'oldStatus', v_old_status, 'newStatus', p_status)
  );
end;
$$;

create or replace function public.create_business_verification_flag(
  p_case_id uuid,
  p_flag_type text,
  p_severity text,
  p_note text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_flag_id uuid;
begin
  perform public.require_verification_admin_aal2();

  if not exists (select 1 from public.business_verification_cases c where c.id = p_case_id) then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_CASE_NOT_FOUND';
  end if;
  if p_flag_type not in ('identity_mismatch','representation_unclear','location_mismatch','suspicious_document','deposit_request','brand_impersonation','duplicate_business_claim','other') then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_FLAG_INVALID';
  end if;
  if p_severity not in ('warning','critical') then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_FLAG_SEVERITY_INVALID';
  end if;
  if nullif(trim(coalesce(p_note, '')), '') is null then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_FLAG_NOTE_REQUIRED';
  end if;

  insert into public.business_verification_flags(case_id, flag_type, severity, note, created_by)
  values (p_case_id, p_flag_type, p_severity, trim(p_note), auth.uid())
  returning id into v_flag_id;

  insert into public.business_verification_events(case_id, actor_id, event_type, payload)
  values (
    p_case_id,
    auth.uid(),
    'flag_created',
    jsonb_build_object('flagId', v_flag_id, 'flagType', p_flag_type, 'severity', p_severity)
  );

  return v_flag_id;
end;
$$;

create or replace function public.resolve_business_verification_flag(
  p_flag_id uuid,
  p_note text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_flag public.business_verification_flags%rowtype;
begin
  perform public.require_verification_admin_aal2();

  if nullif(trim(coalesce(p_note, '')), '') is null then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_FLAG_NOTE_REQUIRED';
  end if;

  select f.* into v_flag
  from public.business_verification_flags f
  where f.id = p_flag_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_FLAG_NOT_FOUND';
  end if;
  if v_flag.status = 'resolved' then
    return;
  end if;

  update public.business_verification_flags
  set status = 'resolved',
      resolved_by = auth.uid(),
      resolved_note = trim(p_note),
      resolved_at = now()
  where id = p_flag_id;

  insert into public.business_verification_events(case_id, actor_id, event_type, payload)
  values (
    v_flag.case_id,
    auth.uid(),
    'flag_resolved',
    jsonb_build_object('flagId', p_flag_id, 'flagType', v_flag.flag_type, 'severity', v_flag.severity)
  );
end;
$$;

create or replace function public.request_business_verification_info(
  p_case_id uuid,
  p_note text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_case public.business_verification_cases%rowtype;
begin
  perform public.require_verification_admin_aal2();
  if nullif(trim(coalesce(p_note, '')), '') is null then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_DECISION_NOTE_REQUIRED';
  end if;

  select c.* into v_case
  from public.business_verification_cases c
  where c.id = p_case_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_CASE_NOT_FOUND';
  end if;
  if v_case.status not in ('pending','under_review') then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_STATE_INVALID';
  end if;

  update public.business_verification_cases
  set status = 'needs_info',
      decision_note = trim(p_note),
      reviewed_by = auth.uid(),
      updated_at = now()
  where id = p_case_id;

  update public.businesses
  set is_verified = false, updated_at = now()
  where id = v_case.business_id;

  insert into public.business_verification_events(case_id, actor_id, event_type, payload)
  values (p_case_id, auth.uid(), 'info_requested', jsonb_build_object('note', trim(p_note)));
end;
$$;

create or replace function public.reject_business_verification(
  p_case_id uuid,
  p_note text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_case public.business_verification_cases%rowtype;
begin
  perform public.require_verification_admin_aal2();
  if nullif(trim(coalesce(p_note, '')), '') is null then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_DECISION_NOTE_REQUIRED';
  end if;

  select c.* into v_case
  from public.business_verification_cases c
  where c.id = p_case_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_CASE_NOT_FOUND';
  end if;
  if v_case.status not in ('pending','needs_info') then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_STATE_INVALID';
  end if;

  update public.business_verification_cases
  set status = 'rejected',
      decision_note = trim(p_note),
      reviewed_by = auth.uid(),
      updated_at = now()
  where id = p_case_id;

  update public.businesses
  set is_verified = false, updated_at = now()
  where id = v_case.business_id;

  update public.business_verification_evidence
  set preservation_hold = false,
      delete_after = case
        when is_sensitive_identity then now() + interval '7 days'
        else now() + interval '30 days'
      end
  where case_id = p_case_id
    and deleted_at is null;

  insert into public.business_verification_events(case_id, actor_id, event_type, payload)
  values (p_case_id, auth.uid(), 'rejected', jsonb_build_object('note', trim(p_note)));
end;
$$;

create or replace function public.verify_business_verification(
  p_case_id uuid,
  p_note text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_case public.business_verification_cases%rowtype;
  v_pass_count integer;
  v_event_type text;
begin
  perform public.require_verification_admin_aal2();

  select c.* into v_case
  from public.business_verification_cases c
  where c.id = p_case_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_CASE_NOT_FOUND';
  end if;

  perform 1
  from public.businesses b
  where b.id = v_case.business_id
  for update;

  if exists (
    select 1
    from public.business_members bm
    where bm.business_id = v_case.business_id
      and bm.user_id = auth.uid()
      and bm.member_role in ('owner', 'manager')
  ) then
    raise exception using errcode = 'P0001', message = 'ADMIN_SELF_VERIFICATION_DENIED';
  end if;

  if v_case.status not in ('pending','under_review') then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_STATE_INVALID';
  end if;
  if v_case.current_submission_id is null then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_SUBMISSION_REQUIRED';
  end if;

  select count(*)::integer into v_pass_count
  from public.business_verification_checks vc
  where vc.case_id = p_case_id
    and vc.check_key in ('business_exists','contact_identity','representation_right','location_exists')
    and vc.submission_id = v_case.current_submission_id
    and vc.status = 'pass';

  if v_pass_count <> 4 then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_CHECKS_INCOMPLETE';
  end if;

  if exists (
    select 1
    from public.business_verification_flags f
    where f.case_id = p_case_id
      and f.severity = 'critical'
      and f.status = 'open'
  ) then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_CRITICAL_FLAG_OPEN';
  end if;

  v_event_type := case
    when exists (
      select 1 from public.business_verification_events ev
      where ev.case_id = p_case_id
        and ev.event_type in ('verified','reverified')
    ) then 'reverified'
    else 'verified'
  end;

  update public.business_verification_cases
  set status = 'verified',
      verified_at = now(),
      verified_by = auth.uid(),
      reviewed_by = auth.uid(),
      decision_note = nullif(trim(coalesce(p_note, '')), ''),
      updated_at = now()
  where id = p_case_id;

  update public.businesses
  set is_verified = true, updated_at = now()
  where id = v_case.business_id;

  update public.business_verification_evidence
  set preservation_hold = false,
      delete_after = case
        when is_sensitive_identity then now() + interval '7 days'
        else now() + interval '30 days'
      end
  where case_id = p_case_id
    and deleted_at is null;

  insert into public.business_verification_events(case_id, actor_id, event_type, payload)
  values (p_case_id, auth.uid(), v_event_type, jsonb_build_object('note', nullif(trim(coalesce(p_note, '')), '')));
end;
$$;

create or replace function public.put_business_verification_under_review(
  p_case_id uuid,
  p_note text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_case public.business_verification_cases%rowtype;
begin
  perform public.require_verification_admin_aal2();
  if nullif(trim(coalesce(p_note, '')), '') is null then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_DECISION_NOTE_REQUIRED';
  end if;

  select c.* into v_case
  from public.business_verification_cases c
  where c.id = p_case_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_CASE_NOT_FOUND';
  end if;
  if v_case.status <> 'verified' then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_STATE_INVALID';
  end if;

  update public.business_verification_cases
  set status = 'under_review',
      decision_note = trim(p_note),
      reviewed_by = auth.uid(),
      updated_at = now()
  where id = p_case_id;

  update public.businesses
  set is_verified = false, updated_at = now()
  where id = v_case.business_id;

  update public.business_verification_evidence
  set preservation_hold = true
  where case_id = p_case_id
    and deleted_at is null;

  insert into public.business_verification_events(case_id, actor_id, event_type, payload)
  values (p_case_id, auth.uid(), 'under_review', jsonb_build_object('note', trim(p_note)));
end;
$$;

create or replace function public.revoke_business_verification(
  p_case_id uuid,
  p_note text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_case public.business_verification_cases%rowtype;
begin
  perform public.require_verification_admin_aal2();
  if nullif(trim(coalesce(p_note, '')), '') is null then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_DECISION_NOTE_REQUIRED';
  end if;

  select c.* into v_case
  from public.business_verification_cases c
  where c.id = p_case_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_CASE_NOT_FOUND';
  end if;
  if v_case.status not in ('verified','under_review') then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_STATE_INVALID';
  end if;

  update public.business_verification_cases
  set status = 'revoked',
      decision_note = trim(p_note),
      reviewed_by = auth.uid(),
      updated_at = now()
  where id = p_case_id;

  update public.businesses
  set is_verified = false, updated_at = now()
  where id = v_case.business_id;

  update public.business_verification_evidence
  set preservation_hold = false,
      delete_after = case
        when is_sensitive_identity then now() + interval '7 days'
        else now() + interval '30 days'
      end
  where case_id = p_case_id
    and deleted_at is null;

  insert into public.business_verification_events(case_id, actor_id, event_type, payload)
  values (p_case_id, auth.uid(), 'revoked', jsonb_build_object('note', trim(p_note)));
end;
$$;

create or replace function public.reopen_business_verification(
  p_case_id uuid,
  p_note text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_case public.business_verification_cases%rowtype;
begin
  perform public.require_verification_admin_aal2();
  if nullif(trim(coalesce(p_note, '')), '') is null then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_DECISION_NOTE_REQUIRED';
  end if;

  select c.* into v_case
  from public.business_verification_cases c
  where c.id = p_case_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_CASE_NOT_FOUND';
  end if;
  if v_case.status <> 'revoked' then
    raise exception using errcode = 'P0001', message = 'VERIFICATION_STATE_INVALID';
  end if;

  update public.business_verification_cases
  set status = 'needs_info',
      decision_note = trim(p_note),
      reviewed_by = auth.uid(),
      updated_at = now()
  where id = p_case_id;

  update public.businesses
  set is_verified = false, updated_at = now()
  where id = v_case.business_id;

  update public.business_verification_evidence
  set preservation_hold = true
  where case_id = p_case_id
    and deleted_at is null;

  insert into public.business_verification_events(case_id, actor_id, event_type, payload)
  values (p_case_id, auth.uid(), 'reopened', jsonb_build_object('note', trim(p_note)));
end;
$$;

revoke all on function public.set_business_verification_check(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.create_business_verification_flag(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.resolve_business_verification_flag(uuid, text) from public, anon, authenticated;
revoke all on function public.request_business_verification_info(uuid, text) from public, anon, authenticated;
revoke all on function public.reject_business_verification(uuid, text) from public, anon, authenticated;
revoke all on function public.verify_business_verification(uuid, text) from public, anon, authenticated;
revoke all on function public.put_business_verification_under_review(uuid, text) from public, anon, authenticated;
revoke all on function public.revoke_business_verification(uuid, text) from public, anon, authenticated;
revoke all on function public.reopen_business_verification(uuid, text) from public, anon, authenticated;

grant execute on function public.set_business_verification_check(uuid, text, text, text) to authenticated;
grant execute on function public.create_business_verification_flag(uuid, text, text, text) to authenticated;
grant execute on function public.resolve_business_verification_flag(uuid, text) to authenticated;
grant execute on function public.request_business_verification_info(uuid, text) to authenticated;
grant execute on function public.reject_business_verification(uuid, text) to authenticated;
grant execute on function public.verify_business_verification(uuid, text) to authenticated;
grant execute on function public.put_business_verification_under_review(uuid, text) to authenticated;
grant execute on function public.revoke_business_verification(uuid, text) to authenticated;
grant execute on function public.reopen_business_verification(uuid, text) to authenticated;
