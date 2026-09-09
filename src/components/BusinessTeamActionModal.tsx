import { useEffect } from 'react'

export type BusinessTeamAction =
  | { kind: 'revoke_invite'; inviteId: string; label: string }
  | { kind: 'remove_manager'; managerUserId: string; label: string }

interface BusinessTeamActionModalProps {
  action: BusinessTeamAction
  isSubmitting: boolean
  errorMessage: string | null
  onClose: () => void
  onConfirm: () => void
}

export function BusinessTeamActionModal({
  action,
  isSubmitting,
  errorMessage,
  onClose,
  onConfirm,
}: BusinessTeamActionModalProps) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isSubmitting) onClose()
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isSubmitting, onClose])

  const removingManager = action.kind === 'remove_manager'

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={isSubmitting ? undefined : onClose}>
      <section
        className="business-team-action-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="business-team-action-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <p className="eyebrow">Đội ngũ</p>
        <h2 id="business-team-action-title">
          {removingManager ? 'Gỡ Manager khỏi nơi làm việc?' : 'Thu hồi lời mời?'}
        </h2>
        <p>
          {removingManager
            ? `${action.label} sẽ mất quyền quản lý nơi làm việc này. Tài khoản ShiftHuế và quyền Worker của họ vẫn được giữ nguyên.`
            : `Lời mời dành cho ${action.label} sẽ không thể được chấp nhận sau khi thu hồi.`}
        </p>

        {errorMessage ? <p className="form-message form-message--error">{errorMessage}</p> : null}

        <div className="business-team-action-modal__buttons">
          <button className="secondary-button" type="button" onClick={onClose} disabled={isSubmitting}>Giữ nguyên</button>
          <button className="danger-button" type="button" onClick={onConfirm} disabled={isSubmitting}>
            {isSubmitting ? 'Đang xử lý…' : removingManager ? 'Gỡ Manager' : 'Thu hồi lời mời'}
          </button>
        </div>
      </section>
    </div>
  )
}
