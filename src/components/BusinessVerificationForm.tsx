import { useEffect, useMemo, useState, type FormEvent } from 'react'
import type {
  BusinessVerificationContext,
  BusinessVerificationEvidence,
} from '../data/businessVerificationData.ts'
import {
  validateBusinessVerificationForm,
  type AuthorityProofMethod,
  type BusinessOrganizationType,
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
  onSubmit: (values: BusinessVerificationFormValues) => void
  onUpload: (kind: VerificationEvidenceKind, file: File) => void
  onRemoveEvidence: (evidence: BusinessVerificationEvidence) => void
  onPreviewEvidence: (evidence: BusinessVerificationEvidence) => void
}

const organizationTypeOptions: Array<{ value: BusinessOrganizationType; label: string }> = [
  { value: 'company', label: 'Doanh nghiệp / công ty' },
  { value: 'household_business', label: 'Hộ kinh doanh' },
  { value: 'other', label: 'Cơ sở / đơn vị khác' },
]

const representativeOptions: Array<{ value: BusinessRepresentativeRelationship; label: string }> = [
  { value: 'owner', label: 'Chủ nơi làm việc' },
  { value: 'legal_representative', label: 'Người đại diện' },
  { value: 'authorized_manager', label: 'Quản lý / người được giao tuyển người' },
]

const authorityOptions: Array<{ value: AuthorityProofMethod; label: string }> = [
  { value: 'registered_owner', label: 'Tôi là chủ hoặc người đại diện trên thông tin đăng ký' },
  { value: 'official_contact_confirmation', label: 'Có thể xác nhận qua kênh liên hệ chính thức của nơi làm việc' },
  { value: 'business_domain_email', label: 'Tôi có email thuộc tên miền của nơi làm việc' },
  { value: 'written_authorization', label: 'Tôi có giấy hoặc thông tin xác nhận được giao tuyển người' },
  { value: 'other', label: 'Cách xác nhận khác' },
]

function getInitialValues(context: BusinessVerificationContext): BusinessVerificationFormValues {
  const activeEvidenceIds = context.evidence.filter((item) => !item.deletedAt).map((item) => item.id)
  const previous = context.latestSubmission

  if (previous) {
    return {
      legalName: previous.legalName,
      organizationType: previous.organizationType,
      registrationId: previous.registrationId,
      operatingAddress: previous.operatingAddress,
      googleMapsUrl: previous.googleMapsUrl,
      websiteUrl: previous.websiteUrl,
      facebookUrl: previous.facebookUrl,
      representativeRelationship: previous.representativeRelationship,
      authorityProofMethods: [...previous.authorityProofMethods],
      explanation: previous.explanation,
      evidenceIds: activeEvidenceIds,
    }
  }

  return {
    legalName: context.business.name,
    organizationType: 'other',
    registrationId: '',
    operatingAddress: context.business.address,
    googleMapsUrl: '',
    websiteUrl: '',
    facebookUrl: '',
    representativeRelationship: 'owner',
    authorityProofMethods: [],
    explanation: '',
    evidenceIds: activeEvidenceIds,
  }
}

function getValidationMessage(code: string): string {
  if (code === 'VERIFICATION_LEGAL_NAME_REQUIRED') return 'Nhập tên đầy đủ của nơi làm việc.'
  if (code === 'VERIFICATION_ORGANIZATION_TYPE_REQUIRED') return 'Chọn loại hình phù hợp với nơi làm việc.'
  if (code === 'VERIFICATION_ADDRESS_REQUIRED') return 'Nhập địa chỉ nơi người làm sẽ đến làm.'
  if (code === 'VERIFICATION_REPRESENTATIVE_REQUIRED') return 'Chọn vai trò của bạn tại nơi làm việc.'
  if (code === 'VERIFICATION_AUTHORITY_PROOF_REQUIRED') return 'Chọn ít nhất một cách để ShiftHuế xác nhận quyền tuyển người.'
  return 'Kiểm tra lại thông tin trước khi gửi.'
}

