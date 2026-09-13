import { useCallback, useEffect, useMemo, useState } from 'react'
import { parseAppRoute } from '../domain/navigation.ts'

export interface ShiftHueHistoryMeta {
  appEntry: true
  fromUrl?: string
  overlay?: string
}

export interface ShiftHueHistoryState {
  shiftHue?: ShiftHueHistoryMeta
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function getHistoryMeta(state: unknown): ShiftHueHistoryMeta | null {
  if (!isRecord(state) || !isRecord(state.shiftHue)) return null
  if (state.shiftHue.appEntry !== true) return null

  const fromUrl = typeof state.shiftHue.fromUrl === 'string' ? state.shiftHue.fromUrl : undefined
  const overlay = typeof state.shiftHue.overlay === 'string' ? state.shiftHue.overlay : undefined
  return { appEntry: true, fromUrl, overlay }
}

function isSafeAppUrl(value: string) {
  return value.startsWith('/') && !value.startsWith('//')
}

function readWindowLocation() {
  return {
    pathname: window.location.pathname,
    search: window.location.search,
  }
}

export function getCurrentAppUrl() {
  return `${window.location.pathname}${window.location.search}`
}

export function createPushedHistoryState(currentUrl: string): ShiftHueHistoryState {
  return {
    shiftHue: {
      appEntry: true,
      fromUrl: currentUrl,
    },
  }
}

export function createOverlayHistoryState(overlay: string): ShiftHueHistoryState {
  return {
    shiftHue: {
      appEntry: true,
      overlay,
    },
  }
}

export function getOverlayFromHistoryState(state: unknown): string | null {
  return getHistoryMeta(state)?.overlay ?? null
}

export function shouldUseHistoryBack(state: unknown) {
  const fromUrl = getHistoryMeta(state)?.fromUrl
  return Boolean(fromUrl && isSafeAppUrl(fromUrl))
}

function createReplacementHistoryState(state: unknown): ShiftHueHistoryState {
  const fromUrl = getHistoryMeta(state)?.fromUrl
  return {
    shiftHue: {
      appEntry: true,
      ...(fromUrl && isSafeAppUrl(fromUrl) ? { fromUrl } : {}),
    },
  }
}

export function useAppNavigation() {
  const [location, setLocation] = useState(readWindowLocation)

  const syncLocation = useCallback(() => {
    setLocation(readWindowLocation())
  }, [])

  useEffect(() => {
    if (!getHistoryMeta(window.history.state)) {
      window.history.replaceState({ shiftHue: { appEntry: true } } satisfies ShiftHueHistoryState, '', getCurrentAppUrl())
    }

    window.addEventListener('popstate', syncLocation)
    return () => window.removeEventListener('popstate', syncLocation)
  }, [syncLocation])

  const url = `${location.pathname}${location.search}`
  const route = useMemo(
    () => parseAppRoute(location.pathname, location.search),
    [location.pathname, location.search],
  )

  const push = useCallback((nextUrl: string) => {
    const currentUrl = getCurrentAppUrl()
    if (nextUrl === currentUrl) return
    window.history.pushState(createPushedHistoryState(currentUrl), '', nextUrl)
    syncLocation()
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [syncLocation])

  const replace = useCallback((nextUrl: string) => {
    window.history.replaceState(createReplacementHistoryState(window.history.state), '', nextUrl)
    syncLocation()
  }, [syncLocation])

  const backOr = useCallback((fallbackUrl: string) => {
    if (shouldUseHistoryBack(window.history.state)) {
      window.history.back()
      return
    }
    window.history.replaceState(createReplacementHistoryState(window.history.state), '', fallbackUrl)
    syncLocation()
  }, [syncLocation])

  const pushOverlay = useCallback((overlay: string) => {
    if (getOverlayFromHistoryState(window.history.state) === overlay) return
    window.history.pushState(createOverlayHistoryState(overlay), '', getCurrentAppUrl())
  }, [])

  const clearOverlayEntry = useCallback((overlay: string) => {
    if (getOverlayFromHistoryState(window.history.state) === overlay) {
      window.history.back()
    }
  }, [])

  return {
    pathname: location.pathname,
    search: location.search,
    url,
    route,
    push,
    replace,
    backOr,
    pushOverlay,
    clearOverlayEntry,
  }
}
