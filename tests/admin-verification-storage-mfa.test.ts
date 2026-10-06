import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const storageMigration = readFileSync(
  new URL('../supabase/migrations/20261006120956_harden_admin_verification_storage_mfa.sql', import.meta.url),
  'utf8',
)

const trustedMfaMigration = readFileSync(
  new URL('../supabase/migrations/20261006105950_admin_surface_hardening.sql', import.meta.url),
  'utf8',
)

test('verification storage admin reads require the trusted admin MFA gate', () => {
  assert.match(
    storageMigration,
    /drop policy if exists "business verification admin aal2 read evidence"\s+on storage\.objects/,
  )
  assert.match(
    storageMigration,
    /create policy "business verification trusted admin read evidence"/,
  )
  assert.match(
    storageMigration,
    /bucket_id = 'business-verification'\s+and private\.can_read_business_verification_as_trusted_admin\(\)/,
  )
})

test('storage trusted-admin predicate stays outside the public Data API schema', () => {
  assert.match(storageMigration, /create schema if not exists private/)
  assert.match(
    storageMigration,
    /revoke all on schema private from public, anon, authenticated/,
  )
  assert.match(storageMigration, /grant usage on schema private to authenticated/)
  assert.match(
    storageMigration,
    /create or replace function private\.can_read_business_verification_as_trusted_admin\(\)/,
  )
  assert.match(
    storageMigration,
    /select public\.is_trusted_admin_session\(\)/,
  )
  assert.match(
    storageMigration,
    /revoke all on function private\.can_read_business_verification_as_trusted_admin\(\)\s+from public, anon, authenticated/,
  )
  assert.match(
    storageMigration,
    /grant execute on function private\.can_read_business_verification_as_trusted_admin\(\)\s+to authenticated/,
  )
})

test('public trusted-admin helper remains non-callable by app roles', () => {
  assert.match(
    trustedMfaMigration,
    /revoke all on function public\.is_trusted_admin_session\(\)\s+from public, anon, authenticated/,
  )
  assert.doesNotMatch(
    storageMigration,
    /grant execute on function public\.is_trusted_admin_session\(\)/,
  )
})
