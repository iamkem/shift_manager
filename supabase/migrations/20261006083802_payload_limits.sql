-- Bound user-controlled text and array payloads at the database layer.
-- These constraints protect direct REST/RPC callers even when browser validation is bypassed.

create or replace function public.text_array_within_limits(
  p_values text[],
  p_max_items integer,
  p_max_item_length integer
)
returns boolean
language sql
immutable
set search_path = pg_catalog
as $$
  select
    coalesce(cardinality(p_values), 0) <= p_max_items
    and not exists (
      select 1
      from unnest(coalesce(p_values, array[]::text[])) as item(value)
      where char_length(item.value) > p_max_item_length
    );
$$;

revoke all on function public.text_array_within_limits(text[], integer, integer)
from public, anon, authenticated;

alter table public.users
  add constraint users_display_name_length_check
  check (char_length(coalesce(display_name, '')) <= 120) not valid;

alter table public.businesses
  add constraint businesses_name_length_check
    check (char_length(name) <= 120) not valid,
  add constraint businesses_address_length_check
    check (char_length(address) <= 500) not valid,
  add constraint businesses_contact_name_length_check
    check (char_length(contact_name) <= 120) not valid,
  add constraint businesses_contact_phone_length_check
    check (char_length(contact_phone) <= 32) not valid,
  add constraint businesses_category_length_check
    check (category is null or char_length(category) <= 80) not valid,
  add constraint businesses_description_length_check
    check (description is null or char_length(description) <= 600) not valid,
  add constraint businesses_facebook_url_length_check
    check (facebook_url is null or char_length(facebook_url) <= 1000) not valid,
  add constraint businesses_website_url_length_check
    check (website_url is null or char_length(website_url) <= 1000) not valid;

alter table public.shifts
  add constraint shifts_title_length_check
    check (char_length(title) <= 120) not valid,
  add constraint shifts_description_length_check
    check (char_length(description) <= 3000) not valid,
  add constraint shifts_address_length_check
    check (char_length(address) <= 500) not valid,
  add constraint shifts_location_note_length_check
    check (location_note is null or char_length(location_note) <= 600) not valid,
  add constraint shifts_requirements_shape_check
    check (public.text_array_within_limits(requirements, 12, 250)) not valid,
  add constraint shifts_benefits_shape_check
    check (public.text_array_within_limits(benefits, 12, 250)) not valid;

alter table public.worker_profiles
  add constraint worker_profiles_bio_length_check
    check (bio is null or char_length(bio) <= 300) not valid,
  add constraint worker_profiles_school_length_check
    check (school is null or char_length(school) <= 160) not valid,
  add constraint worker_profiles_skills_count_check
    check (coalesce(cardinality(skills), 0) <= 8) not valid;

alter table public.business_invites
  add constraint business_invites_email_length_check
    check (char_length(invited_email) <= 320) not valid;

alter table public.support_requests
  add constraint support_requests_reply_email_length_check
    check (char_length(reply_email) <= 320) not valid,
  add constraint support_requests_subject_length_check
    check (char_length(subject) between 3 and 120) not valid,
  add constraint support_requests_message_length_check
    check (char_length(message) between 10 and 3000) not valid;

alter table public.reviews
  add constraint reviews_comment_length_check
    check (comment is null or char_length(comment) <= 1000) not valid,
  add constraint reviews_tags_shape_check
    check (public.text_array_within_limits(tags, 10, 100)) not valid;

alter table public.reports
  add constraint reports_details_length_check
    check (details is null or char_length(details) <= 3000) not valid;

alter table public.business_verification_submissions
  add constraint verification_submission_legal_name_length_check
    check (char_length(legal_name) <= 200) not valid,
  add constraint verification_submission_registration_id_length_check
    check (registration_id is null or char_length(registration_id) <= 120) not valid,
  add constraint verification_submission_address_length_check
    check (char_length(operating_address) <= 500) not valid,
  add constraint verification_submission_maps_url_length_check
    check (google_maps_url is null or char_length(google_maps_url) <= 2000) not valid,
  add constraint verification_submission_website_url_length_check
    check (website_url is null or char_length(website_url) <= 1000) not valid,
  add constraint verification_submission_facebook_url_length_check
    check (facebook_url is null or char_length(facebook_url) <= 1000) not valid,
  add constraint verification_submission_explanation_length_check
    check (explanation is null or char_length(explanation) <= 3000) not valid,
  add constraint verification_submission_authority_methods_shape_check
    check (public.text_array_within_limits(authority_proof_methods, 5, 64)) not valid;

alter table public.users validate constraint users_display_name_length_check;

alter table public.businesses
  validate constraint businesses_name_length_check,
  validate constraint businesses_address_length_check,
  validate constraint businesses_contact_name_length_check,
  validate constraint businesses_contact_phone_length_check,
  validate constraint businesses_category_length_check,
  validate constraint businesses_description_length_check,
  validate constraint businesses_facebook_url_length_check,
  validate constraint businesses_website_url_length_check;

alter table public.shifts
  validate constraint shifts_title_length_check,
  validate constraint shifts_description_length_check,
  validate constraint shifts_address_length_check,
  validate constraint shifts_location_note_length_check,
  validate constraint shifts_requirements_shape_check,
  validate constraint shifts_benefits_shape_check;

alter table public.worker_profiles
  validate constraint worker_profiles_bio_length_check,
  validate constraint worker_profiles_school_length_check,
  validate constraint worker_profiles_skills_count_check;

alter table public.business_invites
  validate constraint business_invites_email_length_check;

alter table public.support_requests
  validate constraint support_requests_reply_email_length_check,
  validate constraint support_requests_subject_length_check,
  validate constraint support_requests_message_length_check;

alter table public.reviews
  validate constraint reviews_comment_length_check,
  validate constraint reviews_tags_shape_check;

alter table public.reports
  validate constraint reports_details_length_check;

alter table public.business_verification_submissions
  validate constraint verification_submission_legal_name_length_check,
  validate constraint verification_submission_registration_id_length_check,
  validate constraint verification_submission_address_length_check,
  validate constraint verification_submission_maps_url_length_check,
  validate constraint verification_submission_website_url_length_check,
  validate constraint verification_submission_facebook_url_length_check,
  validate constraint verification_submission_explanation_length_check,
  validate constraint verification_submission_authority_methods_shape_check;
