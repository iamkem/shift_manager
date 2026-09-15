import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'

const migrationUrl = new URL('../supabase/migrations/20260915210000_public_home_analytics.sql', import.meta.url)
const migration = existsSync(migrationUrl) ? readFileSync(migrationUrl, 'utf8') : ''

test('public home analytics migration whitelists all three new events', () => {
  assert.match(migration, /public_home_viewed/i)
  assert.match(migration, /public_home_worker_cta_clicked/i)
  assert.match(migration, /public_home_business_cta_clicked/i)
  assert.match(migration, /drop constraint analytics_events_event_name_check/i)
  assert.match(migration, /add constraint analytics_events_event_name_check/i)
})

test('public home no-shift events are accepted while shift events still require a shift', () => {
  assert.match(migration, /public_home_viewed[\s\S]*p_shift_id is not null/i)
  assert.match(migration, /shift_viewed[\s\S]*booking_cta_clicked/i)
  assert.match(migration, /p_shift_id is null/i)
})

test('public home funnel is session based and admin only', () => {
  assert.match(migration, /get_public_home_funnel/i)
  assert.match(migration, /session_id/i)
  assert.match(migration, /perform public\.require_analytics_admin\(\)/i)
  assert.match(migration, /revoke all on function public\.get_public_home_funnel/i)
  assert.match(migration, /grant execute on function public\.get_public_home_funnel[\s\S]*to authenticated/i)
})
