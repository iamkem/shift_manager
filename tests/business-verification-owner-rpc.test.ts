import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'

const migrationPath = new URL(
  '../supabase/migrations/20260909105000_business_verification_owner_rpc.sql',
  import.meta.url,
)

function readMigration() {
  return fs.readFileSync(migrationPath, 'utf8')
}

test('owner verification migration defines the required RPC surface', () => {
  const sql = readMigration()
  for (const fn of [
    'get_or_create_business_verification_case',
    'get_business_verification_context',
    'prepare_business_verification_evidence',
    'mark_business_verification_evidence_deleted',
    'submit_business_verification',
  ]) {
    assert.match(sql, new RegExp(`create or replace function public\\.${fn}\\b`, 'i'))
  }
})

test('owner mutations require verified phone and owner membership', () => {
  const sql = readMigration()
  assert.ok((sql.match(/perform public\.require_verified_phone\(\)/gi) ?? []).length >= 4)
  assert.match(sql, /bm\.member_role\s*=\s*'owner'/i)
  assert.match(sql, /BUSINESS_OWNER_REQUIRED/i)
})

test('identity evidence is only prepared after ShiftHuế requests more information', () => {
  const sql = readMigration()
  assert.match(sql, /v_kind\s*=\s*'identity'[\s\S]*v_case_status\s*<>\s*'needs_info'/i)
  assert.match(sql, /VERIFICATION_IDENTITY_NOT_REQUESTED/i)
})

test('submit creates immutable version and resets all four reviewer checks', () => {
  const sql = readMigration()
  assert.match(sql, /insert into public\.business_verification_submissions/i)
  assert.match(sql, /business_exists/i)
  assert.match(sql, /contact_identity/i)
  assert.match(sql, /representation_right/i)
  assert.match(sql, /location_exists/i)
  assert.match(sql, /on conflict \(case_id, check_key\) do update/i)
  assert.match(sql, /status\s*=\s*'pending'/i)
  assert.match(sql, /current_submission_id\s*=\s*v_submission_id/i)
})

test('submitted evidence cannot be removed through owner cleanup flow', () => {
  const sql = readMigration()
  assert.match(sql, /business_verification_submission_evidence/i)
  assert.match(sql, /EVIDENCE_ALREADY_SUBMITTED/i)
})

test('evidence cleanup does not mix a composite row variable with scalar INTO targets', () => {
  const sql = readMigration()
  assert.doesNotMatch(sql, /into\s+v_evidence\s*,\s*v_business_id/i)
})
