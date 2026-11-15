import { useEffect, useState } from 'react'
import type { BusinessRosterItem, BusinessShiftSummary } from '../data/businessData.ts'
import { getBusinessCompletionState } from '../domain/businessCompletion.ts'
import { getBusinessCancellationState } from '../domain/cancellation.ts'
import { buildFeedShiftUrl } from '../domain/navigation.ts'
import type { PublishFeedNotice } from '../domain/shiftVisibility.ts'
import { formatShiftDate, formatShiftTimeRange, formatVnd } from '../domain/presentation.ts'
import { getNoShowEligibility, summarizeReliability } from '../domain/reliability.ts'
import { getTrustActionState } from '../domain/trust.ts'
import { ShiftShareButton } from './ShiftShareButton.tsx'
import { WorkerAvatar } from './WorkerAvatar.tsx'

interface BusinessRosterProps {
  shift: BusinessShiftSummary
  businessName: string
  items: BusinessRosterItem[]
  loading: boolean
  errorMessage: string | null
  onBack: () => void
  onEdit: () => void
  canPublish: boolean
  publishing: boolean
  publishError: string | null
  onPublish: () => void
  onComplete: (item: BusinessRosterItem) => void
  canMarkNoShow: boolean
  onMarkNoShow: (item: BusinessRosterItem) => void
  canManageTrust: boolean
  onReview: (item: BusinessRosterItem) => void
  onReport: (item: BusinessRosterItem) => void
  onOpenWorkerProfile: (item: BusinessRosterItem) => void
  onCancel: () => void
  onRetry: () => void
  publishNotice?: PublishFeedNotice | null
  workplaceMarketplaceStatus?: string | null
  onOpenPublicShift?: () => void
  onCreateShift?: () => void
}

