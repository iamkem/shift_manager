import assert from 'node:assert/strict'
import test from 'node:test'
import {
  formatNotificationBadge,
  groupNotificationsByDay,
  mapNotificationRow,
} from '../src/domain/notifications.ts'

test('maps notification RPC row without backend-only data', () => {
  const item = mapNotificationRow({
    notification_id: 'n1',
    event_type: 'business_shift_cancelled',
    title: 'Ca làm đã bị huỷ',
    body: 'Nơi làm việc đã huỷ ca Phục vụ cà phê.',
    action_url: '/my-shifts/s1?tab=upcoming',
    importance: 'important',
    read_at: null,
    created_at: '2026-09-14T10:00:00Z',
  })

  assert.deepEqual(item, {
    id: 'n1',
    eventType: 'business_shift_cancelled',
    title: 'Ca làm đã bị huỷ',
    body: 'Nơi làm việc đã huỷ ca Phục vụ cà phê.',
    actionUrl: '/my-shifts/s1?tab=upcoming',
    importance: 'important',
    readAt: undefined,
    createdAt: '2026-09-14T10:00:00Z',
  })
})

test('unread badge caps at 9+', () => {
  assert.equal(formatNotificationBadge(0), null)
  assert.equal(formatNotificationBadge(3), '3')
  assert.equal(formatNotificationBadge(10), '9+')
})

test('notification grouping separates today from earlier items', () => {
  const now = new Date('2026-09-14T18:00:00+07:00')
  const today = mapNotificationRow({
    notification_id: 'n1',
    event_type: 'worker_booking_created',
    title: 'Đã đặt ca',
    body: 'Bạn đã đặt ca.',
    action_url: '/my-shifts/s1',
    importance: 'standard',
    read_at: null,
    created_at: '2026-09-14T09:00:00+07:00',
  })
  const earlier = mapNotificationRow({
    notification_id: 'n2',
    event_type: 'verification_verified',
    title: 'Đã xác minh',
    body: 'Nơi làm việc đã được xác minh.',
    action_url: '/business/b1/verification',
    importance: 'important',
    read_at: '2026-09-13T10:30:00+07:00',
    created_at: '2026-09-13T10:00:00+07:00',
  })

  assert.deepEqual(groupNotificationsByDay([today, earlier], now), {
    today: [today],
    earlier: [earlier],
  })
})
