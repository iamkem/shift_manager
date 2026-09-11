export interface PhoneVerificationUser {
  phone?: string
  phoneConfirmedAt?: string
}

export const PHONE_ONBOARDING_STORAGE_KEY = 'shifthue:phone-onboarding-user-id'

export type PhoneGatedAction =
  | { kind: 'complete_signup_phone' }
  | { kind: 'book_shift'; shiftId: string }
  | { kind: 'create_business' }
  | { kind: 'open_business_verification'; businessId: string }
  | { kind: 'accept_business_invite'; inviteId: string }

export function getPhoneRequiredActionLabel(action: PhoneGatedAction): string {
  if (action.kind === 'complete_signup_phone') return 'hoàn tất đăng ký'
  if (action.kind === 'book_shift') return 'đặt ca'
  if (action.kind === 'create_business') return 'tạo nơi làm việc'
  if (action.kind === 'open_business_verification') return 'xác minh nơi làm việc'
  return 'nhận quyền quản lý'
}

export function shouldResumePhoneOnboarding(
  markerUserId: string | null,
  sessionUserId: string,
  verified: boolean,
): boolean {
  return markerUserId === sessionUserId && !verified
}

export function isPhoneVerificationRequiredError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return message.includes('PHONE_VERIFICATION_REQUIRED')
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
      eyebrow: 'Xác thực số điện thoại',
      title: 'Nhập mã xác thực',
      intro: 'Nhập mã 6 số ShiftHuế vừa gửi tới số điện thoại của bạn.',
    }
  }

  return {
    eyebrow: 'Một bước để tăng độ tin cậy',
    title: requiredActionLabel
      ? `Xác thực số điện thoại để ${requiredActionLabel}`
      : 'Xác thực số điện thoại',
    intro: 'ShiftHuế chỉ dùng bước này để xác nhận bạn đang kiểm soát số điện thoại đã nhập.',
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
    return 'Bạn vừa yêu cầu mã xác thực. Hãy đợi một chút rồi thử lại.'
  }

  if (normalized.includes('expired')) {
    return 'Mã xác thực đã hết hạn. Hãy yêu cầu mã mới.'
  }

  if (
    normalized.includes('invalid otp')
    || normalized.includes('token is invalid')
    || normalized.includes('invalid token')
    || message.includes('OTP_INVALID')
  ) {
    return 'Mã xác thực chưa đúng. Hãy kiểm tra và thử lại.'
  }

  if (message.includes('PHONE_INVALID')) {
    return 'Số điện thoại chưa đúng. Hãy nhập số di động Việt Nam.'
  }

  return 'Chưa thể xác thực số điện thoại lúc này. Vui lòng thử lại.'
}
