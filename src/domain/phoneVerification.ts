export interface PhoneVerificationUser {
  phone?: string
  phoneConfirmedAt?: string
}

export type PhoneGatedAction =
  | { kind: 'book_shift'; shiftId: string }
  | { kind: 'verify_phone' }
  | { kind: 'open_business_verification'; businessId: string }
  | { kind: 'accept_business_invite'; inviteId: string }

export function getPhoneRequiredActionLabel(action: PhoneGatedAction): string {
  if (action.kind === 'book_shift') return 'đặt ca'
  if (action.kind === 'verify_phone') return 'tăng độ tin cậy'
  if (action.kind === 'open_business_verification') return 'xác minh nơi làm việc'
  return 'nhận quyền quản lý'
}

export function isPhoneVerificationRequiredError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return message.includes('PHONE_VERIFICATION_REQUIRED')
}

export function getVietnamMobilePhoneWarning(input: string): string | null {
  const trimmed = input.trim()
  if (!trimmed) return null
  const digits = trimmed.replace(/\D/g, '')
  const national = digits.startsWith('84') ? `0${digits.slice(2)}` : digits
  if (/^0(?:3|5|7|8|9)\d{8}$/.test(national)) return null
  return 'Số này chưa đúng định dạng di động Việt Nam. Hãy dùng 10 số bắt đầu bằng 03, 05, 07, 08 hoặc 09. Bạn vẫn có thể tiếp tục.'
}

export function normalizeVietnamPhone(input: string): string | null {
  const digits = input.replace(/\D/g, '')
  const national = digits.startsWith('84') ? `0${digits.slice(2)}` : digits
  if (!/^0\d{9}$/.test(national)) return null
  return `+84${national.slice(1)}`
}

export function isPhoneVerified(user: PhoneVerificationUser | null): boolean {
  return Boolean(user?.phone && user.phoneConfirmedAt)
}

export function validateOtpToken(token: string): string | null {
  return /^\d{6}$/.test(token) ? null : 'OTP_INVALID'
}

export function getPhoneVerificationStepCopy(
  step: 'phone' | 'otp',
  requiredActionLabel?: string,
) {
  if (step === 'otp') {
    return {
      eyebrow: 'Xác minh số điện thoại',
      title: 'Nhập mã 6 số',
      intro: 'Mã vừa được gửi đến số điện thoại của bạn.',
    }
  }

  return {
    eyebrow: 'Xác minh số điện thoại',
    title: requiredActionLabel
      ? `Xác minh số điện thoại để ${requiredActionLabel}`
      : 'Xác minh số điện thoại',
    intro: 'ShiftHuế cần xác nhận đây là số điện thoại bạn đang sử dụng.',
  }
}

export function getPhoneVerificationErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  const normalized = message.toLowerCase()

  if (
    normalized.includes('already registered')
    || normalized.includes('already been registered')
    || normalized.includes('phone number already')
    || normalized.includes('phone already')
  ) {
    return 'Số điện thoại này chưa thể dùng. Hãy thử số khác hoặc liên hệ ShiftHuế.'
  }

  if (normalized.includes('rate limit') || normalized.includes('too many')) {
    return 'Bạn vừa yêu cầu mã. Hãy đợi một chút rồi thử lại.'
  }

  if (normalized.includes('expired')) {
    return 'Mã xác minh đã hết hạn. Hãy yêu cầu mã mới.'
  }

  if (
    normalized.includes('invalid otp')
    || normalized.includes('token is invalid')
    || normalized.includes('invalid token')
    || message.includes('OTP_INVALID')
  ) {
    return 'Mã xác minh chưa đúng. Hãy kiểm tra và thử lại.'
  }

  if (message.includes('PHONE_INVALID')) {
    return 'Số điện thoại chưa đúng. Hãy nhập số di động Việt Nam.'
  }

  return 'Chưa thể xác minh số điện thoại lúc này. Vui lòng thử lại.'
}
