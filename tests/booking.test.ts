import assert from 'node:assert/strict'
import test from 'node:test'
import type { Shift, ShiftBooking } from '../src/domain/models.ts'
import { getBookingGuard, getRemainingSlots } from '../src/domain/booking.ts'
import { isUnverifiedWorkplaceAckRequired } from '../src/domain/workplaceAcknowledgement.ts'

const futureShift: Shift = {
  id: 'shift-1',
  businessId: 'business-1',
  jobType: 'service',
  title: 'Phục vụ ca tối',
  description: 'Hỗ trợ phục vụ khách tại quán.',
  startsAt: '2026-09-10T17:00:00+07:00',
  endsAt: '2026-09-10T22:00:00+07:00',
  slotsTotal: 3,
  payAmountVnd: 150000,
  address: 'Huế, Việt Nam',
  requirements: [],
  benefits: [],
  status: 'open',
}

const booked: ShiftBooking = {
  id: 'booking-1',
  shiftId: futureShift.id,
  workerId: 'worker-1',
  status: 'booked',
  bookedAt: '2026-09-08T10:00:00+07:00',
}

test('remaining slots count active bookings only', () => {
  const cancelled: ShiftBooking = {
    ...booked,
    id: 'booking-2',
    workerId: 'worker-2',
    status: 'cancelled',
  }

  assert.equal(getRemainingSlots(futureShift, [booked, cancelled]), 2)
})

test('worker can book an open future shift with an available slot', () => {
  const result = getBookingGuard({
    shift: futureShift,
    bookings: [],
    workerId: 'worker-1',
    now: new Date('2026-09-08T12:00:00+07:00'),
  })

  assert.deepEqual(result, { allowed: true })
})

test('worker can see but cannot book a shift from a workplace they manage', () => {
  const result = getBookingGuard({
    shift: futureShift,
    bookings: [],
    workerId: 'worker-1',
    isManagedByCurrentUser: true,
    now: new Date('2026-09-08T12:00:00+07:00'),
  })

  assert.deepEqual(result, { allowed: false, reason: 'self_business' })
})

test('worker cannot book the same shift twice', () => {
  const result = getBookingGuard({
    shift: futureShift,
    bookings: [booked],
    workerId: 'worker-1',
    now: new Date('2026-09-08T12:00:00+07:00'),
  })

  assert.equal(result.allowed, false)
  assert.equal(result.reason, 'already_booked')
})

test('worker cannot book when the shift is full', () => {
  const bookings = Array.from({ length: 3 }, (_, index): ShiftBooking => ({
    ...booked,
    id: `booking-${index}`,
    workerId: `worker-${index}`,
  }))

  const result = getBookingGuard({
    shift: futureShift,
    bookings,
    workerId: 'worker-new',
    now: new Date('2026-09-08T12:00:00+07:00'),
  })

  assert.equal(result.allowed, false)
  assert.equal(result.reason, 'shift_full')
})

test('worker cannot book when server reports no remaining slots', () => {
  const result = getBookingGuard({
    shift: futureShift,
    bookings: [],
    workerId: 'worker-new',
    remainingSlots: 0,
    now: new Date('2026-09-08T12:00:00+07:00'),
  })

  assert.equal(result.allowed, false)
  assert.equal(result.reason, 'shift_full')
})

test('worker cannot book a shift that already started', () => {
  const result = getBookingGuard({
    shift: futureShift,
    bookings: [],
    workerId: 'worker-1',
    now: new Date('2026-09-10T17:01:00+07:00'),
  })

  assert.equal(result.allowed, false)
  assert.equal(result.reason, 'shift_started')
})

test('worker cannot book a shift that is not open', () => {
  const result = getBookingGuard({
    shift: { ...futureShift, status: 'cancelled' },
    bookings: [],
    workerId: 'worker-1',
    now: new Date('2026-09-08T12:00:00+07:00'),
  })

  assert.equal(result.allowed, false)
  assert.equal(result.reason, 'shift_unavailable')
})

test('detects the stable unverified workplace acknowledgement gate', () => {
  assert.equal(
    isUnverifiedWorkplaceAckRequired(new Error('UNVERIFIED_WORKPLACE_ACK_REQUIRED')),
    true,
  )
  assert.equal(isUnverifiedWorkplaceAckRequired(new Error('SHIFT_FULL')), false)
})
