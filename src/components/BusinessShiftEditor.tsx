import { useState, type FormEvent } from 'react'
import { BusinessShiftSchedulePicker } from './BusinessShiftSchedulePicker.tsx'
import { ShiftImageControl, type ShiftImageChange } from './ShiftImageControl.tsx'
import { WorkplaceLocationPicker } from './WorkplaceLocationPicker.tsx'
import { WorkplaceMapPreview } from './WorkplaceMapPreview.tsx'
import type {
  BusinessMembership,
  BusinessShiftPublishIssue,
  BusinessShiftSummary,
} from '../data/businessData.ts'
import { getBusinessCapabilities } from '../domain/businessOnboarding.ts'
import {
  createNewBusinessShiftLocation,
  formatBusinessPayInput,
  getBusinessShiftFormError,
  normalizeBusinessIntegerInput,
  shiftToBusinessShiftFormValues,
  type BusinessShiftFormValues,
} from '../domain/businessShiftForm.ts'
import type { JobType } from '../domain/models.ts'

interface BusinessShiftEditorProps {
  membership: BusinessMembership
  shift?: BusinessShiftSummary
  isSubmitting: boolean
  errorMessage: string | null
  publishIssue?: BusinessShiftPublishIssue | null
  onBack: () => void
  onSave: (values: BusinessShiftFormValues, publish: boolean, imageChange: ShiftImageChange) => void
  onDismissPublishIssue?: () => void
  onOpenVerification?: () => void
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
    ...createNewBusinessShiftLocation(membership.business),
    requirementsText: '',
    benefitsText: '',
  }
}

