create or replace function public.notify_business_verification_owners(
  p_business_id uuid,
  p_case_id uuid,
  p_event_type text,
  p_title text,
  p_body text,
  p_event_version timestamptz
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
begin
  for v_user_id in
    select bm.user_id
    from public.business_members bm
    where bm.business_id = p_business_id
      and bm.member_role = 'owner'
  loop
    perform public.create_user_notification(
      v_user_id,
      p_event_type,
      p_title,
      p_body,
      format('/business/%s/verification?tab=active', p_business_id),
      'important',
      'verification:' || p_case_id::text || ':' || p_event_type || ':' || p_event_version::text,
      p_business_id,
      null,
      null,
      now() + interval '7 days'
    );
  end loop;
end;
$$;

revoke all on function public.notify_business_verification_owners(
  uuid, uuid, text, text, text, timestamptz
) from public, anon, authenticated;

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
  v_notification_version timestamptz;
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
  where id = p_case_id
  returning updated_at into v_notification_version;

  update public.businesses
  set is_verified = false, updated_at = now()
  where id = v_case.business_id;

  insert into public.business_verification_events(case_id, actor_id, event_type, payload)
  values (p_case_id, auth.uid(), 'info_requested', jsonb_build_object('note', trim(p_note)));

  perform public.notify_business_verification_owners(
    v_case.business_id,
    p_case_id,
    'verification_info_requested',
    'Hồ sơ cần bổ sung thông tin',
    'ShiftHuế cần bạn bổ sung thông tin cho hồ sơ nơi làm việc.',
    v_notification_version
  );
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
  v_notification_version timestamptz;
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
  where id = p_case_id
  returning updated_at into v_notification_version;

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

  perform public.notify_business_verification_owners(
    v_case.business_id,
    p_case_id,
    'verification_rejected',
    'Hồ sơ xác minh chưa được chấp nhận',
    'Hồ sơ nơi làm việc chưa được chấp nhận. Mở ShiftHuế để xem trạng thái.',
    v_notification_version
  );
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
  v_notification_version timestamptz;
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
  where id = p_case_id
  returning updated_at into v_notification_version;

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

  perform public.notify_business_verification_owners(
    v_case.business_id,
    p_case_id,
    'verification_verified',
    'Nơi làm việc đã được xác minh',
    'Hồ sơ nơi làm việc đã được xác minh trên ShiftHuế.',
    v_notification_version
  );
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
  v_notification_version timestamptz;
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
  where id = p_case_id
  returning updated_at into v_notification_version;

  update public.businesses
  set is_verified = false, updated_at = now()
  where id = v_case.business_id;

  update public.business_verification_evidence
  set preservation_hold = true
  where case_id = p_case_id
    and deleted_at is null;

  insert into public.business_verification_events(case_id, actor_id, event_type, payload)
  values (p_case_id, auth.uid(), 'under_review', jsonb_build_object('note', trim(p_note)));

  perform public.notify_business_verification_owners(
    v_case.business_id,
    p_case_id,
    'verification_under_review',
    'Nơi làm việc đang được kiểm tra lại',
    'ShiftHuế đang kiểm tra lại hồ sơ nơi làm việc.',
    v_notification_version
  );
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
  v_notification_version timestamptz;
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
  where id = p_case_id
  returning updated_at into v_notification_version;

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

  perform public.notify_business_verification_owners(
    v_case.business_id,
    p_case_id,
    'verification_revoked',
    'Xác minh nơi làm việc không còn hiệu lực',
    'Trạng thái xác minh đã thay đổi. Mở ShiftHuế để xem chi tiết.',
    v_notification_version
  );
end;
$$;
