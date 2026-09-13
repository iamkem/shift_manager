export type AnalyticsEventName = 'feed_viewed' | 'shift_viewed' | 'booking_cta_clicked'

export const ANALYTICS_SESSION_TIMEOUT_MS = 30 * 60 * 1000

export interface StoredAnalyticsSession {
  id: string
  lastActivityAt: number
}

export interface AnalyticsRouteEvent {
  eventName: 'feed_viewed' | 'shift_viewed'
  shiftId?: string
}

export function resolveAnalyticsSession({
  stored,
  nowMs,
  createId,
}: {
  stored: StoredAnalyticsSession | null
  nowMs: number
  createId: () => string
}): StoredAnalyticsSession {
  const expired = !stored || nowMs - stored.lastActivityAt >= ANALYTICS_SESSION_TIMEOUT_MS

  return {
    id: expired ? createId() : stored.id,
    lastActivityAt: nowMs,
  }
}

export function getBookingCtaAnalyticsEvent(shiftId: string) {
  return {
    eventName: 'booking_cta_clicked' as const,
    shiftId,
  }
}

export function resolveRouteAnalyticsEvent({
  previousKey,
  pathname,
  feedReady,
  shiftId,
}: {
  previousKey: string | null
  pathname: string
  feedReady: boolean
  shiftId?: string
}): {
  nextKey: string | null
  event?: AnalyticsRouteEvent
} {
  let nextKey: string | null = null
  let event: AnalyticsRouteEvent | undefined

  if (pathname === '/' && feedReady) {
    nextKey = 'feed:feed'
    event = { eventName: 'feed_viewed' }
  } else if (
    shiftId
    && (pathname === `/shifts/${shiftId}` || pathname === `/my-shifts/${shiftId}`)
  ) {
    nextKey = `shift:${shiftId}`
    event = { eventName: 'shift_viewed', shiftId }
  }

  if (nextKey === previousKey) return { nextKey }
  return event ? { nextKey, event } : { nextKey }
}
