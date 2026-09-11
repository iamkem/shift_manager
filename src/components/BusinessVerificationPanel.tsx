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

  const presentation = getBusinessVerificationStatusPresentation(status)
  const action = getBusinessVerificationPrimaryAction(status)

  return (
    <section className={`business-verification-panel business-verification-panel--${status}`}>
      <div className="business-verification-panel__main">
        <p className="section-kicker">Xác minh nơi làm việc</p>
        <div className="business-verification-panel__title-row">
          <h2>{presentation.label}</h2>
          <span className="verification-pending-badge">{presentation.label}</span>
        </div>
        <p>{presentation.description}</p>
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
