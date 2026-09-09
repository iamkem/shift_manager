import { useEffect, useState } from 'react'
import type { TrustSide } from '../domain/trust.ts'
import { getReportOptions } from '../domain/trust.ts'

interface ReportModalProps {
  side: TrustSide
  subjectName: string
  shiftTitle: string
  isSubmitting: boolean
  errorMessage: string | null
  onClose: () => void
  onSubmit: (input: { category: string; details?: string }) => void
}

export function ReportModal({
  side,
  subjectName,
  shiftTitle,
  isSubmitting,
  errorMessage,
  onClose,
  onSubmit,
}: ReportModalProps) {
  const options = getReportOptions(side)
  const [category, setCategory] = useState<string | null>(null)
  const [details, setDetails] = useState('')

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isSubmitting) onClose()
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isSubmitting, onClose])

  const isWorker = side === 'worker'
  const detailsRequired = category === 'other'
  const canSubmit = Boolean(category) && (!detailsRequired || Boolean(details.trim()))

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={isSubmitting ? undefined : onClose}>
      <section
        className="trust-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-modal-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button
          className="icon-button trust-modal__close"
          type="button"
          onClick={onClose}
          disabled={isSubmitting}
          aria-label="Đóng"
        >
          ×
        </button>

        <p className="eyebrow">Báo vấn đề</p>
        <h2 id="report-modal-title">
          {isWorker ? `Có vấn đề với ${subjectName}?` : `Có vấn đề với ${subjectName}?`}
        </h2>
        <p className="trust-modal__intro">
          Báo cáo này chỉ được ShiftHuế dùng để kiểm tra và xử lý thủ công. Nó không tự động làm giảm reliability hay khóa tài khoản.
        </p>

        <div className="trust-modal__summary">
          <span>Ca đã hoàn thành</span>
          <strong>{shiftTitle}</strong>
        </div>

        <fieldset className="trust-fieldset">
          <legend>Vấn đề là gì?</legend>
          <div className="trust-report-options">
            {options.map((option) => (
              <button
                className={`trust-report-option${category === option.value ? ' trust-report-option--selected' : ''}`}
                type="button"
                key={option.value}
                aria-pressed={category === option.value}
                onClick={() => setCategory(option.value)}
                disabled={isSubmitting}
              >
                {option.label}
              </button>
            ))}
          </div>
        </fieldset>

        <label className="trust-textarea-field">
          <span>
            Mô tả thêm
            <small>{detailsRequired ? 'bắt buộc khi chọn Khác' : 'không bắt buộc'}</small>
          </span>
          <textarea
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            placeholder="Nêu ngắn gọn điều đã xảy ra để ShiftHuế có thể kiểm tra."
            rows={5}
            disabled={isSubmitting}
          />
        </label>

        {errorMessage ? <p className="form-message form-message--error">{errorMessage}</p> : null}

        <button
          className="primary-button primary-button--full trust-modal__submit"
          type="button"
          disabled={isSubmitting || !canSubmit}
          onClick={() => {
            if (!category || !canSubmit) return
            onSubmit({ category, details: details.trim() || undefined })
          }}
        >
          {isSubmitting ? 'Đang gửi…' : 'Gửi báo cáo'}
        </button>
      </section>
    </div>
  )
}
