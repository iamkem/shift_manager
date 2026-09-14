import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const migration = await readFile(
  new URL('../supabase/migrations/20260914191000_notification_verification_events.sql', import.meta.url),
  'utf8',
)

function functionSource(name: string) {
  const lower = migration.toLowerCase()
  const start = lower.indexOf(`create or replace function public.${name.toLowerCase()}`)
  assert.notEqual(start, -1, `missing ${name}`)
  const next = lower.indexOf('create or replace function public.', start + 1)
  return migration.slice(start, next === -1 ? migration.length : next)
}

const expected = [
  ['request_business_verification_info', 'verification_info_requested'],
  ['reject_business_verification', 'verification_rejected'],
  ['verify_business_verification', 'verification_verified'],
  ['put_business_verification_under_review', 'verification_under_review'],
  ['revoke_business_verification', 'verification_revoked'],
] as const

test('verification decisions create the approved owner notifications', () => {
  for (const [fn, event] of expected) {
    assert.match(functionSource(fn), new RegExp(event))
    assert.match(functionSource(fn), /notify_business_verification_owners/i)
  }
})

test('verification notification helper targets current owners only', () => {
  const source = functionSource('notify_business_verification_owners')
  assert.match(source, /member_role\s*=\s*'owner'/i)
  assert.doesNotMatch(source, /member_role\s+in\s*\([^)]*manager/i)
  assert.match(source, /create_user_notification/i)
  assert.match(source, /\/business\/%s\/verification\?tab=active/i)
  assert.match(source, /interval '7 days'/i)
})

test('notification copy never includes admin notes or evidence data', () => {
  const helper = functionSource('notify_business_verification_owners')
  assert.doesNotMatch(helper, /p_note|decision_note|evidence_note|storage_path|contact_phone|flag_type/i)
  assert.match(migration, /Hồ sơ cần bổ sung thông tin/)
  assert.match(migration, /Hồ sơ xác minh chưa được chấp nhận/)
  assert.match(migration, /Nơi làm việc đã được xác minh/)
  assert.match(migration, /Nơi làm việc đang được kiểm tra lại/)
  assert.match(migration, /Xác minh nơi làm việc không còn hiệu lực/)
})

test('replacement decisions preserve AAL2, hard gates, self-verification denial, and evidence retention', () => {
  for (const [fn] of expected) {
    assert.match(functionSource(fn), /require_verification_admin_aal2/i)
  }

  const verify = functionSource('verify_business_verification')
  assert.match(verify, /ADMIN_SELF_VERIFICATION_DENIED/)
  assert.match(verify, /v_pass_count\s*<>\s*4/i)
  assert.match(verify, /VERIFICATION_CRITICAL_FLAG_OPEN/)
  assert.match(verify, /is_verified\s*=\s*true/i)

  const reject = functionSource('reject_business_verification')
  const revoke = functionSource('revoke_business_verification')
  assert.match(reject, /is_sensitive_identity[\s\S]*interval '7 days'[\s\S]*interval '30 days'/i)
  assert.match(revoke, /is_sensitive_identity[\s\S]*interval '7 days'[\s\S]*interval '30 days'/i)
})
