import type { BusinessRosterItem, BusinessShiftSummary } from '../data/businessData.ts'
import { getBusinessCompletionState } from '../domain/businessCompletion.ts'
import { getBusinessCancellationState } from '../domain/cancellation.ts'
import { formatShiftDate, formatShiftTimeRange, formatVnd } from '../domain/presentation.ts'

interface BusinessRosterProps {
  shift: BusinessShiftSummary
  items: BusinessRosterItem[]
  loading: boolean
  errorMessage: string | null
  onBack: () => void
  onEdit: () => void
  onComplete: (item: BusinessRosterItem) => void
  onCancel: () => void
  onRetry: () => void
}

function formatTime(value?: string) {
  if (!value) return '—'
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

export function BusinessRoster({
  shift,
  items,
  loading,
  errorMessage,
  onBack,
  onEdit,
  onComplete,
  onCancel,
  onRetry,
}: BusinessRosterProps) {
  const now = new Date()
  const canEdit = (
    ['draft', 'open', 'filled'].includes(shift.shift.status)
    && new Date(shift.shift.startsAt).getTime() > now.getTime()
  )
  const canCancel = getBusinessCancellationState({ shift: shift.shift, now }).allowed

  return (
    <main className="page-container business-roster-page">
      <button className="back-button" type="button" onClick={onBack}>
        <span aria-hidden="true">←</span>
        Dashboard
      </button>

      <section className="business-roster-heading">
        <div>
          <p className="eyebrow">Roster ca làm</p>
          <h1>{shift.shift.title}</h1>
          <p>{formatShiftDate(shift.shift.startsAt)} · {formatShiftTimeRange(shift.shift)} · {shift.shift.address}</p>
        </div>
        <div className="business-roster-heading__actions">
          <div className="business-roster-pay">
            <span>Tiền công / worker</span>
            <strong>{formatVnd(shift.shift.payAmountVnd)}</strong>
          </div>
          <div className="business-roster-heading__buttons">
            {canCancel ? (
              <button className="danger-outline-button" type="button" onClick={onCancel}>
                Huỷ ca
              </button>
            ) : null}
            {canEdit ? (
              <button className="secondary-button" type="button" onClick={onEdit}>
                Chỉnh sửa ca
              </button>
            ) : null}
          </div>
        </div>
      </section>

      <section className="business-roster-summary" aria-label="Tình trạng roster">
        <div><span>Đã đặt</span><strong>{shift.bookedWorkers}</strong></div>
        <div><span>Chờ xác nhận</span><strong>{shift.pendingCompletionWorkers}</strong></div>
        <div><span>Hoàn thành</span><strong>{shift.completedWorkers}</strong></div>
      </section>

      {loading ? (
        <div className="data-state"><strong>Đang tải roster…</strong></div>
      ) : errorMessage ? (
        <div className="data-state data-state--error">
          <strong>Chưa tải được roster</strong>
          <span>{errorMessage}</span>
          <button className="secondary-button" type="button" onClick={onRetry}>Thử lại</button>
        </div>
      ) : items.length === 0 ? (
        <div className="data-state">
          <strong>Chưa có worker đặt ca</strong>
          <span>Roster sẽ cập nhật khi có người giữ chỗ.</span>
        </div>
      ) : (
        <div className="business-roster-list">
          {items.map((item) => {
            const completion = getBusinessCompletionState(item.booking)

            return (
              <article className="business-worker-card" key={item.booking.id}>
                <div className="business-worker-card__identity">
                  <div className="business-worker-avatar">
                    {item.worker.displayName.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <h2>{item.worker.displayName}</h2>
                    <p>
                      {item.worker.completedShifts} ca đã hoàn thành
                      {item.worker.school ? ` · ${item.worker.school}` : ''}
                    </p>
                  </div>
                  <span className={`business-worker-status business-worker-status--${item.booking.status}`}>
                    {completion.label}
                  </span>
                </div>

                <div className="business-worker-timeline">
                  <div><span>Xác nhận</span><strong>{formatTime(item.booking.confirmedAt)}</strong></div>
                  <div><span>Check-in</span><strong>{formatTime(item.booking.checkedInAt)}</strong></div>
                  <div><span>Check-out</span><strong>{formatTime(item.booking.checkedOutAt)}</strong></div>
                </div>

                <div className="business-worker-card__footer">
                  <p>{completion.detail}</p>
                  {completion.canComplete ? (
                    <button className="primary-button" type="button" onClick={() => onComplete(item)}>
                      Xác nhận hoàn thành
                    </button>
                  ) : null}
                </div>
              </article>
            )
          })}
        </div>
      )}
    </main>
  )
}
