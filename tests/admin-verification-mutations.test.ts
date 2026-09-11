import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'

const migrationPath = new URL('../supabase/migrations/20260909107000_admin_business_verification_mutations.sql', import.meta.url)

function migration() {
  return readFileSync(migrationPath, 'utf8')
}

test('admin verification mutation migration defines full review surface', () => {
  const sql = migration()
  for (const name of [
    'set_business_verification_check',
    'create_business_verification_flag',
    'resolve_business_verification_flag',
    'request_business_verification_info',
    'reject_business_verification',
    'verify_business_verification',
    'put_business_verification_under_review',
    'revoke_business_verification',
    'reopen_business_verification',
  ]) {
    assert.match(sql, new RegExp(`function public\\.${name}\\(`))
  }
})

test('every admin mutation is protected by the AAL2 helper', () => {
  const sql = migration()
  const calls = sql.match(/perform public\.require_verification_admin_aal2\(\);/g) ?? []
  assert.ok(calls.length >= 9)
})

test('verify enforces current four checks, critical flags, and self-verification conflict', () => {
  const sql = migration()
  assert.match(sql, /ADMIN_SELF_VERIFICATION_DENIED/)
  assert.match(sql, /VERIFICATION_CHECKS_INCOMPLETE/)
  assert.match(sql, /VERIFICATION_CRITICAL_FLAG_OPEN/)
  assert.match(sql, /current_submission_id/)
  assert.match(sql, /member_role in \('owner', 'manager'\)/)
})

test('verification decisions atomically synchronize business visibility and evidence retention', () => {
  const sql = migration()
  assert.match(sql, /set is_verified = true/)
  assert.match(sql, /set is_verified = false/)
  assert.match(sql, /preservation_hold = true/)
  assert.match(sql, /interval '7 days'/)
  assert.match(sql, /interval '30 days'/)
})
