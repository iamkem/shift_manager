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
  onOpenWorkerProfile: () => void
  onOpenBusiness: () => void
  onOpenSupport: () => void
  onVerifyPhone: () => void
  onSignOut: () => void
}

const punctualityFormatter = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })

function getAccountName(displayName: string | undefined, email: string | undefined) {
  const cleanName = displayName?.trim()
  if (cleanName) return cleanName
  const emailName = email?.split('@')[0]?.trim()
  return emailName || 'Tài khoản ShiftHuế'
}

function ShiftIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 3v3M17 3v3M4.5 9h15M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z" />
      <path d="m9.5 14 1.6 1.6 3.6-3.7" />
    </svg>
  )
}

function ProfileIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5.5 20c.5-4 2.7-6 6.5-6s6 2 6.5 6" />
    </svg>
  )
}

function WorkplaceIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 20h16M6 20V8l6-4 6 4v12M9 11h1M14 11h1M9 15h1M14 15h1" />
    </svg>
  )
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
  onOpenWorkerProfile,
  onOpenBusiness,
  onOpenSupport,
  onVerifyPhone,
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
        <div className="account-hub__identity-copy">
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
            <span>Tiền công từ ca hoàn thành</span>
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
              <span>Nơi làm việc</span>
              <strong>{activityLoading ? '…' : activitySummary.workplaceCount}</strong>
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

      <section className="account-hub__section account-hub__status-section" aria-labelledby="account-status-heading">
        <div className="account-hub__section-heading">
          <h2 id="account-status-heading">Tài khoản &amp; thông báo</h2>
        </div>
        <div className="account-hub__status-list">
          <div className="account-hub__status-row">
            <span>Số điện thoại</span>
            <div className="account-hub__status-actions">
              <strong className={phoneVerified ? 'account-hub__status-value account-hub__status-value--good' : 'account-hub__status-value'}>
                <span aria-hidden="true">{phoneVerified ? '✓' : '!'}</span>
                {phoneVerified ? 'Đã xác thực' : 'Chưa xác thực'}
              </strong>
              {!phoneVerified ? (
                <button className="text-button" type="button" onClick={onVerifyPhone}>
                  Xác thực
                </button>
              ) : null}
            </div>
          </div>
          {notificationStatus ? (
            <div className="account-hub__status-row">
              <span>Thông báo</span>
              <strong className={notificationStatus === 'enabled' ? 'account-hub__status-value account-hub__status-value--good' : 'account-hub__status-value'}>
                <span aria-hidden="true">{notificationStatus === 'enabled' ? '✓' : '!'}</span>
                {notificationStatus === 'enabled' ? 'Đang bật' : 'Chưa bật'}
              </strong>
            </div>
          ) : null}
        </div>
      </section>

      <section className="account-hub__section" aria-labelledby="account-links-heading">
        <div className="account-hub__section-heading">
          <h2 id="account-links-heading">Truy cập nhanh</h2>
        </div>
        <div className="account-hub__links">
          <button className="account-hub__link" type="button" onClick={onOpenWorkerProfile}>
            <span className="account-hub__link-icon"><ProfileIcon /></span>
            <span className="account-hub__link-copy">
              <strong>Hồ sơ người làm</strong>
              <small>Ảnh, giới thiệu và kỹ năng của bạn</small>
            </span>
            <span className="account-hub__link-arrow" aria-hidden="true">→</span>
          </button>
          <button className="account-hub__link" type="button" onClick={onOpenMyShifts}>
            <span className="account-hub__link-icon"><ShiftIcon /></span>
            <span className="account-hub__link-copy">
              <strong>Ca của tôi</strong>
              <small>Ca đã đặt và lịch sử làm ca</small>
            </span>
            <span className="account-hub__link-arrow" aria-hidden="true">→</span>
          </button>
          <button className="account-hub__link" type="button" onClick={onOpenBusiness}>
            <span className="account-hub__link-icon"><WorkplaceIcon /></span>
            <span className="account-hub__link-copy">
              <strong>Nơi làm việc</strong>
              <small>Đăng ca và quản lý nơi làm việc</small>
            </span>
            <span className="account-hub__link-arrow" aria-hidden="true">→</span>
          </button>
          <button className="account-hub__link" type="button" onClick={onOpenSupport}>
            <span className="account-hub__link-icon" aria-hidden="true">✉</span>
            <span className="account-hub__link-copy">
              <strong>Góp ý &amp; liên hệ</strong>
              <small>Gửi ý tưởng hoặc trao đổi với ShiftHuế</small>
            </span>
            <span className="account-hub__link-arrow" aria-hidden="true">→</span>
          </button>
        </div>
      </section>

      <footer className="account-hub__signout">
        <button className="danger-outline-button" type="button" onClick={onSignOut}>Đăng xuất</button>
      </footer>
    </main>
  )
}
