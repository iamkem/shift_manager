import type { AdminVerificationListItem } from '../domain/adminVerification.ts'
import { groupAdminVerificationCases } from '../domain/adminVerification.ts'
import { getBusinessVerificationStatusPresentation } from '../domain/businessVerification.ts'

interface AdminBusinessVerificationListProps {
  items: AdminVerificationListItem[]
  loading: boolean
  errorMessage: string | null
  onOpen: (caseId: string) => void
  onRetry: () => void
}

function formatDateTime(value: string | null) {
  if (!value) return 'Chưa gửi hồ sơ'
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(value))
}

function CaseCard({ item, onOpen }: { item: AdminVerificationListItem; onOpen: (caseId: string) => void }) {
  const status = getBusinessVerificationStatusPresentation(item.caseStatus)
  return (
    <button className="admin-case-card" type="button" onClick={() => onOpen(item.caseId)}>
      <div className="admin-case-card__top">
        <span className={`admin-status admin-status--${item.caseStatus}`}>{status.label}</span>
        {item.hasOpenDepositReport ? <span className="admin-risk-badge">Có báo cáo chuyển tiền / đặt cọc</span> : null}
      </div>
      <div className="admin-case-card__main">
        <div>
          <h3>{item.businessName}</h3>
          <p>{item.businessAddress}</p>
        </div>
        <span>{formatDateTime(item.latestSubmittedAt)}</span>
      </div>
      <div className="admin-case-card__meta">
        <span>Chủ: <strong>{item.ownerDisplayName}</strong></span>
        <span>{item.ownerPhoneVerified ? 'Số tài khoản đã xác nhận' : 'Số tài khoản chưa xác nhận'}</span>
        {item.openReportCount > 0 ? <span><strong>{item.openReportCount}</strong> báo cáo đang mở</span> : null}
      </div>
    </button>
  )
}

function CaseSection({
  title,
  description,
  items,
  onOpen,
}: {
  title: string
  description: string
  items: AdminVerificationListItem[]
  onOpen: (caseId: string) => void
}) {
  if (items.length === 0) return null
  return (
    <section className="admin-queue-section">
      <div className="section-heading">
        <div>
          <p className="section-kicker">{description}</p>
          <h2>{title}</h2>
        </div>
        <span className="section-count">{items.length}</span>
      </div>
      <div className="admin-case-list">
        {items.map((item) => <CaseCard key={item.caseId} item={item} onOpen={onOpen} />)}
      </div>
    </section>
  )
}

export function AdminBusinessVerificationList({
  items,
  loading,
  errorMessage,
  onOpen,
  onRetry,
}: AdminBusinessVerificationListProps) {
  const grouped = groupAdminVerificationCases(items)

  return (
    <main className="page-container admin-page">
      <section className="admin-page-heading">
        <div>
          <p className="eyebrow">Khu vực quản trị</p>
          <h1>Xác minh nơi làm việc</h1>
          <p>Kiểm tra từng hồ sơ và chỉ xác minh khi đủ căn cứ.</p>
        </div>
        <span className="admin-page-heading__count">{items.length} hồ sơ</span>
      </section>

      {loading ? (
        <div className="data-state"><strong>Đang tải hồ sơ…</strong></div>
      ) : errorMessage ? (
        <div className="data-state data-state--error">
          <strong>Chưa tải được danh sách</strong>
          <span>{errorMessage}</span>
          <button className="secondary-button" type="button" onClick={onRetry}>Thử lại</button>
        </div>
      ) : items.length === 0 ? (
        <div className="data-state">
          <strong>Chưa có hồ sơ xác minh</strong>
          <span>Hồ sơ doanh nghiệp gửi lên sẽ xuất hiện ở đây.</span>
        </div>
      ) : (
        <>
          <CaseSection title="Cần xử lý" description="Ưu tiên kiểm tra" items={grouped.actionable} onOpen={onOpen} />
          <CaseSection title="Đang chờ bổ sung" description="Chưa cần thao tác" items={grouped.waiting} onOpen={onOpen} />
          <CaseSection title="Đã xử lý" description="Lịch sử hồ sơ" items={grouped.completed} onOpen={onOpen} />
        </>
      )}
    </main>
  )
}
