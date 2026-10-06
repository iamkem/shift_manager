import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const migration = readFileSync(
  new URL('../supabase/migrations/20261006083347_storage_upload_hardening.sql', import.meta.url),
  'utf8',
)
const workerData = readFileSync(new URL('../src/data/workerProfileData.ts', import.meta.url), 'utf8')
const businessData = readFileSync(new URL('../src/data/businessData.ts', import.meta.url), 'utf8')
const workplaceData = readFileSync(new URL('../src/data/workplaceData.ts', import.meta.url), 'utf8')
const verificationData = readFileSync(new URL('../src/data/businessVerificationData.ts', import.meta.url), 'utf8')

test('worker and shift uploads require one-time expiring backend intents', () => {
  assert.match(migration, /create table public\.media_upload_intents/)
  assert.match(migration, /expires_at timestamptz not null/)
  assert.match(migration, /consumed_at timestamptz/)
  assert.match(migration, /create or replace function public\.has_active_media_upload_intent/)
  assert.match(migration, /i\.consumed_at is null/)
  assert.match(migration, /i\.expires_at > now\(\)/)
  assert.match(migration, /worker_media_insert_own[\s\S]*has_active_media_upload_intent/)
  assert.match(migration, /marketplace shift media operator insert[\s\S]*has_active_media_upload_intent/)
})

test('upload intents cannot be read or mutated directly by app roles', () => {
  assert.match(migration, /alter table public\.media_upload_intents enable row level security/)
  assert.match(migration, /revoke all on table public\.media_upload_intents from public, anon, authenticated/)
})

test('worker avatar and shift image prepare RPCs rate limit and serialize requests', () => {
  assert.match(migration, /create or replace function public\.prepare_worker_avatar_upload\(\)[\s\S]*pg_advisory_xact_lock/)
  assert.match(migration, /kind = 'worker_avatar'[\s\S]*interval '10 minutes'/)
  assert.match(migration, /v_recent >= 5 or v_daily >= 20/)
  assert.match(migration, /create or replace function public\.prepare_shift_image_upload\(p_shift_id uuid\)[\s\S]*pg_advisory_xact_lock/)
  assert.match(migration, /kind = 'shift_image'[\s\S]*interval '24 hours'/)
  assert.match(migration, /v_recent >= 10 or v_daily >= 40/)
})

test('finalizers consume the exact intent only after Storage object exists', () => {
  assert.match(migration, /finalize_worker_avatar_upload[\s\S]*storage\.objects[\s\S]*set consumed_at = now\(\)/)
  assert.match(migration, /finalize_shift_image_upload[\s\S]*storage\.objects[\s\S]*set consumed_at = now\(\)/)
  assert.match(migration, /MEDIA_UPLOAD_NOT_PREPARED/)
  assert.match(migration, /MEDIA_UPLOAD_EXPIRED/)
  assert.match(migration, /MEDIA_UPLOAD_ALREADY_USED/)
})

test('workplace and verification prepare flows also have account burst limits', () => {
  assert.match(migration, /prepare_workplace_media_upload[\s\S]*wm\.created_by = v_user_id[\s\S]*MEDIA_UPLOAD_RATE_LIMIT/)
  assert.match(migration, /prepare_business_verification_evidence[\s\S]*e\.uploaded_by = v_user_id[\s\S]*MEDIA_UPLOAD_RATE_LIMIT/)
})

test('upload abuse errors map to user-facing Vietnamese copy', () => {
  assert.match(workerData, /MEDIA_UPLOAD_RATE_LIMIT/)
  assert.match(workerData, /MEDIA_UPLOAD_EXPIRED/)
  assert.match(businessData, /MEDIA_UPLOAD_RATE_LIMIT/)
  assert.match(businessData, /MEDIA_UPLOAD_NOT_PREPARED/)
  assert.match(workplaceData, /MEDIA_UPLOAD_RATE_LIMIT/)
  assert.match(verificationData, /MEDIA_UPLOAD_RATE_LIMIT/)
})
