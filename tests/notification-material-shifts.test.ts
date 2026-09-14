import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const migration = await readFile(
  new URL('../supabase/migrations/20260914190000_notification_material_shift_changes.sql', import.meta.url),
  'utf8',
)

function materialExpression() {
  const match = migration.match(/v_material_changed\s*:=([\s\S]*?);/i)
  assert.ok(match, 'missing v_material_changed assignment')
  return match[1]
}

test('material shift change compares only schedule, address, and pay fields', () => {
  const expression = materialExpression()
  for (const field of ['starts_at', 'ends_at', 'address', 'pay_amount_vnd']) {
    assert.match(expression, new RegExp(field))
  }
  for (const field of ['title', 'description', 'requirements', 'benefits']) {
    assert.doesNotMatch(expression, new RegExp(field))
  }
})

test('material changes notify each affected non-terminal worker once', () => {
  assert.match(migration, /shift_materially_changed/i)
  assert.match(migration, /status\s+not in\s*\(\s*'cancelled'\s*,\s*'completed'\s*,\s*'no_show'/i)
  assert.match(migration, /create_user_notification/i)
  assert.match(migration, /'important'/i)
  assert.match(migration, /shift:'\s*\|\|\s*v_updated\.id::text\s*\|\|\s*':material:'\s*\|\|\s*v_updated\.updated_at::text/i)
  assert.match(migration, /format\('\/my-shifts\/%s\?tab=upcoming'/i)
  assert.match(migration, /v_updated\.starts_at/i)
})

test('draft-only edits and unchanged material fields do not notify', () => {
  assert.match(migration, /v_existing\.published_at is not null/i)
  assert.match(migration, /if\s+v_material_changed[\s\S]*v_existing\.published_at is not null/i)
  assert.match(migration, /v_updated\.starts_at > now\(\)/i)
})

test('replacement preserves current shift editing guards and publish semantics', () => {
  assert.match(migration, /member_role not in \('owner', 'manager'\)/i)
  assert.match(migration, /BUSINESS_NOT_VERIFIED/)
  assert.match(migration, /SHIFT_EDIT_LOCKED/)
  assert.match(migration, /SLOTS_BELOW_BOOKED/)
  assert.match(migration, /published_at\s*=\s*case[\s\S]*coalesce\(v_existing\.published_at, now\(\)\)/i)
})
