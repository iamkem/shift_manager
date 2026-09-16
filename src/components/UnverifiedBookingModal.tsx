import { useEffect } from 'react'
import type { Business, Shift } from '../domain/models.ts'

interface UnverifiedBookingModalProps {
  shift: Shift
  business: Business
  isSubmitting: boolean
  errorMessage?: string | null
  onReview: () => void
  onConfirm: () => void
}

export function UnverifiedBookingModal({
  shift,
  business,
  isSubmitting,
  errorMessage = null,
  onReview,
  onConfirm,
}: UnverifiedBookingModalProps) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isSubmitting) onReview()
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isSubmitting, onReview])

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={() => {
      if (!isSubmitting) onReview()
    }}>
      <section
        className="booking-modal unverified-booking-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="unverified-booking-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <p className="eyebrow">Trước khi nhận ca</p>
        <h2 id="unverified-booking-title">Kiểm tra trước khi nhận ca</h2>
        <p className="booking-modal__intro">
          Nơi làm việc này chưa được ShiftHuế xác minh. Hãy xem kỹ thông tin nơi làm việc, địa điểm và công việc. Không chuyển tiền hoặc đặt cọc để được nhận ca.
        </p>

        <div className="booking-summary">
          <div>
            <span>{business.name}</span>
            <strong>{shift.title}</strong>
          </div>
          <p>{shift.address}</p>
        </div>

        {errorMessage ? <p className="form-message form-message--error">{errorMessage}</p> : null}

        <div className="unverified-booking-modal__actions">
          <button className="secondary-button" type="button" disabled={isSubmitting} onClick={onReview}>
            Xem lại
          </button>
          <button className="primary-button" type="button" disabled={isSubmitting} onClick={onConfirm}>
            {isSubmitting ? 'Đang xác nhận…' : 'Vẫn nhận ca'}
          </button>
        </div>
      </section>
    </div>
  )
}