function formatTime(value: string | undefined, emptyLabel: string) {
  if (!value) return emptyLabel
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

export function BusinessRoster({
  shift,
  businessName,
  items,
  loading,
  errorMessage,
  onBack,
  onEdit,
  canPublish,
  publishing,
  publishError,
  onPublish,
  onComplete,
  canMarkNoShow,
  onMarkNoShow,
  canManageTrust,
  onReview,
  onReport,
  onOpenWorkerProfile,
  onCancel,
  onRetry,
  publishNotice = null,
  workplaceMarketplaceStatus = null,
  onOpenPublicShift,
  onCreateShift,
}: BusinessRosterProps) {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const intervalId = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(intervalId)
  }, [])

  const startsInFuture = new Date(shift.shift.startsAt).getTime() > now.getTime()
  const isDraft = shift.shift.status === 'draft'
  const canEdit = isDraft || (
    ['open', 'filled'].includes(shift.shift.status)
    && startsInFuture
  )
  const canPublishDraft = isDraft && canPublish
  const canCancel = getBusinessCancellationState({ shift: shift.shift, now }).allowed
  const remainingSlots = Math.max(shift.shift.slotsTotal - shift.bookedWorkers, 0)
  const marketplaceStatus = publishNotice?.marketplaceStatus ?? workplaceMarketplaceStatus
  const canShare = shift.shift.status === 'open'
    && remainingSlots > 0
    && startsInFuture
    && marketplaceStatus === 'active'
  const pastDueListed = !startsInFuture && (shift.shift.status === 'open' || shift.shift.status === 'filled')
  const showFeedConfirmation = Boolean(publishNotice?.onFeed)
    && shift.shift.status === 'open'
    && startsInFuture
    && marketplaceStatus === 'active'
  const showSavedConfirmation = Boolean(publishNotice) && !showFeedConfirmation

  return (
    <main className="page-container business-roster-page">
      <button className="back-button" type="button" onClick={onBack}>
        <span aria-hidden="true">←</span>
        Nơi làm việc
      </button>

      <section className="business-roster-heading">
        <div>
          <p className="eyebrow">Danh sách người làm</p>
          <h1>{shift.shift.title}</h1>
          <p>{formatShiftDate(shift.shift.startsAt)} · {formatShiftTimeRange(shift.shift)} · {shift.shift.address}</p>
        </div>
        <div className="business-roster-heading__actions">
          <div className="business-roster-pay">
            <span>Tiền công / người</span>
            <strong>{formatVnd(shift.shift.payAmountVnd)}</strong>
          </div>
          <div className="business-roster-heading__buttons">
            {canCancel ? (
              <button className="danger-outline-button business-roster-action--cancel" type="button" onClick={onCancel}>
                Huỷ ca
              </button>
            ) : null}
            {canShare ? (
              <ShiftShareButton
                shift={shift.shift}
                businessName={businessName}
                remainingSlots={remainingSlots}
              />
            ) : null}
            {canEdit ? (
              <button className="secondary-button business-roster-action--edit" type="button" onClick={onEdit} disabled={publishing}>
                Chỉnh sửa ca
              </button>
            ) : null}
            {canPublishDraft ? (
              <button
                className="primary-button business-roster-action--publish"
                type="button"
                onClick={onPublish}
                disabled={publishing || !startsInFuture}
              >
                {publishing ? 'Đang đăng…' : 'Đăng ca'}
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {showFeedConfirmation ? (
        <section className="business-publish-confirmation" role="status">
          <div>
            <strong>Ca đã hiện trên trang chính</strong>
            <p>Người đang tìm ca tại Huế có thể thấy ca này. Bạn có thể chia sẻ liên kết bên trên.</p>
          </div>
          <a
            className="secondary-button"
            href={buildFeedShiftUrl(shift.shift.id)}
            onClick={(event) => {
              if (!onOpenPublicShift) return
              event.preventDefault()
              onOpenPublicShift()
            }}
          >
            Xem trên trang chính
          </a>
        </section>
      ) : null}

      {showSavedConfirmation ? (
        <section className="business-publish-confirmation business-publish-confirmation--quiet" role="status">
          <div>
            <strong>Ca đã được lưu</strong>
            <p>Ca này chưa hiện trên trang chính.</p>
          </div>
        </section>
      ) : null}

      {pastDueListed ? (
        <section className="business-shift-ended-notice">
          <strong>Ca này không còn trên trang chính</strong>
          <p>Giờ bắt đầu đã qua nên ca không còn hiện với người tìm ca. Hãy tạo ca mới nếu bạn vẫn cần người.</p>
          {onCreateShift ? (
            <button className="primary-button" type="button" onClick={onCreateShift}>Tạo ca mới</button>
          ) : null}
        </section>
      ) : null}

      {publishError ? <p className="form-message form-message--error">{publishError}</p> : null}
      {canPublishDraft && !startsInFuture ? (
        <p className="form-message">Ca đã qua giờ bắt đầu. Chỉnh sửa thời gian trước khi đăng ca.</p>
      ) : null}

      <section className="business-roster-summary" aria-label="Tình trạng ca">
        <div><span>Đã đặt</span><strong>{shift.bookedWorkers}</strong></div>
        <div><span>Chờ hoàn thành</span><strong>{shift.pendingCompletionWorkers}</strong></div>
        <div><span>Hoàn thành</span><strong>{shift.completedWorkers}</strong></div>
      </section>

      {loading ? (
        <div className="data-state"><strong>Đang tải danh sách người làm…</strong></div>
      ) : errorMessage ? (
        <div className="data-state data-state--error">
          <strong>Chưa tải được danh sách người làm</strong>
          <span>{errorMessage}</span>
          <button className="secondary-button" type="button" onClick={onRetry}>Thử lại</button>
        </div>
      ) : items.length === 0 ? (
        <div className="data-state">
          <strong>Chưa có ai đặt ca</strong>
          <span>
            {showFeedConfirmation
              ? 'Ca đã ở trên trang chính. Danh sách sẽ hiện khi có người đặt.'
              : 'Danh sách sẽ cập nhật khi có người đặt ca.'}
          </span>
        </div>
      ) : (
        <div className="business-roster-list">
          {items.map((item) => {
            const completion = getBusinessCompletionState(item.booking)
            const noShowEligibility = getNoShowEligibility({
              startsAt: shift.shift.startsAt,
              bookingStatus: item.booking.status,
              checkedInAt: item.booking.checkedInAt,
              now,
            })
            const reliabilitySummary = summarizeReliability({
              completedShifts: item.worker.completedShifts,
              recentLateCancellations: item.worker.recentLateCancellations,
              recentNoShows: item.worker.recentNoShows,
            })
            const trustAction = getTrustActionState({
              bookingStatus: item.booking.status,
              trust: item.booking.trust,
              now,
            })
            const showCompletionFooter = (
              !['booked', 'confirmed'].includes(item.booking.status)
              || completion.canComplete
              || (canMarkNoShow && noShowEligibility.allowed)
            )

            return (
              <article className="business-worker-card" key={item.booking.id}>
                <div className="business-worker-card__identity">
                  <WorkerAvatar
                    displayName={item.worker.displayName}
                    signedUrl={item.worker.avatarUrl}
                    className="business-worker-avatar"
                  />
                  <div>
                    <h2>{item.worker.displayName}</h2>
                    <p>{reliabilitySummary}</p>
                    {item.worker.school ? <span className="business-worker-school">{item.worker.school}</span> : null}
                    <button className="text-button business-worker-card__profile-link" type="button" onClick={() => onOpenWorkerProfile(item)}>
                      Xem hồ sơ
                    </button>
                  </div>
                  <span className={`business-worker-status business-worker-status--${item.booking.status}`}>
                    {completion.label}
                  </span>
                </div>

                <div className="business-worker-timeline">
                  <div><span>Xác nhận</span><strong>{formatTime(item.booking.confirmedAt, 'Chưa xác nhận')}</strong></div>
                  <div><span>Đến nơi</span><strong>{formatTime(item.booking.checkedInAt, 'Chưa đến')}</strong></div>
                  <div><span>Kết thúc ca</span><strong>{formatTime(item.booking.checkedOutAt, 'Chưa kết thúc')}</strong></div>
                </div>

                {showCompletionFooter ? (
                  <div className="business-worker-card__footer">
                    <p>{completion.detail}</p>
                    <div className="business-worker-card__actions">
                      {completion.canComplete ? (
                        <button className="primary-button" type="button" onClick={() => onComplete(item)}>
                          Xác nhận hoàn thành
                        </button>
                      ) : null}
                      {canMarkNoShow && noShowEligibility.allowed ? (
                        <button className="danger-button" type="button" onClick={() => onMarkNoShow(item)}>
                          Ghi nhận vắng mặt
                        </button>
                      ) : null}
                    </div>
                  </div>
                ) : null}

                {canManageTrust && item.booking.status === 'completed' ? (
                  <div className="trust-action-row trust-action-row--business">
                    <div>
                      <strong>Phản hồi sau ca</strong>
                      <span>Đánh giá người làm hoặc báo vấn đề nếu cần.</span>
                    </div>
                    <div className="trust-action-row__buttons">
                      {trustAction.canReview ? (
                        <button className="secondary-button" type="button" onClick={() => onReview(item)}>
                          {item.booking.trust?.review ? trustAction.reviewLabel : 'Đánh giá người làm'}
                        </button>
                      ) : item.booking.trust?.review ? (
                        <span className="trust-action-row__submitted">{trustAction.reviewLabel}</span>
                      ) : null}
                      {trustAction.canReport ? (
                        <button className="secondary-button" type="button" onClick={() => onReport(item)}>
                          Báo vấn đề
                        </button>
                      ) : (
                        <span className="trust-action-row__submitted">{trustAction.reportLabel}</span>
                      )}
                    </div>
                  </div>
                ) : null}
              </article>
            )
          })}
        </div>
      )}
    </main>
  )
}
