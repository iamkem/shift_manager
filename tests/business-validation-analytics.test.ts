import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const migration = readFileSync(
  new URL('../supabase/migrations/20260922143000_business_validation_analytics.sql', import.meta.url),
  'utf8',
)
const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')

test('business validation analytics accepts conversion events and campaign attribution only', () => {
  assert.match(migration, /'auth_signed_in'/)
  assert.match(migration, /'business_created'/)
  assert.match(migration, /'business_shift_published'/)
  assert.match(migration, /utm_source text/)
  assert.match(migration, /utm_medium text/)
  assert.match(migration, /utm_campaign text/)
  assert.match(migration, /utm_content text/)
  assert.doesNotMatch(migration, /email|phone|display_name/i)
})

test('business validation funnel is admin-only and follows the real conversion order', () => {
  assert.match(migration, /create or replace function public\.get_business_validation_funnel/)
  assert.match(migration, /perform public\.require_analytics_admin\(\)/)
  const order = [
    'public_home_viewed',
    'public_home_business_cta_clicked',
    'auth_signed_in',
    'business_created',
    'business_shift_published',
  ]
  let cursor = -1
  for (const name of order) {
    const next = migration.indexOf("'" + name + "'", cursor + 1)
    assert.ok(next > cursor, name + ' should appear after the previous funnel step')
    cursor = next
  }
})

test('publishing an existing draft records the first publish event after the server save', () => {
  const start = appSource.indexOf('async function handlePublishBusinessShift(')
  const end = appSource.indexOf('async function handleUploadBusinessVerificationEvidence(', start)
  assert.ok(start >= 0 && end > start)
  const publishFlow = appSource.slice(start, end)
  assert.match(publishFlow, /await saveBusinessShift\([\s\S]*?publish: true,[\s\S]*?\}\)[\s\S]*?if \(shift\.shift\.status === 'draft'\) \{\s*trackAnalyticsEventBestEffort\(getBusinessShiftPublishedAnalyticsEvent\(shift\.shift\.id\)\)/)
})

test('app records authenticated business conversions only after successful actions', () => {
  assert.match(appSource, /_event === 'SIGNED_IN'[\s\S]*?auth_signed_in/)
  assert.match(appSource, /const businessId = await createBusiness\(values\)[\s\S]*?getBusinessCreatedAnalyticsEvent\(\)/)
  assert.match(appSource, /if \(publish\)[\s\S]*?getBusinessShiftPublishedAnalyticsEvent\(shiftId\)/)
})
