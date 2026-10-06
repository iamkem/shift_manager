export type NotificationImportance = 'standard' | 'important'

export type NotificationEventType =
  | 'worker_booking_created'
  | 'business_booking_received'
  | 'worker_booking_cancelled'
  | 'business_shift_cancelled'
  | 'shift_materially_changed'
  | 'booking_reconfirm_due'
  | 'worker_booking_confirmed'
  | 'shift_start_soon'
  | 'worker_checked_in'
  | 'worker_checked_out'
  | 'booking_completed'
  | 'worker_no_show'
  | 'verification_info_requested'
  | 'verification_rejected'
  | 'verification_verified'
  | 'verification_under_review'
  | 'verification_revoked'
  | 'security_alert'

export interface NotificationRowInput {
  notification_id: string
  event_type: NotificationEventType
  title: string
  body: string
  action_url: string
  importance: NotificationImportance
  read_at: string | null
  created_at: string
}

export interface AppNotification {
  id: string
  eventType: NotificationEventType
  title: string
  body: string
  actionUrl: string
  importance: NotificationImportance
  readAt?: string
  createdAt: string
}

export interface NotificationDayGroups {
  today: AppNotification[]
  earlier: AppNotification[]
}

export function mapNotificationRow(row: NotificationRowInput): AppNotification {
  return {
    id: row.notification_id,
    eventType: row.event_type,
    title: row.title,
    body: row.body,
    actionUrl: row.action_url,
    importance: row.importance,
    readAt: row.read_at ?? undefined,
    createdAt: row.created_at,
  }
}

export function formatNotificationBadge(count: number) {
  if (count <= 0) return null
  return count > 9 ? '9+' : String(count)
}

function isSameLocalDate(left: Date, right: Date) {
  return left.getFullYear() === right.getFullYear()
    && left.getMonth() === right.getMonth()
    && left.getDate() === right.getDate()
}

export function groupNotificationsByDay(
  items: AppNotification[],
  now = new Date(),
): NotificationDayGroups {
  const today: AppNotification[] = []
  const earlier: AppNotification[] = []

  for (const item of items) {
    const createdAt = new Date(item.createdAt)
    if (isSameLocalDate(createdAt, now)) today.push(item)
    else earlier.push(item)
  }

  return { today, earlier }
}

export function formatNotificationRelativeTime(createdAt: string, now = new Date()) {
  const createdMs = new Date(createdAt).getTime()
  const diffMs = Math.max(now.getTime() - createdMs, 0)
  const minutes = Math.floor(diffMs / 60_000)

  if (minutes < 1) return 'Vừa xong'
  if (minutes < 60) return `${minutes} phút trước`

  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} giờ trước`

  const date = new Date(createdAt)
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
  }).format(date)
}
