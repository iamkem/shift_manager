import { useEffect, useState, type FormEvent } from 'react'
import { Turnstile } from '@marsidev/react-turnstile'
import { buildOAuthRedirectUrl, validateAuthForm, type AuthMode } from '../domain/auth.ts'
import { getSupabaseClient } from '../lib/supabase.ts'

export type AuthPresentationContext = 'generic' | 'book_shift' | 'business'

interface AuthModalProps {
  onClose: () => void
  onAuthenticated?: () => void
  context?: AuthPresentationContext
}

function getAuthPresentation(context: AuthPresentationContext, mode: AuthMode) {
  if (context === 'book_shift') {
    return {
      heading: mode === 'login' ? 'Đăng nhập để đặt ca này' : 'Đăng ký để đặt ca này',
      body: 'Bạn sẽ quay lại đúng ca này sau khi đăng nhập.',
    }
  }

  if (context === 'business') {
    return {
      heading: mode === 'login' ? 'Đăng nhập để đăng ca' : 'Đăng ký để đăng ca',
      body: 'Đăng nhập xong, bạn sẽ tiếp tục đúng bước đăng ca. Nếu chưa có nơi làm việc, ShiftHuế sẽ hướng dẫn tạo trước.',
    }
  }

  return {
    heading: mode === 'login' ? 'Đăng nhập' : 'Đăng ký tài khoản',
    body: mode === 'login'
      ? 'Nhập email và mật khẩu để tiếp tục.'
      : 'Tạo tài khoản để tìm ca hoặc quản lý nơi làm việc.',
  }
}

function getAuthErrorMessage(message: string) {
  const normalized = message.toLowerCase()
  if (normalized.includes('captcha')) {
    return 'Chưa xác minh được bước chống bot. Hãy thử lại.'
  }
  if (normalized.includes('rate limit') || normalized.includes('too many requests')) {
    return 'Bạn thao tác quá nhanh. Hãy chờ một chút rồi thử lại.'
  }
  if (normalized.includes('invalid login credentials')) {
    return 'Email hoặc mật khẩu không đúng.'
  }
  if (normalized.includes('user already registered')) {
    return 'Email này đã được đăng ký.'
  }
  if (normalized.includes('password')) {
    return 'Mật khẩu chưa đủ mạnh. Hãy dùng mật khẩu dài hơn.'
  }
  return 'Chưa thể tiếp tục. Vui lòng thử lại.'
}

export function AuthModal({ onClose, onAuthenticated, context = 'generic' }: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaResetKey, setCaptchaResetKey] = useState(0)
  const turnstileSiteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined
  const presentation = getAuthPresentation(context, mode)

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isSubmitting) onClose()
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isSubmitting, onClose])

  function resetCaptcha() {
    setCaptchaToken(null)
    setCaptchaResetKey((current) => current + 1)
  }

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode)
    setErrorMessage(null)
    setSuccessMessage(null)
    resetCaptcha()
  }

  async function handleGoogleSignIn() {
    setIsSubmitting(true)
    setErrorMessage(null)
    setSuccessMessage(null)

    try {
      const { error } = await getSupabaseClient().auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: buildOAuthRedirectUrl(window.location.href),
        },
      })

      if (error) {
        setErrorMessage('Chưa thể đăng nhập bằng Google. Vui lòng thử lại.')
        setIsSubmitting(false)
      }
    } catch {
      setErrorMessage('Chưa thể đăng nhập bằng Google. Vui lòng thử lại.')
      setIsSubmitting(false)
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const validationError = validateAuthForm({ mode, email, password, displayName })
    if (validationError) {
      setErrorMessage(validationError)
      return
    }

    if (turnstileSiteKey && !captchaToken) {
      setErrorMessage('Hãy hoàn tất bước xác minh chống bot.')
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
          options: turnstileSiteKey ? { captchaToken: captchaToken ?? undefined } : undefined,
        })

        if (error) {
          setErrorMessage(getAuthErrorMessage(error.message))
          resetCaptcha()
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
          captchaToken: turnstileSiteKey ? captchaToken ?? undefined : undefined,
        },
      })

      if (error) {
        setErrorMessage(getAuthErrorMessage(error.message))
        resetCaptcha()
        return
      }

      if (data.session) {
        onAuthenticated?.()
        onClose()
      } else {
        setSuccessMessage(
          'Đăng ký thành công. Hãy kiểm tra email để xác nhận tài khoản, rồi đăng nhập.',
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

        <h2 id="auth-modal-title">{presentation.heading}</h2>
        <p className="auth-modal__intro">{presentation.body}</p>

        <button
          className="auth-social-button"
          type="button"
          onClick={() => void handleGoogleSignIn()}
          disabled={isSubmitting}
        >
          <span className="auth-social-button__mark" aria-hidden="true">G</span>
          Tiếp tục với Google
        </button>

        <div className="auth-divider" aria-hidden="true">
          <span>hoặc dùng email</span>
        </div>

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
              <span>Tên của bạn</span>
              <input
                type="text"
                autoComplete="name"
                placeholder="Nhập tên của bạn"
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
              minLength={mode === 'signup' ? 8 : undefined}
              placeholder="••••••••"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={isSubmitting}
            />
          </label>

          {turnstileSiteKey ? (
            <div className="auth-captcha">
              <Turnstile
                key={`${mode}-${captchaResetKey}`}
                siteKey={turnstileSiteKey}
                onSuccess={(token) => setCaptchaToken(token)}
                onExpire={() => setCaptchaToken(null)}
                onError={() => {
                  setCaptchaToken(null)
                  setErrorMessage('Chưa tải được bước xác minh chống bot. Hãy thử lại.')
                }}
                options={{ appearance: 'interaction-only' }}
              />
            </div>
          ) : null}

          {errorMessage ? <p className="form-message form-message--error">{errorMessage}</p> : null}
          {successMessage ? <p className="form-message form-message--success">{successMessage}</p> : null}

          <button className="primary-button primary-button--full" type="submit" disabled={isSubmitting}>
            {isSubmitting
              ? 'Đang xử lý…'
              : mode === 'login'
                ? 'Đăng nhập'
                : 'Đăng ký'}
          </button>
        </form>
      </section>
    </div>
  )
}
