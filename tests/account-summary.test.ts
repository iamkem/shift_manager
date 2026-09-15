import assert from 'node:assert/strict'
import test from 'node:test'
import type { BusinessMembership } from '../src/data/businessData.ts'
import type { MyBookingItem } from '../src/data/supabaseData.ts'
import { buildAccountActivitySummary } from '../src/domain/account.ts'
import type { BookingStatus } from '../src/domain/models.ts'

function booking(status: BookingStatus, payAmountVnd: number): MyBookingItem {
  return {
    shift: {
      id: `shift-${status}-${payAmountVnd}`,
      businessId: 'business-1',
      jobType: 'service',
      title: 'Phục vụ ca tối',
      description: '',
      startsAt: '2026-09-15T10:00:00.000Z',
      endsAt: '2026-09-15T14:00:00.000Z',
      slotsTotal: 1,
      payAmountVnd,
      address: 'Huế',
      requirements: [],
      benefits: [],
      status: 'completed',
    },
    business: {
      id: 'business-1',
      name: 'Kem Coffee',
      isVerified: true,
      address: 'Huế',
      contactName: '',
      contactPhone: '',
    },
    remainingSlots: 0,
    booking: {
      id: `booking-${status}-${payAmountVnd}`,
      shiftId: `shift-${status}-${payAmountVnd}`,
      workerId: 'worker-1',
      status,
      bookedAt: '2026-09-14T10:00:00.000Z',
    },
  }
}

function membership(id: string): BusinessMembership {
  return {
    business: {
      id,
      name: `Nơi làm việc ${id}`,
      isVerified: true,
      address: 'Huế',
      contactName: '',
      contactPhone: '',
    },
    memberRole: 'owner',
  }
}

test('completed shift money counts only bookings with completed status', () => {
  const summary = buildAccountActivitySummary([
    booking('completed', 180_000),
    booking('checked_in', 220_000),
    booking('cancelled', 300_000),
  ], [])

  assert.equal(summary.completedShiftCount, 1)
  assert.equal(summary.completedShiftPayVnd, 180_000)
})

test('activity summary counts existing workplace memberships without changing roles', () => {
  const summary = buildAccountActivitySummary([], [membership('b1'), membership('b2')])

  assert.deepEqual(summary, {
    completedShiftCount: 0,
    completedShiftPayVnd: 0,
    workplaceCount: 2,
  })
})
