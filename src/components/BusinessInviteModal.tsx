import { useEffect, useState, type FormEvent } from 'react'
import { normalizeManagerInviteEmail } from '../domain/businessOnboarding.ts'

interface BusinessInviteModalProps {
  businessName: string
  isSubmitting: boolean
  errorMessage: string | null
  onClose: () => void
  onSubmit: (email: string) => void
}

export function BusinessInviteModal({
  businessName,
  isSubmitting,
  errorMessage,
  onClose,
  onSubmit,
}: BusinessInviteModalProps) {
  const [email, setEmail] = useState('')
  const [validationError, setValidationError] = useState<string | null>(null)

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isSubmitting) onClose()
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isSubmitting, onClose])

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const normalized = normalizeManagerInviteEmail(email)
    if (!normalized) {
      setValidationError('Hãy nhập email người quản lý.')
      return
    }
    onSubmit(normalized)
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={isSubmitting ? undefined : onClose}>
      <section
        className="business-form-modal business-form-modal--invite"
        role="dialog"
        aria-modal="true"
        aria-labelledby="business-invite-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button className="icon-button business-form-modal__close" type="button" onClick={onClose} disabled={isSubmitting} aria-label="Đóng">×</button>
        <p className="eyebrow">Đội ngũ</p>
        <h2 id="business-invite-title">Mời quản lý</h2>
        <p className="business-form-modal__intro">
          Mời một người cùng quản lý {businessName}. Người được mời sẽ thấy lời mời khi đăng nhập ShiftHuế bằng đúng email này.
        </p>

        <form className="business-form-modal__form" onSubmit={handleSubmit}>
          <label>
            <span>Email người quản lý</span>
            <input
              type="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value)
                setValidationError(null)
              }}
              placeholder="manager@example.com"
              disabled={isSubmitting}
            />
          </label>

          <p className="business-form-modal__note">Beta hiện chưa gửi email tự động. Bạn có thể nhắn người được mời đăng nhập ShiftHuế để nhận lời mời.</p>

          {validationError || errorMessage ? (
            <p className="form-message form-message--error">{validationError ?? errorMessage}</p>
          ) : null}

          <button className="primary-button primary-button--full" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Đang tạo lời mời…' : 'Mời quản lý'}
          </button>
        </form>
      </section>
    </div>
  )
}
