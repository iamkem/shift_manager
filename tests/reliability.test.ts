import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getCancellationTiming,
  getNoShowEligibility,
  summarizeReliability,
} from '../src/domain/reliability.ts'

const startsAt = '2026-09-10T12:00:00.000Z'

test('cancellation at least 12 hours before shift is early', () => {
  assert.equal(
    getCancellationTiming({ startsAt, cancelledAt: '2026-09-10T00:00:00.000Z' }),
    'early',
  )
})

test('cancellation less than 12 hours before shift is late', () => {
  assert.equal(
    getCancellationTiming({ startsAt, cancelledAt: '2026-09-10T00:00:01.000Z' }),
    'late',
  )
})

test('business can mark no-show 30 minutes after start when worker never checked in', () => {
  const result = getNoShowEligibility({
    startsAt,
    bookingStatus: 'confirmed',
    checkedInAt: undefined,
    now: new Date('2026-09-10T12:30:00.000Z'),
  })

  assert.equal(result.allowed, true)
})

test('business cannot mark no-show before grace period ends', () => {
  const result = getNoShowEligibility({
    startsAt,
    bookingStatus: 'confirmed',
    checkedInAt: undefined,
    now: new Date('2026-09-10T12:29:59.000Z'),
  })

  assert.equal(result.allowed, false)
  assert.equal(result.reason, 'grace_period')
})

test('business cannot mark no-show after worker checked in', () => {
  const result = getNoShowEligibility({
    startsAt,
    bookingStatus: 'checked_in',
    checkedInAt: '2026-09-10T12:05:00.000Z',
    now: new Date('2026-09-10T13:00:00.000Z'),
  })

  assert.equal(result.allowed, false)
  assert.equal(result.reason, 'already_attended')
})

test('reliability summary uses concrete recent signals instead of a score', () => {
  const summary = summarizeReliability({
    completedShifts: 6,
    recentLateCancellations: 1,
    recentNoShows: 0,
  })

  assert.equal(summary, '6 ca hoàn thành · 1 huỷ sát giờ gần đây · 0 vắng mặt gần đây')
})
