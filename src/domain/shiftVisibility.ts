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

export interface PublishFeedNotice {
  shiftId: string
  onFeed: boolean
  marketplaceStatus: string | null
}

export function resolvePublishFeedNotice({
  shiftId,
  reportedShiftStatus,
  reportedMarketplaceStatus,
  listedShift,
  workplaceMarketplaceStatus,
  fallbackStartsAt,
  now = new Date(),
}: {
  shiftId: string
  reportedShiftStatus: string | null
  reportedMarketplaceStatus: string | null
  listedShift?: { status: string; startsAt: string } | null
  workplaceMarketplaceStatus?: string | null
  fallbackStartsAt?: string | null
  now?: Date
}): PublishFeedNotice {
  const shiftStatus = reportedShiftStatus ?? listedShift?.status ?? null
  const startsAt = listedShift?.startsAt ?? fallbackStartsAt ?? null
  const marketplaceStatus = reportedMarketplaceStatus ?? workplaceMarketplaceStatus ?? null
  const startsInFuture = Boolean(startsAt) && !hasShiftStartPassed(startsAt as string, now)

  return {
    shiftId,
    marketplaceStatus,
    onFeed: shiftStatus === 'open' && marketplaceStatus === 'active' && startsInFuture,
  }
}
