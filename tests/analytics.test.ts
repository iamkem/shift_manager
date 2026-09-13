import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ANALYTICS_SESSION_TIMEOUT_MS,
  getBookingCtaAnalyticsEvent,
  resolveAnalyticsSession,
  resolveRouteAnalyticsEvent,
} from '../src/domain/analytics.ts'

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
  })

  assert.deepEqual(first, {
    nextKey: 'feed:feed',
    event: { eventName: 'feed_viewed' },
  })

  assert.deepEqual(resolveRouteAnalyticsEvent({
    previousKey: first.nextKey,
    pathname: '/',
    feedReady: true,
  }), { nextKey: 'feed:feed' })
})

test('loaded shift detail emits once per active shift route', () => {
  const first = resolveRouteAnalyticsEvent({
    previousKey: 'feed:feed',
    pathname: '/shifts/shift-1',
    feedReady: true,
    shiftId: 'shift-1',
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
  })

  assert.deepEqual(result, {
    nextKey: 'shift:shift-1',
    event: { eventName: 'shift_viewed', shiftId: 'shift-1' },
  })
})

test('leaving tracked routes clears route key so returning records a new activation', () => {
  assert.deepEqual(resolveRouteAnalyticsEvent({
    previousKey: 'shift:shift-1',
    pathname: '/my-shifts',
    feedReady: true,
  }), { nextKey: null })
})

test('booking CTA analytics contains only event name and shift id', () => {
  assert.deepEqual(getBookingCtaAnalyticsEvent('shift-1'), {
    eventName: 'booking_cta_clicked',
    shiftId: 'shift-1',
  })
})
