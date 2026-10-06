import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const migration = readFileSync(
  new URL('../supabase/migrations/20261006101653_admin_trusted_mfa.sql', import.meta.url),
  'utf8',
)
const adminData = readFileSync(new URL('../src/data/adminVerificationData.ts', import.meta.url), 'utf8')
const adminDomain = readFileSync(new URL('../src/domain/adminVerification.ts', import.meta.url), 'utf8')
const adminList = readFileSync(new URL('../src/components/AdminBusinessVerificationList.tsx', import.meta.url), 'utf8')

test('trusted admin MFA mapping is private and seeded only from one verified TOTP', () => {
  assert.match(migration, /create table if not exists public\.admin_trusted_mfa_factors/)
  assert.match(migration, /alter table public\.admin_trusted_mfa_factors enable row level security/)
  assert.match(migration, /revoke all on table public\.admin_trusted_mfa_factors from public, anon, authenticated/)
  assert.match(migration, /f\.status::text = 'verified'/)
  assert.match(migration, /f\.factor_type::text = 'totp'/)
  assert.match(migration, /having count\(\*\) = 1/)
})

test('admin session must use the pinned factor for its AAL2 session', () => {
  assert.match(migration, /create or replace function public\.is_trusted_admin_session/)
  assert.match(migration, /join auth\.sessions session/)
  assert.match(migration, /session\.id = nullif\(auth\.jwt\(\) ->> 'session_id', ''\)::uuid/)
  assert.match(migration, /session\.factor_id = trusted\.factor_id/)
  assert.match(migration, /session\.aal::text = 'aal2'/)
  assert.match(migration, /factor\.status::text = 'verified'/)
})

test('admin authorization keeps role and AAL checks and adds trusted-factor enforcement', () => {
  assert.match(migration, /message = 'ADMIN_ACCESS_DENIED'/)
  assert.match(migration, /message = 'ADMIN_MFA_REQUIRED'/)
  assert.match(migration, /message = 'ADMIN_TRUSTED_MFA_REQUIRED'/)
  assert.match(migration, /public\.is_trusted_admin_session\(\) as can_review_verification/)
})

test('admin MFA changes are monitored as critical security anomalies', () => {
  assert.match(migration, /'admin_mfa_anomaly'/)
  assert.match(migration, /additional_verified_totp/)
  assert.match(migration, /trusted_factor_missing_or_unverified/)
  assert.match(migration, /scan-admin-mfa-anomalies/)
  assert.match(migration, /'\*\/5 \* \* \* \*'/)
})

test('admin UI understands trusted MFA failures and anomaly alerts', () => {
  assert.match(adminData, /ADMIN_TRUSTED_MFA_REQUIRED/)
  assert.match(adminDomain, /'admin_mfa_anomaly'/)
  assert.match(adminList, /MFA quản trị có thay đổi bất thường/)
})
