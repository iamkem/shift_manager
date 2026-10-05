import {
  getBusinessVerificationPrimaryAction,
  getBusinessVerificationStatusPresentation,
  type BusinessVerificationStatus,
} from '../domain/businessVerification.ts'

interface BusinessVerificationPanelProps {
  status: BusinessVerificationStatus
  isOwner: boolean
  phoneVerified: boolean
  decisionNote?: string
  onOpenVerification: () => void
  onVerifyPhone: () => void
}

export function BusinessVerificationPanel({
  status,
  isOwner,
  phoneVerified,
  decisionNote,
  onOpenVerification,
  onVerifyPhone,
}: BusinessVerificationPanelProps) {
  if (!isOwner) return null

  const workplaceVerified = status === 'verified'
  if (workplaceVerified && phoneVerified) return null

  const presentation = getBusinessVerificationStatusPresentation(status)
  const action = getBusinessVerificationPrimaryAction(status)

  return (
    <section className={`business-verification-panel business-verification-panel--${status}`}>
      <div className="business-verification-panel__main">
        <p className="section-kicker">Tăng độ tin cậy</p>
        <div className="business-verification-panel__title-row">
          <h2>
            {!phoneVerified && workplaceVerified
              ? 'Xác thực số điện thoại'
              : presentation.label}
          </h2>
        </div>

        {!phoneVerified ? (
          <p>
            Số điện thoại chưa xác thực. Bạn vẫn có thể đăng ca; xác thực số điện thoại giúp hoàn thiện độ tin cậy của tài khoản.
          </p>
        ) : !workplaceVerified ? (
          <p>Xác minh nơi làm việc để người tìm ca biết ShiftHuế đã kiểm tra thông tin này.</p>
        ) : null}

        {!workplaceVerified ? (
          <small>{presentation.description}</small>
        ) : null}

        {decisionNote && (status === 'needs_info' || status === 'rejected') ? (
          <div className="business-verification-panel__note">
            <strong>ShiftHuế cần bạn xem lại</strong>
            <span>{decisionNote}</span>
          </div>
        ) : null}
      </div>

      <div className="business-verification-panel__actions">
        {!phoneVerified ? (
          <button className="secondary-button" type="button" onClick={onVerifyPhone}>
            Xác thực số điện thoại
          </button>
        ) : null}
        {action ? (
          <button className="primary-button" type="button" onClick={onOpenVerification}>
            {action}
          </button>
        ) : null}
      </div>
    </section>
  )
}
