import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  getPhoneVerificationErrorMessage,
  getPhoneVerificationStepCopy,
} from '../domain/phoneVerification.ts'
import {
  sendPhoneVerificationOtp,
  verifyPhoneOtp,
} from '../data/phoneVerificationData.ts'

interface PhoneVerificationModalProps {
  onVerified: () => void
  onClose: () => void
  requiredActionLabel?: string
}

function maskPhone(phone: string) {
  if (phone.length < 6) return phone
  return `${phone.slice(0, 3)} ••• ••• ${phone.slice(-3)}`
}

export function PhoneVerificationModal({
  onVerified,
  onClose,
  requiredActionLabel,
}: PhoneVerificationModalProps) {
  const [step, setStep] = useState<'phone' | 'otp'>('phone')
  const [rawPhone, setRawPhone] = useState('')
  const [canonicalPhone, setCanonicalPhone] = useState('')
  const [token, setToken] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [resendSeconds, setResendSeconds] = useState(0)
  const copy = useMemo(
    () => getPhoneVerificationStepCopy(step, requiredActionLabel),
    [requiredActionLabel, step],
  )

  useEffect(() => {
    if (resendSeconds <= 0) return undefined
    const timer = window.setInterval(() => {
      setResendSeconds((current) => Math.max(0, current - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [resendSeconds])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isSubmitting) onClose()
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isSubmitting, onClose])

  async function requestOtp(phoneInput: string) {
    setIsSubmitting(true)
    setErrorMessage(null)

    try {
      const phone = await sendPhoneVerificationOtp(phoneInput)
      setCanonicalPhone(phone)
      setStep('otp')
      setResendSeconds(60)
    } catch (error) {
      setErrorMessage(getPhoneVerificationErrorMessage(error))
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()

    if (step === 'phone') {
      await requestOtp(rawPhone)
      return
    }

    setIsSubmitting(true)
    setErrorMessage(null)

    try {
      await verifyPhoneOtp(canonicalPhone, token)
      onVerified()
    } catch (error) {
      setErrorMessage(getPhoneVerificationErrorMessage(error))
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleResend() {
    if (isSubmitting || resendSeconds > 0) return
    await requestOtp(canonicalPhone || rawPhone)
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={isSubmitting ? undefined : onClose}>
      <section
        className="phone-verification-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="phone-verification-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button
          className="icon-button phone-verification-modal__close"
          type="button"
          onClick={onClose}
          disabled={isSubmitting}
          aria-label="Đóng"
        >
          ×
        </button>

        <p className="eyebrow">{copy.eyebrow}</p>
        <h2 id="phone-verification-title">{copy.title}</h2>
        <p className="phone-verification-modal__intro">{copy.intro}</p>

        <form className="phone-verification-form" onSubmit={handleSubmit}>
          {step === 'phone' ? (
            <label>
              <span>Số điện thoại</span>
              <input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="0905 123 456"
                value={rawPhone}
                onChange={(event) => setRawPhone(event.target.value)}
                disabled={isSubmitting}
                autoFocus
              />
              <small>Dùng số di động Việt Nam bạn đang sử dụng.</small>
            </label>
          ) : (
            <>
              <div className="phone-verification-destination">
                <span>Mã đã gửi tới</span>
                <strong>{maskPhone(canonicalPhone)}</strong>
                <button
                  type="button"
                  className="phone-verification-link"
                  onClick={() => {
                    if (isSubmitting) return
                    setStep('phone')
                    setToken('')
                    setErrorMessage(null)
                  }}
                  disabled={isSubmitting}
                >
                  Đổi số
                </button>
              </div>

              <label>
                <span>Mã xác thực</span>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="123456"
                  maxLength={6}
                  value={token}
                  onChange={(event) => setToken(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  disabled={isSubmitting}
                  autoFocus
                />
              </label>
            </>
          )}

          {errorMessage ? <p className="form-message form-message--error">{errorMessage}</p> : null}

          <button className="primary-button primary-button--full" type="submit" disabled={isSubmitting}>
            {isSubmitting
              ? 'Đang xử lý…'
              : step === 'phone'
                ? 'Gửi mã xác thực'
                : 'Xác nhận số điện thoại'}
          </button>

          {step === 'otp' ? (
            <button
              className="phone-verification-resend"
              type="button"
              onClick={handleResend}
              disabled={isSubmitting || resendSeconds > 0}
            >
              {resendSeconds > 0
                ? `Gửi lại mã sau ${resendSeconds}s`
                : 'Gửi lại mã'}
            </button>
          ) : null}
        </form>
      </section>
    </div>
  )
}
