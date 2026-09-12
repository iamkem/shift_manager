export type AuthMode = 'login' | 'signup'

export interface AuthFormInput {
  mode: AuthMode
  email: string
  password: string
  displayName: string
}

export function validateAuthForm(input: AuthFormInput): string | null {
  if (!input.email.trim() || !input.password) {
    return 'Nhập email và mật khẩu để tiếp tục.'
  }

  if (input.mode === 'signup' && !input.displayName.trim()) {
    return 'Nhập tên của bạn để tiếp tục.'
  }

  return null
}
