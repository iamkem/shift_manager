import {
  getBusinessVerificationPrimaryAction,
  getBusinessVerificationStatusPresentation,
  type BusinessVerificationStatus,
} from '../domain/businessVerification.ts'

interface BusinessVerificationPanelProps {
  status: BusinessVerificationStatus
  isOwner: boolean
  decisionNote?: string
  onOpenVerification: () => void
}

export function BusinessVerificationPanel({
  status,
  isOwner,
  decisionNote,
  onOpenVerification,
}: BusinessVerificationPanelProps) {
  if (!isOwner) return null

  if (status === 'verified') return null

  const presentation = getBusinessVerificationStatusPresentation(status)
  const action = getBusinessVerificationPrimaryAction(status)

  return (
    <section className={`business-verification-panel business-verification-panel--${status}`}>
      <div className="business-verification-panel__main">
        <p className="section-kicker">Tăng độ tin cậy</p>
        <div className="business-verification-panel__title-row">
          <h2>{presentation.label}</h2>
        </div>
        <p>Xác minh nơi làm việc để người tìm ca biết ShiftHuế đã kiểm tra thông tin này.</p>
        <small>{presentation.description}</small>
        {decisionNote && (status === 'needs_info' || status === 'rejected') ? (
          <div className="business-verification-panel__note">
            <strong>ShiftHuế cần bạn xem lại</strong>
            <span>{decisionNote}</span>
          </div>
        ) : null}
      </div>

      {action ? (
        <button className="primary-button" type="button" onClick={onOpenVerification}>
          {action}
        </button>
      ) : null}
    </section>
  )
}
