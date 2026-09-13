import { useState, type FormEvent } from 'react'
import type { BusinessMembership, BusinessShiftSummary } from '../data/businessData.ts'
import { getBusinessCapabilities } from '../domain/businessOnboarding.ts'
import {
  getBusinessShiftFormError,
  shiftToBusinessShiftFormValues,
  type BusinessShiftFormValues,
} from '../domain/businessShiftForm.ts'
import type { JobType } from '../domain/models.ts'

interface BusinessShiftEditorProps {
  membership: BusinessMembership
  shift?: BusinessShiftSummary
  isSubmitting: boolean
  errorMessage: string | null
  onBack: () => void
  onSave: (values: BusinessShiftFormValues, publish: boolean) => void
}

const jobOptions: Array<{ value: JobType; label: string }> = [
  { value: 'service', label: 'Phục vụ' },
  { value: 'kitchen_support', label: 'Phụ bếp' },
  { value: 'event_setup', label: 'Chuẩn bị / dọn sự kiện' },
  { value: 'event_staff', label: 'Nhân sự sự kiện' },
]

function createInitialValues(
  membership: BusinessMembership,
  shift?: BusinessShiftSummary,
): BusinessShiftFormValues {
  if (shift) return shiftToBusinessShiftFormValues(shift.shift)

  return {
    jobType: 'service',
    title: '',
    description: '',
    startsAtLocal: '',
    endsAtLocal: '',
    slotsTotal: '1',
    payAmountVnd: '',
    address: membership.business.address,
    requirementsText: '',
    benefitsText: '',
  }
}

