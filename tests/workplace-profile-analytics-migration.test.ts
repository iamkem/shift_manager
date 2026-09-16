import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const migration = readFileSync(
  new URL('../supabase/migrations/20260916100500_workplace_profile_analytics.sql', import.meta.url),
  'utf8',
)

test('workplace profile view is the only new analytics event and carries no shift id', () => {
  assert.match(migration, /workplace_profile_viewed/)
  assert.match(migration, /analytics_events_event_name_check/)
  assert.match(migration, /track_analytics_event/)
  assert.match(
    migration,
    /'feed_viewed',[\s\S]*?'public_home_business_cta_clicked',[\s\S]*?'workplace_profile_viewed'/,
  )
  assert.match(
    migration,
    /p_event_name in \([\s\S]*?'workplace_profile_viewed'[\s\S]*?\)[\s\S]*?p_shift_id is not null/,
  )
})

test('workplace profile analytics does not widen event identity or contact payloads', () => {
  assert.doesNotMatch(migration, /business_id|contact_phone|contact_name|media_path|email/)
  assert.doesNotMatch(migration, /alter table public\.analytics_events[\s\S]*add column/i)
})
