import type { BusinessMembership } from '../data/businessData.ts'
import type { MyBookingItem } from '../data/supabaseData.ts'

export interface AccountSummary {
  displayName: string
  school?: string
  completedShifts: number
  punctualityRate?: number
}

export interface AccountActivitySummary {
  completedShiftCount: number
  completedShiftPayVnd: number
  workplaceCount: number
}

export function buildAccountActivitySummary(
  bookings: MyBookingItem[],
  memberships: BusinessMembership[],
): AccountActivitySummary {
  let completedShiftCount = 0
  let completedShiftPayVnd = 0

  for (const item of bookings) {
    if (item.booking.status !== 'completed') continue
    completedShiftCount += 1
    completedShiftPayVnd += Math.max(item.shift.payAmountVnd, 0)
  }

  return {
    completedShiftCount,
    completedShiftPayVnd,
    workplaceCount: memberships.length,
  }
}
