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
          <p className="eyebrow">Dành cho nơi làm việc</p>
          <h1>Tuyển người theo từng ca</h1>
          <p>
            Tạo nơi làm việc để bắt đầu quản lý ca. ShiftHuế sẽ xác minh trước khi ca được đăng công khai cho worker.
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
