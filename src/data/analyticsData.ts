import {
  resolveAnalyticsSession,
  type AnalyticsEventName,
  type StoredAnalyticsSession,
} from '../domain/analytics.ts'
import { getSupabaseClient } from '../lib/supabase.ts'

const ANALYTICS_SESSION_STORAGE_KEY = 'shifthue.analytics.session.v1'

let inMemorySession: StoredAnalyticsSession | null = null

export function buildAnalyticsRpcArgs(input: {
  eventName: AnalyticsEventName
  sessionId: string
  shiftId?: string
}) {
  return {
    p_event_name: input.eventName,
    p_session_id: input.sessionId,
    p_shift_id: input.shiftId ?? null,
  }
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
    const { error } = await getSupabaseClient().rpc(
      'track_analytics_event',
      buildAnalyticsRpcArgs({ ...input, sessionId }),
    )

    if (error) throw new Error(error.message)
  })
}
