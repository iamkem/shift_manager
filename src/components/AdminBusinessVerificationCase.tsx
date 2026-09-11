import { useState } from 'react'
import {
  getAdminVerificationActions,
  getVerificationEligibility,
  type AdminVerificationAction,
  type AdminVerificationCaseDetail,
  type VerificationCheckKey,
  type VerificationCheckStatus,
  type VerificationFlagSeverity,
} from '../domain/adminVerification.ts'
import { getBusinessVerificationStatusPresentation } from '../domain/businessVerification.ts'
import { AdminVerificationChecks } from './AdminVerificationChecks.tsx'
import { AdminVerificationFlags } from './AdminVerificationFlags.tsx'

interface AdminBusinessVerificationCaseProps {
  detail: AdminVerificationCaseDetail
  mutationError: string | null
  submitting: boolean
  submittingCheckKey: VerificationCheckKey | null
  previewingEvidenceId: string | null
  onBack: () => void
  onPreviewEvidence: (evidenceId: string, storagePath: string) => void
  onSaveCheck: (
    key: VerificationCheckKey,
    status: Exclude<VerificationCheckStatus, 'pending'>,
    note: string,
  ) => void
  onCreateFlag: (flagType: string, severity: VerificationFlagSeverity, note: string) => void
  onResolveFlag: (flagId: string, note: string) => void
  onDecision: (action: AdminVerificationAction, note: string) => void
}

const actionCopy: Record<AdminVerificationAction, { label: string; title: string; intro: string; requiresNote: boolean }> = {
  request_info: {
    label: 'Yêu cầu bổ sung',
    title: 'Yêu cầu nơi làm việc bổ sung thông tin?',
    intro: 'Hồ sơ sẽ được trả lại để chủ nơi làm việc gửi thêm thông tin.',
    requiresNote: true,
  },
  reject: {
    label: 'Chưa xác minh',
    title: 'Không xác minh hồ sơ này?',
    intro: 'Nơi làm việc có thể gửi lại một hồ sơ mới sau khi chỉnh sửa thông tin.',
    requiresNote: true,
  },
  verify: {
    label: 'Xác minh',
    title: 'Xác minh nơi làm việc này?',
    intro: 'Sau khi xác nhận, nơi làm việc có thể đăng ca công khai trên ShiftHuế.',
    requiresNote: false,
  },
  under_review: {
    label: 'Kiểm tra lại',
    title: 'Đưa nơi làm việc vào kiểm tra lại?',
    intro: 'Nơi làm việc sẽ tạm không được đăng ca mới. Lịch sử và các ca đã có vẫn được giữ nguyên.',
    requiresNote: true,
  },
  revoke: {
    label: 'Thu hồi xác minh',
    title: 'Thu hồi trạng thái xác minh?',
    intro: 'Nơi làm việc sẽ không thể đăng ca mới. Lịch sử và các ca đã có vẫn được giữ nguyên.',
    requiresNote: true,
  },
  reopen: {
    label: 'Mở lại hồ sơ',
    title: 'Cho phép nơi làm việc bổ sung lại hồ sơ?',
    intro: 'Chủ nơi làm việc sẽ có thể gửi một phiên bản hồ sơ mới.',
    requiresNote: true,
  },
}

function stringValue(value: unknown) {
  return typeof value === 'string' ? value : ''
}

function listValue(value: unknown) {
  return Array.isArray(value) ? value.map(String) : []
}

