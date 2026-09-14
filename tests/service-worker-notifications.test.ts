import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { resolvePushPlatformState, urlBase64ToUint8Array } from '../src/lib/pushNotifications.ts'

const serviceWorker = await readFile(new URL('../public/sw.js', import.meta.url), 'utf8')
const manifest = JSON.parse(await readFile(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8')) as {
  id?: string
  scope?: string
  display?: string
  icons?: Array<{ src?: string; sizes?: string }>
}
const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8')
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8')

test('service worker handles push and safe notification clicks without offline caching', () => {
  assert.match(serviceWorker, /addEventListener\(['"]push['"]/)
  assert.match(serviceWorker, /addEventListener\(['"]notificationclick['"]/)
  assert.match(serviceWorker, /notification:\$\{notificationId\}/)
  assert.match(serviceWorker, /clients\.matchAll/)
  assert.match(serviceWorker, /openWindow/)
  assert.match(serviceWorker, /actionUrl/)
  assert.match(serviceWorker, /shifthue:notification-received/)
  assert.ok(serviceWorker.includes("/^\\/[^/]/"))
  assert.doesNotMatch(serviceWorker, /caches\.open|addEventListener\(['"]fetch['"]/)
})

test('manifest is installable at the root and includes app icons', () => {
  assert.equal(manifest.id, '/')
  assert.equal(manifest.scope, '/')
  assert.equal(manifest.display, 'standalone')
  assert.ok(manifest.icons?.some((icon) => icon.src === '/icons/shifthue-192.svg' && icon.sizes === '192x192'))
  assert.ok(manifest.icons?.some((icon) => icon.src === '/icons/shifthue-512.svg' && icon.sizes === '512x512'))
  assert.match(html, /apple-touch-icon[^>]+shifthue-192\.svg/)
})

test('platform detection treats iPhone browser as install-required before push', () => {
  const state = resolvePushPlatformState({
    hasServiceWorker: true,
    hasPushManager: true,
    hasNotification: true,
    permission: 'default',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
    platform: 'iPhone',
    maxTouchPoints: 5,
    standaloneMedia: false,
    navigatorStandalone: false,
  })

  assert.equal(state.supported, true)
  assert.equal(state.isIos, true)
  assert.equal(state.standalone, false)
  assert.equal(state.needsIosInstall, true)
})

test('platform detection permits installed iOS PWA even without global PushManager', () => {
  const installedWithoutGlobalPushManager = resolvePushPlatformState({
    hasServiceWorker: true,
    hasPushManager: false,
    hasNotification: true,
    permission: 'default',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
    platform: 'iPhone',
    maxTouchPoints: 5,
    standaloneMedia: true,
    navigatorStandalone: true,
  })

  assert.equal(installedWithoutGlobalPushManager.isIos, true)
  assert.equal(installedWithoutGlobalPushManager.standalone, true)
  assert.equal(installedWithoutGlobalPushManager.needsIosInstall, false)
  assert.equal(installedWithoutGlobalPushManager.supported, true)
  assert.equal(installedWithoutGlobalPushManager.hasServiceWorker, true)
  assert.equal(installedWithoutGlobalPushManager.hasNotification, true)
  assert.equal(installedWithoutGlobalPushManager.hasPushManager, false)
})

test('platform detection permits installed iPad PWA and identifies unsupported browsers', () => {
  const installed = resolvePushPlatformState({
    hasServiceWorker: true,
    hasPushManager: true,
    hasNotification: true,
    permission: 'granted',
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)',
    platform: 'MacIntel',
    maxTouchPoints: 5,
    standaloneMedia: true,
    navigatorStandalone: true,
  })
  assert.equal(installed.isIos, true)
  assert.equal(installed.standalone, true)
  assert.equal(installed.needsIosInstall, false)

  const unsupported = resolvePushPlatformState({
    hasServiceWorker: false,
    hasPushManager: false,
    hasNotification: false,
    permission: 'unsupported',
    userAgent: 'ExampleBrowser',
    platform: 'Linux',
    maxTouchPoints: 0,
    standaloneMedia: false,
    navigatorStandalone: false,
  })
  assert.equal(unsupported.supported, false)
  assert.equal(unsupported.permission, 'unsupported')
})

test('VAPID public key decoder returns bytes', () => {
  assert.deepEqual(Array.from(urlBase64ToUint8Array('AQIDBA')), [1, 2, 3, 4])
})

test('app registers service worker and refreshes notifications from worker messages', () => {
  assert.match(app, /registerShiftHueServiceWorker/)
  assert.match(app, /shifthue:notification-received/)
  assert.match(app, /navigator\.serviceWorker\.addEventListener\(['"]message['"]/)
})
