import {
  getBusinessVerificationPrimaryAction,
  getBusinessVerificationStatusPresentation,
  type BusinessVerificationStatus,
} from '../domain/businessVerification.ts'

interface BusinessVerificationPanelProps {
  status: BusinessVerificationStatus
  isOwner: boolean
  phoneVerified: boolean
  marketplaceStatus?: string | null
  decisionNote?: string
  onOpenVerification: () => void
  onVerifyPhone: () => void
}

function getWorkplaceStatusTone(
  status: BusinessVerificationStatus,
): 'neutral' | 'pending' | 'attention' | 'verified' {
  if (status === 'verified') return 'verified'
  if (status === 'pending' || status === 'under_review') return 'pending'
  if (status === 'needs_info' || status === 'rejected' || status === 'revoked') return 'attention'
  return 'neutral'
}

export function BusinessVerificationPanel({
  status,
  isOwner,
  phoneVerified,
  marketplaceStatus,
  decisionNote,
  onOpenVerification,
  onVerifyPhone,
}: BusinessVerificationPanelProps) {
  if (!isOwner) return null

  const workplaceVerified = status === 'verified'
  if (workplaceVerified && phoneVerified) return null

  const presentation = getBusinessVerificationStatusPresentation(status)
  const action = getBusinessVerificationPrimaryAction(status)
  const workplaceTone = getWorkplaceStatusTone(status)

  return (
    <section className="business-verification-panel business-verification-panel--optional" aria-labelledby="business-trust-heading">
      <header className="business-verification-panel__header">
        <div>
          <p className="section-kicker">Không bắt buộc</p>
          <h2 id="business-trust-heading">Tăng độ tin cậy</h2>
          <p>
            {marketplaceStatus === 'active'
              ? 'Bạn vẫn có thể đăng ca ngay. Xác minh nơi làm việc và số điện thoại chỉ cần khi muốn đăng quá 3 ca đang mở.'
              : 'Xác minh nơi làm việc và số điện thoại giúp người tìm ca yên tâm hơn.'}
          </p>
        </div>
      </header>

      <div className="business-verification-panel__list">
        <div className="business-verification-panel__item">
          <div className="business-verification-panel__item-copy">
            <h3>Số điện thoại</h3>
            <p>
              {phoneVerified
                ? 'Số điện thoại tài khoản đã được xác thực.'
                : 'Không chặn 3 ca đầu. Xác thực số điện thoại khi bạn muốn đăng thêm ca trên tài khoản này.'}
            </p>
          </div>

          <span
            className={
              phoneVerified
                ? 'business-verification-panel__status business-verification-panel__status--verified'
                : 'business-verification-panel__status business-verification-panel__status--neutral'
            }
          >
            <span aria-hidden="true" />
            {phoneVerified ? 'Đã xác thực' : 'Chưa xác thực'}
          </span>

          <div className="business-verification-panel__item-action">
            {!phoneVerified ? (
              <button className="secondary-button" type="button" onClick={onVerifyPhone}>
                Xác thực
              </button>
            ) : null}
          </div>
        </div>

        <div className="business-verification-panel__item">
          <div className="business-verification-panel__item-copy">
            <h3>Nơi làm việc</h3>
            <p>
              {status === 'draft'
                ? 'Không bắt buộc cho 3 ca đầu. Xác minh khi bạn muốn người tìm ca biết ShiftHuế đã kiểm tra thông tin này.'
                : presentation.description}
            </p>

            {decisionNote && (status === 'needs_info' || status === 'rejected') ? (
              <div className="business-verification-panel__note">
                <strong>ShiftHuế cần bạn xem lại</strong>
                <span>{decisionNote}</span>
              </div>
            ) : null}
          </div>

          <span
            className={`business-verification-panel__status business-verification-panel__status--${workplaceTone}`}
          >
            <span aria-hidden="true" />
            {presentation.label}
          </span>

          <div className="business-verification-panel__item-action">
            {action ? (
              <button className="secondary-button" type="button" onClick={onOpenVerification}>
                {action}
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  )
}
