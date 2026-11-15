import type { BusinessShiftSummary } from '../data/businessData.ts'
import { isPastDueListedShift } from './shiftVisibility.ts'

export type BusinessShiftGroupKey = 'active' | 'upcoming' | 'past'

export interface BusinessShiftGroups {
  active: BusinessShiftSummary[]
  upcoming: BusinessShiftSummary[]
  past: BusinessShiftSummary[]
}

function activePriority(item: BusinessShiftSummary) {
  if (item.pendingCompletionWorkers > 0) return 0
  if (item.shift.status === 'in_progress') return 1
  if (item.shift.status === 'draft') return 2
  return 3
}

export function groupBusinessDashboardShifts(
  shifts: BusinessShiftSummary[],
  now = new Date(),
): BusinessShiftGroups {
  const active: BusinessShiftSummary[] = []
  const upcoming: BusinessShiftSummary[] = []
  const past: BusinessShiftSummary[] = []

  for (const item of shifts) {
    if (item.pendingCompletionWorkers > 0 || item.shift.status === 'draft' || item.shift.status === 'in_progress') {
      active.push(item)
      continue
    }

    if ((item.shift.status === 'open' || item.shift.status === 'filled') && !isPastDueListedShift(item.shift, now)) {
      upcoming.push(item)
      continue
    }

    past.push(item)
  }

  active.sort((a, b) => {
    const priority = activePriority(a) - activePriority(b)
    if (priority !== 0) return priority
    return new Date(a.shift.startsAt).getTime() - new Date(b.shift.startsAt).getTime()
  })
  upcoming.sort((a, b) => new Date(a.shift.startsAt).getTime() - new Date(b.shift.startsAt).getTime())
  past.sort((a, b) => new Date(b.shift.startsAt).getTime() - new Date(a.shift.startsAt).getTime())

  return { active, upcoming, past }
}
