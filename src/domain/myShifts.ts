import type { BookingStatus } from './models.ts'

export type MyShiftGroupKey = 'upcoming' | 'active' | 'past'

interface MyShiftLike {
  shift: {
    startsAt: string
  }
  booking: {
    status: BookingStatus
    checkedOutAt?: string
  }
}

export function getMyShiftGroup(item: MyShiftLike): MyShiftGroupKey {
  if (item.booking.status === 'booked' || item.booking.status === 'confirmed') {
    return 'upcoming'
  }

  if (item.booking.status === 'checked_in') {
    return 'active'
  }

  return 'past'
}

export function groupMyShifts<T extends MyShiftLike>(items: T[]) {
  const groups: Record<MyShiftGroupKey, T[]> = {
    upcoming: [],
    active: [],
    past: [],
  }

  for (const item of items) {
    groups[getMyShiftGroup(item)].push(item)
  }

  groups.upcoming.sort(
    (left, right) => new Date(left.shift.startsAt).getTime() - new Date(right.shift.startsAt).getTime(),
  )
  groups.active.sort(
    (left, right) => new Date(left.shift.startsAt).getTime() - new Date(right.shift.startsAt).getTime(),
  )
  groups.past.sort(
    (left, right) => new Date(right.shift.startsAt).getTime() - new Date(left.shift.startsAt).getTime(),
  )

  return groups
}
