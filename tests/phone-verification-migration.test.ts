import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const migrationPath = new URL(
  '../supabase/migrations/20260909103000_phone_verification_gate.sql',
  import.meta.url,
)

function migrationSql() {
  return readFileSync(migrationPath, 'utf8')
}

test('phone gate migration defines an internal verified-phone helper', () => {
  const sql = migrationSql()
  assert.match(sql, /create or replace function public\.require_verified_phone\(\)/i)
  assert.match(sql, /phone_confirmed_at is not null/i)
  assert.match(
    sql,
    /revoke all on function public\.require_verified_phone\(\) from public, anon, authenticated/i,
  )
})

test('phone gate migration protects all three marketplace obligation RPCs', () => {
  const sql = migrationSql()
  const protectedFunctions = [
    'book_shift',
    'create_business',
    'accept_business_invite',
  ]

  for (const functionName of protectedFunctions) {
    const start = sql.indexOf(`create or replace function public.${functionName}`)
    assert.notEqual(start, -1, `${functionName} must be replaced in the migration`)
    const nextFunction = sql.indexOf('create or replace function public.', start + 1)
    const body = sql.slice(start, nextFunction === -1 ? undefined : nextFunction)
    assert.match(
      body,
      /perform public\.require_verified_phone\(\);/i,
      `${functionName} must call require_verified_phone`,
    )
  }
})

test('book shift replacement preserves self-business booking protection', () => {
  const sql = migrationSql()
  assert.match(sql, /SELF_BUSINESS_BOOKING_NOT_ALLOWED/)
  assert.match(sql, /bm\.member_role in \('owner', 'manager'\)/)
})
