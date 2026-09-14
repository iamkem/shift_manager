import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const migration = await readFile(
  new URL('../supabase/migrations/20260914182000_notification_domain_events.sql', import.meta.url),
  'utf8',
)

function functionSource(name: string) {
  const start = migration.toLowerCase().indexOf(`create or replace function public.${name.toLowerCase()}`)
  assert.notEqual(start, -1, `missing ${name}`)
  const next = migration.toLowerCase().indexOf('create or replace function public.', start + 1)
  return migration.slice(start, next === -1 ? migration.length : next)
}

const expected = [
  ['book_shift', 'worker_booking_created'],
  ['book_shift', 'business_booking_received'],
  ['cancel_worker_booking', 'worker_booking_cancelled'],
  ['cancel_business_shift', 'business_shift_cancelled'],
  ['confirm_booking', 'worker_booking_confirmed'],
  ['check_in_booking', 'worker_checked_in'],
  ['check_out_booking', 'worker_checked_out'],
  ['complete_business_booking', 'booking_completed'],
  ['mark_business_no_show', 'worker_no_show'],
] as const

test('core lifecycle RPCs create the approved notification events', () => {
  for (const [fn, event] of expected) {
    assert.match(functionSource(fn), new RegExp(event))
  }
})

test('business fanout reaches current owners and managers only', () => {
  const source = functionSource('notify_business_operators')
  assert.match(source, /member_role\s+in\s*\(\s*'owner'\s*,\s*'manager'\s*\)/i)
  assert.doesNotMatch(source, /member_role\s*=\s*'member'/i)
  assert.match(source, /create_user_notification/i)
})

test('immediate reminder helpers are schedule-aware and lifecycle-gated', () => {
  const reconfirm = functionSource('notify_booking_reconfirm_due')
  const startSoon = functionSource('notify_shift_start_soon')

  assert.match(reconfirm, /status\s*=\s*'booked'/i)
  assert.match(reconfirm, /interval '24 hours'/i)
  assert.match(reconfirm, /s\.starts_at::text/i)
  assert.match(reconfirm, /reconfirm-24h/i)

  assert.match(startSoon, /status\s*=\s*'confirmed'/i)
  assert.match(startSoon, /interval '30 minutes'/i)
  assert.match(startSoon, /s\.starts_at::text/i)
  assert.match(startSoon, /start-30m/i)
})

test('replacement RPCs preserve important existing guards and state mutations', () => {
  const booking = functionSource('book_shift')
  assert.match(booking, /require_verified_phone/i)
  assert.match(booking, /SELF_BUSINESS_BOOKING_NOT_ALLOWED/)
  assert.match(booking, /SHIFT_FULL/)

  const workerCancel = functionSource('cancel_worker_booking')
  assert.match(workerCancel, /interval '12 hours'/i)
  assert.match(workerCancel, /cancellation_source\s*=\s*'worker'/i)

  const businessCancel = functionSource('cancel_business_shift')
  assert.match(businessCancel, /member_role\s+not in\s*\(\s*'owner'\s*,\s*'manager'\s*\)/i)
  assert.match(businessCancel, /cancellation_source\s*=\s*'business'/i)

  const complete = functionSource('complete_business_booking')
  assert.match(complete, /checked_out_at is null/i)
  assert.match(complete, /completed_shifts\s*=\s*completed_shifts \+ 1/i)

  const noShow = functionSource('mark_business_no_show')
  assert.match(noShow, /starts_at \+ interval '30 minutes'/i)
  assert.match(noShow, /no_show_at/i)
})

test('notification helpers remain server-only and payload copy contains no phone fields', () => {
  assert.match(migration, /revoke all on function public\.notify_business_operators[\s\S]*from public, anon, authenticated/i)
  assert.match(migration, /revoke all on function public\.notify_booking_reconfirm_due[\s\S]*from public, anon, authenticated/i)
  assert.doesNotMatch(migration, /contact_phone|phone_confirmed_at|au\.phone/i)
})
