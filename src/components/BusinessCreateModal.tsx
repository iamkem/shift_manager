import { useEffect, useState, type FormEvent } from 'react'
import {
  validateBusinessCreateInput,
  type BusinessCreateValues,
} from '../domain/businessOnboarding.ts'
import { getVietnamMobilePhoneWarning } from '../domain/phoneVerification.ts'

interface BusinessCreateModalProps {
  isSubmitting: boolean
  errorMessage: string | null
  onClose: () => void
  onSubmit: (values: BusinessCreateValues) => void
}

export function BusinessCreateModal({
  isSubmitting,
  errorMessage,
  onClose,
  onSubmit,
}: BusinessCreateModalProps) {
  const [values, setValues] = useState<BusinessCreateValues>({
    name: '',
    address: '',
    contactName: '',
    contactPhone: '',
  })
  const [validationError, setValidationError] = useState<string | null>(null)
  const phoneWarning = getVietnamMobilePhoneWarning(values.contactPhone)

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isSubmitting) onClose()
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isSubmitting, onClose])

  function updateField<K extends keyof BusinessCreateValues>(field: K, value: BusinessCreateValues[K]) {
    setValues((current) => ({ ...current, [field]: value }))
    setValidationError(null)
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const error = validateBusinessCreateInput(values)
    if (error) {
      setValidationError('Hãy điền đủ thông tin nơi làm việc.')
      return
    }
    onSubmit(values)
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={isSubmitting ? undefined : onClose}>
      <section
        className="business-form-modal business-form-modal--create"
        role="dialog"
        aria-modal="true"
        aria-labelledby="business-create-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button className="icon-button business-form-modal__close" type="button" onClick={onClose} disabled={isSubmitting} aria-label="Đóng">×</button>
        <h2 id="business-create-title">Tạo nơi làm việc</h2>
        <p className="business-form-modal__intro">Điền thông tin cơ bản để bắt đầu. Tạo xong, bạn sẽ tiếp tục sang bước đăng ca; chưa cần xác minh nơi làm việc ngay.</p>

        <form className="business-form-modal__form" onSubmit={handleSubmit}>
          <label>
            <span>Tên nơi làm việc</span>
            <input value={values.name} onChange={(event) => updateField('name', event.target.value)} placeholder="Nhập tên nơi làm việc" disabled={isSubmitting} />
          </label>
          <label>
            <span>Địa chỉ</span>
            <input value={values.address} onChange={(event) => updateField('address', event.target.value)} placeholder="Số nhà, đường, Huế" disabled={isSubmitting} />
          </label>
          <label>
            <span>Tên người liên hệ</span>
            <input value={values.contactName} onChange={(event) => updateField('contactName', event.target.value)} placeholder="Tên người phụ trách" disabled={isSubmitting} />
          </label>
          <label>
            <span>Số điện thoại</span>
            <input
              value={values.contactPhone}
              onChange={(event) => updateField('contactPhone', event.target.value)}
              placeholder="0905 123 456"
              inputMode="tel"
              autoComplete="tel"
              aria-describedby="business-contact-phone-hint"
              disabled={isSubmitting}
            />
            <small id="business-contact-phone-hint" className="field-hint">Số di động Việt Nam, ví dụ 0905 123 456.</small>
          </label>
          {phoneWarning ? (
            <p className="form-message form-message--warning" role="status">{phoneWarning}</p>
          ) : null}

          {validationError || errorMessage ? (
            <p className="form-message form-message--error">{validationError ?? errorMessage}</p>
          ) : null}

          <button className="primary-button primary-button--full" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Đang tạo…' : 'Tạo nơi làm việc'}
          </button>
        </form>
      </section>
    </div>
  )
}
