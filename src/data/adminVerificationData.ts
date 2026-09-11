import { getSupabaseClient } from '../lib/supabase.ts'

export interface AdminContext {
  isAdmin: boolean
  aal: 'aal1' | 'aal2'
  canReviewVerification: boolean
}

export interface AdminMfaFactor {
  id: string
  friendlyName: string
}

export interface AdminMfaState {
  currentLevel: 'aal1' | 'aal2'
  nextLevel: 'aal1' | 'aal2'
  verifiedTotpFactors: AdminMfaFactor[]
}

export interface AdminTotpEnrollment {
  factorId: string
  qrCode: string
  secret: string
  uri: string
}

export type AdminMfaGateMode = 'denied' | 'enroll' | 'challenge' | 'ready'

export function mapAdminContextRow(row: unknown): AdminContext {
  const value = row as Record<string, unknown>
  return {
    isAdmin: value.is_admin === true,
    aal: value.aal === 'aal2' ? 'aal2' : 'aal1',
    canReviewVerification: value.can_review_verification === true,
  }
}

export function getAdminVerificationErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  const normalized = message.toLowerCase()

  if (message.includes('ADMIN_ACCESS_DENIED')) return 'Bạn không có quyền quản trị ShiftHuế.'
  if (message.includes('ADMIN_MFA_REQUIRED')) return 'Hãy xác nhận bảo mật trước khi tiếp tục.'
  if (
    normalized.includes('invalid totp')
    || normalized.includes('invalid code')
    || normalized.includes('challenge verification')
  ) {
    return 'Mã xác nhận chưa đúng. Hãy kiểm tra và thử lại.'
  }
  if (normalized.includes('expired')) return 'Mã xác nhận đã hết hạn. Hãy nhập mã mới.'

  return 'Chưa thể tiếp tục lúc này. Vui lòng thử lại.'
}

export function getAdminMfaGateMode(
  context: AdminContext,
  mfaState: AdminMfaState,
): AdminMfaGateMode {
  if (!context.isAdmin) return 'denied'
  if (context.canReviewVerification && mfaState.currentLevel === 'aal2') return 'ready'
  if (mfaState.verifiedTotpFactors.length === 0) return 'enroll'
  return 'challenge'
}

export async function fetchAdminContext(): Promise<AdminContext> {
  const { data, error } = await getSupabaseClient().rpc('get_admin_context')
  if (error) throw new Error(error.message)
  const row = Array.isArray(data) ? data[0] : data
  if (!row) return { isAdmin: false, aal: 'aal1', canReviewVerification: false }
  return mapAdminContextRow(row)
}

export async function getMfaState(): Promise<AdminMfaState> {
  const client = getSupabaseClient()
  const [factorsResult, aalResult] = await Promise.all([
    client.auth.mfa.listFactors(),
    client.auth.mfa.getAuthenticatorAssuranceLevel(),
  ])

  if (factorsResult.error) throw new Error(factorsResult.error.message)
  if (aalResult.error) throw new Error(aalResult.error.message)

  const factors = factorsResult.data.totp ?? factorsResult.data.all ?? []
  const verifiedTotpFactors = factors
    .filter((factor) => factor.status === 'verified')
    .map((factor) => ({
      id: factor.id,
      friendlyName: factor.friendly_name || 'ShiftHuế Admin',
    }))

  return {
    currentLevel: aalResult.data.currentLevel === 'aal2' ? 'aal2' : 'aal1',
    nextLevel: aalResult.data.nextLevel === 'aal2' ? 'aal2' : 'aal1',
    verifiedTotpFactors,
  }
}

export async function enrollAdminTotp(): Promise<AdminTotpEnrollment> {
  const { data, error } = await getSupabaseClient().auth.mfa.enroll({
    factorType: 'totp',
    friendlyName: 'ShiftHuế Admin',
  })
  if (error) throw new Error(error.message)

  const qrCode = data.totp?.qr_code ?? ''
  const secret = data.totp?.secret ?? ''
  const uri = data.totp?.uri ?? ''
  if (!data.id || (!qrCode && !secret)) throw new Error('ADMIN_MFA_ENROLLMENT_UNAVAILABLE')

  return { factorId: data.id, qrCode, secret, uri }
}

export async function challengeAndVerifyAdminTotp(factorId: string, code: string): Promise<void> {
  const token = code.replace(/\D/g, '')
  if (!/^\d{6}$/.test(token)) throw new Error('Invalid TOTP code')

  const client = getSupabaseClient()
  const challenged = await client.auth.mfa.challenge({ factorId })
  if (challenged.error) throw new Error(challenged.error.message)

  const verified = await client.auth.mfa.verify({
    factorId,
    challengeId: challenged.data.id,
    code: token,
  })
  if (verified.error) throw new Error(verified.error.message)

  const aal = await client.auth.mfa.getAuthenticatorAssuranceLevel()
  if (aal.error) throw new Error(aal.error.message)
  if (aal.data.currentLevel !== 'aal2') throw new Error('ADMIN_MFA_REQUIRED')
}
