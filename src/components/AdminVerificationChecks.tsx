import { useEffect, useState } from 'react'
import type {
  AdminVerificationCheck,
  VerificationCheckKey,
  VerificationCheckStatus,
} from '../domain/adminVerification.ts'

const checkLabels: Record<VerificationCheckKey, string> = {
  business_exists: 'Nơi làm việc có hoạt động',
  contact_identity: 'Thông tin người liên hệ khớp',
  representation_right: 'Có quyền tuyển người',
  location_exists: 'Địa chỉ nơi làm việc khớp',
}

interface AdminVerificationChecksProps {
  checks: AdminVerificationCheck[]
  currentSubmissionId: string | null
  submittingKey: VerificationCheckKey | null
  onSave: (
    key: VerificationCheckKey,
    status: Exclude<VerificationCheckStatus, 'pending'>,
    note: string,
  ) => void
}

export function AdminVerificationChecks({
  checks,
  currentSubmissionId,
  submittingKey,
  onSave,
}: AdminVerificationChecksProps) {
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [expandedKey, setExpandedKey] = useState<VerificationCheckKey | null>(null)

  useEffect(() => {
    setNotes(Object.fromEntries(checks.map((check) => [check.checkKey, check.evidenceNote ?? ''])))
  }, [checks])

  return (
    <section className="admin-review-section">
      <div className="section-heading">
        <div>
          <p className="section-kicker">Kiểm tra hồ sơ</p>
          <h2>4 mục cần xác nhận</h2>
        </div>
      </div>

      <div className="admin-check-list">
        {(Object.keys(checkLabels) as VerificationCheckKey[]).map((key) => {
          const check = checks.find((item) => item.checkKey === key)
          const status = check?.submissionId === currentSubmissionId ? check.status : 'pending'
          const note = notes[key] ?? ''
          const expanded = expandedKey === key
          return (
            <article className={expanded ? 'admin-check-card admin-check-card--expanded' : 'admin-check-card'} key={key}>
              <div className="admin-check-card__identity">
                <h3>{checkLabels[key]}</h3>
                <p className="admin-check-card__summary">{note.trim() || 'Chưa ghi nhận căn cứ.'}</p>
              </div>
              <span className={`admin-check-state admin-check-state--${status}`}>
                {status === 'pass' ? 'Đạt' : status === 'fail' ? 'Chưa đạt' : 'Chưa kiểm tra'}
              </span>
              <button
                className="text-button admin-check-card__toggle"
                type="button"
                onClick={() => setExpandedKey(expanded ? null : key)}
              >
                {expanded ? 'Thu gọn' : status === 'pending' ? 'Kiểm tra' : 'Chỉnh sửa'}
              </button>

              {expanded ? (
                <div className="admin-check-card__editor">
                  {check?.checkedAt ? <small>Lần gần nhất: {new Date(check.checkedAt).toLocaleString('vi-VN')}</small> : null}
                  <label>
                    <span>Căn cứ kiểm tra</span>
                    <textarea
                      value={note}
                      onChange={(event) => setNotes((current) => ({ ...current, [key]: event.target.value }))}
                      placeholder="Ghi ngắn gọn thông tin đã đối chiếu"
                      rows={3}
                    />
                  </label>
                  <div className="admin-check-card__actions">
                    <button
                      className="secondary-button"
                      type="button"
                      disabled={submittingKey === key || !note.trim()}
                      onClick={() => onSave(key, 'fail', note)}
                    >
                      Chưa đạt
                    </button>
                    <button
                      className="primary-button"
                      type="button"
                      disabled={submittingKey === key || !note.trim()}
                      onClick={() => onSave(key, 'pass', note)}
                    >
                      {submittingKey === key ? 'Đang lưu…' : 'Đạt'}
                    </button>
                  </div>
                </div>
              ) : null}
            </article>
          )
        })}
      </div>
    </section>
  )
}
