import { useState } from 'react'
import type { AdminVerificationFlag, VerificationFlagSeverity } from '../domain/adminVerification.ts'

const flagOptions = [
  ['identity_mismatch', 'Thông tin danh tính chưa khớp'],
  ['representation_unclear', 'Quyền tuyển người chưa rõ'],
  ['location_mismatch', 'Địa điểm chưa khớp'],
  ['suspicious_document', 'Tài liệu có dấu hiệu bất thường'],
  ['deposit_request', 'Có dấu hiệu yêu cầu chuyển tiền / đặt cọc'],
  ['brand_impersonation', 'Có dấu hiệu mạo danh'],
  ['duplicate_business_claim', 'Có nhiều người cùng nhận quản lý'],
  ['other', 'Vấn đề khác'],
] as const

interface AdminVerificationFlagsProps {
  flags: AdminVerificationFlag[]
  submitting: boolean
  onCreate: (flagType: string, severity: VerificationFlagSeverity, note: string) => void
  onResolve: (flagId: string, note: string) => void
}

export function AdminVerificationFlags({
  flags,
  submitting,
  onCreate,
  onResolve,
}: AdminVerificationFlagsProps) {
  const [flagType, setFlagType] = useState<string>('representation_unclear')
  const [severity, setSeverity] = useState<VerificationFlagSeverity>('warning')
  const [note, setNote] = useState('')
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [resolvingFlagId, setResolvingFlagId] = useState<string | null>(null)
  const [resolveNotes, setResolveNotes] = useState<Record<string, string>>({})

  return (
    <section className="admin-review-section">
      <div className="section-heading">
        <div>
          <p className="section-kicker">Theo dõi</p>
          <h2>Điểm cần lưu ý</h2>
        </div>
        {!showCreateForm ? (
          <button className="secondary-button" type="button" onClick={() => setShowCreateForm(true)}>
            + Ghi nhận vấn đề
          </button>
        ) : null}
      </div>

      <div className="admin-flag-list">
        {flags.length === 0 ? <p className="admin-muted">Chưa ghi nhận vấn đề nào.</p> : null}
        {flags.map((flag) => (
          <article className={`admin-flag-card admin-flag-card--${flag.severity}`} key={flag.id}>
            <div>
              <strong>{flagOptions.find(([value]) => value === flag.flagType)?.[1] ?? 'Vấn đề khác'}</strong>
              <span>{flag.severity === 'critical' ? 'Nghiêm trọng' : 'Cần lưu ý'} · {flag.status === 'open' ? 'Chưa xử lý' : 'Đã xử lý'}</span>
              <p>{flag.note}</p>
            </div>
            {flag.status === 'open' ? (
              resolvingFlagId === flag.id ? (
                <div className="admin-flag-card__resolve">
                  <input
                    value={resolveNotes[flag.id] ?? ''}
                    onChange={(event) => setResolveNotes((current) => ({ ...current, [flag.id]: event.target.value }))}
                    placeholder="Ghi ngắn gọn cách đã xử lý"
                  />
                  <div className="admin-flag-card__resolve-actions">
                    <button className="text-button" type="button" disabled={submitting} onClick={() => setResolvingFlagId(null)}>
                      Huỷ
                    </button>
                    <button
                      className="secondary-button"
                      type="button"
                      disabled={submitting || !(resolveNotes[flag.id] ?? '').trim()}
                      onClick={() => {
                        onResolve(flag.id, resolveNotes[flag.id] ?? '')
                        setResolvingFlagId(null)
                      }}
                    >
                      Xác nhận đã xử lý
                    </button>
                  </div>
                </div>
              ) : (
                <button className="text-button admin-flag-card__resolve-toggle" type="button" onClick={() => setResolvingFlagId(flag.id)}>
                  Đánh dấu đã xử lý
                </button>
              )
            ) : flag.resolvedNote ? <small>{flag.resolvedNote}</small> : null}
          </article>
        ))}
      </div>

      {showCreateForm ? (
        <div className="admin-flag-create">
          <select value={flagType} onChange={(event) => setFlagType(event.target.value)}>
            {flagOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <select value={severity} onChange={(event) => setSeverity(event.target.value as VerificationFlagSeverity)}>
            <option value="warning">Cần lưu ý</option>
            <option value="critical">Nghiêm trọng</option>
          </select>
          <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} placeholder="Ghi rõ điều cần theo dõi" />
          <div className="admin-flag-create__actions">
            <button className="secondary-button" type="button" disabled={submitting} onClick={() => setShowCreateForm(false)}>
              Huỷ
            </button>
            <button
              className="primary-button"
              type="button"
              disabled={submitting || !note.trim()}
              onClick={() => {
                onCreate(flagType, severity, note)
                setNote('')
                setShowCreateForm(false)
              }}
            >
              Ghi nhận vấn đề
            </button>
          </div>
        </div>
      ) : null}
    </section>
  )
}