export function BusinessShiftEditor({
  membership,
  shift,
  isSubmitting,
  errorMessage,
  publishIssue = null,
  onBack,
  onSave,
  onDismissPublishIssue,
  onOpenVerification,
}: BusinessShiftEditorProps) {
  const [values, setValues] = useState<BusinessShiftFormValues>(() => createInitialValues(membership, shift))
  const [validationError, setValidationError] = useState<string | null>(null)
  const [imageChange, setImageChange] = useState<ShiftImageChange>({})
  const [locationPickerOpen, setLocationPickerOpen] = useState(false)
  const [locationOverride, setLocationOverride] = useState(() => {
    if (!shift) return false
    const workplace = membership.business
    return shift.shift.address !== workplace.address
      || (shift.shift.latitude ?? null) !== (workplace.latitude ?? null)
      || (shift.shift.longitude ?? null) !== (workplace.longitude ?? null)
      || Boolean(shift.shift.locationNote)
  })

  const isPublished = shift?.shift.status === 'open' || shift?.shift.status === 'filled'
  const capabilities = getBusinessCapabilities({
    memberRole: membership.memberRole,
    marketplaceStatus: membership.business.marketplaceStatus ?? 'active',
  })
  const isRestricted = membership.business.marketplaceStatus === 'restricted'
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

    onSave(values, publish, imageChange)
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    submit(true)
  }

  return (
    <main className="page-container business-editor-page">
      <button className="back-button" type="button" onClick={onBack} disabled={isSubmitting}>
        <span aria-hidden="true">←</span>
        {shift ? 'Chi tiết ca' : 'Nơi làm việc'}
      </button>

      <section className="business-editor-heading">
        <div>
          <p className="eyebrow">{shift ? 'Chỉnh sửa ca' : 'Tạo ca mới'}</p>
          <div className="business-editor-title-row">
            <h1>{shift ? shift.shift.title : 'Đăng một ca làm'}</h1>
            {shift ? (
              <span className={`business-shift-status business-shift-status--${shift.shift.status}`}>
                {shift.shift.status === 'draft' ? 'Bản nháp' : isPublished ? 'Đã đăng' : 'Đã khóa'}
              </span>
            ) : null}
          </div>
          <p>{membership.business.name} · {membership.business.address}</p>
        </div>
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
                <p>Thông tin người làm sẽ thấy khi xem ca.</p>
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
                  rows={3}
                  value={values.description}
                  placeholder="Mô tả ngắn gọn các việc chính trong ca…"
                  onChange={(event) => updateField('description', event.target.value)}
                  disabled={isSubmitting}
                />
              </label>
            </div>

            <ShiftImageControl
              existingImagePath={shift?.shift.imagePath}
              workplaceName={membership.business.name}
              value={imageChange}
              disabled={isSubmitting}
              onChange={setImageChange}
            />
          </section>

          <section className="business-editor-section">
            <div className="business-editor-section__heading">
              <span>2</span>
              <div>
                <h2>Thời gian & tiền công</h2>
              </div>
            </div>

            <BusinessShiftSchedulePicker
              startsAtLocal={values.startsAtLocal}
              endsAtLocal={values.endsAtLocal}
              disabled={isSubmitting}
              onChange={(startsAtLocal, endsAtLocal) => {
                setValues((current) => ({ ...current, startsAtLocal, endsAtLocal }))
                setValidationError(null)
              }}
            />

            <div className="business-editor-grid business-editor-grid--payment">
              <label>
                <span>Số người</span>
                <input
                  name="shift-slots"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={values.slotsTotal}
                  onChange={(event) => updateField('slotsTotal', normalizeBusinessIntegerInput(event.target.value))}
                  disabled={isSubmitting}
                />
              </label>
              <label>
                <span>Tiền công / người</span>
                <div className="business-money-input">
                  <input
                    name="shift-pay"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    value={formatBusinessPayInput(values.payAmountVnd)}
                    placeholder="Ví dụ: 150.000"
                    onChange={(event) => updateField('payAmountVnd', normalizeBusinessIntegerInput(event.target.value))}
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
              </div>
            </div>

            <div className="business-editor-location">
              {!locationOverride ? (
                <>
                  <WorkplaceMapPreview
                    location={{
                      address: values.address,
                      latitude: values.latitude,
                      longitude: values.longitude,
                    }}
                    compact
                  />
                  <button
                    className="secondary-button"
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setLocationOverride(true)}
                  >
                    Đổi địa điểm cho ca này
                  </button>
                </>
              ) : (
                <>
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
                    <label className="business-editor-field--full">
                      <span>Ghi chú tìm đường</span>
                      <textarea
                        rows={2}
                        value={values.locationNote}
                        placeholder="Ví dụ: Đi vào lối bên hông, hỏi quầy thu ngân"
                        onChange={(event) => updateField('locationNote', event.target.value)}
                        disabled={isSubmitting}
                      />
                    </label>
                  </div>

                  <WorkplaceMapPreview
                    location={{
                      address: values.address,
                      latitude: values.latitude,
                      longitude: values.longitude,
                    }}
                    compact
                  />

                  <div className="business-editor-location__actions">
                    <button
                      className="secondary-button"
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => setLocationPickerOpen((current) => !current)}
                    >
                      {locationPickerOpen ? 'Đóng bản đồ chọn vị trí' : 'Chọn vị trí trên bản đồ'}
                    </button>
                    <button
                      className="text-button"
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => {
                        const location = createNewBusinessShiftLocation(membership.business)
                        setValues((current) => ({ ...current, ...location }))
                        setLocationOverride(false)
                        setLocationPickerOpen(false)
                        setValidationError(null)
                      }}
                    >
                      Dùng địa điểm của nơi làm việc
                    </button>
                  </div>

                  {locationPickerOpen ? (
                    <WorkplaceLocationPicker
                      latitude={values.latitude}
                      longitude={values.longitude}
                      onChange={({ latitude, longitude }) => {
                        setValues((current) => ({ ...current, latitude, longitude }))
                        setValidationError(null)
                      }}
                      onClose={() => setLocationPickerOpen(false)}
                    />
                  ) : null}
                </>
              )}
            </div>

            <div className="business-editor-grid business-editor-grid--preparation">
              <label>
                <span>Cần chuẩn bị</span>
                <textarea
                  rows={3}
                  value={values.requirementsText}
                  placeholder={'Mỗi dòng một ý\nVí dụ: Có mặt trước ca 10 phút'}
                  onChange={(event) => updateField('requirementsText', event.target.value)}
                  disabled={isSubmitting}
                />
              </label>
              <label>
                <span>Quyền lợi trong ca</span>
                <textarea
                  rows={3}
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

          {publishIssue ? (
            <section className={`business-publish-issue business-publish-issue--${publishIssue}`}>
              <div>
                <strong>
                  {publishIssue === 'unverified_limit'
                    ? 'Bạn đang có 3 ca đang mở'
                    : 'Nơi làm việc đang bị hạn chế đăng ca'}
                </strong>
                <span>
                  {publishIssue === 'unverified_limit'
                    ? 'Xác minh nơi làm việc để có thể đăng thêm ca.'
                    : 'Nơi làm việc này đang bị hạn chế đăng ca. Liên hệ ShiftHuế nếu bạn cần kiểm tra lại.'}
                </span>
              </div>
              <div className="business-publish-issue__actions">
                {publishIssue === 'unverified_limit' && onOpenVerification ? (
                  <button className="secondary-button" type="button" disabled={isSubmitting} onClick={onOpenVerification}>
                    Xác minh nơi làm việc
                  </button>
                ) : null}
                {onDismissPublishIssue ? (
                  <button className="text-button" type="button" disabled={isSubmitting} onClick={onDismissPublishIssue}>
                    Đóng
                  </button>
                ) : null}
              </div>
            </section>
          ) : null}

          <div className="business-editor-actions">
            <div>
              <strong>{isPublished ? 'Ca đang hiển thị' : 'Bản nháp'}</strong>
              <span>
                {isPublished
                  ? 'Lưu để cập nhật thông tin ca.'
                  : isRestricted
                    ? 'Nơi làm việc đang bị hạn chế đăng ca.'
                    : 'Ca chưa hiển thị với người tìm ca.'}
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
