import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const migrationPath = new URL(
  '../supabase/migrations/20260909103000_phone_verification_gate.sql',
  import.meta.url,
)
const activationMigrationPath = new URL(
  '../supabase/migrations/20261005090000_business_activation_flow.sql',
  import.meta.url,
)

function migrationSql() {
  return readFileSync(migrationPath, 'utf8')
}

function activationMigrationSql() {
  return readFileSync(activationMigrationPath, 'utf8')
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

test('phone gates remain on marketplace commitments while workplace creation is deferred', () => {
  const sql = migrationSql()

  for (const functionName of ['book_shift', 'accept_business_invite']) {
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

  const activationSql = activationMigrationSql()
  const createStart = activationSql.indexOf('create or replace function public.create_business')
  assert.notEqual(createStart, -1)
  const createEnd = activationSql.indexOf('revoke all on function public.create_business', createStart)
  const createBody = activationSql.slice(createStart, createEnd)
  assert.doesNotMatch(createBody, /perform public\.require_verified_phone\(\);/i)
})

test('book shift replacement preserves self-business booking protection', () => {
  const sql = migrationSql()
  assert.match(sql, /SELF_BUSINESS_BOOKING_NOT_ALLOWED/)
  assert.match(sql, /bm\.member_role in \('owner', 'manager'\)/)
})
