import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ANALYTICS_SESSION_TIMEOUT_MS,
  canTrackOrganicLandingWithoutFeed,
  getBookingCtaAnalyticsEvent,
  getBusinessCreatedAnalyticsEvent,
  getBusinessShiftPublishedAnalyticsEvent,
  getPublicHomeBusinessCtaAnalyticsEvent,
  getPublicHomeWorkerCtaAnalyticsEvent,
  isBusinessValidationRound2Visit,
  isBusinessValidationVisit,
  isFacebookOrganicBusinessVisit,
  resolveAnalyticsSession,
  resolveRouteAnalyticsEvent,
} from '../src/domain/analytics.ts'

test('business campaign hero is shown for approved Round 1, 2 and 3 Meta creatives', () => {
  assert.equal(isBusinessValidationVisit('https://shifthue.vn/?utm_source=meta&utm_campaign=business_validation_v1&utm_content=staff_absent'), true)
  assert.equal(isBusinessValidationVisit('https://shifthue.vn/?utm_source=meta&utm_campaign=business_validation_v1&utm_content=peak_hours'), true)
  assert.equal(isBusinessValidationVisit('https://shifthue.vn/?utm_source=meta&utm_campaign=business_validation_v2&utm_content=staff_absent'), true)
  assert.equal(isBusinessValidationVisit('https://shifthue.vn/?utm_source=meta&utm_campaign=business_validation_v2&utm_content=peak_hours'), true)
  assert.equal(isBusinessValidationVisit('https://shifthue.vn/?utm_source=meta&utm_campaign=business_validation_v3&utm_content=staff_absent'), true)
  assert.equal(isBusinessValidationVisit('https://shifthue.vn/?utm_source=meta&utm_campaign=business_validation_v3&utm_content=peak_hours'), true)
  assert.equal(isBusinessValidationVisit('https://shifthue.vn/'), false)
  assert.equal(isBusinessValidationVisit('https://shifthue.vn/?utm_source=meta&utm_campaign=worker_validation_v1&utm_content=staff_absent'), false)
  assert.equal(isBusinessValidationVisit('https://shifthue.vn/?utm_source=other&utm_campaign=business_validation_v2&utm_content=staff_absent'), false)
  assert.equal(isBusinessValidationVisit('https://shifthue.vn/?utm_source=other&utm_campaign=business_validation_v3&utm_content=staff_absent'), false)
  assert.equal(isBusinessValidationVisit('https://shifthue.vn/?utm_source=meta&utm_campaign=business_validation_v3&utm_content=unapproved'), false)
  assert.equal(isBusinessValidationVisit('https://shifthue.vn/?utm_source=meta&utm_campaign=business_validation_v4&utm_content=staff_absent'), false)
  assert.equal(isBusinessValidationVisit('invalid-url'), false)
})

test('Round 2 and 3 business-only landing is isolated to approved Meta creatives', () => {
  assert.equal(isBusinessValidationRound2Visit('https://shifthue.vn/?utm_source=meta&utm_campaign=business_validation_v2&utm_content=staff_absent'), true)
  assert.equal(isBusinessValidationRound2Visit('https://shifthue.vn/?utm_source=meta&utm_campaign=business_validation_v2&utm_content=peak_hours'), true)
  assert.equal(isBusinessValidationRound2Visit('https://shifthue.vn/?utm_source=meta&utm_campaign=business_validation_v3&utm_content=staff_absent'), true)
  assert.equal(isBusinessValidationRound2Visit('https://shifthue.vn/?utm_source=meta&utm_campaign=business_validation_v3&utm_content=peak_hours'), true)
  assert.equal(isBusinessValidationRound2Visit('https://shifthue.vn/?utm_source=meta&utm_campaign=business_validation_v1&utm_content=staff_absent'), false)
  assert.equal(isBusinessValidationRound2Visit('https://shifthue.vn/?utm_source=meta&utm_campaign=business_validation_v2&utm_content=other'), false)
  assert.equal(isBusinessValidationRound2Visit('https://shifthue.vn/?utm_source=meta&utm_campaign=business_validation_v3&utm_content=unknown'), false)
  assert.equal(isBusinessValidationRound2Visit('https://shifthue.vn/?utm_source=other&utm_campaign=business_validation_v3&utm_content=staff_absent'), false)
  assert.equal(isBusinessValidationRound2Visit('https://shifthue.vn/?utm_source=meta&utm_campaign=business_validation_v4&utm_content=staff_absent'), false)
  assert.equal(isBusinessValidationRound2Visit('https://shifthue.vn/'), false)
})

