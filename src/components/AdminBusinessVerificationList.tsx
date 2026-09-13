import { useState } from 'react'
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

function formatDateTime(value: string) {
  const date = new Date(value)
  const time = new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
  const day = new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date)
  return `${time} · ${day}`
}

function CaseCard({ item, onOpen }: { item: AdminVerificationListItem; onOpen: (caseId: string) => void }) {
  const status = getBusinessVerificationStatusPresentation(item.caseStatus)
  return (
    <button className="admin-case-card" type="button" onClick={() => onOpen(item.caseId)}>
      <div className="admin-case-card__top">
        <span className={`admin-status admin-status--${item.caseStatus}`}>{status.label}</span>
        {item.hasOpenDepositReport ? <span className="admin-risk-badge">Có báo cáo về đặt cọc/chuyển tiền</span> : null}
      </div>
      <div className="admin-case-card__main">
        <div>
          <h3>{item.businessName}</h3>
          <p>{item.businessAddress}</p>
        </div>
        <span>{item.latestSubmittedAt ? `Gửi lúc ${formatDateTime(item.latestSubmittedAt)}` : 'Chưa gửi hồ sơ'}</span>
      </div>
      <div className="admin-case-card__meta">
        <span>Chủ: <strong>{item.ownerDisplayName}</strong></span>
        <span>{item.ownerPhoneVerified ? 'Điện thoại đã xác minh' : 'Điện thoại chưa xác minh'}</span>
        {item.openReportCount > 0 ? <span><strong>{item.openReportCount}</strong> báo cáo đang mở</span> : null}
      </div>
    </button>
  )
}

type AdminQueueTab = 'actionable' | 'waiting' | 'completed'

const queueTabs: Array<{ key: AdminQueueTab; label: string }> = [
  { key: 'actionable', label: 'Cần xử lý' },
  { key: 'waiting', label: 'Chờ bổ sung' },
  { key: 'completed', label: 'Đã xử lý' },
]

export function AdminBusinessVerificationList({
  items,
  loading,
  errorMessage,
  onOpen,
  onRetry,
}: AdminBusinessVerificationListProps) {
  const grouped = groupAdminVerificationCases(items)
  const [activeTab, setActiveTab] = useState<AdminQueueTab>('actionable')
  const activeItems = grouped[activeTab]

  return (
    <main className="page-container admin-page">
      <section className="admin-page-heading">
        <div>
          <p className="eyebrow">Quản trị ShiftHuế</p>
          <h1>Hồ sơ xác minh</h1>
          <p>Kiểm tra thông tin nơi làm việc trước khi xác minh.</p>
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
          <span>Khi nơi làm việc gửi yêu cầu xác minh, hồ sơ sẽ xuất hiện ở đây.</span>
        </div>
      ) : (
        <section className="admin-queue-section">
          <div className="admin-queue-tabs" role="tablist" aria-label="Nhóm hồ sơ xác minh">
            {queueTabs.map((tab) => {
              const isActive = activeTab === tab.key
              return (
                <button
                  className={`admin-queue-tab${isActive ? ' admin-queue-tab--active' : ''}`}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                >
                  <span>{tab.label}</span>
                  <strong>{grouped[tab.key].length}</strong>
                </button>
              )
            })}
          </div>

          {activeItems.length > 0 ? (
            <div className="admin-case-list" role="tabpanel">
              {activeItems.map((item) => <CaseCard key={item.caseId} item={item} onOpen={onOpen} />)}
            </div>
          ) : (
            <div className="data-state admin-queue-empty" role="tabpanel">
              <strong>Không có hồ sơ ở mục này</strong>
            </div>
          )}
        </section>
      )}
    </main>
  )
}
