export type AnalyticsEventName =
  | 'feed_viewed'
  | 'shift_viewed'
  | 'booking_cta_clicked'
  | 'public_home_viewed'
  | 'public_home_worker_cta_clicked'
  | 'public_home_business_cta_clicked'
  | 'workplace_profile_viewed'
  | 'auth_signed_in'
  | 'business_onboarding_viewed'
  | 'business_create_started'
  | 'business_created'
  | 'business_shift_editor_viewed'
  | 'business_shift_published'

export type HomeAnalyticsAudience = 'unknown' | 'anonymous' | 'authenticated'

const BUSINESS_VALIDATION_CREATIVES = ['staff_absent', 'peak_hours']

function isBusinessValidationCampaign(href: string, campaigns: string[]): boolean {
  try {
    const url = new URL(href)
    return url.searchParams.get('utm_source') === 'meta'
      && campaigns.includes(url.searchParams.get('utm_campaign') ?? '')
      && BUSINESS_VALIDATION_CREATIVES.includes(url.searchParams.get('utm_content') ?? '')
  } catch {
    return false
  }
}

export function isBusinessValidationVisit(href: string): boolean {
  return isBusinessValidationCampaign(href, ['business_validation_v1', 'business_validation_v2', 'business_validation_v3'])
}

export function isBusinessValidationRound2Visit(href: string): boolean {
  return isBusinessValidationCampaign(href, ['business_validation_v2', 'business_validation_v3'])
}

// SH-FB-001 uses a distinct organic campaign; never impersonate Meta Ads V3.
export function isFacebookOrganicBusinessVisit(href: string): boolean {
  try {
    const url = new URL(href)
    return url.pathname === '/'
      && url.searchParams.get('utm_source') === 'facebook'
      && url.searchParams.get('utm_medium') === 'organic_social'
      && url.searchParams.get('utm_campaign') === 'g5b_facebook_pilot'
      && url.searchParams.get('utm_content') === 'staff_absent_post01'
  } catch {
    return false
  }
}

export function canTrackOrganicLandingWithoutFeed({
  href,
  pathname,
  audience,
}: {
  href: string
  pathname: string
  audience: HomeAnalyticsAudience
}): boolean {
  return audience === 'anonymous' && pathname === '/' && isFacebookOrganicBusinessVisit(href)
}

export const ANALYTICS_SESSION_TIMEOUT_MS = 30 * 60 * 1000

export interface StoredAnalyticsSession {
  id: string
  lastActivityAt: number
}

export interface AnalyticsRouteEvent {
  eventName: 'feed_viewed' | 'shift_viewed' | 'public_home_viewed' | 'workplace_profile_viewed'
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

export function getPublicHomeWorkerCtaAnalyticsEvent() {
  return {
    eventName: 'public_home_worker_cta_clicked' as const,
  }
}

export function getPublicHomeBusinessCtaAnalyticsEvent() {
  return {
    eventName: 'public_home_business_cta_clicked' as const,
  }
}

export function getBusinessOnboardingViewedAnalyticsEvent() {
  return {
    eventName: 'business_onboarding_viewed' as const,
  }
}

export function getBusinessCreateStartedAnalyticsEvent() {
  return {
    eventName: 'business_create_started' as const,
  }
}

export function getBusinessCreatedAnalyticsEvent() {
  return {
    eventName: 'business_created' as const,
  }
}

export function getBusinessShiftEditorViewedAnalyticsEvent() {
  return {
    eventName: 'business_shift_editor_viewed' as const,
  }
}

export function getBusinessShiftPublishedAnalyticsEvent(shiftId: string) {
  return {
    eventName: 'business_shift_published' as const,
    shiftId,
  }
}

export function resolveRouteAnalyticsEvent({
  previousKey,
  pathname,
  feedReady,
  shiftId,
  audience,
}: {
  previousKey: string | null
  pathname: string
  feedReady: boolean
  shiftId?: string
  audience: HomeAnalyticsAudience
}): {
  nextKey: string | null
  event?: AnalyticsRouteEvent
} {
  let nextKey: string | null = null
  let event: AnalyticsRouteEvent | undefined

  if (pathname === '/' && feedReady) {
    if (audience === 'unknown') return { nextKey: null }

    if (audience === 'anonymous') {
      nextKey = 'feed:public'
      event = { eventName: 'public_home_viewed' }
    } else {
      nextKey = 'feed:member'
      event = { eventName: 'feed_viewed' }
    }
  } else if (
    shiftId
    && (pathname === `/shifts/${shiftId}` || pathname === `/my-shifts/${shiftId}`)
  ) {
    nextKey = `shift:${shiftId}`
    event = { eventName: 'shift_viewed', shiftId }
  } else {
    const workplaceMatch = pathname.match(/^\/workplaces\/([^/]+)$/)
    if (workplaceMatch?.[1]) {
      nextKey = `workplace:${workplaceMatch[1]}`
      event = { eventName: 'workplace_profile_viewed' }
    }
  }

  if (nextKey === previousKey) return { nextKey }
  return event ? { nextKey, event } : { nextKey }
}