test('SH-FB-001 organic Business-only landing is isolated from Meta V3 and generic Home', () => {
  const pilot = 'https://shifthue.vn/?utm_source=facebook&utm_medium=organic_social&utm_campaign=g5b_facebook_pilot&utm_content=staff_absent_post01'
  assert.equal(isFacebookOrganicBusinessVisit(pilot), true)
  assert.equal(isBusinessValidationVisit(pilot), false)
  assert.equal(isBusinessValidationRound2Visit(pilot), false)
  assert.equal(isFacebookOrganicBusinessVisit('https://shifthue.vn/'), false)
  assert.equal(isFacebookOrganicBusinessVisit(pilot.replace('utm_source=facebook', 'utm_source=meta')), false)
  assert.equal(isFacebookOrganicBusinessVisit(pilot.replace('organic_social', 'paid_social')), false)
  assert.equal(isFacebookOrganicBusinessVisit(pilot.replace('g5b_facebook_pilot', 'business_validation_v3')), false)
  assert.equal(isFacebookOrganicBusinessVisit(pilot.replace('staff_absent_post01', 'unapproved')), false)
  assert.equal(isFacebookOrganicBusinessVisit(pilot.replace('shifthue.vn/?', 'shifthue.vn/business?')), false)
  assert.equal(isFacebookOrganicBusinessVisit('not-a-url'), false)
  assert.equal(isFacebookOrganicBusinessVisit('https://shifthue.vn/?utm_source=meta&utm_campaign=business_validation_v3&utm_content=staff_absent'), false)
})

test('organic pageview bypass is anonymous-only and does not pre-count authenticated Worker feed', () => {
  const href = 'https://shifthue.vn/?utm_source=facebook&utm_medium=organic_social&utm_campaign=g5b_facebook_pilot&utm_content=staff_absent_post01'
  const readyFor = (audience: 'anonymous' | 'authenticated' | 'unknown', path = '/', url = href) =>
    canTrackOrganicLandingWithoutFeed({ href: url, pathname: path, audience })

  assert.equal(readyFor('anonymous'), true)
  assert.deepEqual(resolveRouteAnalyticsEvent({ previousKey: null, pathname: '/', feedReady: readyFor('anonymous'), audience: 'anonymous' }), {
    nextKey: 'feed:public', event: { eventName: 'public_home_viewed' },
  })
  for (const audience of ['authenticated', 'unknown'] as const) {
    assert.equal(readyFor(audience), false)
    assert.deepEqual(resolveRouteAnalyticsEvent({ previousKey: null, pathname: '/', feedReady: readyFor(audience), audience }), {
      nextKey: null,
    })
  }
  assert.equal(readyFor('anonymous', '/business'), false)
  assert.equal(readyFor('anonymous', '/', 'https://shifthue.vn/'), false)
  assert.equal(readyFor('anonymous', '/', 'https://shifthue.vn/?utm_source=meta&utm_campaign=business_validation_v3&utm_content=staff_absent'), false)
})

test('analytics session is reused inside 30 minutes and activity advances', () => {
  const stored = { id: 'session-a', lastActivityAt: 1_000 }
  const result = resolveAnalyticsSession({
    stored,
    nowMs: 1_000 + ANALYTICS_SESSION_TIMEOUT_MS - 1,
    createId: () => 'session-b',
  })

  assert.equal(result.id, 'session-a')
  assert.equal(result.lastActivityAt, 1_000 + ANALYTICS_SESSION_TIMEOUT_MS - 1)
})

test('analytics session rotates at 30 minutes of inactivity', () => {
  const result = resolveAnalyticsSession({
    stored: { id: 'session-a', lastActivityAt: 1_000 },
    nowMs: 1_000 + ANALYTICS_SESSION_TIMEOUT_MS,
    createId: () => 'session-b',
  })

  assert.equal(result.id, 'session-b')
})

