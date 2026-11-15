export function hasShiftStartPassed(startsAt: string, now = new Date()) {
  const startsAtMs = new Date(startsAt).getTime()
  return Number.isFinite(startsAtMs) && startsAtMs <= now.getTime()
}

/** Open or filled shifts whose start time has arrived are no longer upcoming. */
export function isPastDueListedShift(
  shift: { status: string; startsAt: string },
  now = new Date(),
) {
  return (shift.status === 'open' || shift.status === 'filled')
    && hasShiftStartPassed(shift.startsAt, now)
}

/** Public home and workplace feeds only show future open shifts. */
export function isVisibleOnPublicFeed(
  shift: { status: string; startsAt: string },
  now = new Date(),
) {
  return shift.status === 'open' && !hasShiftStartPassed(shift.startsAt, now)
}
