import { formatNotificationBadge } from '../domain/notifications.ts'

interface NotificationBellProps {
  unreadCount: number
  open: boolean
  onToggle: () => void
}

function BellIcon() {
  return (
    <svg className="notification-bell__icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6.5 16.5h11l-1.2-1.6V9a4.3 4.3 0 0 0-8.6 0v5.9L6.5 16.5Z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M10 19a2.2 2.2 0 0 0 4 0" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}

export function NotificationBell({ unreadCount, open, onToggle }: NotificationBellProps) {
  const badge = formatNotificationBadge(unreadCount)

  return (
    <button
      className={open ? 'notification-bell notification-bell--active' : 'notification-bell'}
      type="button"
      aria-label="Thông báo"
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={onToggle}
    >
      <BellIcon />
      {badge ? (
        <span className="notification-bell__badge" aria-label={`${unreadCount} thông báo chưa đọc`}>
          {badge}
        </span>
      ) : null}
    </button>
  )
}
