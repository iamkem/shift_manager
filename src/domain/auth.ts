export type AuthMode = 'login' | 'signup'

export interface AuthFormInput {
  mode: AuthMode
  email: string
  password: string
  displayName: string
}

const OAUTH_CALLBACK_PARAMS = [
  'code',
  'error',
  'error_code',
  'error_description',
] as const

export function buildOAuthRedirectUrl(currentHref: string): string {
  const url = new URL(currentHref)
  for (const key of OAUTH_CALLBACK_PARAMS) url.searchParams.delete(key)
  url.hash = ''
  return url.toString()
}

export function validateAuthForm(input: AuthFormInput): string | null {
  if (!input.email.trim() || !input.password) {
    return 'Nhập email và mật khẩu để tiếp tục.'
  }

  if (input.mode === 'signup' && !input.displayName.trim()) {
    return 'Nhập tên của bạn để tiếp tục.'
  }

  if (input.mode === 'signup' && input.password.length < 8) {
    return 'Mật khẩu cần có ít nhất 8 ký tự.'
  }

  return null
}
