interface AccountHubProps {
  email?: string
  displayName?: string
  onOpenMyShifts: () => void
  onOpenBusiness: () => void
  onSignOut: () => void
}

function getAccountName(displayName: string | undefined, email: string | undefined) {
  const cleanName = displayName?.trim()
  if (cleanName) return cleanName
  const emailName = email?.split('@')[0]?.trim()
  return emailName || 'Tài khoản ShiftHuế'
}

export function AccountHub({
  email,
  displayName,
  onOpenMyShifts,
  onOpenBusiness,
  onSignOut,
}: AccountHubProps) {
  const name = getAccountName(displayName, email)
  const initial = name.charAt(0).toUpperCase() || 'S'

  return (
    <main className="page-container account-hub">
      <section className="account-hub__identity" aria-labelledby="account-heading">
        <div className="account-hub__avatar" aria-hidden="true">{initial}</div>
        <div>
          <p className="eyebrow">Tài khoản</p>
          <h1 id="account-heading">Thông tin của bạn</h1>
          <strong>{name}</strong>
          {email ? <p className="account-hub__email">{email}</p> : null}
        </div>
      </section>

      <section className="account-hub__section" aria-labelledby="account-links-heading">
        <div className="account-hub__section-heading">
          <h2 id="account-links-heading">Đi nhanh</h2>
        </div>
        <div className="account-hub__links">
          <button className="account-hub__link" type="button" onClick={onOpenMyShifts}>
            <span>
              <strong>Ca của tôi</strong>
              <small>Xem các ca đã đặt và lịch sử làm ca.</small>
            </span>
            <span aria-hidden="true">→</span>
          </button>
          <button className="account-hub__link" type="button" onClick={onOpenBusiness}>
            <span>
              <strong>Nơi làm việc</strong>
              <small>Đăng ca hoặc quản lý nơi bạn phụ trách.</small>
            </span>
            <span aria-hidden="true">→</span>
          </button>
        </div>
      </section>

      <section className="account-hub__section account-hub__controls" aria-labelledby="account-controls-heading">
        <div className="account-hub__section-heading">
          <h2 id="account-controls-heading">Tài khoản</h2>
        </div>
        <button className="danger-outline-button" type="button" onClick={onSignOut}>Đăng xuất</button>
      </section>
    </main>
  )
}