export function BusinessVerificationForm({
  context,
  isSubmitting,
  isUploading,
  removingEvidenceId = null,
  previewingEvidenceId = null,
  errorMessage,
  onBack,
  onSubmit,
  onUpload,
  onRemoveEvidence,
  onPreviewEvidence,
}: BusinessVerificationFormProps) {
  const [values, setValues] = useState<BusinessVerificationFormValues>(() => getInitialValues(context))
  const [validationMessage, setValidationMessage] = useState<string | null>(null)
  const evidenceKey = useMemo(
    () => context.evidence.filter((item) => !item.deletedAt).map((item) => item.id).join('|'),
    [context.evidence],
  )

  useEffect(() => {
    const evidenceIds = context.evidence.filter((item) => !item.deletedAt).map((item) => item.id)
    setValues((current) => ({ ...current, evidenceIds }))
  }, [context.evidence, evidenceKey])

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
        <h1>{context.business.name}</h1>
        <p>
          Gửi những thông tin cần thiết để ShiftHuế kiểm tra nơi làm việc và quyền tuyển người của tài khoản này.
        </p>
      </header>

      {context.decisionNote && (context.status === 'needs_info' || context.status === 'rejected') ? (
        <section className="business-verification-request-note">
          <strong>ShiftHuế cần bạn bổ sung</strong>
          <p>{context.decisionNote}</p>
        </section>
      ) : null}

      <form className="business-verification-form" onSubmit={handleSubmit}>
        <section className="business-verification-section">
          <div className="business-verification-section__heading">
            <span>1</span>
            <div>
              <h2>Nơi làm việc</h2>
              <p>Thông tin dùng để đối chiếu nơi làm việc có thật và đúng địa điểm.</p>
            </div>
          </div>

          <div className="business-verification-fields business-verification-fields--two">
            <label>
              <span>Tên đầy đủ của nơi làm việc</span>
              <input
                value={values.legalName}
                onChange={(event) => updateField('legalName', event.target.value)}
                disabled={isSubmitting}
              />
            </label>
            <label>
              <span>Loại hình</span>
              <select
                value={values.organizationType}
                onChange={(event) => updateField('organizationType', event.target.value as BusinessOrganizationType)}
                disabled={isSubmitting}
              >
                {organizationTypeOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="business-verification-fields business-verification-fields--two">
            <label>
              <span>Mã đăng ký / mã số thuế <small>Nếu có</small></span>
              <input
                value={values.registrationId}
                onChange={(event) => updateField('registrationId', event.target.value)}
                disabled={isSubmitting}
              />
            </label>
            <label>
              <span>Địa chỉ làm việc</span>
              <input
                value={values.operatingAddress}
                onChange={(event) => updateField('operatingAddress', event.target.value)}
                disabled={isSubmitting}
              />
            </label>
          </div>

          <div className="business-verification-fields business-verification-fields--three">
            <label>
              <span>Google Maps <small>Nếu có</small></span>
              <input
                type="url"
                value={values.googleMapsUrl}
                onChange={(event) => updateField('googleMapsUrl', event.target.value)}
                placeholder="https://…"
                disabled={isSubmitting}
              />
            </label>
            <label>
              <span>Website <small>Nếu có</small></span>
              <input
                type="url"
                value={values.websiteUrl}
                onChange={(event) => updateField('websiteUrl', event.target.value)}
                placeholder="https://…"
                disabled={isSubmitting}
              />
            </label>
            <label>
              <span>Facebook <small>Nếu có</small></span>
              <input
                type="url"
                value={values.facebookUrl}
                onChange={(event) => updateField('facebookUrl', event.target.value)}
                placeholder="https://…"
                disabled={isSubmitting}
              />
            </label>
          </div>
        </section>

        <section className="business-verification-section">
          <div className="business-verification-section__heading">
            <span>2</span>
            <div>
              <h2>Người phụ trách</h2>
              <p>Cho ShiftHuế biết mối quan hệ của bạn với nơi làm việc này.</p>
            </div>
          </div>

          <div className="business-verification-contact-card">
            <div>
              <span>Tài khoản</span>
              <strong>{context.account.email ?? 'Tài khoản hiện tại'}</strong>
            </div>
            <div>
              <span>Số điện thoại</span>
              <strong>{context.account.phoneMasked ?? 'Chưa có số đã xác thực'}</strong>
            </div>
            <div>
              <span>Liên hệ nơi làm việc</span>
              <strong>{context.business.contactName} · {context.business.contactPhone}</strong>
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

        <section className="business-verification-section">
          <div className="business-verification-section__heading">
            <span>3</span>
            <div>
              <h2>Quyền tuyển người</h2>
              <p>Chọn cách ShiftHuế có thể xác nhận bạn được phép tuyển người cho nơi làm việc này.</p>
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
              rows={4}
              value={values.explanation}
              onChange={(event) => updateField('explanation', event.target.value)}
              placeholder="Ví dụ: người ShiftHuế có thể liên hệ để xác nhận, hoặc cách kiểm tra phù hợp."
              disabled={isSubmitting}
            />
          </label>
        </section>

        <section className="business-verification-section">
          <div className="business-verification-section__heading">
            <span>4</span>
            <div>
              <h2>Thông tin đối chiếu</h2>
              <p>Thêm tài liệu hoặc ảnh nếu chúng giúp việc kiểm tra rõ ràng hơn.</p>
            </div>
          </div>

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
        </section>

        {validationMessage || errorMessage ? (
          <p className="form-message form-message--error">{validationMessage ?? errorMessage}</p>
        ) : null}

        <div className="business-verification-submit-row">
          <p>Thông tin đã gửi sẽ được giữ nguyên trong lịch sử để đối chiếu khi cần.</p>
          <button className="primary-button" type="submit" disabled={isSubmitting || isUploading}>
            {isSubmitting ? 'Đang gửi…' : context.status === 'needs_info' ? 'Gửi phần bổ sung' : 'Gửi yêu cầu xác minh'}
          </button>
        </div>
      </form>
    </main>
  )
}
