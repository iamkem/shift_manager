import type {
  BusinessPendingInvite,
  BusinessTeamMember,
} from '../data/businessOnboardingData.ts'

interface BusinessTeamPanelProps {
  team: BusinessTeamMember[]
  pendingInvites: BusinessPendingInvite[]
  loading: boolean
  errorMessage: string | null
  onInvite: () => void
  onRevokeInvite: (invite: BusinessPendingInvite) => void
  onRemoveManager: (member: BusinessTeamMember) => void
  onRetry: () => void
}

function formatExpiry(expiresAt: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(expiresAt))
}

export function BusinessTeamPanel({
  team,
  pendingInvites,
  loading,
  errorMessage,
  onInvite,
  onRevokeInvite,
  onRemoveManager,
  onRetry,
}: BusinessTeamPanelProps) {
  return (
    <section className="business-team-panel">
      <div className="section-heading">
        <div>
          <p className="section-kicker">Quản lý</p>
          <h2>Đội ngũ</h2>
        </div>
        <button className="secondary-button" type="button" onClick={onInvite}>Mời quản lý</button>
      </div>

      {loading ? (
        <div className="data-state"><strong>Đang tải đội ngũ…</strong></div>
      ) : errorMessage ? (
        <div className="data-state data-state--error">
          <strong>Chưa tải được đội ngũ</strong>
          <span>{errorMessage}</span>
          <button className="secondary-button" type="button" onClick={onRetry}>Thử lại</button>
        </div>
      ) : (
        <div className={`business-team-grid${pendingInvites.length === 0 ? ' business-team-grid--single' : ''}`}>
          <div className="business-team-list">
            {team.map((member) => (
              <article className="business-team-member" key={member.userId}>
                <div className="business-worker-avatar">{member.displayName.charAt(0).toUpperCase()}</div>
                <div>
                  <div className="business-team-member__title-row">
                    <strong>{member.displayName}</strong>
                    <span>{member.memberRole === 'owner' ? 'Chủ' : 'Quản lý'}</span>
                  </div>
                </div>
                {member.memberRole === 'manager' ? (
                  <button className="text-danger-button" type="button" onClick={() => onRemoveManager(member)}>
                    Gỡ
                  </button>
                ) : null}
              </article>
            ))}
          </div>

          {pendingInvites.length > 0 ? (
            <div className="business-team-invites">
              <div className="business-team-invites__heading">
                <strong>Lời mời đang chờ</strong>
                <span className="business-team-invites__count">{pendingInvites.length}</span>
              </div>
              {pendingInvites.map((invite) => (
                <article className="business-team-invite" key={invite.id}>
                  <div>
                    <strong>{invite.invitedEmail}</strong>
                    <span>Hết hạn {formatExpiry(invite.expiresAt)}</span>
                  </div>
                  <button className="text-danger-button" type="button" onClick={() => onRevokeInvite(invite)}>
                    Thu hồi
                  </button>
                </article>
              ))}
            </div>
          ) : null}
        </div>
      )}
    </section>
  )
}