export function AdminBusinessVerificationCase({
  detail,
  mutationError,
  submitting,
  submittingCheckKey,
  previewingEvidenceId,
  onBack,
  onPreviewEvidence,
  onSaveCheck,
  onCreateFlag,
  onResolveFlag,
  onDecision,
}: AdminBusinessVerificationCaseProps) {
  const [decisionAction, setDecisionAction] = useState<AdminVerificationAction | null>(null)
  const [decisionNote, setDecisionNote] = useState('')
  const eligibility = getVerificationEligibility(detail)
  const actions = getAdminVerificationActions(detail.case.status)
  const status = getBusinessVerificationStatusPresentation(detail.case.status)
  const openCriticalFlag = detail.flags.some((flag) => flag.severity === 'critical' && flag.status === 'open')
  const decision = decisionAction ? actionCopy[decisionAction] : null

  function submitDecision() {
    if (!decisionAction || !decision) return
    if (decision.requiresNote && !decisionNote.trim()) return
    onDecision(decisionAction, decisionNote)
  }

  return (
    <main className="page-container admin-page admin-case-page">
      <button className="text-button admin-back-button" type="button" onClick={onBack}>← Danh sách hồ sơ</button>

      <section className="admin-case-heading">
        <div>
          <p className="eyebrow">Hồ sơ xác minh</p>
          <div className="admin-case-heading__title">
            <h1>{detail.business.name}</h1>
            <span className={`admin-status admin-status--${detail.case.status}`}>{status.label}</span>
          </div>
          <p>{detail.business.address}</p>
        </div>
        <div className="admin-case-heading__contact">
          <span>Người liên hệ</span>
          <strong>{detail.business.contactName}</strong>
          <small>{detail.business.contactPhone}</small>
        </div>
      </section>

      {detail.case.decisionNote ? (
        <section className="admin-notice">
          <strong>Ghi chú gần nhất</strong>
          <p>{detail.case.decisionNote}</p>
        </section>
      ) : null}

      <section className="admin-review-grid">
        <article className="admin-review-card">
          <p className="section-kicker">Tài khoản chủ</p>
          <h2>{detail.owner.displayName}</h2>
          <p>{detail.owner.email ?? 'Không có email'}</p>
          <div className="admin-inline-status">
            <span>{detail.owner.phoneMasked ?? 'Chưa có số đã xác nhận'}</span>
            <strong>{detail.owner.phoneVerified ? 'Đã xác nhận số tài khoản' : 'Chưa xác nhận số tài khoản'}</strong>
          </div>
        </article>
        <article className="admin-review-card">
          <p className="section-kicker">Điều kiện an toàn</p>
          <h2>{openCriticalFlag ? 'Còn vấn đề nghiêm trọng' : 'Không có vấn đề nghiêm trọng chưa xử lý'}</h2>
          <p>{openCriticalFlag ? 'Cần xử lý trước khi có thể xác minh.' : 'Điều kiện này hiện đạt.'}</p>
        </article>
      </section>

      <section className="admin-review-section">
        <div className="section-heading">
          <div>
            <p className="section-kicker">Các lần gửi</p>
            <h2>Thông tin nơi làm việc</h2>
          </div>
          <span className="section-count">{detail.submissions.length}</span>
        </div>
        <div className="admin-submission-list">
          {detail.submissions.map((submission) => {
            const current = submission.id === detail.case.currentSubmissionId
            return (
              <article className={current ? 'admin-submission-card admin-submission-card--current' : 'admin-submission-card'} key={submission.id}>
                <div className="admin-submission-card__heading">
                  <strong>{stringValue(submission.legalName) || detail.business.name}</strong>
                  <span>{current ? 'Hồ sơ đang xét' : 'Bản trước'}</span>
                </div>
                <dl>
                  <div><dt>Địa chỉ hoạt động</dt><dd>{stringValue(submission.operatingAddress) || '—'}</dd></div>
                  <div><dt>Vai trò người đại diện</dt><dd>{stringValue(submission.representativeRelationship) || '—'}</dd></div>
                  <div><dt>Căn cứ quyền tuyển người</dt><dd>{listValue(submission.authorityProofMethods).join(', ') || '—'}</dd></div>
                  {stringValue(submission.registrationId) ? <div><dt>Mã đăng ký</dt><dd>{stringValue(submission.registrationId)}</dd></div> : null}
                </dl>
                {stringValue(submission.explanation) ? <p>{stringValue(submission.explanation)}</p> : null}
              </article>
            )
          })}
        </div>
      </section>

      <section className="admin-review-section">
        <div className="section-heading">
          <div>
            <p className="section-kicker">Tệp riêng tư</p>
            <h2>Tài liệu đối chiếu</h2>
          </div>
          <span className="section-count">{detail.evidence.length}</span>
        </div>
        <div className="admin-evidence-list">
          {detail.evidence.map((evidence) => {
            const id = stringValue(evidence.id)
            const path = stringValue(evidence.storagePath)
            const deleted = Boolean(evidence.deletedAt)
            return (
              <article className="admin-evidence-card" key={id}>
                <div>
                  <strong>{stringValue(evidence.kind) || 'Tài liệu'}</strong>
                  <span>{evidence.isSensitiveIdentity ? 'Thông tin nhạy cảm' : 'Tài liệu hồ sơ'}</span>
                </div>
                <button
                  className="secondary-button"
                  type="button"
                  disabled={deleted || previewingEvidenceId === id}
                  onClick={() => onPreviewEvidence(id, path)}
                >
                  {deleted ? 'Đã hết thời gian lưu' : previewingEvidenceId === id ? 'Đang mở…' : 'Mở tài liệu'}
                </button>
              </article>
            )
          })}
        </div>
      </section>

      <AdminVerificationChecks
        checks={detail.checks}
        currentSubmissionId={detail.case.currentSubmissionId}
        submittingKey={submittingCheckKey}
        onSave={onSaveCheck}
      />

      <AdminVerificationFlags
        flags={detail.flags}
        submitting={submitting}
        onCreate={onCreateFlag}
        onResolve={onResolveFlag}
      />

      {detail.reports.length > 0 ? (
        <section className="admin-review-section">
          <div className="section-heading"><div><p className="section-kicker">Phản hồi từ Worker</p><h2>Báo cáo liên quan</h2></div></div>
          <div className="admin-report-list">
            {detail.reports.map((report, index) => (
              <article className="admin-report-card" key={stringValue(report.id) || String(index)}>
                <strong>{stringValue(report.shiftTitle) || 'Ca làm'}</strong>
                <span>{stringValue(report.category)}</span>
                {stringValue(report.details) ? <p>{stringValue(report.details)}</p> : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}

      <section className="admin-decision-panel">
        <div>
          <p className="section-kicker">Quyết định</p>
          <h2>{eligibility.eligible ? 'Hồ sơ đã đủ điều kiện kiểm tra' : 'Hồ sơ chưa thể xác minh'}</h2>
          {!eligibility.eligible ? <p>{eligibility.blockers[0]}</p> : <p>4 bước kiểm tra đã đạt và không còn vấn đề nghiêm trọng chưa xử lý.</p>}
        </div>
        <div className="admin-decision-panel__actions">
          {actions.map((action) => (
            <button
              key={action}
              className={action === 'verify' ? 'primary-button' : 'secondary-button'}
              type="button"
              disabled={submitting || (action === 'verify' && !eligibility.eligible)}
              onClick={() => {
                setDecisionAction(action)
                setDecisionNote('')
              }}
            >
              {actionCopy[action].label}
            </button>
          ))}
        </div>
        {mutationError ? <p className="form-message form-message--error">{mutationError}</p> : null}
      </section>

      <section className="admin-review-section">
        <div className="section-heading"><div><p className="section-kicker">Lịch sử</p><h2>Các thay đổi của hồ sơ</h2></div></div>
        <div className="admin-timeline">
          {detail.events.map((event, index) => (
            <div key={stringValue(event.id) || String(index)}>
              <strong>{stringValue(event.eventType)}</strong>
              <span>{stringValue(event.actorDisplayName) || 'Hệ thống'}</span>
              {stringValue(event.createdAt) ? <small>{new Date(stringValue(event.createdAt)).toLocaleString('vi-VN')}</small> : null}
            </div>
          ))}
        </div>
      </section>

      {decisionAction && decision ? (
        <div className="modal-backdrop" role="presentation" onMouseDown={submitting ? undefined : () => setDecisionAction(null)}>
          <section className="admin-decision-modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
            <p className="eyebrow">Xác nhận thao tác</p>
            <h2>{decision.title}</h2>
            <p>{decision.intro}</p>
            {decisionAction === 'verify' ? (
              <div className="admin-decision-summary">
                <span>✓ 4 bước kiểm tra đã đạt</span>
                <span>✓ Không còn vấn đề nghiêm trọng chưa xử lý</span>
              </div>
            ) : null}
            <label>
              <span>{decision.requiresNote ? 'Lý do' : 'Ghi chú (không bắt buộc)'}</span>
              <textarea value={decisionNote} onChange={(event) => setDecisionNote(event.target.value)} rows={4} placeholder="Ghi ngắn gọn để lưu vào lịch sử hồ sơ" />
            </label>
            <div className="admin-decision-modal__actions">
              <button className="secondary-button" type="button" disabled={submitting} onClick={() => setDecisionAction(null)}>Quay lại</button>
              <button className="primary-button" type="button" disabled={submitting || (decision.requiresNote && !decisionNote.trim())} onClick={submitDecision}>
                {submitting ? 'Đang lưu…' : decision.label}
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </main>
  )
}
