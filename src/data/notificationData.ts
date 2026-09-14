import {
  mapNotificationRow,
  type AppNotification,
  type NotificationEventType,
  type NotificationImportance,
  type NotificationRowInput,
} from '../domain/notifications.ts'
import { getSupabaseClient } from '../lib/supabase.ts'

export interface NotificationRow extends NotificationRowInput {
  notification_id: string
  event_type: NotificationEventType
  title: string
  body: string
  action_url: string
  importance: NotificationImportance
  read_at: string | null
  created_at: string
}

function asRows<T>(data: unknown): T[] {
  return Array.isArray(data) ? (data as T[]) : []
}

export async function fetchMyNotifications(limit = 50, before?: string): Promise<AppNotification[]> {
  const { data, error } = await getSupabaseClient().rpc('get_my_notifications', {
    p_limit: limit,
    p_before: before ?? null,
  })
  if (error) throw new Error(error.message)
  return asRows<NotificationRow>(data).map(mapNotificationRow)
}

export async function fetchUnreadNotificationCount() {
  const { data, error } = await getSupabaseClient().rpc('get_my_unread_notification_count')
  if (error) throw new Error(error.message)
  return Number(data ?? 0)
}

export async function markNotificationRead(notificationId: string) {
  const { error } = await getSupabaseClient().rpc('mark_notification_read', {
    p_notification_id: notificationId,
  })
  if (error) throw new Error(error.message)
}

export async function markAllNotificationsRead() {
  const { error } = await getSupabaseClient().rpc('mark_all_notifications_read')
  if (error) throw new Error(error.message)
}

export interface PushSubscriptionInput {
  endpoint: string
  p256dh: string
  auth: string
  expirationTime?: string
}

export async function registerPushSubscription(input: PushSubscriptionInput) {
  const { error } = await getSupabaseClient().rpc('register_push_subscription', {
    p_endpoint: input.endpoint,
    p_p256dh: input.p256dh,
    p_auth: input.auth,
    p_expiration_time: input.expirationTime ?? null,
  })
  if (error) throw new Error(error.message)
}

export async function disablePushSubscription(endpoint: string) {
  const { error } = await getSupabaseClient().rpc('disable_push_subscription', {
    p_endpoint: endpoint,
  })
  if (error) throw new Error(error.message)
}
