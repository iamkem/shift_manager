import { useEffect, useState } from 'react'
import {
  getAdminVerificationActions,
  getVerificationEligibility,
  type AdminVerificationAction,
  type AdminVerificationCaseDetail,
  type AdminVerificationFlag,
  type VerificationCheckKey,
  type VerificationCheckStatus,
  type VerificationFlagSeverity,
} from '../domain/adminVerification.ts'
import {
  getBusinessVerificationStatusPresentation,
  getVerificationEvidenceKindPresentation,
  type VerificationEvidenceKind,
} from '../domain/businessVerification.ts'
import type { AdminCaseView } from '../domain/navigation.ts'
import { getReportOptions } from '../domain/trust.ts'
import { AdminVerificationChecks } from './AdminVerificationChecks.tsx'
import { AdminVerificationFlags } from './AdminVerificationFlags.tsx'

interface AdminBusinessVerificationCaseProps {
  detail: AdminVerificationCaseDetail
  mutationError: string | null
  submitting: boolean
  submittingCheckKey: VerificationCheckKey | null
  previewingEvidenceId: string | null
  activeTab: AdminCaseView
  onTabChange: (tab: AdminCaseView) => void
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
  onMarketplaceAction: (action: 'restrict' | 'restore', note: string) => void
}

const actionCopy: Record<AdminVerificationAction, { label: string; title: string; intro: string; requiresNote: boolean }> = {
  request_info: {
    label: 'Yêu cầu bổ sung',
    title: 'Yêu cầu nơi làm việc bổ sung thông tin?',
    intro: 'Hồ sơ sẽ được trả lại để chủ nơi làm việc gửi thêm thông tin.',
    requiresNote: true,
  },
  reject: {
    label: 'Không xác minh',
    title: 'Không xác minh hồ sơ này?',
    intro: 'Nơi làm việc có thể gửi lại một hồ sơ mới sau khi chỉnh sửa thông tin.',
    requiresNote: true,
  },
  verify: {
    label: 'Xác minh',
    title: 'Xác minh nơi làm việc này?',
    intro: 'Nơi làm việc sẽ có nhãn “Đã xác minh”. Trạng thái hoạt động trên ShiftHuế được quản lý riêng.',
    requiresNote: false,
  },
  under_review: {
    label: 'Kiểm tra lại',
    title: 'Đưa nơi làm việc vào kiểm tra lại?',
    intro: 'Nhãn xác minh sẽ chuyển sang kiểm tra lại. Trạng thái hoạt động trên ShiftHuế không tự động thay đổi.',
    requiresNote: true,
  },
  revoke: {
    label: 'Thu hồi xác minh',
    title: 'Thu hồi trạng thái xác minh?',
    intro: 'Nhãn xác minh sẽ bị thu hồi. Trạng thái hoạt động trên ShiftHuế không tự động thay đổi.',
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

const representativeRelationshipLabels: Record<string, string> = {
  owner: 'Chủ nơi làm việc',
  legal_representative: 'Người đại diện',
  authorized_manager: 'Quản lý / người được giao tuyển người',
}

const authorityProofLabels: Record<string, string> = {
  registered_owner: 'Đứng tên trên thông tin đăng ký',
  official_contact_confirmation: 'Xác nhận qua kênh liên hệ chính thức',
  business_domain_email: 'Email thuộc tên miền nơi làm việc',
  written_authorization: 'Giấy hoặc thông tin ủy quyền tuyển người',
  other: 'Cách xác nhận khác',
}

const verificationEventLabels: Record<string, string> = {
  submission_created: 'Đã gửi hồ sơ',
  check_updated: 'Đã cập nhật mục kiểm tra',
  flag_created: 'Đã ghi nhận vấn đề',
  flag_resolved: 'Đã xử lý vấn đề',
  info_requested: 'Đã yêu cầu bổ sung',
  rejected: 'Không xác minh hồ sơ',
  verified: 'Đã xác minh nơi làm việc',
  reverified: 'Đã xác minh lại nơi làm việc',
  under_review: 'Đã chuyển sang kiểm tra lại',
  revoked: 'Đã thu hồi xác minh',
  reopened: 'Đã mở lại hồ sơ',
  marketplace_restricted: 'Đã hạn chế nơi làm việc',
  marketplace_pending_review: 'Đang chờ duyệt nơi làm việc',
  marketplace_phone_approved: 'Đã duyệt sau khi xác thực điện thoại',
  marketplace_restored: 'Đã cho nơi làm việc hoạt động lại',
}

const verificationCheckLabels: Record<string, string> = {
  business_exists: 'Nơi làm việc có hoạt động',
  contact_identity: 'Thông tin người liên hệ khớp',
  representation_right: 'Có quyền tuyển người',
  location_exists: 'Địa chỉ nơi làm việc khớp',
}

const verificationCheckStatusLabels: Record<string, string> = {
  pending: 'Chưa kiểm tra',
  pass: 'Đạt',
  fail: 'Chưa đạt',
}

const verificationFlagLabels: Record<string, string> = {
  identity_mismatch: 'Thông tin danh tính chưa khớp',
  representation_unclear: 'Quyền tuyển người chưa rõ',
  location_mismatch: 'Địa điểm chưa khớp',
  suspicious_document: 'Tài liệu có dấu hiệu bất thường',
  deposit_request: 'Có dấu hiệu yêu cầu chuyển tiền / đặt cọc',
  brand_impersonation: 'Có dấu hiệu mạo danh',
  duplicate_business_claim: 'Có nhiều người cùng nhận quản lý',
  other: 'Vấn đề khác',
}

const verificationEvidenceKinds = new Set<VerificationEvidenceKind>([
  'business_registration',
  'hiring_authority',
  'location',
  'identity',
  'other',
])

function formatRepresentativeRelationship(value: unknown) {
  const key = stringValue(value)
  return representativeRelationshipLabels[key] ?? 'Chưa rõ'
}

function formatAuthorityProofMethod(value: string) {
  return authorityProofLabels[value] ?? 'Cách xác nhận khác'
}

function formatEvidenceKind(value: unknown) {
  const kind = stringValue(value) as VerificationEvidenceKind
  return verificationEvidenceKinds.has(kind)
    ? getVerificationEvidenceKindPresentation(kind).label
    : 'Tài liệu'
}

function formatVerificationEvent(value: unknown) {
  const key = stringValue(value)
  return verificationEventLabels[key] ?? 'Cập nhật hồ sơ'
}

function recordValue(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {}
}

function formatVerificationEventDetail(event: Record<string, unknown>, flags: AdminVerificationFlag[]) {
  const eventType = stringValue(event.eventType)
  const payload = recordValue(event.payload)
  const note = stringValue(payload.note)

  if (eventType === 'submission_created') {
    return 'Chủ nơi làm việc đã gửi thông tin để ShiftHuế kiểm tra.'
  }

  if (eventType === 'check_updated') {
    const checkLabel = verificationCheckLabels[stringValue(payload.checkKey)] ?? 'Mục kiểm tra'
    const oldStatus = verificationCheckStatusLabels[stringValue(payload.oldStatus)] ?? 'Chưa kiểm tra'
    const newStatus = verificationCheckStatusLabels[stringValue(payload.newStatus)] ?? 'Đã cập nhật'
    return `${checkLabel}: ${oldStatus} → ${newStatus}.`
  }

  if (eventType === 'flag_created') {
    const flagLabel = verificationFlagLabels[stringValue(payload.flagType)] ?? 'Vấn đề cần lưu ý'
    const severity = stringValue(payload.severity) === 'critical' ? 'Nghiêm trọng' : 'Cần lưu ý'
    const flag = flags.find((item) => item.id === stringValue(payload.flagId))
    return `Đã thêm “${flagLabel}” · Mức độ: ${severity}.${flag?.note ? ` Ghi chú: ${flag.note}` : ''}`
  }

  if (eventType === 'flag_resolved') {
    const flagLabel = verificationFlagLabels[stringValue(payload.flagType)] ?? 'Vấn đề cần lưu ý'
    const flag = flags.find((item) => item.id === stringValue(payload.flagId))
    return `Đã đánh dấu “${flagLabel}” là đã xử lý.${flag?.resolvedNote ? ` Cách xử lý: ${flag.resolvedNote}` : ''}`
  }

  if (eventType === 'info_requested') return note ? `Yêu cầu bổ sung: ${note}` : 'Hồ sơ được trả lại để bổ sung thông tin.'
  if (eventType === 'rejected') return note ? `Lý do: ${note}` : 'Hồ sơ không được xác minh.'
  if (eventType === 'verified' || eventType === 'reverified') return note ? `Ghi chú: ${note}` : 'Nơi làm việc đã được ShiftHuế xác minh.'
  if (eventType === 'under_review') return note ? `Lý do kiểm tra lại: ${note}` : 'Trạng thái xác minh được chuyển sang kiểm tra lại.'
  if (eventType === 'revoked') return note ? `Lý do thu hồi: ${note}` : 'Trạng thái xác minh đã bị thu hồi.'
  if (eventType === 'reopened') return note ? `Ghi chú: ${note}` : 'Chủ nơi làm việc có thể gửi lại thông tin để kiểm tra.'
  if (eventType === 'marketplace_restricted') return note ? `Lý do hạn chế: ${note}` : 'Nơi làm việc đã bị hạn chế hoạt động trên ShiftHuế.'
  if (eventType === 'marketplace_restored') return note ? `Ghi chú: ${note}` : 'Nơi làm việc đã được cho hoạt động lại trên ShiftHuế.'

  return note || 'Hồ sơ có một cập nhật mới.'
}

function formatReportCategory(value: unknown) {
  const key = stringValue(value)
  return getReportOptions('worker').find((option) => option.value === key)?.label ?? 'Vấn đề khác'
}

function formatAdminDateTime(value: unknown) {
  const raw = stringValue(value)
  if (!raw) return ''
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(raw))
}

export function AdminBusinessVerificationCase({
  detail,
  mutationError,
  submitting,
  submittingCheckKey,
  previewingEvidenceId,
  activeTab,
  onTabChange,
  onBack,
  onPreviewEvidence,
  onSaveCheck,
  onCreateFlag,
  onResolveFlag,
  onDecision,
  onMarketplaceAction,
}: AdminBusinessVerificationCaseProps) {
  const [decisionAction, setDecisionAction] = useState<AdminVerificationAction | null>(null)
  const [decisionNote, setDecisionNote] = useState('')
  const [marketplaceAction, setMarketplaceAction] = useState<'restrict' | 'restore' | null>(null)
  const [marketplaceNote, setMarketplaceNote] = useState('')
  const eligibility = getVerificationEligibility(detail)
  const actions = getAdminVerificationActions(detail.case.status)
  const status = getBusinessVerificationStatusPresentation(detail.case.status)
  const decision = decisionAction ? actionCopy[decisionAction] : null

  useEffect(() => {
    if (marketplaceAction === 'restrict' && detail.business.marketplaceStatus === 'restricted') {
      setMarketplaceAction(null)
      setMarketplaceNote('')
    }
    if (marketplaceAction === 'restore' && detail.business.marketplaceStatus === 'active') {
      setMarketplaceAction(null)
      setMarketplaceNote('')
    }
  }, [detail.business.marketplaceStatus, marketplaceAction])

  function submitDecision() {
    if (!decisionAction || !decision) return
    if (decision.requiresNote && !decisionNote.trim()) return
    onDecision(decisionAction, decisionNote)
  }

  function submitMarketplaceAction() {
    if (!marketplaceAction || !marketplaceNote.trim()) return
    onMarketplaceAction(marketplaceAction, marketplaceNote)
  }

  return (
    <main className="page-container admin-page admin-case-page">
      <button className="text-button admin-back-button" type="button" onClick={onBack}>← Danh sách hồ sơ</button>

      <section className="admin-case-heading">
        <div>
          <p className="eyebrow">Xác minh nơi làm việc</p>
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

      <div className="admin-case-tabs" role="tablist" aria-label="Nội dung hồ sơ">
        {([
          ['profile', 'Hồ sơ'],
          ['checks', 'Kiểm tra'],
          ['history', 'Lịch sử'],
        ] as const).map(([key, label]) => (
          <button
            className={activeTab === key ? 'admin-case-tab admin-case-tab--active' : 'admin-case-tab'}
            type="button"
            role="tab"
            aria-selected={activeTab === key}
            key={key}
            onClick={() => onTabChange(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {activeTab === 'profile' ? (
        <>
      <section className="admin-review-grid admin-review-grid--profile">
        <article className="admin-review-card admin-review-card--owner">
          <div>
            <p className="section-kicker">Người gửi hồ sơ</p>
            <h2>{detail.owner.displayName}</h2>
          </div>
          <p>{detail.owner.email ?? 'Không có email'}</p>
          <div className="admin-inline-status">
            <span>{detail.owner.phoneMasked ?? 'Chưa có số điện thoại'}</span>
            <strong>{detail.owner.phoneVerified ? 'Điện thoại đã xác minh' : 'Điện thoại chưa xác minh'}</strong>
          </div>
        </article>
      </section>

      <section className="admin-review-section">
        <div className="section-heading">
          <div>
            <p className="section-kicker">Thông tin đã gửi</p>
            <h2>Nội dung hồ sơ</h2>
          </div>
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
                  <div><dt>Địa chỉ nơi làm việc</dt><dd>{stringValue(submission.operatingAddress) || '—'}</dd></div>
                  <div><dt>Vai trò của người gửi</dt><dd>{formatRepresentativeRelationship(submission.representativeRelationship)}</dd></div>
                  <div><dt>Cách xác nhận quyền tuyển người</dt><dd>{listValue(submission.authorityProofMethods).map(formatAuthorityProofMethod).join(', ') || 'Chưa có'}</dd></div>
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
            <p className="section-kicker">Tài liệu</p>
            <h2>Tài liệu đã gửi</h2>
          </div>
        </div>
        <div className="admin-evidence-list">
          {detail.evidence.map((evidence) => {
            const id = stringValue(evidence.id)
            const path = stringValue(evidence.storagePath)
            const deleted = Boolean(evidence.deletedAt)
            return (
              <article className="admin-evidence-card" key={id}>
                <div>
                  <strong>{formatEvidenceKind(evidence.kind)}</strong>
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
        </>
      ) : null}

      {activeTab === 'checks' ? (
        <>
      <section className="admin-marketplace-panel">
        <div>
          <p className="section-kicker">Hoạt động trên ShiftHuế</p>
          <h2>
            {detail.business.marketplaceStatus === 'restricted'
              ? 'Đang bị hạn chế'
              : detail.business.marketplaceStatus === 'pending_review'
                ? 'Đang chờ duyệt'
                : 'Đang hoạt động'}
          </h2>
          <p>Trạng thái hoạt động này tách biệt với xác minh và quyết định việc đăng ca, xuất hiện công khai và nhận lượt đặt mới.</p>
        </div>
        <div className="admin-decision-panel__actions">
          {detail.business.marketplaceStatus !== 'active' ? (
            <button
              className="primary-button"
              type="button"
              disabled={submitting}
              onClick={() => {
                setMarketplaceAction('restore')
                setMarketplaceNote('')
              }}
            >
              Cho hoạt động lại
            </button>
          ) : null}
          {detail.business.marketplaceStatus !== 'restricted' ? (
            <button
              className="secondary-button"
              type="button"
              disabled={submitting}
              onClick={() => {
                setMarketplaceAction('restrict')
                setMarketplaceNote('')
              }}
            >
              Hạn chế nơi làm việc
            </button>
          ) : null}
        </div>
      </section>

      <section className="admin-decision-panel admin-decision-panel--top">
        <div>
          <p className="section-kicker">Trạng thái hồ sơ</p>
          <h2>{eligibility.eligible ? 'Có thể xác minh' : 'Chưa thể xác minh'}</h2>
          {!eligibility.eligible ? <p>{eligibility.blockers[0]}</p> : <p>4 mục kiểm tra đã đạt và không còn vấn đề nghiêm trọng chưa xử lý.</p>}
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

      {(detail.listingReports ?? []).length > 0 ? (
        <section className="admin-review-section">
          <div className="section-heading"><div><p className="section-kicker">Tin đăng</p><h2>Báo cáo tin đăng</h2></div></div>
          <div className="admin-report-list">
            {(detail.listingReports ?? []).map((report, index) => (
              <article className="admin-report-card" key={stringValue(report.id) || `listing-${index}`}>
                <strong>{stringValue(report.shiftTitle) || 'Ca làm'}</strong>
                <span>{formatReportCategory(report.category)}</span>
                {stringValue(report.details) ? <p>{stringValue(report.details)}</p> : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {detail.reports.length > 0 ? (
        <section className="admin-review-section">
          <div className="section-heading"><div><p className="section-kicker">Phản hồi từ người làm</p><h2>Báo cáo liên quan</h2></div></div>
          <div className="admin-report-list">
            {detail.reports.map((report, index) => (
              <article className="admin-report-card" key={stringValue(report.id) || String(index)}>
                <strong>{stringValue(report.shiftTitle) || 'Ca làm'}</strong>
                <span>{formatReportCategory(report.category)}</span>
                {stringValue(report.details) ? <p>{stringValue(report.details)}</p> : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}

        </>
      ) : null}

      {activeTab === 'history' ? (
      <section className="admin-review-section">
        <div className="section-heading"><div><p className="section-kicker">Lịch sử hồ sơ</p><h2>Quá trình xử lý</h2></div></div>
        <div className="admin-timeline">
          {detail.events.map((event, index) => {
            const eventDetail = formatVerificationEventDetail(event, detail.flags)
            return (
              <article className="admin-timeline__item" key={stringValue(event.id) || String(index)}>
                <div className="admin-timeline__content">
                  <strong>{formatVerificationEvent(event.eventType)}</strong>
                  <p className="admin-timeline__detail">{eventDetail}</p>
                </div>
                <div className="admin-timeline__meta">
                  <span>{stringValue(event.actorDisplayName) || 'Hệ thống'}</span>
                  {stringValue(event.createdAt) ? <small>{formatAdminDateTime(event.createdAt)}</small> : null}
                </div>
              </article>
            )
          })}
        </div>
      </section>
      ) : null}

      {marketplaceAction ? (
        <div className="modal-backdrop" role="presentation" onMouseDown={submitting ? undefined : () => setMarketplaceAction(null)}>
          <section className="admin-decision-modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
            <p className="eyebrow">Hoạt động trên ShiftHuế</p>
            <h2>{marketplaceAction === 'restrict' ? 'Hạn chế nơi làm việc này?' : 'Cho nơi làm việc hoạt động lại?'}</h2>
            <p>
              {marketplaceAction === 'restrict'
                ? 'Nơi làm việc sẽ không thể đăng ca mới, xuất hiện trong danh sách ca hoặc nhận lượt đặt mới. Các ca đã có vẫn được giữ để xử lý.'
                : 'Nơi làm việc sẽ được hoạt động lại trên ShiftHuế. Trạng thái xác minh hiện tại không tự động thay đổi.'}
            </p>
            <label>
              <span>Lý do</span>
              <textarea
                value={marketplaceNote}
                onChange={(event) => setMarketplaceNote(event.target.value)}
                rows={4}
                placeholder="Ghi ngắn gọn để lưu vào lịch sử hồ sơ"
              />
            </label>
            {mutationError ? <p className="form-message form-message--error">{mutationError}</p> : null}
            <div className="admin-decision-modal__actions">
              <button className="secondary-button" type="button" disabled={submitting} onClick={() => setMarketplaceAction(null)}>Quay lại</button>
              <button className="primary-button" type="button" disabled={submitting || !marketplaceNote.trim()} onClick={submitMarketplaceAction}>
                {submitting ? 'Đang lưu…' : marketplaceAction === 'restrict' ? 'Hạn chế nơi làm việc' : 'Cho hoạt động lại'}
              </button>
            </div>
          </section>
        </div>
      ) : null}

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
