import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const migration = readFileSync(
  new URL('../supabase/migrations/20261006072306_security_audit_hardening.sql', import.meta.url),
  'utf8',
)

test('internal RLS event-trigger helper is not executable by app roles', () => {
  assert.match(
    migration,
    /revoke all on function public\.rls_auto_enable\(\)[\s\S]*from public, anon, authenticated/i,
  )
})

test('raw public shift reads honor marketplace restrictions', () => {
  assert.match(migration, /drop policy if exists "shifts_read_open_or_member"/i)
  assert.match(migration, /create policy "shifts_read_open_or_member"/i)
  assert.match(migration, /status = 'open'/)
  assert.match(migration, /starts_at > now\(\)/)
  assert.match(migration, /from public\.businesses b/)
  assert.match(migration, /b\.marketplace_status = 'active'/)
})

test('operators retain access to their own workplace shifts regardless of public visibility', () => {
  assert.match(migration, /from public\.business_members bm/)
  assert.match(migration, /bm\.business_id = shifts\.business_id/)
  assert.match(migration, /bm\.user_id = auth\.uid\(\)/)
})
