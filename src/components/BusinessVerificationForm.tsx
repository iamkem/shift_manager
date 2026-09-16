import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  buildBusinessVerificationInitialValues,
  type BusinessVerificationContext,
  type BusinessVerificationEvidence,
} from '../data/businessVerificationData.ts'
import {
  validateBusinessVerificationForm,
  type AuthorityProofMethod,
  type BusinessRepresentativeRelationship,
  type BusinessVerificationFormValues,
  type VerificationEvidenceKind,
} from '../domain/businessVerification.ts'
import { BusinessVerificationEvidenceUploader } from './BusinessVerificationEvidenceUploader.tsx'

interface BusinessVerificationFormProps {
  context: BusinessVerificationContext
  isSubmitting: boolean
  isUploading: boolean
  removingEvidenceId?: string | null
  previewingEvidenceId?: string | null
  errorMessage: string | null
  onBack: () => void
  onEditWorkplace: () => void
  onSubmit: (values: BusinessVerificationFormValues) => void
  onUpload: (kind: VerificationEvidenceKind, file: File) => void
  onRemoveEvidence: (evidence: BusinessVerificationEvidence) => void
  onPreviewEvidence: (evidence: BusinessVerificationEvidence) => void
}

const representativeOptions: Array<{ value: BusinessRepresentativeRelationship; label: string }> = [
  { value: 'owner', label: 'Chủ nơi làm việc' },
  { value: 'legal_representative', label: 'Người đại diện' },
  { value: 'authorized_manager', label: 'Quản lý / người được giao đăng ca' },
]

const authorityOptions: Array<{ value: AuthorityProofMethod; label: string }> = [
  { value: 'registered_owner', label: 'Tôi là chủ hoặc người đại diện trên thông tin đăng ký' },
  { value: 'official_contact_confirmation', label: 'Có thể xác nhận qua kênh liên hệ chính thức của nơi làm việc' },
  { value: 'business_domain_email', label: 'Tôi có email thuộc tên miền của nơi làm việc' },
  { value: 'written_authorization', label: 'Tôi có giấy hoặc thông tin xác nhận được giao đăng ca' },
  { value: 'other', label: 'Cách xác nhận khác' },
]

function getValidationMessage(code: string): string {
  if (code === 'VERIFICATION_REPRESENTATIVE_REQUIRED') return 'Chọn vai trò của bạn tại nơi làm việc.'
  if (code === 'VERIFICATION_AUTHORITY_PROOF_REQUIRED') return 'Chọn ít nhất một cách để ShiftHuế xác nhận quyền đăng ca.'
  return 'Thông tin nơi làm việc chưa đầy đủ. Hãy cập nhật thông tin nơi làm việc rồi thử lại.'
}

