export interface PushPlatformState {
  supported: boolean
  permission: NotificationPermission | 'unsupported'
  isIos: boolean
  standalone: boolean
  needsIosInstall: boolean
}

export interface PushPlatformDetectionInput {
  hasServiceWorker: boolean
  hasPushManager: boolean
  hasNotification: boolean
  permission: NotificationPermission | 'unsupported'
  userAgent: string
  platform: string
  maxTouchPoints: number
  standaloneMedia: boolean
  navigatorStandalone: boolean
}

export function resolvePushPlatformState(input: PushPlatformDetectionInput): PushPlatformState {
  const iphoneOrIpad = /iPhone|iPad|iPod/i.test(input.userAgent) || /iPhone|iPad|iPod/i.test(input.platform)
  const touchMac = input.platform === 'MacIntel' && input.maxTouchPoints > 1
  const isIos = iphoneOrIpad || touchMac
  const standalone = input.standaloneMedia || input.navigatorStandalone
  const supported = input.hasServiceWorker && input.hasPushManager && input.hasNotification
  const potentialIosPush = isIos && input.hasServiceWorker && input.hasNotification

  return {
    supported,
    permission: input.hasNotification ? input.permission : 'unsupported',
    isIos,
    standalone,
    needsIosInstall: potentialIosPush && !standalone,
  }
}

export function getPushPlatformState(): PushPlatformState {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      supported: false,
      permission: 'unsupported',
      isIos: false,
      standalone: false,
      needsIosInstall: false,
    }
  }

  const navigatorWithStandalone = navigator as Navigator & { standalone?: boolean }
  const hasNotification = 'Notification' in window

  return resolvePushPlatformState({
    hasServiceWorker: 'serviceWorker' in navigator,
    hasPushManager: 'PushManager' in window,
    hasNotification,
    permission: hasNotification ? Notification.permission : 'unsupported',
    userAgent: navigator.userAgent,
    platform: navigator.platform,
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
    standaloneMedia: window.matchMedia?.('(display-mode: standalone)').matches ?? false,
    navigatorStandalone: navigatorWithStandalone.standalone === true,
  })
}

export async function registerShiftHueServiceWorker() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null
  return navigator.serviceWorker.register('/sw.js', { scope: '/' })
}

export async function getCurrentPushSubscription() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null
  const registration = await navigator.serviceWorker.getRegistration('/')
  if (!registration || !('pushManager' in registration)) return null
  return registration.pushManager.getSubscription()
}

export async function unsubscribeCurrentPushSubscription() {
  const subscription = await getCurrentPushSubscription()
  if (!subscription) return false
  return subscription.unsubscribe()
}

export function urlBase64ToUint8Array(value: string) {
  const padding = '='.repeat((4 - (value.length % 4)) % 4)
  const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/')
  const decoded = globalThis.atob(base64)
  const bytes = new Uint8Array(decoded.length)

  for (let index = 0; index < decoded.length; index += 1) {
    bytes[index] = decoded.charCodeAt(index)
  }

  return bytes
}
