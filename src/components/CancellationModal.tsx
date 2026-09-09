import { useEffect } from 'react'
import type { Shift } from '../domain/models.ts'
import { formatShiftDate, formatShiftTimeRange } from '../domain/presentation.ts'
import { getCancellationTiming } from '../domain/reliability.ts'

interface CancellationModalProps {
  mode: 'worker' | 'business'
  shift: Shift
  businessName?: string
  affectedWorkers?: number
  isSubmitting: boolean
  errorMessage: string | null
  onClose: () => void
  onConfirm: () => void
}

export function CancellationModal({
  mode,
  shift,
  businessName,
  affectedWorkers = 0,
  isSubmitting,
  errorMessage,
  onClose,
  onConfirm,
}: CancellationModalProps) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isSubmitting) onClose()
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isSubmitting, onClose])

  const isWorker = mode === 'worker'
  const workerCancellationTiming = isWorker
    ? getCancellationTiming({ startsAt: shift.startsAt, cancelledAt: new Date().toISOString() })
    : null
  const body = isWorker
    ? workerCancellationTiming === 'late'
      ? 'Bạn đang huỷ trong vòng 12 giờ trước ca. Chỗ sẽ được trả lại cho worker khác và lần huỷ này sẽ được ghi nhận là huỷ sát giờ trong reliability 90 ngày.'
      : 'Chỗ của bạn sẽ được trả lại để worker khác có thể đặt. Huỷ sớm không ảnh hưởng reliability.'
    : affectedWorkers > 0
      ? `Ca này đang có ${affectedWorkers} worker giữ chỗ. Khi huỷ, các booking đang hoạt động cũng sẽ được huỷ và ca biến mất khỏi danh sách đang mở.`
      : 'Ca sẽ bị đóng và biến mất khỏi danh sách đang mở. Thao tác này chỉ áp dụng cho ca đã đăng và chưa bắt đầu.'

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={isSubmitting ? undefined : onClose}>
      <section
        className="cancellation-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cancellation-modal-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button
          className="icon-button cancellation-modal__close"
          type="button"
          onClick={onClose}
          disabled={isSubmitting}
          aria-label="Đóng"
        >
          ×
        </button>

        <p className="eyebrow">{isWorker ? 'Huỷ ca đã đặt' : 'Huỷ ca'}</p>
        <h2 id="cancellation-modal-title">
          {isWorker ? 'Bạn muốn trả lại chỗ này?' : 'Huỷ ca này cho tất cả worker?'}
        </h2>
        <p className="cancellation-modal__intro">{body}</p>

        <div className="cancellation-summary">
          {businessName ? <span>{businessName}</span> : null}
          <strong>{shift.title}</strong>
          <p>{formatShiftDate(shift.startsAt)} · {formatShiftTimeRange(shift)}</p>
          <p>{shift.address}</p>
        </div>

        {errorMessage ? <p className="form-message form-message--error">{errorMessage}</p> : null}

        <div className="cancellation-modal__actions">
          <button className="secondary-button" type="button" onClick={onClose} disabled={isSubmitting}>
            Giữ ca
          </button>
          <button className="danger-button" type="button" onClick={onConfirm} disabled={isSubmitting}>
            {isSubmitting ? 'Đang huỷ…' : 'Xác nhận huỷ'}
          </button>
        </div>
      </section>
    </div>
  )
}
