import type { AccountActivitySummary, AccountSummary } from '../domain/account.ts'
import { formatVnd } from '../domain/presentation.ts'

interface AccountHubProps {
  email?: string
  displayName?: string
  summary?: AccountSummary | null
  activitySummary: AccountActivitySummary
  activityLoading: boolean
  phoneVerified: boolean
  notificationStatus?: 'enabled' | 'disabled'
  summaryLoading: boolean
  summaryError?: string | null
  onRetrySummary: () => void
  onOpenMyShifts: () => void
  onOpenBusiness: () => void
  onSignOut: () => void
}

const punctualityFormatter = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })

function getAccountName(displayName: string | undefined, email: string | undefined) {
  const cleanName = displayName?.trim()
  if (cleanName) return cleanName
  const emailName = email?.split('@')[0]?.trim()
  return emailName || 'Tài khoản ShiftHuế'
}

export function AccountHub({
  email,
  displayName,
  summary,
  activitySummary,
  activityLoading,
  phoneVerified,
  notificationStatus,
  summaryLoading,
  summaryError,
  onRetrySummary,
  onOpenMyShifts,
  onOpenBusiness,
  onSignOut,
}: AccountHubProps) {
  const name = getAccountName(summary?.displayName ?? displayName, email)
  const initial = name.charAt(0).toUpperCase() || 'S'
  const completedShiftCount = summary?.completedShifts
    ?? (activityLoading ? '…' : activitySummary.completedShiftCount)

  return (
    <main className="page-container account-hub">
      <section className="account-hub__identity" aria-labelledby="account-heading">
        <div className="account-hub__avatar" aria-hidden="true">{initial}</div>
        <div>
          <p className="eyebrow">Tài khoản</p>
          <h1 id="account-heading">Thông tin của bạn</h1>
          <strong>{name}</strong>
          {email ? <p className="account-hub__email">{email}</p> : null}
        </div>
      </section>

      <section className="account-hub__section" aria-labelledby="account-activity-heading">
        <div className="account-hub__section-heading">
          <h2 id="account-activity-heading">Hoạt động làm ca</h2>
        </div>

        <div className="account-hub__stats">
          <div className="account-hub__stat">
            <span>Ca đã hoàn thành</span>
            <strong>{completedShiftCount}</strong>
          </div>
          <div className="account-hub__stat">
            <span>Tiền công từ ca đã hoàn thành</span>
            <strong>{activityLoading ? '…' : formatVnd(activitySummary.completedShiftPayVnd)}</strong>
          </div>
          {summary?.punctualityRate != null ? (
            <div className="account-hub__stat">
              <span>Đúng giờ</span>
              <strong>{punctualityFormatter.format(summary.punctualityRate)}%</strong>
            </div>
          ) : null}
          {activitySummary.workplaceCount > 0 ? (
            <div className="account-hub__stat">
              <span>Nơi đang quản lý</span>
              <strong>{activityLoading ? '…' : activitySummary.workplaceCount}</strong>
            </div>
          ) : null}
        </div>

        <div className="account-hub__trust-list">
          <div className="account-hub__trust">
            <span className={phoneVerified ? 'account-hub__trust-mark account-hub__trust-mark--verified' : 'account-hub__trust-mark'} aria-hidden="true">
              {phoneVerified ? '✓' : '!'}
            </span>
            <span>{phoneVerified ? 'Số điện thoại đã xác thực' : 'Chưa xác thực số điện thoại'}</span>
          </div>
          {notificationStatus ? (
            <div className="account-hub__trust">
              <span className={notificationStatus === 'enabled' ? 'account-hub__trust-mark account-hub__trust-mark--verified' : 'account-hub__trust-mark'} aria-hidden="true">
                {notificationStatus === 'enabled' ? '✓' : '!'}
              </span>
              <span>{notificationStatus === 'enabled' ? 'Đã bật thông báo' : 'Chưa bật thông báo'}</span>
            </div>
          ) : null}
        </div>

        {summaryError ? (
          <div className="account-hub__summary-error" role="status">
            <p>{summaryError}</p>
            <button className="secondary-button" type="button" onClick={onRetrySummary} disabled={summaryLoading}>
              {summaryLoading ? 'Đang thử lại…' : 'Thử lại'}
            </button>
          </div>
        ) : null}
      </section>

      <section className="account-hub__section" aria-labelledby="account-links-heading">
        <div className="account-hub__section-heading">
          <h2 id="account-links-heading">Truy cập nhanh</h2>
        </div>
        <div className="account-hub__links">
          <button className="account-hub__link" type="button" onClick={onOpenMyShifts}>
            <span>
              <strong>Ca của tôi</strong>
              <small>Xem các ca đã đặt và lịch sử làm ca.</small>
            </span>
            <span aria-hidden="true">→</span>
          </button>
          <button className="account-hub__link" type="button" onClick={onOpenBusiness}>
            <span>
              <strong>Nơi làm việc</strong>
              <small>Đăng ca hoặc quản lý nơi bạn phụ trách.</small>
            </span>
            <span aria-hidden="true">→</span>
          </button>
        </div>
      </section>

      <section className="account-hub__section account-hub__controls" aria-labelledby="account-controls-heading">
        <div className="account-hub__section-heading">
          <h2 id="account-controls-heading">Tài khoản</h2>
        </div>
        <button className="danger-outline-button" type="button" onClick={onSignOut}>Đăng xuất</button>
      </section>
    </main>
  )
}
