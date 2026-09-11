import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'

const migration = readFileSync(
  new URL('../supabase/migrations/20260909111000_admin_verification_read_volatility.sql', import.meta.url),
  'utf8',
)

test('admin verification read RPCs use volatile semantics because they enforce auth context', () => {
  assert.match(migration, /alter function public\.get_admin_business_verification_cases\(\) volatile/i)
  assert.match(migration, /alter function public\.get_admin_business_verification_case\(uuid\) volatile/i)
})
