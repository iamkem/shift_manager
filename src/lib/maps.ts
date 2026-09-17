import type { WorkplaceLocation } from '../domain/workplace.ts'

function getLocationQuery(location: WorkplaceLocation) {
  if (location.latitude !== null && location.longitude !== null) {
    return `${location.latitude},${location.longitude}`
  }
  return location.address
}

export function buildGoogleMapsExternalUrl(location: WorkplaceLocation) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(getLocationQuery(location))}`
}

export function buildGoogleMapsEmbedUrl(location: WorkplaceLocation, apiKey: string) {
  return `https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(apiKey)}&q=${encodeURIComponent(getLocationQuery(location))}`
}

export interface GoogleMapsLatLng {
  lat: () => number
  lng: () => number
}

export interface GoogleMapsClickEvent {
  latLng?: GoogleMapsLatLng | null
}

export interface GoogleMapsMapLike {
  addListener: (eventName: 'click', handler: (event: GoogleMapsClickEvent) => void) => unknown
}

export interface GoogleMapsMarkerLike {
  setPosition: (position: { lat: number; lng: number }) => void
}

export interface GoogleMapsNamespace {
  Map: new (
    element: HTMLElement,
    options: { center: { lat: number; lng: number }; zoom: number; mapTypeControl?: boolean; streetViewControl?: boolean },
  ) => GoogleMapsMapLike
  Marker: new (options: {
    map: GoogleMapsMapLike
    position: { lat: number; lng: number }
  }) => GoogleMapsMarkerLike
}

let googleMapsPromise: Promise<GoogleMapsNamespace> | null = null
let googleMapsAuthFailed = false
const googleMapsAuthFailureListeners = new Set<() => void>()
let googleMapsAuthHandlerInstalled = false

function installGoogleMapsAuthFailureHandler() {
  if (googleMapsAuthHandlerInstalled) return
  googleMapsAuthHandlerInstalled = true

  const target = globalThis as typeof globalThis & { gm_authFailure?: () => void }
  target.gm_authFailure = () => {
    googleMapsAuthFailed = true
    googleMapsPromise = null
    for (const listener of googleMapsAuthFailureListeners) listener()
  }
}

export function subscribeGoogleMapsAuthFailure(listener: () => void) {
  installGoogleMapsAuthFailureHandler()
  googleMapsAuthFailureListeners.add(listener)
  if (googleMapsAuthFailed) queueMicrotask(listener)
  return () => googleMapsAuthFailureListeners.delete(listener)
}

function getLoadedGoogleMaps() {
  return (globalThis as typeof globalThis & {
    google?: { maps?: GoogleMapsNamespace }
  }).google?.maps ?? null
}

export function loadGoogleMapsJs(): Promise<GoogleMapsNamespace> {
  installGoogleMapsAuthFailureHandler()
  if (googleMapsAuthFailed) return Promise.reject(new Error('GOOGLE_MAPS_AUTH_FAILED'))

  const loaded = getLoadedGoogleMaps()
  if (loaded) return Promise.resolve(loaded)
  if (googleMapsPromise) return googleMapsPromise

  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim()
  if (!apiKey) return Promise.reject(new Error('GOOGLE_MAPS_KEY_MISSING'))

  googleMapsPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-shifthue-google-maps]')
    const script = existing ?? document.createElement('script')

    const handleLoad = () => {
      const maps = getLoadedGoogleMaps()
      if (maps) resolve(maps)
      else {
        googleMapsPromise = null
        reject(new Error('GOOGLE_MAPS_LOAD_FAILED'))
      }
    }
    const handleError = () => {
      googleMapsPromise = null
      reject(new Error('GOOGLE_MAPS_LOAD_FAILED'))
    }

    script.addEventListener('load', handleLoad, { once: true })
    script.addEventListener('error', handleError, { once: true })

    if (!existing) {
      script.dataset.shifthueGoogleMaps = 'true'
      script.async = true
      script.defer = true
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&v=weekly`
      document.head.appendChild(script)
    }
  })

  return googleMapsPromise
}
