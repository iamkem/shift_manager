import type { BusinessIncomingInvite } from '../data/businessOnboardingData.ts'
import { BusinessIncomingInvites } from './BusinessIncomingInvites.tsx'

interface BusinessOnboardingProps {
  incomingInvites: BusinessIncomingInvite[]
  acceptingInviteId: string | null
  inviteErrorMessage?: string | null
  onCreateBusiness: () => void
  onAcceptInvite: (invite: BusinessIncomingInvite) => void
}

export function BusinessOnboarding({
  incomingInvites,
  acceptingInviteId,
  inviteErrorMessage,
  onCreateBusiness,
  onAcceptInvite,
}: BusinessOnboardingProps) {
  return (
    <main className="page-container business-onboarding-page">
      <section className="business-onboarding-hero">
        <div>
          <p className="eyebrow">Nơi làm việc</p>
          <h1>Tạo nơi làm việc</h1>
          <p>
            Thêm thông tin nơi làm việc để tạo và quản lý ca. Bạn có thể đăng ca ngay; xác minh sẽ giúp tăng độ tin cậy với người tìm ca.
          </p>
        </div>
        <button className="primary-button" type="button" onClick={onCreateBusiness}>
          Tạo nơi làm việc
        </button>
      </section>

      <BusinessIncomingInvites
        invites={incomingInvites}
        acceptingInviteId={acceptingInviteId}
        errorMessage={inviteErrorMessage}
        onAccept={onAcceptInvite}
      />
    </main>
  )
}
