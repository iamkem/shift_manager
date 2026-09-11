import type { ReactNode } from 'react'
import type { BusinessIncomingInvite } from '../data/businessOnboardingData.ts'
import type { BusinessMembership, BusinessShiftSummary } from '../data/businessData.ts'
import { formatShiftDate, formatShiftTimeRange, formatVnd } from '../domain/presentation.ts'
import { BusinessIncomingInvites } from './BusinessIncomingInvites.tsx'

interface BusinessDashboardProps {
  memberships: BusinessMembership[]
  selectedBusinessId: string | null
  shifts: BusinessShiftSummary[]
  loading: boolean
  errorMessage: string | null
  onSelectBusiness: (businessId: string) => void
  onOpenShift: (shiftId: string) => void
  onCreateShift: () => void
  onRetry: () => void
  incomingInvites?: BusinessIncomingInvite[]
  acceptingInviteId?: string | null
  incomingInviteErrorMessage?: string | null
  onAcceptInvite?: (invite: BusinessIncomingInvite) => void
  verificationPanel?: ReactNode
  teamPanel?: ReactNode
}

const memberRoleLabels: Record<string, string> = {
  owner: 'Chủ',
  manager: 'Quản lý',
  member: 'Nhân viên',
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
  shifts,
  loading,
  errorMessage,
  onSelectBusiness,
  onOpenShift,
  onCreateShift,
  onRetry,
  incomingInvites = [],
  acceptingInviteId = null,
  incomingInviteErrorMessage,
  onAcceptInvite,
  verificationPanel,
  teamPanel,
}: BusinessDashboardProps) {
  const selectedMembership = memberships.find(
    (membership) => membership.business.id === selectedBusinessId,
  ) ?? memberships[0]

  if (!selectedMembership) {
    return (
      <main className="page-container empty-state">
        <p className="eyebrow">Dành cho nơi làm việc</p>
        <h1>Chưa có quyền doanh nghiệp.</h1>
        <p>Tài khoản này chưa được gắn với nơi làm việc nào trên ShiftHuế.</p>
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

  return (
    <main className="page-container business-page">
      <section className="business-heading">
        <div>
          <p className="eyebrow">Khu vực doanh nghiệp</p>
          <div className="business-title-row">
            <h1>{selectedMembership.business.name}</h1>
            {selectedMembership.business.isVerified ? (
              <span className="verified-badge">✓ Đã xác minh</span>
            ) : (
              <span className="verification-pending-badge">Chờ xác minh</span>
            )}
          </div>
          <p>
            {selectedMembership.business.address} · {memberRoleLabels[selectedMembership.memberRole] ?? selectedMembership.memberRole}
          </p>
        </div>

        <div className="business-heading__actions">
          {memberships.length > 1 ? (
            <div className="business-switcher" aria-label="Chọn nơi làm việc">
              {memberships.map((membership) => (
                <button
                  key={membership.business.id}
                  type="button"
                  className={membership.business.id === selectedMembership.business.id
                    ? 'filter-chip filter-chip--active'
                    : 'filter-chip'}
                  onClick={() => onSelectBusiness(membership.business.id)}
                >
                  {membership.business.name}
                </button>
              ))}
            </div>
          ) : null}
          <button className="primary-button" type="button" onClick={onCreateShift}>
            + Tạo ca mới
          </button>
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

      {verificationPanel}

      <section className="business-metrics" aria-label="Tổng quan ca">
        <div>
          <span>Ca đã tạo</span>
          <strong>{shifts.length}</strong>
        </div>
        <div>
          <span>Chờ xác nhận</span>
          <strong>{pendingTotal}</strong>
        </div>
        <div>
          <span>Worker-shift hoàn thành</span>
          <strong>{completedTotal}</strong>
        </div>
      </section>

      <section className="business-shifts-section">
        <div className="section-heading">
          <div>
            <p className="section-kicker">Điều hành ca</p>
            <h2>Các ca của nơi làm việc</h2>
          </div>
          <span className="section-count">{shifts.length} ca</span>
        </div>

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
        ) : (
          <div className="business-shift-list">
            {shifts.map((item) => (
              <button
                key={item.shift.id}
                className="business-shift-card"
                type="button"
                onClick={() => onOpenShift(item.shift.id)}
              >
                <div className="business-shift-card__top">
                  <span className={`business-shift-status business-shift-status--${item.shift.status}`}>
                    {shiftStatusLabels[item.shift.status]}
                  </span>
                  {item.pendingCompletionWorkers > 0 ? (
                    <span className="business-pending-badge">
                      {item.pendingCompletionWorkers} chờ xác nhận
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
                  <span><strong>{item.bookedWorkers}</strong>/{item.shift.slotsTotal} worker</span>
                  <span><strong>{item.completedWorkers}</strong> hoàn thành</span>
                  <span>{item.shift.address}</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {teamPanel}
    </main>
  )
}
