import { useEffect } from 'react'
import type { BusinessRosterItem, BusinessShiftSummary } from '../data/businessData.ts'
import { formatShiftDate, formatShiftTimeRange } from '../domain/presentation.ts'

interface NoShowModalProps {
  item: BusinessRosterItem
  shift: BusinessShiftSummary
  isSubmitting: boolean
  errorMessage: string | null
  onClose: () => void
  onConfirm: () => void
}

export function NoShowModal({
  item,
  shift,
  isSubmitting,
  errorMessage,
  onClose,
  onConfirm,
}: NoShowModalProps) {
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
        className="business-completion-modal no-show-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="no-show-modal-title"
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

        <p className="eyebrow">Ghi nhận vắng mặt</p>
        <h2 id="no-show-modal-title">{item.worker.displayName} không đến ca?</h2>
        <p className="business-completion-modal__intro">
          Chỉ xác nhận khi worker chưa đến và chưa check-in sau thời gian chờ. Đây là tín hiệu reliability được hiển thị cho các nơi làm việc khác trong 90 ngày.
        </p>

        <div className="business-completion-summary">
          <div>
            <span>Ca làm</span>
            <strong>{shift.shift.title}</strong>
          </div>
          <div>
            <span>Thời gian</span>
            <strong>{formatShiftDate(shift.shift.startsAt)} · {formatShiftTimeRange(shift.shift)}</strong>
          </div>
          <p>{shift.shift.address}</p>
        </div>

        {errorMessage ? <p className="form-message form-message--error">{errorMessage}</p> : null}

        <button
          className="danger-button danger-button--full"
          type="button"
          onClick={onConfirm}
          disabled={isSubmitting}
        >
          {isSubmitting ? 'Đang cập nhật…' : 'Xác nhận vắng mặt'}
        </button>
      </section>
    </div>
  )
}
