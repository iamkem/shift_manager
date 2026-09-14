import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const migration = await readFile(
  new URL('../supabase/migrations/20260914185000_notification_reminders.sql', import.meta.url),
  'utf8',
)
const eventsMigration = await readFile(
  new URL('../supabase/migrations/20260914182000_notification_domain_events.sql', import.meta.url),
  'utf8',
)

test('scheduler scans booked and confirmed reminders at the approved windows', () => {
  assert.match(migration, /create or replace function public\.enqueue_due_shift_notifications/i)
  assert.match(migration, /status\s*=\s*'booked'/i)
  assert.match(migration, /interval '24 hours'/i)
  assert.match(migration, /notify_booking_reconfirm_due/i)
  assert.match(migration, /status\s*=\s*'confirmed'/i)
  assert.match(migration, /interval '30 minutes'/i)
  assert.match(migration, /notify_shift_start_soon/i)
})

test('scheduler is server-only and runs every five minutes', () => {
  assert.match(
    migration,
    /revoke all on function public\.enqueue_due_shift_notifications\(\) from public, anon, authenticated/i,
  )
  assert.match(migration, /create-shift-notification-reminders/i)
  assert.match(migration, /'\*\/5 \* \* \* \*'/)
  assert.match(migration, /cron\.unschedule/i)
  assert.match(migration, /select public\.enqueue_due_shift_notifications\(\)/i)
})

test('reminder dedupe keys are tied to the current scheduled start', () => {
  assert.match(eventsMigration, /s\.starts_at::text[\s\S]*:reconfirm-24h/i)
  assert.match(eventsMigration, /s\.starts_at::text[\s\S]*:start-30m/i)
})
