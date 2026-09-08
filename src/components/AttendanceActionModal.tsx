import { useEffect } from 'react'
import type { MyBookingItem } from '../data/supabaseData.ts'
import type { WorkerShiftAction } from '../domain/attendance.ts'
import { formatShiftDate, formatShiftTimeRange } from '../domain/presentation.ts'

interface AttendanceActionModalProps {
  item: MyBookingItem
  action: WorkerShiftAction
  isSubmitting: boolean
  errorMessage: string | null
  onClose: () => void
  onConfirm: () => void
}

const actionContent: Record<Exclude<WorkerShiftAction['kind'], 'none'>, {
  eyebrow: string
  title: string
  body: string
  confirmLabel: string
}> = {
  confirm: {
    eyebrow: 'Xác nhận lại',
    title: 'Bạn vẫn tham gia ca này?',
    body: 'Xác nhận giúp nơi làm việc biết chắc bạn vẫn đến. Nếu có thay đổi, hãy chủ động báo sớm.',
    confirmLabel: 'Xác nhận sẽ đi',
  },
  check_in: {
    eyebrow: 'Check-in',
    title: 'Bạn đã đến nơi làm việc?',
    body: 'Chỉ check-in khi bạn đã có mặt tại địa điểm làm việc. Thời điểm này sẽ được lưu cho ca của bạn.',
    confirmLabel: 'Tôi đã đến',
  },
  check_out: {
    eyebrow: 'Check-out',
    title: 'Bạn đã kết thúc công việc?',
    body: 'ShiftHuế sẽ ghi lại thời điểm bạn rời ca. Ca chỉ được tính hoàn thành sau khi nơi làm việc xác nhận.',
    confirmLabel: 'Xác nhận check-out',
  },
}

export function AttendanceActionModal({
  item,
  action,
  isSubmitting,
  errorMessage,
  onClose,
  onConfirm,
}: AttendanceActionModalProps) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isSubmitting) onClose()
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isSubmitting, onClose])

  if (action.kind === 'none') return null

  const content = actionContent[action.kind]

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={isSubmitting ? undefined : onClose}>
      <section
        className="attendance-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="attendance-modal-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button
          className="icon-button attendance-modal__close"
          type="button"
          onClick={onClose}
          disabled={isSubmitting}
          aria-label="Đóng"
        >
          ×
        </button>

        <p className="eyebrow">{content.eyebrow}</p>
        <h2 id="attendance-modal-title">{content.title}</h2>
        <p className="attendance-modal__intro">{content.body}</p>

        <div className="attendance-summary">
          <span>{item.business.name}</span>
          <strong>{item.shift.title}</strong>
          <p>{formatShiftDate(item.shift.startsAt)} · {formatShiftTimeRange(item.shift)}</p>
          <p>{item.shift.address}</p>
        </div>

        {errorMessage ? <p className="form-message form-message--error">{errorMessage}</p> : null}

        <button
          className="primary-button primary-button--full"
          type="button"
          onClick={onConfirm}
          disabled={isSubmitting}
        >
          {isSubmitting ? 'Đang cập nhật…' : content.confirmLabel}
        </button>
      </section>
    </div>
  )
}
