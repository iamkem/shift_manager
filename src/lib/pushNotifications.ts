import {
  disablePushSubscription,
  registerPushSubscription,
  type PushSubscriptionInput,
} from '../data/notificationData.ts'

export interface PushPlatformState {
  supported: boolean
  permission: NotificationPermission | 'unsupported'
  isIos: boolean
  standalone: boolean
  needsIosInstall: boolean
  hasServiceWorker: boolean
  hasPushManager: boolean
  hasNotification: boolean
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
  const supported = input.hasServiceWorker && input.hasNotification && (
    input.hasPushManager || (isIos && standalone)
  )
  return {
    supported,
    permission: input.hasNotification ? input.permission : 'unsupported',
    isIos,
    standalone,
    needsIosInstall: isIos && !standalone,
    hasServiceWorker: input.hasServiceWorker,
    hasPushManager: input.hasPushManager,
    hasNotification: input.hasNotification,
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
      hasServiceWorker: false,
      hasPushManager: false,
      hasNotification: false,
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

export type PushEnableResult =
  | { ok: true; status: 'enabled' }
  | { ok: false; code: 'IOS_INSTALL_REQUIRED' | 'UNSUPPORTED' | 'PERMISSION_DENIED' }

function serializePushSubscription(subscription: PushSubscription): PushSubscriptionInput {
  const serialized = subscription.toJSON()
  const p256dh = serialized.keys?.p256dh
  const auth = serialized.keys?.auth

  if (!serialized.endpoint || !p256dh || !auth) {
    throw new Error('PUSH_SUBSCRIPTION_INVALID')
  }

  return {
    endpoint: serialized.endpoint,
    p256dh,
    auth,
    expirationTime: subscription.expirationTime
      ? new Date(subscription.expirationTime).toISOString()
      : undefined,
  }
}

async function ensurePushSubscription(publicKey: string) {
  if (!publicKey.trim()) throw new Error('WEB_PUSH_PUBLIC_KEY_MISSING')

  const registration = await registerShiftHueServiceWorker()
  if (!registration) throw new Error('PUSH_UNSUPPORTED')

  if (!('pushManager' in registration)) throw new Error('PUSH_UNSUPPORTED')

  let subscription = await registration.pushManager.getSubscription()
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    })
  }

  await registerPushSubscription(serializePushSubscription(subscription))
  return subscription
}

export async function enablePushForCurrentBrowser(publicKey: string): Promise<PushEnableResult> {
  const state = getPushPlatformState()
  if (state.needsIosInstall) return { ok: false, code: 'IOS_INSTALL_REQUIRED' }
  if (!state.supported) return { ok: false, code: 'UNSUPPORTED' }

  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return { ok: false, code: 'PERMISSION_DENIED' }

  await ensurePushSubscription(publicKey)
  return { ok: true, status: 'enabled' }
}

export async function refreshGrantedPushSubscription(publicKey: string) {
  const state = getPushPlatformState()
  if (state.needsIosInstall || !state.supported || state.permission !== 'granted') return null
  return ensurePushSubscription(publicKey)
}

export async function disablePushForCurrentBrowser() {
  const subscription = await getCurrentPushSubscription()
  if (!subscription) return false

  try {
    await disablePushSubscription(subscription.endpoint)
  } catch {
    // Browser unsubscribe still protects the outgoing account if server cleanup is unavailable.
  }

  return subscription.unsubscribe()
}

const PUSH_PROMPT_SNOOZE_PREFIX = 'shifthue:push-prompt-snooze:'
const PUSH_PROMPT_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000

function getPushPromptSnoozeKey(userId: string) {
  return `${PUSH_PROMPT_SNOOZE_PREFIX}${userId}`
}

export function snoozePushPrompt(userId: string, now = new Date()): void {
  try {
    const expiresAt = new Date(now.getTime() + PUSH_PROMPT_SNOOZE_MS).toISOString()
    globalThis.localStorage?.setItem(getPushPromptSnoozeKey(userId), expiresAt)
  } catch {
    // Snooze persistence is UX-only and must never block app actions.
  }
}

export function isPushPromptSnoozed(userId: string, now = new Date()): boolean {
  try {
    const stored = globalThis.localStorage?.getItem(getPushPromptSnoozeKey(userId))
    if (!stored) return false
    const expiresAt = new Date(stored).getTime()
    if (!Number.isFinite(expiresAt) || expiresAt <= now.getTime()) {
      globalThis.localStorage?.removeItem(getPushPromptSnoozeKey(userId))
      return false
    }
    return true
  } catch {
    return false
  }
}
