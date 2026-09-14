import { useEffect, useMemo } from 'react'
import {
  formatNotificationRelativeTime,
  groupNotificationsByDay,
  type AppNotification,
} from '../domain/notifications.ts'

interface NotificationCenterProps {
  open: boolean
  items: AppNotification[]
  unreadCount: number
  loading: boolean
  loadingMore: boolean
  hasMore: boolean
  errorMessage: string | null
  onClose: () => void
  onMarkAllRead: () => void
  onOpenItem: (item: AppNotification) => void
  onLoadMore: () => void
  onRetry: () => void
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
  onClose,
  onMarkAllRead,
  onOpenItem,
  onLoadMore,
  onRetry,
}: NotificationCenterProps) {
  const groups = useMemo(() => groupNotificationsByDay(items), [items])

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
    </div>
  )
}
