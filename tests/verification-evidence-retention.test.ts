import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'

const migration = readFileSync(
  new URL('../supabase/migrations/20260909110000_verification_evidence_retention.sql', import.meta.url),
  'utf8',
)
const worker = readFileSync(
  new URL('../supabase/functions/cleanup-business-verification-evidence/index.ts', import.meta.url),
  'utf8',
)

test('retention migration claims due evidence with retry-safe locking', () => {
  assert.match(migration, /cleanup_claimed_at\s+timestamptz/i)
  assert.match(migration, /cleanup_attempts\s+integer\s+not null\s+default\s+0/i)
  assert.match(migration, /for update skip locked/i)
  assert.match(migration, /cleanup_claimed_at\s*<\s*now\(\)\s*-\s*interval\s*'30 minutes'/i)
  assert.match(migration, /least\([^)]*100/i)
})

test('retention RPCs are service-only and preserve audit metadata', () => {
  assert.match(migration, /claim_due_business_verification_evidence/)
  assert.match(migration, /mark_business_verification_evidence_storage_deleted/)
  assert.match(migration, /revoke all on function[\s\S]*from public, anon, authenticated/i)
  assert.match(migration, /grant execute on function[\s\S]*to service_role/i)
  assert.doesNotMatch(migration, /delete\s+from\s+public\.business_verification_evidence/i)
})

test('cleanup worker requires a private request secret and service role key', () => {
  assert.match(worker, /x-cleanup-secret/)
  assert.match(worker, /CLEANUP_CRON_SECRET/)
  assert.match(worker, /SUPABASE_SERVICE_ROLE_KEY/)
  assert.match(worker, /claim_due_business_verification_evidence/)
  assert.match(worker, /storage\.from\(['"]business-verification['"]\)\.remove/)
  assert.match(worker, /mark_business_verification_evidence_storage_deleted/)
})
