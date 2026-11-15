import { useEffect, useState, type ReactNode } from 'react'
import type { BusinessIncomingInvite } from '../data/businessOnboardingData.ts'
import type { BusinessMembership, BusinessShiftSummary } from '../data/businessData.ts'
import { groupBusinessDashboardShifts, type BusinessShiftGroupKey } from '../domain/businessDashboard.ts'
import { isPastDueListedShift } from '../domain/shiftVisibility.ts'
import { formatShiftDate, formatShiftTimeRange, formatVnd } from '../domain/presentation.ts'
import { getMarketplaceMediaPublicUrl } from '../lib/marketplaceMedia.ts'
import { BusinessIncomingInvites } from './BusinessIncomingInvites.tsx'
import { MarketplaceImage } from './MarketplaceImage.tsx'
import { WorkplaceIdentity } from './WorkplaceIdentity.tsx'

interface BusinessDashboardProps {
  memberships: BusinessMembership[]
  selectedBusinessId: string | null
  activeShiftTab: BusinessShiftGroupKey
  shifts: BusinessShiftSummary[]
  loading: boolean
  errorMessage: string | null
  onSelectBusiness: (businessId: string) => void
  onShiftTabChange: (tab: BusinessShiftGroupKey) => void
  onOpenShift: (shiftId: string) => void
  onCreateShift: () => void
  onEditWorkplace: () => void
  onRetry: () => void
  incomingInvites?: BusinessIncomingInvite[]
  acceptingInviteId?: string | null
  incomingInviteErrorMessage?: string | null
  onAcceptInvite?: (invite: BusinessIncomingInvite) => void
  verificationPanel?: ReactNode
  teamPanel?: ReactNode
}

const BUSINESS_SHIFT_PAGE_SIZE = 5

const shiftTabs: Array<{ key: BusinessShiftGroupKey; label: string }> = [
  { key: 'active', label: 'Cần xử lý' },
  { key: 'upcoming', label: 'Sắp tới' },
  { key: 'past', label: 'Đã kết thúc' },
]

const shiftEmptyMessages: Record<BusinessShiftGroupKey, string> = {
  active: 'Hiện không có ca nào cần bạn xử lý.',
  upcoming: 'Chưa có ca nào sắp tới.',
  past: 'Chưa có ca nào đã kết thúc.',
}

const shiftStatusLabels: Record<BusinessShiftSummary['shift']['status'], string> = {
  draft: 'Bản nháp',
  open: 'Đang mở',
  filled: 'Đã đủ người',
  in_progress: 'Đang diễn ra',
  completed: 'Đã kết thúc',
  cancelled: 'Đã huỷ',
}