export function BusinessVerificationForm({
  context,
  isSubmitting,
  isUploading,
  removingEvidenceId = null,
  previewingEvidenceId = null,
  errorMessage,
  onBack,
  onEditWorkplace,
  onSubmit,
  onUpload,
  onRemoveEvidence,
  onPreviewEvidence,
}: BusinessVerificationFormProps) {
  const activeEvidence = useMemo(
    () => context.evidence.filter((item) => !item.deletedAt),
    [context.evidence],
  )
  const evidenceKey = useMemo(() => activeEvidence.map((item) => item.id).join('|'), [activeEvidence])
  const needsMoreInfo = context.status === 'needs_info'
  const [values, setValues] = useState<BusinessVerificationFormValues>(
    () => buildBusinessVerificationInitialValues(context),
  )
  const [validationMessage, setValidationMessage] = useState<string | null>(null)
  const [showEvidence, setShowEvidence] = useState(() => needsMoreInfo || activeEvidence.length > 0)

  useEffect(() => {
    const evidenceIds = activeEvidence.map((item) => item.id)
    setValues((current) => ({ ...current, evidenceIds }))
  }, [activeEvidence, evidenceKey])

  useEffect(() => {
    if (needsMoreInfo) setShowEvidence(true)
  }, [needsMoreInfo])

  function updateField<K extends keyof BusinessVerificationFormValues>(
    field: K,
    value: BusinessVerificationFormValues[K],
  ) {
    setValues((current) => ({ ...current, [field]: value }))
    setValidationMessage(null)
  }

  function toggleAuthorityMethod(method: AuthorityProofMethod) {
    const selected = values.authorityProofMethods.includes(method)
    updateField(
      'authorityProofMethods',
      selected
        ? values.authorityProofMethods.filter((item) => item !== method)
        : [...values.authorityProofMethods, method],
    )
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const error = validateBusinessVerificationForm(values)
    if (error) {
      setValidationMessage(getValidationMessage(error))
      return
    }
    onSubmit(values)
  }

  return (
    <main className="page-container business-verification-page">
      <button className="back-button" type="button" onClick={onBack} disabled={isSubmitting}>
        <span aria-hidden="true">←</span>
        Về nơi làm việc
      </button>

      <header className="business-verification-heading">
        <p className="eyebrow">Xác minh nơi làm việc</p>
        <h1>Tăng độ tin cậy cho {context.business.name}</h1>
        <p>
          ShiftHuế đã lấy sẵn thông tin nơi làm việc. Bạn chỉ cần cho biết vai trò và cách có thể xác nhận quyền đăng ca.
        </p>
      </header>

      {context.decisionNote && (needsMoreInfo || context.status === 'rejected') ? (
        <section className="business-verification-request-note">
          <strong>ShiftHuế cần bạn bổ sung</strong>
          <p>{context.decisionNote}</p>
        </section>
      ) : null}

      <form className="business-verification-form" onSubmit={handleSubmit}>
        <section className="business-verification-summary" aria-labelledby="verification-workplace-summary">
          <div className="business-verification-summary__heading">
            <div>
              <span>Thông tin nơi làm việc</span>
              <h2 id="verification-workplace-summary">{context.business.name}</h2>
            </div>
            <button className="secondary-button" type="button" onClick={onEditWorkplace} disabled={isSubmitting}>
              Chỉnh sửa thông tin nơi làm việc
            </button>
          </div>
          <p className="business-verification-summary__address">{context.business.address}</p>
          <div className="business-verification-summary__meta">
            <span>{context.account.phoneVerified ? 'Số điện thoại tài khoản đã xác thực' : 'Số điện thoại tài khoản chưa xác thực'}</span>
            {context.account.phoneMasked ? <span>{context.account.phoneMasked}</span> : null}
            {context.business.websiteUrl ? <span>Có website</span> : null}
            {context.business.facebookUrl ? <span>Có Facebook</span> : null}
            {context.business.latitude !== undefined && context.business.longitude !== undefined ? <span>Đã chọn vị trí bản đồ</span> : null}
          </div>
        </section>

        <section className="business-verification-section business-verification-section--progressive">
          <div className="business-verification-section__heading">
            <span>1</span>
            <div>
              <h2>Vai trò của bạn</h2>
              <p>Chọn mối quan hệ phù hợp nhất với nơi làm việc này.</p>
            </div>
          </div>

          <label className="business-verification-field-full">
            <span>Vai trò của bạn</span>
            <select
              value={values.representativeRelationship}
              onChange={(event) => updateField(
                'representativeRelationship',
                event.target.value as BusinessRepresentativeRelationship,
              )}
              disabled={isSubmitting}
            >
              {representativeOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
        </section>

        <section className="business-verification-section business-verification-section--progressive">
          <div className="business-verification-section__heading">
            <span>2</span>
            <div>
              <h2>Cách ShiftHuế có thể xác nhận quyền đăng ca</h2>
              <p>Chọn ít nhất một cách phù hợp. Bạn chưa cần gửi giấy tờ ở bước này.</p>
            </div>
          </div>

          <div className="business-verification-checklist">
            {authorityOptions.map((option) => (
              <label key={option.value}>
                <input
                  type="checkbox"
                  checked={values.authorityProofMethods.includes(option.value)}
                  onChange={() => toggleAuthorityMethod(option.value)}
                  disabled={isSubmitting}
                />
                <span>{option.label}</span>
              </label>
            ))}
          </div>

          <label className="business-verification-field-full">
            <span>Thông tin thêm <small>Nếu cần</small></span>
            <textarea
              rows={3}
              value={values.explanation}
              onChange={(event) => updateField('explanation', event.target.value)}
              placeholder="Ví dụ: người ShiftHuế có thể liên hệ để xác nhận hoặc cách kiểm tra phù hợp."
              disabled={isSubmitting}
            />
          </label>
        </section>

        <section className={`business-verification-section business-verification-section--evidence${needsMoreInfo ? ' business-verification-section--requested' : ''}`}>
          <div className="business-verification-evidence-heading">
            <div>
              <h2>{needsMoreInfo ? 'Thông tin cần bổ sung' : 'Thông tin đối chiếu'}</h2>
              <p>
                {needsMoreInfo
                  ? 'Thêm đúng thông tin ShiftHuế đã yêu cầu để tiếp tục kiểm tra.'
                  : 'Không bắt buộc. Bạn có thể thêm tài liệu hoặc ảnh nếu muốn giúp việc kiểm tra nhanh hơn.'}
              </p>
            </div>
            {!needsMoreInfo ? (
              <button
                className="secondary-button"
                type="button"
                onClick={() => setShowEvidence((current) => !current)}
                aria-expanded={showEvidence}
              >
                {showEvidence ? 'Ẩn phần này' : 'Thêm thông tin đối chiếu'}
              </button>
            ) : null}
          </div>

          {showEvidence ? (
            <BusinessVerificationEvidenceUploader
              evidence={context.evidence}
              allowIdentity={context.status === 'needs_info'}
              isUploading={isUploading}
              removingEvidenceId={removingEvidenceId}
              previewingEvidenceId={previewingEvidenceId}
              onUpload={onUpload}
              onRemove={onRemoveEvidence}
              onPreview={onPreviewEvidence}
            />
          ) : null}
        </section>

        {validationMessage || errorMessage ? (
          <p className="form-message form-message--error">{validationMessage ?? errorMessage}</p>
        ) : null}

        <div className="business-verification-submit-row">
          <p>Xác minh giúp người tìm ca nhận biết thông tin đã được ShiftHuế kiểm tra; đây không phải điều kiện để đăng ca.</p>
          <button className="primary-button" type="submit" disabled={isSubmitting || isUploading}>
            {isSubmitting ? 'Đang gửi…' : needsMoreInfo ? 'Gửi phần bổ sung' : 'Gửi yêu cầu xác minh'}
          </button>
        </div>
      </form>
    </main>
  )
}
