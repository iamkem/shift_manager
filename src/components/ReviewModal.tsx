import { useEffect, useState } from 'react'
import type { BookingReviewState, ReviewSentiment, TrustSide } from '../domain/trust.ts'
import { getReviewOptions } from '../domain/trust.ts'

interface ReviewModalProps {
  side: TrustSide
  subjectName: string
  shiftTitle: string
  existingReview?: BookingReviewState
  isSubmitting: boolean
  errorMessage: string | null
  onClose: () => void
  onSubmit: (input: {
    sentiment: ReviewSentiment
    tags: string[]
    comment?: string
  }) => void
}

export function ReviewModal({
  side,
  subjectName,
  shiftTitle,
  existingReview,
  isSubmitting,
  errorMessage,
  onClose,
  onSubmit,
}: ReviewModalProps) {
  const options = getReviewOptions(side)
  const [sentiment, setSentiment] = useState<ReviewSentiment | null>(existingReview?.sentiment ?? null)
  const [tags, setTags] = useState<string[]>(existingReview?.tags ?? [])
  const [comment, setComment] = useState(existingReview?.comment ?? '')

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isSubmitting) onClose()
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isSubmitting, onClose])

  function toggleTag(tag: string) {
    setTags((current) => (
      current.includes(tag)
        ? current.filter((item) => item !== tag)
        : [...current, tag]
    ))
  }

  const isWorker = side === 'worker'

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={isSubmitting ? undefined : onClose}>
      <section
        className="trust-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="review-modal-title"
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

        <p className="eyebrow">{isWorker ? 'Đánh giá nơi làm việc' : 'Đánh giá worker'}</p>
        <h2 id="review-modal-title">
          {isWorker ? `Bạn thấy ${subjectName} thế nào?` : `${subjectName} làm việc thế nào?`}
        </h2>
        <p className="trust-modal__intro">
          Chọn những gì sát với trải nghiệm của ca này. Đánh giá hiện chỉ dùng để giúp ShiftHuế hiểu chất lượng beta tốt hơn.
        </p>

        <div className="trust-modal__summary">
          <span>Ca đã hoàn thành</span>
          <strong>{shiftTitle}</strong>
        </div>

        <fieldset className="trust-fieldset">
          <legend>Mức đánh giá</legend>
          <div className="trust-sentiments">
            {options.sentiments.map((option) => (
              <button
                className={`trust-choice${sentiment === option.value ? ' trust-choice--selected' : ''}`}
                type="button"
                key={option.value}
                aria-pressed={sentiment === option.value}
                onClick={() => setSentiment(option.value)}
                disabled={isSubmitting}
              >
                {option.label}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="trust-fieldset">
          <legend>Điểm đáng chú ý <span>· không bắt buộc</span></legend>
          <div className="trust-tags">
            {options.tags.map((option) => (
              <button
                className={`trust-tag${tags.includes(option.value) ? ' trust-tag--selected' : ''}`}
                type="button"
                key={option.value}
                aria-pressed={tags.includes(option.value)}
                onClick={() => toggleTag(option.value)}
                disabled={isSubmitting}
              >
                {option.label}
              </button>
            ))}
          </div>
        </fieldset>

        <label className="trust-textarea-field">
          <span>Ghi chú <small>không bắt buộc</small></span>
          <textarea
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            placeholder="Có điều gì hữu ích để ShiftHuế biết thêm?"
            rows={4}
            disabled={isSubmitting}
          />
        </label>

        {errorMessage ? <p className="form-message form-message--error">{errorMessage}</p> : null}

        <button
          className="primary-button primary-button--full trust-modal__submit"
          type="button"
          disabled={isSubmitting || !sentiment}
          onClick={() => {
            if (!sentiment) return
            onSubmit({ sentiment, tags, comment: comment.trim() || undefined })
          }}
        >
          {isSubmitting
            ? 'Đang lưu…'
            : existingReview
              ? 'Lưu thay đổi'
              : 'Gửi đánh giá'}
        </button>
      </section>
    </div>
  )
}
