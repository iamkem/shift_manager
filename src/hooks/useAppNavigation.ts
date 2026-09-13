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

interface NavigationSnapshot {
  pathname: string
  search: string
  historyState: unknown
  popSequence: number
}

function readWindowSnapshot(popSequence = 0): NavigationSnapshot {
  return {
    pathname: window.location.pathname,
    search: window.location.search,
    historyState: window.history.state,
    popSequence,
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
  const [snapshot, setSnapshot] = useState(() => readWindowSnapshot())

  const syncSnapshot = useCallback(() => {
    setSnapshot((current) => readWindowSnapshot(current.popSequence))
  }, [])

  useEffect(() => {
    if (!getHistoryMeta(window.history.state)) {
      window.history.replaceState({ shiftHue: { appEntry: true } } satisfies ShiftHueHistoryState, '', getCurrentAppUrl())
      syncSnapshot()
    }

    const handlePopState = () => {
      setSnapshot((current) => readWindowSnapshot(current.popSequence + 1))
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [syncSnapshot])

  const url = `${snapshot.pathname}${snapshot.search}`
  const route = useMemo(
    () => parseAppRoute(snapshot.pathname, snapshot.search),
    [snapshot.pathname, snapshot.search],
  )

  const push = useCallback((nextUrl: string) => {
    const currentUrl = getCurrentAppUrl()
    if (nextUrl === currentUrl) return
    window.history.pushState(createPushedHistoryState(currentUrl), '', nextUrl)
    syncSnapshot()
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [syncSnapshot])

  const replace = useCallback((nextUrl: string) => {
    window.history.replaceState(createReplacementHistoryState(window.history.state), '', nextUrl)
    syncSnapshot()
  }, [syncSnapshot])

  const backOr = useCallback((fallbackUrl: string) => {
    if (shouldUseHistoryBack(window.history.state)) {
      window.history.back()
      return
    }
    window.history.replaceState(createReplacementHistoryState(window.history.state), '', fallbackUrl)
    syncSnapshot()
  }, [syncSnapshot])

  const pushOverlay = useCallback((overlay: string) => {
    const currentOverlay = getOverlayFromHistoryState(window.history.state)
    if (currentOverlay === overlay) return

    if (currentOverlay) {
      window.history.replaceState(createOverlayHistoryState(overlay), '', getCurrentAppUrl())
    } else {
      window.history.pushState(createOverlayHistoryState(overlay), '', getCurrentAppUrl())
    }
    syncSnapshot()
  }, [syncSnapshot])

  const clearOverlayEntry = useCallback((overlay: string) => {
    if (getOverlayFromHistoryState(window.history.state) === overlay) {
      window.history.back()
    }
  }, [])

  return {
    pathname: snapshot.pathname,
    search: snapshot.search,
    url,
    route,
    historyOverlay: getOverlayFromHistoryState(snapshot.historyState),
    popSequence: snapshot.popSequence,
    push,
    replace,
    backOr,
    pushOverlay,
    clearOverlayEntry,
  }
}
