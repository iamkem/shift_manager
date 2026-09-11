import { useEffect, useState } from 'react'
import type {
  AdminVerificationCheck,
  VerificationCheckKey,
  VerificationCheckStatus,
} from '../domain/adminVerification.ts'

const checkLabels: Record<VerificationCheckKey, string> = {
  business_exists: 'Nơi làm việc có thật',
  contact_identity: 'Người liên hệ đáng tin cậy',
  representation_right: 'Có quyền tuyển người',
  location_exists: 'Địa điểm làm việc tồn tại',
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

  useEffect(() => {
    setNotes(Object.fromEntries(checks.map((check) => [check.checkKey, check.evidenceNote ?? ''])))
  }, [checks])

  return (
    <section className="admin-review-section">
      <div className="section-heading">
        <div>
          <p className="section-kicker">4 bước bắt buộc</p>
          <h2>Kiểm tra hồ sơ</h2>
        </div>
      </div>

      <div className="admin-check-list">
        {(Object.keys(checkLabels) as VerificationCheckKey[]).map((key) => {
          const check = checks.find((item) => item.checkKey === key)
          const status = check?.submissionId === currentSubmissionId ? check.status : 'pending'
          const note = notes[key] ?? ''
          return (
            <article className="admin-check-card" key={key}>
              <div className="admin-check-card__heading">
                <div>
                  <h3>{checkLabels[key]}</h3>
                  <span className={`admin-check-state admin-check-state--${status}`}>
                    {status === 'pass' ? 'Đạt' : status === 'fail' ? 'Chưa đạt' : 'Chưa kiểm tra'}
                  </span>
                </div>
                {check?.checkedAt ? <small>Lần cuối: {new Date(check.checkedAt).toLocaleString('vi-VN')}</small> : null}
              </div>
              <label>
                <span>Căn cứ kiểm tra</span>
                <textarea
                  value={note}
                  onChange={(event) => setNotes((current) => ({ ...current, [key]: event.target.value }))}
                  placeholder="Ghi ngắn gọn nguồn hoặc căn cứ đã đối chiếu"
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
            </article>
          )
        })}
      </div>
    </section>
  )
}
