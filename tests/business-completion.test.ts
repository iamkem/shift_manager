import assert from 'node:assert/strict'
import test from 'node:test'
import type { ShiftBooking } from '../src/domain/models.ts'
import { getBusinessCompletionState } from '../src/domain/businessCompletion.ts'

const booking: ShiftBooking = {
  id: 'booking-1',
  shiftId: 'shift-1',
  workerId: 'worker-1',
  status: 'checked_in',
  bookedAt: '2026-09-08T12:00:00.000Z',
  confirmedAt: '2026-09-08T13:00:00.000Z',
  checkedInAt: '2026-09-08T14:00:00.000Z',
}

test('checked-out worker can be confirmed complete by business', () => {
  const state = getBusinessCompletionState({
    ...booking,
    checkedOutAt: '2026-09-08T15:00:00.000Z',
  })

  assert.equal(state.canComplete, true)
  assert.equal(state.label, 'Chờ xác nhận hoàn thành')
})

test('worker who has not checked out cannot be completed yet', () => {
  const state = getBusinessCompletionState(booking)

  assert.equal(state.canComplete, false)
  assert.equal(state.label, 'Đang trong ca')
})

test('completed worker-shift is terminal', () => {
  const state = getBusinessCompletionState({
    ...booking,
    status: 'completed',
    checkedOutAt: '2026-09-08T15:00:00.000Z',
  })

  assert.equal(state.canComplete, false)
  assert.equal(state.label, 'Đã hoàn thành')
})
