import {
  resolveAnalyticsSession,
  type AnalyticsEventName,
  type StoredAnalyticsSession,
} from '../domain/analytics.ts'
import { getSupabaseClient } from '../lib/supabase.ts'

const ANALYTICS_SESSION_STORAGE_KEY = 'shifthue.analytics.session.v1'
const ANALYTICS_ATTRIBUTION_STORAGE_KEY = 'shifthue.analytics.attribution.v1'

export interface CampaignAttribution {
  source?: string
  medium?: string
  campaign?: string
  content?: string
}

interface StoredCampaignAttribution {
  sessionId: string
  attribution: CampaignAttribution
}

let inMemorySession: StoredAnalyticsSession | null = null
let inMemoryAttribution: StoredCampaignAttribution | null = null

export function buildAnalyticsRpcArgs(input: {
  eventName: AnalyticsEventName
  sessionId: string
  shiftId?: string
  attribution?: CampaignAttribution
}) {
  return {
    p_event_name: input.eventName,
    p_session_id: input.sessionId,
    p_shift_id: input.shiftId ?? null,
    p_utm_source: input.attribution?.source ?? null,
    p_utm_medium: input.attribution?.medium ?? null,
    p_utm_campaign: input.attribution?.campaign ?? null,
    p_utm_content: input.attribution?.content ?? null,
  }
}

export function readCampaignAttribution(href?: string): CampaignAttribution {
  if (!href) return {}
  const url = new URL(href)
  const read = (key: string) => url.searchParams.get(key)?.trim() || undefined
  return {
    ...(read('utm_source') ? { source: read('utm_source') } : {}),
    ...(read('utm_medium') ? { medium: read('utm_medium') } : {}),
    ...(read('utm_campaign') ? { campaign: read('utm_campaign') } : {}),
    ...(read('utm_content') ? { content: read('utm_content') } : {}),
  }
}

export function resolveSessionAttribution(
  sessionId: string,
  current: CampaignAttribution,
  stored: StoredCampaignAttribution | null,
): StoredCampaignAttribution | null {
  if (Object.values(current).some(Boolean)) return { sessionId, attribution: current }
  if (stored?.sessionId === sessionId) return stored
  return null
}

function getCampaignAttributionForSession(sessionId: string, href: string | undefined): CampaignAttribution {
  const current = readCampaignAttribution(href)
  let stored = inMemoryAttribution

  try {
    const serialized = localStorage.getItem(ANALYTICS_ATTRIBUTION_STORAGE_KEY)
    if (serialized) {
      const parsed = JSON.parse(serialized) as StoredCampaignAttribution
      if (parsed && typeof parsed.sessionId === 'string' && parsed.attribution && typeof parsed.attribution === 'object') {
        stored = parsed
      }
    }
  } catch {
    // Best-effort analytics still works with storage disabled.
  }

  const resolved = resolveSessionAttribution(sessionId, current, stored)
  inMemoryAttribution = resolved

  try {
    if (resolved) localStorage.setItem(ANALYTICS_ATTRIBUTION_STORAGE_KEY, JSON.stringify(resolved))
    else localStorage.removeItem(ANALYTICS_ATTRIBUTION_STORAGE_KEY)
  } catch {
    // No impact on product flows.
  }

  return resolved?.attribution ?? {}
}

function parseStoredSession(value: string | null): StoredAnalyticsSession | null {
  if (!value) return null

  try {
    const parsed = JSON.parse(value) as Partial<StoredAnalyticsSession>
    if (
      typeof parsed.id !== 'string'
      || parsed.id.length === 0
      || typeof parsed.lastActivityAt !== 'number'
      || !Number.isFinite(parsed.lastActivityAt)
    ) {
      return null
    }

    return {
      id: parsed.id,
      lastActivityAt: parsed.lastActivityAt,
    }
  } catch {
    return null
  }
}

function createSessionId() {
  return globalThis.crypto.randomUUID()
}

export function getAnalyticsSessionId(): string {
  const nowMs = Date.now()

  try {
    const storage = typeof localStorage === 'undefined' ? null : localStorage
    if (!storage) throw new Error('ANALYTICS_STORAGE_UNAVAILABLE')

    const resolved = resolveAnalyticsSession({
      stored: parseStoredSession(storage.getItem(ANALYTICS_SESSION_STORAGE_KEY)),
      nowMs,
      createId: createSessionId,
    })

    storage.setItem(ANALYTICS_SESSION_STORAGE_KEY, JSON.stringify(resolved))
    inMemorySession = resolved
    return resolved.id
  } catch {
    const resolved = resolveAnalyticsSession({
      stored: inMemorySession,
      nowMs,
      createId: createSessionId,
    })
    inMemorySession = resolved
    return resolved.id
  }
}

export async function runAnalyticsBestEffort(task: () => Promise<unknown>): Promise<void> {
  try {
    await task()
  } catch {
    // Analytics is intentionally non-blocking for all product flows.
  }
}

export function trackAnalyticsEventBestEffort(input: {
  eventName: AnalyticsEventName
  shiftId?: string
}): void {
  void runAnalyticsBestEffort(async () => {
    const sessionId = getAnalyticsSessionId()
    const href = typeof window === 'undefined' ? undefined : window.location.href
    const { error } = await getSupabaseClient().rpc(
      'track_analytics_event',
      buildAnalyticsRpcArgs({
        ...input,
        sessionId,
        attribution: getCampaignAttributionForSession(sessionId, href),
      }),
    )

    if (error) throw new Error(error.message)
  })
}
