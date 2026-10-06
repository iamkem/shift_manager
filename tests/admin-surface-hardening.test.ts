import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const migration = readFileSync(
  new URL('../supabase/migrations/20261006105950_admin_surface_hardening.sql', import.meta.url),
  'utf8',
)

test('trusted admin gate requires AAL2 and exactly one verified pinned TOTP', () => {
  assert.match(migration, /create or replace function public\.is_trusted_admin_session/)
  assert.match(migration, /coalesce\(auth\.jwt\(\) ->> 'aal', 'aal1'\) = 'aal2'/)
  assert.match(migration, /factor\.factor_type::text = 'totp'/)
  assert.match(migration, /verified_factor\.status::text = 'verified'/)
  assert.match(migration, /\) = 1/)
})

test('analytics admin inherits the same trusted admin MFA gate', () => {
  assert.match(migration, /create or replace function public\.require_analytics_admin\(\)/)
  assert.match(migration, /perform public\.require_verification_admin_aal2\(\)/)
  assert.match(migration, /revoke all on function public\.require_analytics_admin\(\)/)
})

test('direct client updates to public users are removed', () => {
  assert.match(migration, /drop policy if exists "users_update_self" on public\.users/)
  assert.match(migration, /revoke update on table public\.users from authenticated/)
  assert.match(migration, /revoke update \(display_name\) on table public\.users from authenticated/)
})

test('admin MFA anomaly scanner detects any additional verified factor type', () => {
  assert.match(migration, /additional_verified_factor/)
  assert.match(migration, /v_untrusted_factor_type/)
  assert.match(migration, /f\.status::text = 'verified'/)
  assert.doesNotMatch(migration, /additional_verified_totp/)
})
