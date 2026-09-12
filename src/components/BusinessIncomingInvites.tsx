import type { BusinessIncomingInvite } from '../data/businessOnboardingData.ts'
import { isBusinessInviteExpired } from '../domain/businessOnboarding.ts'

interface BusinessIncomingInvitesProps {
  invites: BusinessIncomingInvite[]
  acceptingInviteId: string | null
  errorMessage?: string | null
  onAccept: (invite: BusinessIncomingInvite) => void
}

function formatInviteExpiry(expiresAt: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(expiresAt))
}

export function BusinessIncomingInvites({
  invites,
  acceptingInviteId,
  errorMessage,
  onAccept,
}: BusinessIncomingInvitesProps) {
  if (invites.length === 0) return null

  return (
    <section className="business-invites" aria-label="Lời mời quản lý">
      <div className="section-heading">
        <div>
          <p className="section-kicker">Lời mời dành cho bạn</p>
          <h2>Tham gia nơi làm việc</h2>
        </div>
      </div>

      {errorMessage ? <p className="form-message form-message--error">{errorMessage}</p> : null}

      <div className="business-invite-list">
        {invites.map((invite) => {
          const expired = isBusinessInviteExpired(invite.expiresAt)
          const accepting = acceptingInviteId === invite.id

          return (
            <article className="business-invite-card" key={invite.id}>
              <div>
                <span className="business-invite-card__role">Bạn được mời làm quản lý</span>
                <h3>{invite.businessName}</h3>
                <p>{invite.businessAddress}</p>
                <small>
                  {expired
                    ? 'Lời mời đã hết hạn.'
                    : `Hết hạn lúc ${formatInviteExpiry(invite.expiresAt)}`}
                  {invite.inviterDisplayName ? ` · Người mời: ${invite.inviterDisplayName}` : ''}
                </small>
              </div>
              <button
                className="primary-button"
                type="button"
                disabled={expired || accepting}
                onClick={() => onAccept(invite)}
              >
                {accepting ? 'Đang tham gia…' : expired ? 'Đã hết hạn' : 'Tham gia'}
              </button>
            </article>
          )
        })}
      </div>
    </section>
  )
}
