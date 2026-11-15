import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import {
  isPushPromptSnoozed,
  resolvePushPlatformState,
  snoozePushPrompt,
} from '../src/lib/pushNotifications.ts'

const migration = await readFile(
  new URL('../supabase/migrations/20260914183000_push_subscriptions.sql', import.meta.url),
  'utf8',
)
const pushLib = await readFile(new URL('../src/lib/pushNotifications.ts', import.meta.url), 'utf8')
const data = await readFile(new URL('../src/data/notificationData.ts', import.meta.url), 'utf8')
const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8')
const center = await readFile(new URL('../src/components/NotificationCenter.tsx', import.meta.url), 'utf8')
const prompt = await readFile(new URL('../src/components/PushPrompt.tsx', import.meta.url), 'utf8')

test('push subscriptions are private and bound to auth uid by narrow RPCs', () => {
  assert.match(migration, /create table public\.push_subscriptions/i)
  assert.match(migration, /endpoint text not null unique/i)
  assert.match(migration, /alter table public\.push_subscriptions enable row level security/i)
  assert.match(migration, /revoke all on table public\.push_subscriptions from anon, authenticated/i)
  assert.match(migration, /create or replace function public\.register_push_subscription/i)
  assert.match(migration, /user_id\s*=\s*auth\.uid\(\)/i)
  assert.match(migration, /create or replace function public\.disable_push_subscription/i)
  assert.match(migration, /endpoint\s*=\s*p_endpoint[\s\S]*user_id\s*=\s*auth\.uid\(\)/i)
  assert.doesNotMatch(migration, /register_push_subscription\s*\([^)]*p_user_id/i)
})

test('frontend subscription adapters never accept a caller supplied user id', () => {
  assert.match(data, /export interface PushSubscriptionInput/)
  assert.match(data, /register_push_subscription/)
  assert.match(data, /p_endpoint:\s*input\.endpoint/)
  assert.match(data, /p_p256dh:\s*input\.p256dh/)
  assert.match(data, /p_auth:\s*input\.auth/)
  assert.match(data, /disable_push_subscription/)
  assert.doesNotMatch(data, /p_user_id/)
})

test('permission is requested only inside explicit push enable lifecycle', () => {
  const matches = [...pushLib.matchAll(/Notification\.requestPermission\(\)/g)]
  assert.equal(matches.length, 1)
  assert.match(pushLib, /export async function enablePushForCurrentBrowser[\s\S]*Notification\.requestPermission\(\)/)
  assert.match(pushLib, /refreshGrantedPushSubscription/)
})

test('iOS browser remains install-guided even before push APIs are exposed', () => {
  const state = resolvePushPlatformState({
    hasServiceWorker: true,
    hasPushManager: false,
    hasNotification: false,
    permission: 'unsupported',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
    platform: 'iPhone',
    maxTouchPoints: 5,
    standaloneMedia: false,
    navigatorStandalone: false,
  })
  assert.equal(state.needsIosInstall, true)
})

test('push prompt snooze is account-scoped and lasts exactly seven days', () => {
  const storage = new Map<string, string>()
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    },
  })

  try {
    const now = new Date('2026-09-14T10:00:00Z')
    snoozePushPrompt('user-a', now)
    assert.ok([...storage.keys()].some((key) => key === 'shifthue:push-prompt-snooze:user-a'))
    assert.equal(isPushPromptSnoozed('user-a', new Date('2026-09-21T09:59:59Z')), true)
    assert.equal(isPushPromptSnoozed('user-a', new Date('2026-09-21T10:00:00Z')), false)
    assert.equal(isPushPromptSnoozed('user-b', now), false)
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete (globalThis as { localStorage?: unknown }).localStorage
  }
})

test('notification center and soft prompt expose approved Vietnamese push UX', () => {
  assert.match(center, /Nhận thông báo trên iPhone/)
  assert.match(center, /Đưa ShiftHuế ra Màn hình chính để nhận nhắc ca kể cả khi Safari đang đóng\./)
  assert.match(center, /Safari → Chia sẻ → Thêm vào Màn hình chính → mở ShiftHuế từ biểu tượng vừa thêm\./)
  assert.match(center, /Thông báo quan trọng đang bật/)
  assert.match(center, /Thông báo trình duyệt đang bị tắt\./)
  assert.match(prompt, /Đừng bỏ lỡ thay đổi về ca/)
  assert.match(prompt, /Bật thông báo/)
  assert.match(prompt, /Để sau/)
})

test('soft prompt is triggered by meaningful successful actions and logout cleans subscription', () => {
  assert.match(app, /bookShift\(item\.shift\.id\)[\s\S]{0,500}maybeShowPushPrompt/)
  assert.match(app, /publish:\s*true[\s\S]{0,2500}maybeShowPushPrompt/)
  assert.match(app, /disablePushForCurrentBrowser/)
  assert.match(app, /refreshGrantedPushSubscription/)
})
