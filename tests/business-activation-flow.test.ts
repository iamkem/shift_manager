import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
const phoneDomainSource = readFileSync(new URL('../src/domain/phoneVerification.ts', import.meta.url), 'utf8')
const migration = readFileSync(
  new URL('../supabase/migrations/20261005090000_business_activation_flow.sql', import.meta.url),
  'utf8',
)
const phoneTrustMigration = readFileSync(
  new URL('../supabase/migrations/20261005135000_business_phone_trust_policy.sql', import.meta.url),
  'utf8',
)

test('public Business intent continues through auth into workplace creation', () => {
  assert.match(appSource, /navigate\('\/business\?intent=create_shift'\)/)
  assert.match(appSource, /new URLSearchParams\(search\)\.get\('intent'\) === 'create_shift'/)
  assert.match(appSource, /openBusinessCreate\('public_intent'\)/)
  assert.match(appSource, /businessCreateContinuationRef\.current === 'create_shift'/)
})

test('successful public Business creation replaces temporary overlay entry with shift editor route', () => {
  assert.match(appSource, /businessCreateContinuationRef\.current = source === 'public_intent' \? 'create_shift' : 'dashboard'/)
  const start = appSource.indexOf('async function handleCreateBusiness(')
  const end = appSource.indexOf('async function performAcceptBusinessInvite(', start)
  assert.ok(start !== -1 && end > start)
  const createFlow = appSource.slice(start, end)
  assert.match(createFlow, /if \(continueToShift\) \{\s*\/\/[^\n]*\n(?:[^\n]*\n)*?\s*replace\(buildBusinessShiftNewUrl\(businessId, businessRouteTab\)\)/)
})

test('existing operators with create-shift intent continue directly toward a new shift', () => {
  assert.match(appSource, /openBusinessShiftNew\(preferredBusinessId\)/)
  assert.match(appSource, /buildBusinessShiftNewUrl\(businessId/)
})

test('creating a workplace no longer requires phone verification', () => {
  const createBusinessSection = migration.slice(
    migration.indexOf('create or replace function public.create_business('),
  )
  assert.ok(createBusinessSection.length > 0)
  assert.doesNotMatch(createBusinessSection, /perform public\.require_verified_phone\(\);/)
  assert.doesNotMatch(phoneDomainSource, /kind: 'create_business'/)
})

test('phone verification is a trust signal and no longer gates opening or publishing a Business shift', () => {
  assert.doesNotMatch(phoneDomainSource, /kind: 'open_business_shift_new'/)
  assert.match(phoneDomainSource, /kind: 'verify_phone'/)
  assert.match(appSource, /replace\(buildBusinessShiftNewUrl\(businessId, businessRouteTab\)\)/)
  assert.doesNotMatch(phoneTrustMigration, /perform public\.require_verified_phone\(\);/i)
  assert.match(phoneTrustMigration, /UNVERIFIED_OPEN_SHIFT_LIMIT/)
  assert.match(phoneTrustMigration, /v_open_future_count >= 3/)
})

test('activation analytics exposes the steps between auth and business creation', () => {
  assert.match(migration, /'business_onboarding_viewed'/)
  assert.match(migration, /'business_create_started'/)
  assert.match(migration, /'business_shift_editor_viewed'/)
  assert.match(appSource, /getBusinessOnboardingViewedAnalyticsEvent\(\)/)
  assert.match(appSource, /getBusinessCreateStartedAnalyticsEvent\(\)/)
  assert.match(appSource, /getBusinessShiftEditorViewedAnalyticsEvent\(\)/)
})

test('business validation funnel reports the full activation path after Round 2', () => {
  const funnelStart = migration.indexOf(
    'create or replace function public.get_business_validation_funnel(',
  )
  assert.notEqual(funnelStart, -1)
  const funnelSql = migration.slice(funnelStart)
  const order = [
    'public_home_viewed',
    'public_home_business_cta_clicked',
    'auth_signed_in',
    'business_onboarding_viewed',
    'business_create_started',
    'business_created',
    'business_shift_editor_viewed',
    'business_shift_published',
  ]

  let cursor = -1
  for (const eventName of order) {
    const next = funnelSql.indexOf(`'${eventName}'`, cursor + 1)
    assert.ok(next > cursor, `${eventName} should appear after the previous activation step`)
    cursor = next
  }
})
