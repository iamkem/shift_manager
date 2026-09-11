import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'

const migrationPath = new URL('../supabase/migrations/20260909106000_admin_business_verification.sql', import.meta.url)

function migration() {
  return readFileSync(migrationPath, 'utf8')
}

test('admin verification read migration defines self context and AAL2 helper', () => {
  const sql = migration()
  assert.match(sql, /get_admin_context\(\)/)
  assert.match(sql, /require_verification_admin_aal2\(\)/)
  assert.match(sql, /ADMIN_ACCESS_DENIED/)
  assert.match(sql, /ADMIN_MFA_REQUIRED/)
  assert.match(sql, /auth\.jwt\(\)\s*->>\s*'aal'/)
})

test('admin queue and case detail reads call strong admin helper', () => {
  const sql = migration()
  assert.match(sql, /get_admin_business_verification_cases\(\)/)
  assert.match(sql, /get_admin_business_verification_case\(\s*p_case_id uuid\s*\)/)
  const helperCalls = sql.match(/perform public\.require_verification_admin_aal2\(\);/g) ?? []
  assert.ok(helperCalls.length >= 2)
})

test('verification evidence storage read is limited to admin AAL2', () => {
  const sql = migration()
  assert.match(sql, /business-verification/)
  assert.match(sql, /storage\.objects for select/)
  assert.match(sql, /u\.role = 'admin'/)
  assert.match(sql, /coalesce\(auth\.jwt\(\) ->> 'aal', 'aal1'\) = 'aal2'/)
})

test('internal admin helper is not executable directly by normal clients', () => {
  const sql = migration()
  assert.match(sql, /revoke all on function public\.require_verification_admin_aal2\(\) from public, anon, authenticated/)
})