test('loaded feed emits once until route lifecycle changes', () => {
  const first = resolveRouteAnalyticsEvent({
    previousKey: null,
    pathname: '/',
    feedReady: true,
    audience: 'authenticated',
  })

  assert.deepEqual(first, {
    nextKey: 'feed:member',
    event: { eventName: 'feed_viewed' },
  })

  assert.deepEqual(resolveRouteAnalyticsEvent({
    previousKey: first.nextKey,
    pathname: '/',
    feedReady: true,
    audience: 'authenticated',
  }), { nextKey: 'feed:member' })
})

test('loaded shift detail emits once per active shift route', () => {
  const first = resolveRouteAnalyticsEvent({
    previousKey: 'feed:member',
    pathname: '/shifts/shift-1',
    feedReady: true,
    shiftId: 'shift-1',
    audience: 'authenticated',
  })

  assert.deepEqual(first, {
    nextKey: 'shift:shift-1',
    event: { eventName: 'shift_viewed', shiftId: 'shift-1' },
  })
})

test('booked shift detail emits the same shift viewed analytics event', () => {
  const result = resolveRouteAnalyticsEvent({
    previousKey: null,
    pathname: '/my-shifts/shift-1',
    feedReady: true,
    shiftId: 'shift-1',
    audience: 'authenticated',
  })

  assert.deepEqual(result, {
    nextKey: 'shift:shift-1',
    event: { eventName: 'shift_viewed', shiftId: 'shift-1' },
  })
})

test('workplace profile emits one session-level view event without shift identity', () => {
  const first = resolveRouteAnalyticsEvent({
    previousKey: null,
    pathname: '/workplaces/business-1',
    feedReady: true,
    audience: 'anonymous',
  })

  assert.deepEqual(first, {
    nextKey: 'workplace:business-1',
    event: { eventName: 'workplace_profile_viewed' },
  })

  assert.deepEqual(resolveRouteAnalyticsEvent({
    previousKey: first.nextKey,
    pathname: '/workplaces/business-1',
    feedReady: true,
    audience: 'authenticated',
  }), { nextKey: 'workplace:business-1' })
})

test('leaving tracked routes clears route key so returning records a new activation', () => {
  assert.deepEqual(resolveRouteAnalyticsEvent({
    previousKey: 'shift:shift-1',
    pathname: '/my-shifts',
    feedReady: true,
    audience: 'authenticated',
  }), { nextKey: null })
})

test('anonymous root records public home view but not authenticated feed view', () => {
  assert.deepEqual(resolveRouteAnalyticsEvent({
    previousKey: null,
    pathname: '/',
    feedReady: true,
    audience: 'anonymous',
  }), {
    nextKey: 'feed:public',
    event: { eventName: 'public_home_viewed' },
  })
})

test('authenticated root preserves feed viewed analytics', () => {
  assert.deepEqual(resolveRouteAnalyticsEvent({
    previousKey: null,
    pathname: '/',
    feedReady: true,
    audience: 'authenticated',
  }), {
    nextKey: 'feed:member',
    event: { eventName: 'feed_viewed' },
  })
})

test('unresolved auth does not record a root audience event', () => {
  assert.deepEqual(resolveRouteAnalyticsEvent({
    previousKey: null,
    pathname: '/',
    feedReady: true,
    audience: 'unknown',
  }), { nextKey: null })
})

test('public home CTA analytics contains no shift or identity data', () => {
  assert.deepEqual(getPublicHomeWorkerCtaAnalyticsEvent(), {
    eventName: 'public_home_worker_cta_clicked',
  })
  assert.deepEqual(getPublicHomeBusinessCtaAnalyticsEvent(), {
    eventName: 'public_home_business_cta_clicked',
  })
})

test('business validation conversion events keep only the needed identity shape', () => {
  assert.deepEqual(getBusinessCreatedAnalyticsEvent(), {
    eventName: 'business_created',
  })
  assert.deepEqual(getBusinessShiftPublishedAnalyticsEvent('shift-1'), {
    eventName: 'business_shift_published',
    shiftId: 'shift-1',
  })
})

test('booking CTA analytics contains only event name and shift id', () => {
  assert.deepEqual(getBookingCtaAnalyticsEvent('shift-1'), {
    eventName: 'booking_cta_clicked',
    shiftId: 'shift-1',
  })
})
