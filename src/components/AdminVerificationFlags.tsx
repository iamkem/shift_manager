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
  const [resolveNotes, setResolveNotes] = useState<Record<string, string>>({})

  return (
    <section className="admin-review-section">
      <div className="section-heading">
        <div>
          <p className="section-kicker">Điểm cần lưu ý</p>
          <h2>Vấn đề cần theo dõi</h2>
        </div>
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
              <div className="admin-flag-card__resolve">
                <input
                  value={resolveNotes[flag.id] ?? ''}
                  onChange={(event) => setResolveNotes((current) => ({ ...current, [flag.id]: event.target.value }))}
                  placeholder="Ghi cách đã xử lý"
                />
                <button
                  className="secondary-button"
                  type="button"
                  disabled={submitting || !(resolveNotes[flag.id] ?? '').trim()}
                  onClick={() => onResolve(flag.id, resolveNotes[flag.id] ?? '')}
                >
                  Đánh dấu đã xử lý
                </button>
              </div>
            ) : flag.resolvedNote ? <small>{flag.resolvedNote}</small> : null}
          </article>
        ))}
      </div>

      <div className="admin-flag-create">
        <select value={flagType} onChange={(event) => setFlagType(event.target.value)}>
          {flagOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <select value={severity} onChange={(event) => setSeverity(event.target.value as VerificationFlagSeverity)}>
          <option value="warning">Cần lưu ý</option>
          <option value="critical">Nghiêm trọng</option>
        </select>
        <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} placeholder="Ghi rõ điều cần theo dõi" />
        <button
          className="secondary-button"
          type="button"
          disabled={submitting || !note.trim()}
          onClick={() => {
            onCreate(flagType, severity, note)
            setNote('')
          }}
        >
          Thêm vấn đề
        </button>
      </div>
    </section>
  )
}
