import assert from 'node:assert/strict'
import test from 'node:test'
import { getWorkerShiftAction } from '../src/domain/attendance.ts'
import type { Shift, ShiftBooking } from '../src/domain/models.ts'

const shift: Shift = {
  id: 'shift-1',
  businessId: 'business-1',
  jobType: 'service',
  title: 'Phục vụ ca tối',
  description: 'Hỗ trợ phục vụ khách.',
  startsAt: '2026-09-10T17:00:00+07:00',
  endsAt: '2026-09-10T22:00:00+07:00',
  slotsTotal: 3,
  payAmountVnd: 150000,
  address: 'Huế, Việt Nam',
  requirements: [],
  benefits: [],
  status: 'open',
}

const booking: ShiftBooking = {
  id: 'booking-1',
  shiftId: shift.id,
  workerId: 'worker-1',
  status: 'booked',
  bookedAt: '2026-09-08T10:00:00+07:00',
}

test('booked shift asks for reconfirmation during the final 24 hours', () => {
  const action = getWorkerShiftAction({
    shift,
    booking,
    now: new Date('2026-09-09T18:00:00+07:00'),
  })

  assert.deepEqual(action, {
    kind: 'confirm',
    label: 'Xác nhận sẽ đi',
    hint: 'Xác nhận lại để nơi làm việc biết bạn vẫn tham gia ca này.',
  })
})

test('booked shift does not ask for reconfirmation too early', () => {
  const action = getWorkerShiftAction({
    shift,
    booking,
    now: new Date('2026-09-08T18:00:00+07:00'),
  })

  assert.equal(action.kind, 'none')
})

test('confirmed shift allows check-in from 30 minutes before start', () => {
  const action = getWorkerShiftAction({
    shift,
    booking: { ...booking, status: 'confirmed', confirmedAt: '2026-09-09T18:00:00+07:00' },
    now: new Date('2026-09-10T16:35:00+07:00'),
  })

  assert.equal(action.kind, 'check_in')
  assert.equal(action.label, 'Xác nhận đã đến')
})

test('confirmed shift keeps check-in locked before the 30-minute window', () => {
  const action = getWorkerShiftAction({
    shift,
    booking: { ...booking, status: 'confirmed', confirmedAt: '2026-09-09T18:00:00+07:00' },
    now: new Date('2026-09-10T16:00:00+07:00'),
  })

  assert.equal(action.kind, 'none')
})

test('checked-in shift allows check-out after shift start', () => {
  const action = getWorkerShiftAction({
    shift,
    booking: {
      ...booking,
      status: 'checked_in',
      confirmedAt: '2026-09-09T18:00:00+07:00',
      checkedInAt: '2026-09-10T16:45:00+07:00',
    },
    now: new Date('2026-09-10T17:20:00+07:00'),
  })

  assert.equal(action.kind, 'check_out')
  assert.equal(action.label, 'Xác nhận kết thúc ca')
})

test('late-cancelled shift tells worker it was recorded as late', () => {
  const action = getWorkerShiftAction({
    shift,
    booking: {
      ...booking,
      status: 'cancelled',
      cancelledAt: '2026-09-10T10:00:00+07:00',
      cancellationSource: 'worker',
      isLateCancellation: true,
    },
    now: new Date('2026-09-10T10:05:00+07:00'),
  })

  assert.equal(action.label, 'Huỷ sát giờ')
  assert.equal(action.hint, 'Ca này được ghi nhận là huỷ sát giờ.')
})

test('checked-out shift waits for business completion confirmation', () => {
  const action = getWorkerShiftAction({
    shift,
    booking: {
      ...booking,
      status: 'checked_in',
      confirmedAt: '2026-09-09T18:00:00+07:00',
      checkedInAt: '2026-09-10T16:45:00+07:00',
      checkedOutAt: '2026-09-10T21:55:00+07:00',
    },
    now: new Date('2026-09-10T22:00:00+07:00'),
  })

  assert.deepEqual(action, {
    kind: 'none',
    label: 'Đã kết thúc ca',
    hint: 'Đang chờ nơi làm việc xác nhận ca đã hoàn thành.',
  })
})
