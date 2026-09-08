import assert from 'node:assert/strict'
import test from 'node:test'
import { getBusinessCancellationState, getWorkerCancellationState } from '../src/domain/cancellation.ts'
import type { Shift, ShiftBooking } from '../src/domain/models.ts'

const futureShift: Shift = {
  id: 'shift-1',
  businessId: 'business-1',
  jobType: 'service',
  title: 'Phục vụ ca tối',
  description: 'Đón khách và dọn bàn.',
  startsAt: '2026-09-10T12:00:00.000Z',
  endsAt: '2026-09-10T16:00:00.000Z',
  slotsTotal: 2,
  payAmountVnd: 150000,
  address: 'Huế',
  requirements: [],
  benefits: [],
  status: 'filled',
}

const booking: ShiftBooking = {
  id: 'booking-1',
  shiftId: 'shift-1',
  workerId: 'worker-1',
  status: 'confirmed',
  bookedAt: '2026-09-08T12:00:00.000Z',
}

const beforeStart = new Date('2026-09-10T11:00:00.000Z')
const afterStart = new Date('2026-09-10T12:01:00.000Z')

test('worker can cancel booked or confirmed shift before start', () => {
  assert.equal(getWorkerCancellationState({ shift: futureShift, booking, now: beforeStart }).allowed, true)
  assert.equal(
    getWorkerCancellationState({ shift: futureShift, booking: { ...booking, status: 'booked' }, now: beforeStart }).allowed,
    true,
  )
})

test('worker cannot cancel after shift starts', () => {
  const state = getWorkerCancellationState({ shift: futureShift, booking, now: afterStart })
  assert.equal(state.allowed, false)
  assert.equal(state.reason, 'shift_started')
})

test('worker cannot cancel after check-in', () => {
  const state = getWorkerCancellationState({
    shift: futureShift,
    booking: { ...booking, status: 'checked_in' },
    now: beforeStart,
  })
  assert.equal(state.allowed, false)
  assert.equal(state.reason, 'booking_locked')
})

test('business can cancel published future shift', () => {
  assert.equal(getBusinessCancellationState({ shift: futureShift, now: beforeStart }).allowed, true)
  assert.equal(
    getBusinessCancellationState({ shift: { ...futureShift, status: 'open' }, now: beforeStart }).allowed,
    true,
  )
})

test('business does not cancel drafts through cancellation flow', () => {
  const state = getBusinessCancellationState({
    shift: { ...futureShift, status: 'draft' },
    now: beforeStart,
  })
  assert.equal(state.allowed, false)
  assert.equal(state.reason, 'shift_not_published')
})

test('business cannot cancel a shift after start', () => {
  const state = getBusinessCancellationState({ shift: futureShift, now: afterStart })
  assert.equal(state.allowed, false)
  assert.equal(state.reason, 'shift_started')
})
