import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import {
  challengeAndVerifyAdminTotp,
  enrollAdminTotp,
  fetchAdminContext,
  getAdminMfaGateMode,
  getAdminVerificationErrorMessage,
  getMfaState,
  type AdminContext,
  type AdminMfaState,
  type AdminTotpEnrollment,
} from '../data/adminVerificationData.ts'

interface AdminMfaGateProps {
  children: ReactNode
}

const emptyContext: AdminContext = {
  isAdmin: false,
  aal: 'aal1',
  canReviewVerification: false,
}

const emptyMfaState: AdminMfaState = {
  currentLevel: 'aal1',
  nextLevel: 'aal1',
  verifiedTotpFactors: [],
}

export function AdminMfaGate({ children }: AdminMfaGateProps) {
  const [context, setContext] = useState<AdminContext>(emptyContext)
  const [mfaState, setMfaState] = useState<AdminMfaState>(emptyMfaState)
  const [enrollment, setEnrollment] = useState<AdminTotpEnrollment | null>(null)
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    setErrorMessage(null)
    try {
      const nextContext = await fetchAdminContext()
      setContext(nextContext)
      if (nextContext.isAdmin) setMfaState(await getMfaState())
      else setMfaState(emptyMfaState)
    } catch (error) {
      setErrorMessage(getAdminVerificationErrorMessage(error))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  async function handleEnroll() {
    setSubmitting(true)
    setErrorMessage(null)
    try {
      setEnrollment(await enrollAdminTotp())
    } catch (error) {
      setErrorMessage(getAdminVerificationErrorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  async function handleVerify(event: FormEvent) {
    event.preventDefault()
    const factorId = enrollment?.factorId ?? mfaState.verifiedTotpFactors[0]?.id
    if (!factorId) return

    setSubmitting(true)
    setErrorMessage(null)
    try {
      await challengeAndVerifyAdminTotp(factorId, code)
      setEnrollment(null)
      setCode('')
      await refresh()
    } catch (error) {
      setErrorMessage(getAdminVerificationErrorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <main className="page-container empty-state">
        <p className="eyebrow">Quản trị ShiftHuế</p>
        <h1>Đang kiểm tra quyền truy cập…</h1>
      </main>
    )
  }

  if (errorMessage && !context.isAdmin) {
    return (
      <main className="page-container empty-state">
        <p className="eyebrow">Quản trị ShiftHuế</p>
        <h1>Chưa mở được khu vực này.</h1>
        <p>{errorMessage}</p>
        <button className="secondary-button" type="button" onClick={() => void refresh()}>Thử lại</button>
      </main>
    )
  }

  const mode = getAdminMfaGateMode(context, mfaState)

  if (mode === 'denied') {
    return (
      <main className="page-container empty-state">
        <p className="eyebrow">Quản trị ShiftHuế</p>
        <h1>Không có quyền quản trị</h1>
        <p>Tài khoản này không được phép mở khu vực quản trị ShiftHuế.</p>
      </main>
    )
  }

  if (mode === 'ready') return <>{children}</>

  return (
    <main className="page-container admin-mfa-page">
      <section className="admin-mfa-card">
        <p className="eyebrow">Quản trị ShiftHuế</p>
        <h1>Xác nhận bảo mật</h1>
        <p className="admin-mfa-card__intro">
          {mode === 'enroll' && !enrollment
            ? 'Thiết lập ứng dụng xác thực một lần để bảo vệ khu vực quản trị.'
            : 'Nhập mã 6 số từ ứng dụng xác thực để tiếp tục.'}
        </p>

        {errorMessage ? <p className="form-message form-message--error">{errorMessage}</p> : null}

        {mode === 'enroll' && !enrollment ? (
          <button className="primary-button" type="button" disabled={submitting} onClick={() => void handleEnroll()}>
            {submitting ? 'Đang chuẩn bị…' : 'Thiết lập ứng dụng xác thực'}
          </button>
        ) : null}

        {enrollment ? (
          <div className="admin-mfa-enrollment">
            <div>
              <h2>Quét mã QR</h2>
              <p>Mở ứng dụng xác thực trên điện thoại, quét mã rồi nhập mã 6 số bên dưới.</p>
            </div>
            {enrollment.qrCode ? <img src={enrollment.qrCode} alt="Mã QR để thiết lập ứng dụng xác thực" /> : null}
            {enrollment.secret ? (
              <div className="admin-mfa-secret">
                <span>Không quét được? Nhập mã này vào ứng dụng</span>
                <strong>{enrollment.secret}</strong>
              </div>
            ) : null}
          </div>
        ) : null}

        {mode === 'challenge' || enrollment ? (
          <form className="admin-mfa-form" onSubmit={handleVerify}>
            <label>
              <span>Mã 6 số</span>
              <input
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="000000"
                disabled={submitting}
              />
            </label>
            <button className="primary-button" type="submit" disabled={submitting || code.length !== 6}>
              {submitting ? 'Đang xác nhận…' : 'Tiếp tục'}
            </button>
          </form>
        ) : null}
      </section>
    </main>
  )
}
