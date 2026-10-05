import type { Shift, ShiftBooking } from './models.ts'

export type BookingGuardReason =
  | 'already_booked'
  | 'shift_full'
  | 'shift_started'
  | 'shift_unavailable'
  | 'self_business'

export type BookingGuard =
  | { allowed: true }
  | { allowed: false; reason: BookingGuardReason }

const OCCUPYING_BOOKING_STATUSES = new Set<ShiftBooking['status']>([
  'booked',
  'confirmed',
  'checked_in',
  'completed',
])

export function getRemainingSlots(shift: Shift, bookings: ShiftBooking[]) {
  const occupiedSlots = bookings.filter(
    (booking) =>
      booking.shiftId === shift.id && OCCUPYING_BOOKING_STATUSES.has(booking.status),
  ).length

  return Math.max(shift.slotsTotal - occupiedSlots, 0)
}

interface GetBookingGuardInput {
  shift: Shift
  bookings: ShiftBooking[]
  workerId: string
  remainingSlots?: number
  isManagedByCurrentUser?: boolean
  now?: Date
}

export function getBookingGuard({
  shift,
  bookings,
  workerId,
  remainingSlots,
  isManagedByCurrentUser = false,
  now = new Date(),
}: GetBookingGuardInput): BookingGuard {
  if (shift.status !== 'open') {
    return { allowed: false, reason: 'shift_unavailable' }
  }

  if (now.getTime() >= new Date(shift.startsAt).getTime()) {
    return { allowed: false, reason: 'shift_started' }
  }

  if (isManagedByCurrentUser) {
    return { allowed: false, reason: 'self_business' }
  }

  const existingBooking = bookings.some(
    (booking) =>
      booking.shiftId === shift.id &&
      booking.workerId === workerId &&
      booking.status !== 'cancelled',
  )

  if (existingBooking) {
    return { allowed: false, reason: 'already_booked' }
  }

  const availableSlots = remainingSlots ?? getRemainingSlots(shift, bookings)

  if (availableSlots <= 0) {
    return { allowed: false, reason: 'shift_full' }
  }

  return { allowed: true }
}
