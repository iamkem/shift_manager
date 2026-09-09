import type { BookingStatus } from './models.ts'

const LATE_CANCELLATION_WINDOW_MS = 12 * 60 * 60 * 1000
const NO_SHOW_GRACE_MS = 30 * 60 * 1000

export type CancellationTiming = 'early' | 'late'

export function getCancellationTiming({
  startsAt,
  cancelledAt,
}: {
  startsAt: string
  cancelledAt: string
}): CancellationTiming {
  const startsAtMs = new Date(startsAt).getTime()
  const cancelledAtMs = new Date(cancelledAt).getTime()
  return startsAtMs - cancelledAtMs < LATE_CANCELLATION_WINDOW_MS ? 'late' : 'early'
}

export type NoShowIneligibleReason = 'grace_period' | 'already_attended' | 'status_locked'

export function getNoShowEligibility({
  startsAt,
  bookingStatus,
  checkedInAt,
  now = new Date(),
}: {
  startsAt: string
  bookingStatus: BookingStatus
  checkedInAt?: string
  now?: Date
}): { allowed: true } | { allowed: false; reason: NoShowIneligibleReason } {
  if (checkedInAt || ['checked_in', 'completed', 'cancelled', 'no_show'].includes(bookingStatus)) {
    return { allowed: false, reason: 'already_attended' }
  }

  if (!['booked', 'confirmed'].includes(bookingStatus)) {
    return { allowed: false, reason: 'status_locked' }
  }

  if (now.getTime() < new Date(startsAt).getTime() + NO_SHOW_GRACE_MS) {
    return { allowed: false, reason: 'grace_period' }
  }

  return { allowed: true }
}

export function summarizeReliability({
  completedShifts,
  recentLateCancellations,
  recentNoShows,
}: {
  completedShifts: number
  recentLateCancellations: number
  recentNoShows: number
}) {
  return `${Math.max(completedShifts, 0)} ca hoàn thành · ${Math.max(recentLateCancellations, 0)} huỷ sát giờ gần đây · ${Math.max(recentNoShows, 0)} vắng mặt gần đây`
}
