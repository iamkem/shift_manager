import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'

const migrationUrl = new URL(
  '../supabase/migrations/20260909120000_public_beta_cleanup.sql',
  import.meta.url,
)

function readMigration() {
  return fs.readFileSync(migrationUrl, 'utf8')
}

test('public beta cleanup has strict linked-environment and fresh-replay safety modes', () => {
  const sql = readMigration()

  assert.match(sql, /PUBLIC_BETA_CLEANUP_ABORTED/)
  assert.match(sql, /9ff37422ced14bfe9c69c22463ca9ac80ad53e0213eabf782ddea71ae8f7537a/)
  assert.match(sql, /78d865d53cfe82348e10a11c1f54613c6c365544b55741d5d7127d85fb89f99f/)
  assert.match(sql, /f33065cc67b8ad1dfca784432a3961d907322bf32d3bb36e83f47f20cdcf33d0/)
  assert.match(sql, /11186bf6442d4d1ddb1128ae79427548a5a105fc3ec52578b371e8159ccf4290/)
  assert.match(sql, /verification_submission_evidence[^\n]*2/i)
  assert.match(sql, /11111111-1111-4111-8111-111111111111/)
  assert.match(sql, /24444444-4444-4444-8444-444444444444/)
})

test('public beta cleanup explicitly clears all marketplace trust analytics state', () => {
  const sql = readMigration()
  const tables = [
    'analytics_events',
    'business_verification_submission_evidence',
    'business_verification_events',
    'business_verification_flags',
    'business_verification_checks',
    'business_verification_evidence',
    'business_verification_submissions',
    'business_verification_cases',
    'reviews',
    'reports',
    'shift_bookings',
    'shifts',
    'business_invites',
    'business_members',
    'businesses',
  ]

  for (const table of tables) {
    assert.match(sql, new RegExp(`delete\\s+from\\s+public\\.${table}`, 'i'))
  }
})

test('public beta cleanup preserves login identity and worker profile content', () => {
  const sql = readMigration()

  assert.doesNotMatch(sql, /delete\s+from\s+(?:auth\.)?users/i)
  assert.doesNotMatch(sql, /delete\s+from\s+public\.worker_profiles/i)
  assert.doesNotMatch(sql, /truncate/i)
  assert.match(sql, /update\s+public\.worker_profiles[\s\S]*completed_shifts\s*=\s*0[\s\S]*punctuality_rate\s*=\s*null/i)
})

test('public beta cleanup aborts if post-cleanup invariants are not exact', () => {
  const sql = readMigration()

  assert.match(sql, /PUBLIC_BETA_CLEANUP_ASSERTION_FAILED/)
  assert.match(sql, /business_verification_submission_evidence/i)
  assert.match(sql, /completed_shifts\s*<>\s*0/i)
  assert.match(sql, /punctuality_rate\s+is\s+not\s+null/i)
})
