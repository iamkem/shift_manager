import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const migration = readFileSync(
  new URL('../supabase/migrations/20261006083802_payload_limits.sql', import.meta.url),
  'utf8',
)

test('user controlled core text fields are bounded at the database layer', () => {
  assert.match(migration, /users_display_name_length_check/)
  assert.match(migration, /businesses_name_length_check/)
  assert.match(migration, /businesses_description_length_check/)
  assert.match(migration, /shifts_title_length_check/)
  assert.match(migration, /shifts_description_length_check/)
  assert.match(migration, /worker_profiles_bio_length_check/)
  assert.match(migration, /support_requests_message_length_check/)
})

test('array payloads have both item-count and item-length bounds', () => {
  assert.match(migration, /create or replace function public\.text_array_within_limits/)
  assert.match(migration, /cardinality\(p_values\)/)
  assert.match(migration, /char_length\(item\.value\)/)
  assert.match(migration, /shifts_requirements_shape_check/)
  assert.match(migration, /shifts_benefits_shape_check/)
  assert.match(migration, /reviews_tags_shape_check/)
  assert.match(migration, /verification_submission_authority_methods_shape_check/)
})

test('verification and trust payloads cannot grow unbounded', () => {
  assert.match(migration, /verification_submission_legal_name_length_check/)
  assert.match(migration, /verification_submission_maps_url_length_check/)
  assert.match(migration, /verification_submission_explanation_length_check/)
  assert.match(migration, /reports_details_length_check/)
  assert.match(migration, /reviews_comment_length_check/)
})

test('all new constraints are validated against existing production-compatible data', () => {
  assert.match(migration, /alter table public\.users validate constraint users_display_name_length_check/)
  assert.match(migration, /alter table public\.businesses[\s\S]*validate constraint businesses_name_length_check/)
  assert.match(migration, /alter table public\.shifts[\s\S]*validate constraint shifts_title_length_check/)
  assert.match(migration, /alter table public\.business_verification_submissions[\s\S]*validate constraint verification_submission_explanation_length_check/)
})

test('array helper is not exposed as a client RPC', () => {
  assert.match(
    migration,
    /revoke all on function public\.text_array_within_limits\(text\[\], integer, integer\)[\s\S]*from public, anon, authenticated/i,
  )
})
