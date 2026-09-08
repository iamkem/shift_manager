import type { Shift, ShiftBooking } from './models.ts'

export type CancellationReason =
  | 'shift_started'
  | 'booking_locked'
  | 'shift_not_published'
  | 'shift_locked'

export interface CancellationState {
  allowed: boolean
  reason?: CancellationReason
}

interface WorkerCancellationInput {
  shift: Shift
  booking: ShiftBooking
  now?: Date
}

interface BusinessCancellationInput {
  shift: Shift
  now?: Date
}

export function getWorkerCancellationState({
  shift,
  booking,
  now = new Date(),
}: WorkerCancellationInput): CancellationState {
  if (now.getTime() >= new Date(shift.startsAt).getTime()) {
    return { allowed: false, reason: 'shift_started' }
  }

  if (booking.status !== 'booked' && booking.status !== 'confirmed') {
    return { allowed: false, reason: 'booking_locked' }
  }

  return { allowed: true }
}

export function getBusinessCancellationState({
  shift,
  now = new Date(),
}: BusinessCancellationInput): CancellationState {
  if (shift.status === 'draft') {
    return { allowed: false, reason: 'shift_not_published' }
  }

  if (shift.status !== 'open' && shift.status !== 'filled') {
    return { allowed: false, reason: 'shift_locked' }
  }

  if (now.getTime() >= new Date(shift.startsAt).getTime()) {
    return { allowed: false, reason: 'shift_started' }
  }

  return { allowed: true }
}
