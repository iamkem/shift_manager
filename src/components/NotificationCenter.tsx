import { useEffect, useMemo, useState } from 'react'
import {
  formatNotificationRelativeTime,
  groupNotificationsByDay,
  type AppNotification,
} from '../domain/notifications.ts'
import type { PushPlatformState } from '../lib/pushNotifications.ts'

interface NotificationCenterProps {
  open: boolean
  items: AppNotification[]
  unreadCount: number
  loading: boolean
  loadingMore: boolean
  hasMore: boolean
  errorMessage: string | null
  pushState: PushPlatformState
  pushBusy: boolean
  pushErrorMessage: string | null
  onClose: () => void
  onMarkAllRead: () => void
  onOpenItem: (item: AppNotification) => void
  onLoadMore: () => void
  onRetry: () => void
  onEnablePush: () => void
}

function NotificationGroup({
  title,
  items,
  onOpenItem,
}: {
  title: string
  items: AppNotification[]
  onOpenItem: (item: AppNotification) => void
}) {
  if (items.length === 0) return null

  return (
    <section className="notification-group" aria-label={title}>
      <h3>{title}</h3>
      <div className="notification-list">
        {items.map((item) => (
          <button
            className={item.readAt ? 'notification-item' : 'notification-item notification-item--unread'}
            type="button"
            key={item.id}
            onClick={() => onOpenItem(item)}
          >
            <span className="notification-item__marker" aria-hidden="true" />
            <span className="notification-item__content">
              <strong>{item.title}</strong>
              <span>{item.body}</span>
              <time dateTime={item.createdAt}>{formatNotificationRelativeTime(item.createdAt)}</time>
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}

export function NotificationCenter({
  open,
  items,
  unreadCount,
  loading,
  loadingMore,
  hasMore,
  errorMessage,
  pushState,
  pushBusy,
  pushErrorMessage,
  onClose,
  onMarkAllRead,
  onOpenItem,
  onLoadMore,
  onRetry,
  onEnablePush,
}: NotificationCenterProps) {
  const groups = useMemo(() => groupNotificationsByDay(items), [items])
  const [pushHelp, setPushHelp] = useState<'ios-install' | 'denied' | null>(null)

  useEffect(() => {
    if (!open) return undefined

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose, open])

  if (!open) return null

  return (
    <div className="notification-center" role="dialog" aria-label="Thông báo">
      <div className="notification-center__header">
        <div>
          <p className="section-kicker">Cập nhật của bạn</p>
          <h2>Thông báo</h2>
        </div>
        <button className="notification-center__close" type="button" onClick={onClose} aria-label="Đóng thông báo">
          ×
        </button>
      </div>

      <div className="notification-center__toolbar">
        <span>{unreadCount > 0 ? `${unreadCount} chưa đọc` : 'Đã xem hết'}</span>
        <button type="button" onClick={onMarkAllRead} disabled={unreadCount === 0}>
          Đánh dấu tất cả đã đọc
        </button>
      </div>

      <div className="notification-center__body">
        {loading && items.length === 0 ? (
          <p className="notification-center__state">Đang tải thông báo…</p>
        ) : errorMessage && items.length === 0 ? (
          <div className="notification-center__state">
            <p>{errorMessage}</p>
            <button className="secondary-button" type="button" onClick={onRetry}>Thử lại</button>
          </div>
        ) : items.length === 0 ? (
          <p className="notification-center__state">Chưa có thông báo nào.</p>
        ) : (
          <>
            {errorMessage ? <p className="notification-center__inline-error">{errorMessage}</p> : null}
            <NotificationGroup title="Hôm nay" items={groups.today} onOpenItem={onOpenItem} />
            <NotificationGroup title="Trước đó" items={groups.earlier} onOpenItem={onOpenItem} />
            {hasMore ? (
              <button
                className="notification-center__more"
                type="button"
                onClick={onLoadMore}
                disabled={loadingMore}
              >
                {loadingMore ? 'Đang tải…' : 'Xem thêm'}
              </button>
            ) : null}
          </>
        )}
      </div>

      {pushState.needsIosInstall ? (
        <div className="notification-center__push">
          <strong>Nhận thông báo trên iPhone</strong>
          <p>Đưa ShiftHuế ra Màn hình chính để nhận nhắc ca kể cả khi Safari đang đóng.</p>
          <button type="button" onClick={() => setPushHelp((current) => current === 'ios-install' ? null : 'ios-install')}>
            Xem cách thêm
          </button>
          {pushHelp === 'ios-install' ? (
            <p className="notification-center__push-help">
              Safari → Chia sẻ → Thêm vào Màn hình chính → mở ShiftHuế từ biểu tượng vừa thêm.
            </p>
          ) : null}
        </div>
      ) : pushState.supported && pushState.permission === 'granted' ? (
        <div className="notification-center__push notification-center__push--enabled">
          <span className="notification-center__push-dot" aria-hidden="true" />
          <strong>Thông báo quan trọng đang bật</strong>
        </div>
      ) : pushState.supported && pushState.permission === 'denied' ? (
        <div className="notification-center__push">
          <strong>Thông báo trình duyệt đang bị tắt.</strong>
          <button type="button" onClick={() => setPushHelp((current) => current === 'denied' ? null : 'denied')}>
            Xem cách bật lại
          </button>
          {pushHelp === 'denied' ? (
            <p className="notification-center__push-help">
              Mở cài đặt trang web của trình duyệt và cho phép thông báo cho ShiftHuế, sau đó mở lại trang.
            </p>
          ) : null}
        </div>
      ) : pushState.supported && pushState.permission === 'default' ? (
        <div className="notification-center__push">
          <strong>Nhận thay đổi quan trọng về ca</strong>
          <button type="button" onClick={onEnablePush} disabled={pushBusy}>
            {pushBusy ? 'Đang bật…' : 'Bật thông báo'}
          </button>
          {pushErrorMessage ? <p className="notification-center__push-error">{pushErrorMessage}</p> : null}
        </div>
      ) : (
        <div className="notification-center__push">
          <strong>Chưa thể bật thông báo trên thiết bị này</strong>
          <p className="notification-center__push-help">
            Kiểm tra Web Push: Service Worker {pushState.hasServiceWorker ? '✓' : '✕'} · Notifications {pushState.hasNotification ? '✓' : '✕'} · Push API {pushState.hasPushManager ? '✓' : '✕'} · Home Screen {pushState.standalone ? '✓' : '✕'} · iOS {pushState.isIos ? '✓' : '✕'}
          </p>
        </div>
      )}
    </div>
  )
}
