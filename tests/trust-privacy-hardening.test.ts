import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'

const migrationPath = new URL('../supabase/migrations/20260909108000_trust_privacy_hardening.sql', import.meta.url)

function migration() {
  return readFileSync(migrationPath, 'utf8')
}

test('privacy migration revokes raw business reads from normal clients', () => {
  const sql = migration()
  assert.match(sql, /revoke select on table public\.businesses from anon, authenticated/)
})

test('business roster exposes worker phone verification boolean without phone value', () => {
  const sql = migration()
  assert.match(sql, /worker_phone_verified boolean/)
  assert.match(sql, /phone_confirmed_at is not null/)
  assert.doesNotMatch(sql, /worker_phone\s+text/)
})
