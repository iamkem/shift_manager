import { useState, type ChangeEvent } from 'react'
import type { BusinessVerificationEvidence } from '../data/businessVerificationData.ts'
import {
  getVerificationEvidenceKindPresentation,
  type VerificationEvidenceKind,
} from '../domain/businessVerification.ts'

interface BusinessVerificationEvidenceUploaderProps {
  evidence: BusinessVerificationEvidence[]
  allowIdentity: boolean
  isUploading: boolean
  removingEvidenceId?: string | null
  previewingEvidenceId?: string | null
  onUpload: (kind: VerificationEvidenceKind, file: File) => void
  onRemove: (evidence: BusinessVerificationEvidence) => void
  onPreview: (evidence: BusinessVerificationEvidence) => void
}

const normalKinds: VerificationEvidenceKind[] = [
  'business_registration',
  'hiring_authority',
  'location',
  'other',
]

export function BusinessVerificationEvidenceUploader({
  evidence,
  allowIdentity,
  isUploading,
  removingEvidenceId = null,
  previewingEvidenceId = null,
  onUpload,
  onRemove,
  onPreview,
}: BusinessVerificationEvidenceUploaderProps) {
  const [kind, setKind] = useState<VerificationEvidenceKind>('hiring_authority')
  const availableKinds = allowIdentity ? [...normalKinds, 'identity' as const] : normalKinds
  const activeEvidence = evidence.filter((item) => !item.deletedAt)

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    onUpload(kind, file)
  }

  return (
    <div className="verification-evidence-uploader">
      <div className="verification-evidence-uploader__controls">
        <label>
          <span>Loại thông tin</span>
          <select
            value={kind}
            onChange={(event) => setKind(event.target.value as VerificationEvidenceKind)}
            disabled={isUploading}
          >
            {availableKinds.map((value) => (
              <option key={value} value={value}>
                {getVerificationEvidenceKindPresentation(value).label}
              </option>
            ))}
          </select>
        </label>

        <label className="verification-file-button">
          <span>{isUploading ? 'Đang gửi…' : 'Chọn PDF hoặc ảnh'}</span>
          <input
            type="file"
            accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png"
            onChange={handleFileChange}
            disabled={isUploading}
          />
        </label>
      </div>

      <p className="verification-evidence-uploader__hint">
        Tối đa 10 MB mỗi file. Chỉ dùng PDF, JPG hoặc PNG. Tài liệu này không hiển thị công khai.
      </p>

      {allowIdentity ? (
        <p className="verification-evidence-uploader__identity-note">
          Giấy tờ danh tính chỉ cần gửi khi ShiftHuế đã yêu cầu rõ trong phần cần bổ sung.
        </p>
      ) : null}

      {activeEvidence.length > 0 ? (
        <div className="verification-evidence-list">
          {activeEvidence.map((item) => {
            const presentation = getVerificationEvidenceKindPresentation(item.kind)
            const removing = removingEvidenceId === item.id
            const previewing = previewingEvidenceId === item.id

            return (
              <div className="verification-evidence-item" key={item.id}>
                <div>
                  <strong>{presentation.label}</strong>
                  <span>{item.submitted ? 'Đã nằm trong hồ sơ đã gửi' : 'Sẵn sàng gửi cùng hồ sơ'}</span>
                </div>
                <div className="verification-evidence-item__actions">
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={() => onPreview(item)}
                    disabled={previewing}
                  >
                    {previewing ? 'Đang mở…' : 'Xem'}
                  </button>
                  {!item.submitted ? (
                    <button
                      className="text-danger-button"
                      type="button"
                      onClick={() => onRemove(item)}
                      disabled={removing}
                    >
                      {removing ? 'Đang bỏ…' : 'Bỏ file'}
                    </button>
                  ) : null}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <p className="verification-evidence-uploader__empty">Chưa có tài liệu nào được thêm.</p>
      )}
    </div>
  )
}
