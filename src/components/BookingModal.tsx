import { useEffect, useState } from 'react'
import type { Business, Shift } from '../domain/models.ts'
import {
  formatShiftDate,
  formatShiftTimeRange,
  formatVnd,
} from '../domain/presentation.ts'

interface BookingModalProps {
  shift: Shift
  business: Business
  onClose: () => void
  onConfirm: () => void
  isSubmitting?: boolean
  errorMessage?: string | null
}

export function BookingModal({
  shift,
  business,
  onClose,
  onConfirm,
  isSubmitting = false,
  errorMessage = null,
}: BookingModalProps) {
  const [acknowledged, setAcknowledged] = useState(false)

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isSubmitting) onClose()
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isSubmitting, onClose])

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="booking-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-modal-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button className="icon-button booking-modal__close" type="button" onClick={onClose} disabled={isSubmitting} aria-label="Đóng">
          ×
        </button>
        <p className="eyebrow">Xác nhận đặt ca</p>
        <h2 id="booking-modal-title">Chắc chắn bạn đi được ca này?</h2>
        <p className="booking-modal__intro">
          Đặt ca là giữ một chỗ thật. Chỉ xác nhận khi bạn có thể đến đúng giờ nhé.
        </p>

        <div className="booking-summary">
          <div>
            <span>{business.name}</span>
            <strong>{shift.title}</strong>
          </div>
          <strong>{formatVnd(shift.payAmountVnd)}</strong>
          <p>{formatShiftDate(shift.startsAt)} · {formatShiftTimeRange(shift)}</p>
          <p>{shift.address}</p>
        </div>

        <label className="confirm-check">
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(event) => setAcknowledged(event.target.checked)}
          />
          <span>Tôi có thể có mặt đúng giờ và sẽ báo sớm nếu có thay đổi.</span>
        </label>

        {errorMessage ? <p className="form-message form-message--error">{errorMessage}</p> : null}

        <button
          className="primary-button primary-button--full"
          type="button"
          disabled={!acknowledged || isSubmitting}
          onClick={onConfirm}
        >
          {isSubmitting ? 'Đang giữ chỗ…' : 'Xác nhận đặt ca'}
        </button>
        <p className="booking-modal__note">Bạn không cần trả tiền hoặc đặt cọc để nhận ca trên ShiftHuế.</p>
      </section>
    </div>
  )
}
