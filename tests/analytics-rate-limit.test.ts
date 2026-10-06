import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const migration = readFileSync(
  new URL('../supabase/migrations/20261006130234_analytics_ingest_rate_limit.sql', import.meta.url),
  'utf8',
)
const analyticsData = readFileSync(
  new URL('../src/data/analyticsData.ts', import.meta.url),
  'utf8',
)

test('analytics rate-limit state is private and stores no raw IP address', () => {
  assert.match(migration, /create table if not exists private\.analytics_ingest_rate_limits/)
  assert.match(migration, /scope text not null check \(scope in \('session', 'user', 'ip'\)\)/)
  assert.match(
    migration,
    /revoke all on table private\.analytics_ingest_rate_limits\s+from public, anon, authenticated/,
  )
  assert.match(migration, /hashtextextended\('analytics-ip:' \|\| v_source_ip, 0\)/)
  assert.doesNotMatch(migration, /source_ip\s+text\s+not null/)
})

test('analytics ingestion is bounded per session account and source IP', () => {
  assert.match(migration, /v_count > 20[\s\S]*ANALYTICS_RATE_LIMIT/)
  assert.match(migration, /v_count > 60[\s\S]*ANALYTICS_RATE_LIMIT/)
  assert.match(migration, /v_count > 120[\s\S]*ANALYTICS_RATE_LIMIT/)
  assert.match(migration, /on conflict \(scope, key_hash, bucket_start\)[\s\S]*event_count = private\.analytics_ingest_rate_limits\.event_count \+ 1/)
  assert.match(migration, /v_headers ->> 'x-forwarded-for'/)
  assert.match(migration, /v_headers ->> 'x-real-ip'/)
})

test('public analytics RPC remains callable but authenticated-only conversion events keep their auth gate', () => {
  assert.match(
    migration,
    /grant execute on function public\.track_analytics_event\([\s\S]*\) to anon, authenticated/,
  )
  assert.match(migration, /'auth_signed_in'[\s\S]*'business_shift_published'[\s\S]*v_user_id is null/)
  assert.match(migration, /message = 'AUTH_REQUIRED'/)
})

test('expired analytics limiter buckets are cleaned automatically', () => {
  assert.match(migration, /cleanup-analytics-ingest-rate-limits/)
  assert.match(migration, /'17 \* \* \* \*'/)
  assert.match(
    migration,
    /delete from private\.analytics_ingest_rate_limits[\s\S]*bucket_start < now\(\) - interval '2 hours'/,
  )
})

test('analytics rate-limit errors remain non-blocking for product flows', () => {
  assert.match(analyticsData, /export async function runAnalyticsBestEffort/)
  assert.match(analyticsData, /catch \{[\s\S]*Analytics is intentionally non-blocking/)
  assert.match(
    analyticsData,
    /void runAnalyticsBestEffort\(async \(\) => \{[\s\S]*track_analytics_event/,
  )
})
