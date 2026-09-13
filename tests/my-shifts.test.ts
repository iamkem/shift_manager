import assert from 'node:assert/strict'
import test from 'node:test'
import { getMyShiftGroup, groupMyShifts } from '../src/domain/myShifts.ts'

function item(status: 'booked' | 'confirmed' | 'cancelled' | 'checked_in' | 'completed' | 'no_show', startsAt: string, checkedOutAt?: string) {
  return {
    shift: { startsAt },
    booking: { status, checkedOutAt },
  }
}

test('worker schedule groups upcoming, active and past states by lifecycle', () => {
  assert.equal(getMyShiftGroup(item('booked', '2026-09-14T10:00:00+07:00')), 'upcoming')
  assert.equal(getMyShiftGroup(item('confirmed', '2026-09-14T10:00:00+07:00')), 'upcoming')
  assert.equal(getMyShiftGroup(item('checked_in', '2026-09-13T10:00:00+07:00')), 'active')
  assert.equal(getMyShiftGroup(item('checked_in', '2026-09-13T10:00:00+07:00', '2026-09-13T14:00:00+07:00')), 'active')
  assert.equal(getMyShiftGroup(item('completed', '2026-09-12T10:00:00+07:00')), 'past')
  assert.equal(getMyShiftGroup(item('cancelled', '2026-09-12T10:00:00+07:00')), 'past')
  assert.equal(getMyShiftGroup(item('no_show', '2026-09-12T10:00:00+07:00')), 'past')
})

test('worker schedule sorts upcoming soonest first and past newest first', () => {
  const groups = groupMyShifts([
    item('booked', '2026-09-16T10:00:00+07:00'),
    item('confirmed', '2026-09-14T10:00:00+07:00'),
    item('completed', '2026-09-10T10:00:00+07:00'),
    item('cancelled', '2026-09-12T10:00:00+07:00'),
  ])

  assert.deepEqual(groups.upcoming.map((entry) => entry.shift.startsAt), [
    '2026-09-14T10:00:00+07:00',
    '2026-09-16T10:00:00+07:00',
  ])
  assert.deepEqual(groups.past.map((entry) => entry.shift.startsAt), [
    '2026-09-12T10:00:00+07:00',
    '2026-09-10T10:00:00+07:00',
  ])
})
