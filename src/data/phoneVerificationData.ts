import {
  isPhoneVerified,
  normalizeVietnamPhone,
  validateOtpToken,
} from '../domain/phoneVerification.ts'
import { getSupabaseClient, type AppUser } from '../lib/supabase.ts'

export interface PhoneVerificationState {
  phone?: string
  phoneConfirmedAt?: string
  verified: boolean
}

export function buildPhoneUpdatePayload(rawPhone: string) {
  const phone = normalizeVietnamPhone(rawPhone)
  if (!phone) throw new Error('PHONE_INVALID')
  return { phone }
}

export function buildPhoneOtpPayload(phone: string, token: string) {
  const normalizedPhone = normalizeVietnamPhone(phone)
  if (!normalizedPhone) throw new Error('PHONE_INVALID')
  const otpError = validateOtpToken(token)
  if (otpError) throw new Error(otpError)

  return {
    phone: normalizedPhone,
    token,
    type: 'phone_change' as const,
  }
}

export function mapPhoneVerificationUser(user: AppUser | null): PhoneVerificationState {
  if (!user) return { verified: false }

  const phone = user.phone || undefined
  const phoneConfirmedAt = user.phone_confirmed_at || undefined

  return {
    ...(phone ? { phone } : {}),
    ...(phoneConfirmedAt ? { phoneConfirmedAt } : {}),
    verified: isPhoneVerified({ phone, phoneConfirmedAt }),
  }
}

export async function sendPhoneVerificationOtp(rawPhone: string): Promise<string> {
  const payload = buildPhoneUpdatePayload(rawPhone)
  const { error } = await getSupabaseClient().auth.updateUser(payload)
  if (error) throw new Error(error.message)
  return payload.phone
}

export async function verifyPhoneOtp(phone: string, token: string): Promise<void> {
  const payload = buildPhoneOtpPayload(phone, token)
  const { error } = await getSupabaseClient().auth.verifyOtp(payload)
  if (error) throw new Error(error.message)
}

export async function getCurrentPhoneVerificationState(): Promise<PhoneVerificationState> {
  const { data, error } = await getSupabaseClient().auth.getUser()
  if (error) throw new Error(error.message)
  return mapPhoneVerificationUser(data.user)
}