export function BusinessDashboard({
  memberships,
  selectedBusinessId,
  activeShiftTab,
  shifts,
  loading,
  errorMessage,
  onSelectBusiness,
  onShiftTabChange,
  onOpenShift,
  onCreateShift,
  onEditWorkplace,
  onRetry,
  incomingInvites = [],
  acceptingInviteId = null,
  incomingInviteErrorMessage,
  onAcceptInvite,
  verificationPanel,
  teamPanel,
}: BusinessDashboardProps) {
  const [showAllShifts, setShowAllShifts] = useState(false)
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const intervalId = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(intervalId)
  }, [])
  const selectedMembership = memberships.find(
    (membership) => membership.business.id === selectedBusinessId,
  ) ?? memberships[0]

  if (!selectedMembership) {
    return (
      <main className="page-container empty-state">
        <p className="eyebrow">Dành cho nơi làm việc</p>
        <h1>Bạn chưa có nơi làm việc.</h1>
        <p>Tài khoản này chưa có quyền quản lý nơi làm việc nào.</p>
      </main>
    )
  }

  const pendingTotal = shifts.reduce(
    (total, shift) => total + shift.pendingCompletionWorkers,
    0,
  )
  const completedTotal = shifts.reduce(
    (total, shift) => total + shift.completedWorkers,
    0,
  )
  const groupedShifts = groupBusinessDashboardShifts(shifts, now)
  const activeShifts = groupedShifts[activeShiftTab]
  const visibleShifts = showAllShifts
    ? activeShifts
    : activeShifts.slice(0, BUSINESS_SHIFT_PAGE_SIZE)

  return (
    <main className="page-container business-page">
      <section className="business-heading business-heading--identity">
        {selectedMembership.business.coverPath ? (
          <MarketplaceImage
            className="business-heading__cover"
            src={getMarketplaceMediaPublicUrl(selectedMembership.business.coverPath)}
            alt={`Ảnh bìa ${selectedMembership.business.name}`}
            fallbackLabel={selectedMembership.business.name}
          />
        ) : (
          <button
            className="business-heading__cover business-heading__cover--empty"
            type="button"
            onClick={onEditWorkplace}
            aria-label={`Thêm ảnh bìa cho ${selectedMembership.business.name}`}
          >
            <span className="business-heading__cover-initial" aria-hidden="true">
              {selectedMembership.business.name.trim().charAt(0).toUpperCase() || 'S'}
            </span>
            <strong>Thêm ảnh bìa</strong>
            <span>Giúp người tìm ca dễ nhận biết nơi làm việc hơn</span>
          </button>
        )}

        <div className="business-heading__identity-row">
          <div className="business-heading__identity-copy">
            <p className="eyebrow">Nơi làm việc</p>
            <WorkplaceIdentity business={selectedMembership.business} titleAs="h1" />
            <p className="business-heading__address">{selectedMembership.business.address}</p>
            {selectedMembership.business.shortDescription ? (
              <p className="business-heading__description">{selectedMembership.business.shortDescription}</p>
            ) : null}
          </div>

          <div className="business-heading__identity-actions">
            {memberships.length > 1 ? (
              <select
                className="business-workplace-select"
                aria-label="Chọn nơi làm việc"
                value={selectedMembership.business.id}
                onChange={(event) => {
                  setShowAllShifts(false)
                  onSelectBusiness(event.target.value)
                }}
              >
                {memberships.map((membership) => (
                  <option key={membership.business.id} value={membership.business.id}>
                    {membership.business.name}
                  </option>
                ))}
              </select>
            ) : null}
            <button className="secondary-button" type="button" onClick={onEditWorkplace}>
              Chỉnh sửa thông tin
            </button>
          </div>
        </div>
      </section>

      {onAcceptInvite ? (
        <BusinessIncomingInvites
          invites={incomingInvites}
          acceptingInviteId={acceptingInviteId}
          errorMessage={incomingInviteErrorMessage}
          onAccept={onAcceptInvite}
        />
      ) : null}

      <section className="business-metrics" aria-label="Tổng quan ca">
        <div>
          <span>Ca sắp tới</span>
          <strong>{groupedShifts.upcoming.length}</strong>
        </div>
        <div>
          <span>Chờ hoàn thành</span>
          <strong>{pendingTotal}</strong>
        </div>
        <div>
          <span>Lượt làm đã hoàn thành</span>
          <strong>{completedTotal}</strong>
        </div>
      </section>

      <section className="business-shifts-section">
        <div className="section-heading business-shifts-section__heading">
          <div>
            <p className="section-kicker">Điều hành ca</p>
            <h2>Các ca của nơi làm việc</h2>
          </div>
          <div className="business-shifts-section__actions">
            <button className="primary-button" type="button" onClick={onCreateShift}>
              + Tạo ca mới
            </button>
          </div>
        </div>

        {!loading && !errorMessage && shifts.length > 0 ? (
          <div className="business-shift-tabs" role="tablist" aria-label="Nhóm ca">
            {shiftTabs.map((tab) => {
              const active = tab.key === activeShiftTab
              return (
                <button
                  key={tab.key}
                  className={active ? 'business-shift-tab business-shift-tab--active' : 'business-shift-tab'}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    onShiftTabChange(tab.key)
                    setShowAllShifts(false)
                  }}
                >
                  <span>{tab.label}</span>
                  <strong>{groupedShifts[tab.key].length}</strong>
                </button>
              )
            })}
          </div>
        ) : null}

        {loading ? (
          <div className="data-state"><strong>Đang tải các ca…</strong></div>
        ) : errorMessage ? (
          <div className="data-state data-state--error">
            <strong>Chưa tải được danh sách ca</strong>
            <span>{errorMessage}</span>
            <button className="secondary-button" type="button" onClick={onRetry}>Thử lại</button>
          </div>
        ) : shifts.length === 0 ? (
          <div className="data-state">
            <strong>Chưa có ca nào</strong>
            <span>Ca mới sẽ xuất hiện ở đây khi được tạo.</span>
          </div>
        ) : activeShifts.length === 0 ? (
          <div className="data-state business-shifts-empty">
            <strong>{shiftEmptyMessages[activeShiftTab]}</strong>
          </div>
        ) : (
          <>
          <div className="business-shift-list">
            {visibleShifts.map((item) => {
              const pastDue = isPastDueListedShift(item.shift, now)
              return (
                <article key={item.shift.id} className="business-shift-card">
                  <button
                    className="business-shift-card__open"
                    type="button"
                    onClick={() => onOpenShift(item.shift.id)}
                  >
                    <div className="business-shift-card__top">
                      <span className={`business-shift-status business-shift-status--${pastDue ? 'expired' : item.shift.status}`}>
                        {pastDue ? 'Đã hết giờ' : shiftStatusLabels[item.shift.status]}
                      </span>
                      {item.pendingCompletionWorkers > 0 ? (
                        <span className="business-pending-badge">
                          {item.pendingCompletionWorkers} chờ hoàn thành
                        </span>
                      ) : null}
                    </div>
                    <div className="business-shift-card__main">
                      <div>
                        <h3>{item.shift.title}</h3>
                        <p>{formatShiftDate(item.shift.startsAt)} · {formatShiftTimeRange(item.shift)}</p>
                      </div>
                      <strong>{formatVnd(item.shift.payAmountVnd)}</strong>
                    </div>
                    <div className="business-shift-card__stats">
                      <span><strong>{item.bookedWorkers}</strong>/{item.shift.slotsTotal} người</span>
                      <span><strong>{item.completedWorkers}</strong> hoàn thành</span>
                      <span>{item.shift.address}</span>
                    </div>
                  </button>
                  {pastDue ? (
                    <div className="business-shift-card__followup">
                      <p>Ca này đã qua giờ bắt đầu nên không còn trên trang chính.</p>
                      <button className="secondary-button" type="button" onClick={onCreateShift}>
                        Tạo ca mới
                      </button>
                    </div>
                  ) : null}
                </article>
              )
            })}
          </div>
          {activeShifts.length > BUSINESS_SHIFT_PAGE_SIZE ? (
            <button
              className="secondary-button business-shifts-more"
              type="button"
              onClick={() => setShowAllShifts((current) => !current)}
            >
              {showAllShifts ? 'Thu gọn' : `Xem thêm ${activeShifts.length - BUSINESS_SHIFT_PAGE_SIZE} ca`}
            </button>
          ) : null}
          </>
        )}
      </section>

      {verificationPanel}

      {teamPanel}
    </main>
  )
}