export function BusinessShiftEditor({
  membership,
  shift,
  isSubmitting,
  errorMessage,
  onBack,
  onSave,
}: BusinessShiftEditorProps) {
  const [values, setValues] = useState<BusinessShiftFormValues>(() => createInitialValues(membership, shift))
  const [validationError, setValidationError] = useState<string | null>(null)

  const isPublished = shift?.shift.status === 'open' || shift?.shift.status === 'filled'
  const capabilities = getBusinessCapabilities({
    memberRole: membership.memberRole,
    isVerified: membership.business.isVerified,
  })
  const canSubmitPrimary = isPublished || capabilities.canPublish
  const isLocked = Boolean(
    shift && (
      shift.shift.status === 'in_progress'
      || shift.shift.status === 'completed'
      || shift.shift.status === 'cancelled'
      || (shift.shift.status !== 'draft' && new Date(shift.shift.startsAt).getTime() <= Date.now())
    ),
  )

  function updateField<K extends keyof BusinessShiftFormValues>(
    field: K,
    value: BusinessShiftFormValues[K],
  ) {
    setValues((current) => ({ ...current, [field]: value }))
    setValidationError(null)
  }

  function submit(publish: boolean) {
    const nextError = getBusinessShiftFormError(values)
    if (nextError) {
      setValidationError(nextError)
      return
    }

    onSave(values, publish)
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    submit(true)
  }

  return (
    <main className="page-container business-editor-page">
      <button className="back-button" type="button" onClick={onBack} disabled={isSubmitting}>
        <span aria-hidden="true">←</span>
        {shift ? 'Danh sách người làm' : 'Nơi làm việc'}
      </button>

      <section className="business-editor-heading">
        <div>
          <p className="eyebrow">{shift ? 'Chỉnh sửa ca' : 'Tạo ca mới'}</p>
          <h1>{shift ? shift.shift.title : 'Đăng một ca làm'}</h1>
          <p>{membership.business.name} · {membership.business.address}</p>
        </div>
        {shift ? (
          <span className={`business-shift-status business-shift-status--${shift.shift.status}`}>
            {shift.shift.status === 'draft' ? 'Bản nháp' : isPublished ? 'Đã đăng' : 'Đã khóa'}
          </span>
        ) : null}
      </section>

      {isLocked ? (
        <div className="data-state business-editor-locked">
          <strong>Ca này không còn chỉnh sửa được</strong>
          <span>Ca đã bắt đầu, kết thúc hoặc bị huỷ. ShiftHuế giữ nguyên thông tin để tránh thay đổi lịch của người đã đặt ca.</span>
        </div>
      ) : (
        <form className="business-editor-form" onSubmit={handleSubmit}>
          <section className="business-editor-section">
            <div className="business-editor-section__heading">
              <span>1</span>
              <div>
                <h2>Công việc</h2>
                <p>Giúp người làm hiểu rõ công việc trong ca.</p>
              </div>
            </div>

            <div className="business-editor-grid">
              <label>
                <span>Loại công việc</span>
                <select
                  value={values.jobType}
                  onChange={(event) => updateField('jobType', event.target.value as JobType)}
                  disabled={isSubmitting}
                >
                  {jobOptions.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </label>

              <label className="business-editor-field--wide">
                <span>Tên ca</span>
                <input
                  type="text"
                  value={values.title}
                  placeholder="Ví dụ: Phục vụ ca tối"
                  onChange={(event) => updateField('title', event.target.value)}
                  disabled={isSubmitting}
                />
              </label>

              <label className="business-editor-field--full">
                <span>Mô tả công việc</span>
                <textarea
                  rows={4}
                  value={values.description}
                  placeholder="Mô tả ngắn gọn các việc chính trong ca…"
                  onChange={(event) => updateField('description', event.target.value)}
                  disabled={isSubmitting}
                />
              </label>
            </div>
          </section>

          <section className="business-editor-section">
            <div className="business-editor-section__heading">
              <span>2</span>
              <div>
                <h2>Thời gian & tiền công</h2>
                <p>Người tìm ca sẽ thấy các thông tin này trước khi đặt.</p>
              </div>
            </div>

            <div className="business-editor-grid business-editor-grid--four">
              <label>
                <span>Bắt đầu</span>
                <input
                  type="datetime-local"
                  value={values.startsAtLocal}
                  onChange={(event) => updateField('startsAtLocal', event.target.value)}
                  disabled={isSubmitting}
                />
              </label>
              <label>
                <span>Kết thúc</span>
                <input
                  type="datetime-local"
                  value={values.endsAtLocal}
                  onChange={(event) => updateField('endsAtLocal', event.target.value)}
                  disabled={isSubmitting}
                />
              </label>
              <label>
                <span>Số người</span>
                <input
                  type="number"
                  min="1"
                  step="1"
                  inputMode="numeric"
                  value={values.slotsTotal}
                  onChange={(event) => updateField('slotsTotal', event.target.value)}
                  disabled={isSubmitting}
                />
              </label>
              <label>
                <span>Tiền công / người</span>
                <div className="business-money-input">
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    inputMode="numeric"
                    value={values.payAmountVnd}
                    placeholder="150000"
                    onChange={(event) => updateField('payAmountVnd', event.target.value)}
                    disabled={isSubmitting}
                  />
                  <span>đ</span>
                </div>
              </label>
            </div>
          </section>

          <section className="business-editor-section">
            <div className="business-editor-section__heading">
              <span>3</span>
              <div>
                <h2>Nơi làm & chuẩn bị</h2>
                <p>Viết ngắn, cụ thể và đúng với ca thực tế.</p>
              </div>
            </div>

            <div className="business-editor-grid">
              <label className="business-editor-field--full">
                <span>Địa chỉ</span>
                <input
                  type="text"
                  value={values.address}
                  onChange={(event) => updateField('address', event.target.value)}
                  disabled={isSubmitting}
                />
              </label>
              <label>
                <span>Cần chuẩn bị</span>
                <textarea
                  rows={5}
                  value={values.requirementsText}
                  placeholder={'Mỗi dòng một ý\nVí dụ: Có mặt trước ca 10 phút'}
                  onChange={(event) => updateField('requirementsText', event.target.value)}
                  disabled={isSubmitting}
                />
              </label>
              <label>
                <span>Quyền lợi trong ca</span>
                <textarea
                  rows={5}
                  value={values.benefitsText}
                  placeholder={'Mỗi dòng một ý\nVí dụ: Có nước uống trong ca'}
                  onChange={(event) => updateField('benefitsText', event.target.value)}
                  disabled={isSubmitting}
                />
              </label>
            </div>
          </section>

          {validationError || errorMessage ? (
            <p className="form-message form-message--error">{validationError ?? errorMessage}</p>
          ) : null}

          <div className="business-editor-actions">
            <div>
              <strong>{isPublished ? 'Ca đang được hiển thị' : 'Ca chưa được hiển thị'}</strong>
              <span>
                {isPublished
                  ? 'Lưu thay đổi sẽ cập nhật thông tin ca đang đăng.'
                  : capabilities.canPublish
                    ? 'Lưu nháp để hoàn thiện sau, hoặc đăng ca khi đã sẵn sàng.'
                    : 'Chờ ShiftHuế xác minh để đăng ca. Bạn vẫn có thể lưu nháp.'}
              </span>
            </div>
            <div className="business-editor-actions__buttons">
              {!isPublished ? (
                <button
                  className="secondary-button"
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => submit(false)}
                >
                  {isSubmitting ? 'Đang lưu…' : 'Lưu nháp'}
                </button>
              ) : null}
              <button className="primary-button" type="submit" disabled={isSubmitting || !canSubmitPrimary}>
                {isSubmitting
                  ? 'Đang lưu…'
                  : isPublished
                    ? 'Lưu thay đổi'
                    : 'Đăng ca'}
              </button>
            </div>
          </div>
        </form>
      )}
    </main>
  )
}
