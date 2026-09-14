import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8')
const center = await readFile(new URL('../src/components/NotificationCenter.tsx', import.meta.url), 'utf8')
const bell = await readFile(new URL('../src/components/NotificationBell.tsx', import.meta.url), 'utf8')
const styles = await readFile(new URL('../src/styles.css', import.meta.url), 'utf8')

test('bell belongs to authenticated topbar and caps unread display', () => {
  assert.match(app, /<NotificationBell/)
  assert.match(bell, /formatNotificationBadge/)
  assert.match(bell, /aria-label="Thông báo"/)
})

test('opening center does not mark all notifications read', () => {
  assert.doesNotMatch(center, /onOpen[\s\S]{0,300}markAll/i)
  assert.match(center, /Đánh dấu tất cả đã đọc/)
})

test('notification center has desktop popover and mobile sheet behavior', () => {
  assert.match(styles, /\.notification-center/)
  assert.match(styles, /@media\s*\(max-width:\s*760px\)[\s\S]*notification-center/)
})

test('notification center supports retry and pagination without marking on open', () => {
  assert.match(center, /onRetry/)
  assert.match(center, /onLoadMore/)
  assert.match(center, /Xem thêm/)
  assert.match(app, /fetchMyNotifications\(50/)
  assert.match(app, /window\.setInterval[\s\S]{0,300}60_000/)
})

test('unsupported iOS Home Screen push uses user-facing copy without technical diagnostics', () => {
  assert.match(center, /Thiết bị này chưa hỗ trợ thông báo ngoài ứng dụng/)
  assert.match(center, /pushState\.isIos && pushState\.standalone/)
  assert.doesNotMatch(center, /Kiểm tra Web Push|Service Worker|Push API/)
})

test('notification requests cannot write stale account results after session changes', () => {
  assert.match(app, /notificationUserIdRef/)
  assert.match(app, /notificationUserIdRef\.current !== requestUserId/)
})
