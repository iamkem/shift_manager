import { useEffect, useState, type FormEvent } from 'react'
import { validateAuthForm, type AuthMode } from '../domain/auth.ts'
import { PHONE_ONBOARDING_STORAGE_KEY } from '../domain/phoneVerification.ts'
import { getSupabaseClient } from '../lib/supabase.ts'

interface AuthModalProps {
  onClose: () => void
  onAuthenticated?: () => void
}

function getAuthErrorMessage(message: string) {
  if (message.toLowerCase().includes('invalid login credentials')) {
    return 'Email hoặc mật khẩu chưa đúng.'
  }
  if (message.toLowerCase().includes('user already registered')) {
    return 'Email này đã được đăng ký.'
  }
  if (message.toLowerCase().includes('password')) {
    return 'Mật khẩu chưa đáp ứng yêu cầu. Hãy thử mật khẩu dài hơn.'
  }
  return 'Chưa thể tiếp tục lúc này. Vui lòng thử lại.'
}

export function AuthModal({ onClose, onAuthenticated }: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isSubmitting) onClose()
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isSubmitting, onClose])

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode)
    setErrorMessage(null)
    setSuccessMessage(null)
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const validationError = validateAuthForm({ mode, email, password, displayName })
    if (validationError) {
      setErrorMessage(validationError)
      return
    }

    setIsSubmitting(true)
    setErrorMessage(null)
    setSuccessMessage(null)

    try {
      const supabase = getSupabaseClient()

      if (mode === 'login') {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })

        if (error) {
          setErrorMessage(getAuthErrorMessage(error.message))
          return
        }

        if (data.session) {
          onAuthenticated?.()
          onClose()
        }
        return
      }

      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { display_name: displayName.trim() },
        },
      })

      if (error) {
        setErrorMessage(getAuthErrorMessage(error.message))
        return
      }

      if (data.user?.id) {
        try {
          window.localStorage.setItem(PHONE_ONBOARDING_STORAGE_KEY, data.user.id)
        } catch {
          // Local persistence is only a UX resume aid; server phone gates remain authoritative.
        }
      }

      if (data.session) {
        onAuthenticated?.()
        onClose()
      } else {
        setSuccessMessage(
          'Tài khoản đã được tạo. Xác nhận email rồi đăng nhập lại; ShiftHuế sẽ tiếp tục bước xác thực số điện thoại.',
        )
      }
    } catch {
      setErrorMessage('Không kết nối được với ShiftHuế. Vui lòng thử lại.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={isSubmitting ? undefined : onClose}>
      <section
        className="auth-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button
          className="icon-button auth-modal__close"
          type="button"
          onClick={onClose}
          disabled={isSubmitting}
          aria-label="Đóng"
        >
          ×
        </button>

        <p className="eyebrow">{mode === 'login' ? 'Chào bạn quay lại' : 'Tham gia ShiftHuế'}</p>
        <h2 id="auth-modal-title">
          {mode === 'login' ? 'Đăng nhập để đặt ca' : 'Tạo tài khoản worker'}
        </h2>
        <p className="auth-modal__intro">
          {mode === 'login'
            ? 'Ca vẫn miễn phí để đặt. Đăng nhập giúp ShiftHuế giữ đúng ca cho bạn.'
            : 'Chỉ cần vài thông tin cơ bản. Không CV, không phí đăng ký.'}
        </p>

        <div className="auth-tabs" role="tablist" aria-label="Đăng nhập hoặc đăng ký">
          <button
            type="button"
            className={mode === 'login' ? 'auth-tab auth-tab--active' : 'auth-tab'}
            onClick={() => switchMode('login')}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            className={mode === 'signup' ? 'auth-tab auth-tab--active' : 'auth-tab'}
            onClick={() => switchMode('signup')}
          >
            Đăng ký
          </button>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          {mode === 'signup' ? (
            <label>
              <span>Tên hiển thị</span>
              <input
                type="text"
                autoComplete="name"
                placeholder="Ví dụ: Kem"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                disabled={isSubmitting}
              />
            </label>
          ) : null}

          <label>
            <span>Email</span>
            <input
              type="email"
              autoComplete="email"
              placeholder="ban@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={isSubmitting}
            />
          </label>

          <label>
            <span>Mật khẩu</span>
            <input
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              placeholder="••••••••"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={isSubmitting}
            />
          </label>

          {errorMessage ? <p className="form-message form-message--error">{errorMessage}</p> : null}
          {successMessage ? <p className="form-message form-message--success">{successMessage}</p> : null}

          <button className="primary-button primary-button--full" type="submit" disabled={isSubmitting}>
            {isSubmitting
              ? 'Đang xử lý…'
              : mode === 'login'
                ? 'Đăng nhập'
                : 'Tạo tài khoản'}
          </button>
        </form>
      </section>
    </div>
  )
}
