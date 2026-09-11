import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'

const sql = fs.readFileSync(
  new URL('../supabase/migrations/20260909050000_beta_test_no_show_window.sql', import.meta.url),
  'utf8',
)

test('beta no-show fixture skips cleanly when a fresh database has no eligible business member', () => {
  assert.doesNotMatch(sql, /raise exception\s+'BETA_TEST_BUSINESS_MEMBER_NOT_FOUND'/i)
  assert.match(sql, /if\s+v_user_id\s+is\s+null\s+or\s+v_business_id\s+is\s+null\s+then\s+return\s*;/i)
})

test('beta no-show fixture still creates its dedicated test shift and booking when data exists', () => {
  assert.match(sql, /TEST · No-show sau 30 phút/)
  assert.match(sql, /insert into public\.shifts/i)
  assert.match(sql, /insert into public\.shift_bookings/i)
})
