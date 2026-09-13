import { useEffect } from 'react'
import type { BusinessRosterItem, BusinessShiftSummary } from '../data/businessData.ts'
import { formatShiftDate, formatShiftTimeRange } from '../domain/presentation.ts'

interface BusinessCompletionModalProps {
  item: BusinessRosterItem
  shift: BusinessShiftSummary
  isSubmitting: boolean
  errorMessage: string | null
  onClose: () => void
  onConfirm: () => void
}

export function BusinessCompletionModal({
  item,
  shift,
  isSubmitting,
  errorMessage,
  onClose,
  onConfirm,
}: BusinessCompletionModalProps) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isSubmitting) onClose()
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isSubmitting, onClose])

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={isSubmitting ? undefined : onClose}>
      <section
        className="business-completion-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="business-completion-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button
          className="icon-button business-completion-modal__close"
          type="button"
          onClick={onClose}
          disabled={isSubmitting}
          aria-label="Đóng"
        >
          ×
        </button>

        <p className="eyebrow">Xác nhận hoàn thành</p>
        <h2 id="business-completion-title">{item.worker.displayName} đã hoàn tất ca này?</h2>
        <p className="business-completion-modal__intro">
          Sau khi xác nhận, ca này sẽ được ghi nhận là đã hoàn thành trong lịch sử làm việc.
        </p>

        <div className="business-completion-summary">
          <div>
            <span>Người làm</span>
            <strong>{item.worker.displayName}</strong>
          </div>
          <div>
            <span>Ca làm</span>
            <strong>{shift.shift.title}</strong>
          </div>
          <p>{formatShiftDate(shift.shift.startsAt)} · {formatShiftTimeRange(shift.shift)}</p>
          <p>Đã kết thúc ca lúc {item.booking.checkedOutAt
            ? new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' }).format(new Date(item.booking.checkedOutAt))
            : '—'}
          </p>
        </div>

        {errorMessage ? <p className="form-message form-message--error">{errorMessage}</p> : null}

        <button
          className="primary-button primary-button--full"
          type="button"
          disabled={isSubmitting}
          onClick={onConfirm}
        >
          {isSubmitting ? 'Đang xác nhận…' : 'Xác nhận đã hoàn thành'}
        </button>
        <p className="booking-modal__note">Chỉ xác nhận sau khi bạn đã kiểm tra công việc trong ca.</p>
      </section>
    </div>
  )
}
