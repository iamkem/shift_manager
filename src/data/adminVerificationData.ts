import {
  type AdminSecurityAlert,
  type AdminSecurityAlertKind,
  type AdminVerificationCaseDetail,
  type AdminVerificationListItem,
  type VerificationCheckKey,
  type VerificationCheckStatus,
  type VerificationFlagSeverity,
} from '../domain/adminVerification.ts'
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
  if (message.includes('ADMIN_TRUSTED_MFA_REQUIRED')) {
    return 'Phiên quản trị chưa được xác nhận bằng phương thức bảo mật đã đăng ký.'
  }
  if (message.includes('ADMIN_SELF_VERIFICATION_DENIED')) return 'Bạn đang quản lý nơi làm việc này nên không thể tự xác minh.'
  if (message.includes('VERIFICATION_CHECKS_INCOMPLETE')) return 'Còn bước kiểm tra chưa hoàn tất hoặc chưa đạt.'
  if (message.includes('VERIFICATION_CRITICAL_FLAG_OPEN')) return 'Còn vấn đề nghiêm trọng chưa xử lý.'
  if (message.includes('VERIFICATION_CHECK_NOTE_REQUIRED')) return 'Hãy ghi lại căn cứ cho bước kiểm tra này.'
  if (message.includes('VERIFICATION_FLAG_NOTE_REQUIRED')) return 'Hãy ghi rõ lý do của vấn đề này.'
  if (message.includes('VERIFICATION_DECISION_NOTE_REQUIRED')) return 'Hãy ghi rõ lý do trước khi tiếp tục.'
  if (message.includes('MARKETPLACE_NOTE_REQUIRED')) return 'Hãy ghi rõ lý do trước khi thay đổi trạng thái hoạt động.'
  if (message.includes('VERIFICATION_STATE_INVALID') || message.includes('VERIFICATION_REVIEW_NOT_EDITABLE')) {
    return 'Hồ sơ đã thay đổi trạng thái. Hãy tải lại rồi thử lại.'
  }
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

export function mapAdminSecurityAlertRow(row: unknown): AdminSecurityAlert {
  const value = row as Record<string, unknown>
  return {
    id: String(value.alert_id ?? ''),
    kind: String(value.kind ?? 'account_creation_spike') as AdminSecurityAlertKind,
    severity: value.severity === 'critical' ? 'critical' : 'warning',
    observedCount: Number(value.observed_count ?? 0),
    threshold: Number(value.threshold ?? 0),
    windowMinutes: Number(value.window_minutes ?? 0),
    subjectUserId: value.subject_user_id ? String(value.subject_user_id) : null,
    createdAt: String(value.created_at ?? ''),
  }
}

export function mapAdminVerificationListRow(row: unknown): AdminVerificationListItem {
  const value = row as Record<string, unknown>
  return {
    caseId: String(value.case_id ?? ''),
    businessId: String(value.business_id ?? ''),
    businessName: String(value.business_name ?? ''),
    businessAddress: String(value.business_address ?? ''),
    caseStatus: String(value.case_status ?? 'draft') as AdminVerificationListItem['caseStatus'],
    latestSubmittedAt: value.latest_submitted_at ? String(value.latest_submitted_at) : null,
    ownerDisplayName: String(value.owner_display_name ?? ''),
    ownerPhoneVerified: value.owner_phone_verified === true,
    openReportCount: Number(value.open_report_count ?? 0),
    hasOpenDepositReport: value.has_open_deposit_report === true,
    createdAt: String(value.created_at ?? ''),
    updatedAt: String(value.updated_at ?? ''),
  }
}

export function buildAdminCheckRpcArgs(
  caseId: string,
  checkKey: VerificationCheckKey,
  status: Exclude<VerificationCheckStatus, 'pending'>,
  note: string,
) {
  return {
    p_case_id: caseId,
    p_check_key: checkKey,
    p_status: status,
    p_evidence_note: note.trim(),
  }
}

export function buildAdminFlagRpcArgs(
  caseId: string,
  flagType: string,
  severity: VerificationFlagSeverity,
  note: string,
) {
  return {
    p_case_id: caseId,
    p_flag_type: flagType,
    p_severity: severity,
    p_note: note.trim(),
  }
}

export function buildAdminDecisionRpcArgs(caseId: string, note: string) {
  return { p_case_id: caseId, p_note: note.trim() }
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

export async function fetchAdminSecurityAlerts(limit = 20): Promise<AdminSecurityAlert[]> {
  const { data, error } = await getSupabaseClient().rpc('get_admin_security_alerts', {
    p_limit: limit,
  })
  if (error) throw new Error(error.message)
  return (Array.isArray(data) ? data : []).map(mapAdminSecurityAlertRow)
}

export async function fetchAdminVerificationCases(): Promise<AdminVerificationListItem[]> {
  const { data, error } = await getSupabaseClient().rpc('get_admin_business_verification_cases')
  if (error) throw new Error(error.message)
  return (Array.isArray(data) ? data : []).map(mapAdminVerificationListRow)
}

export async function fetchAdminVerificationCase(caseId: string): Promise<AdminVerificationCaseDetail> {
  const client = getSupabaseClient()
  const { data, error } = await client.rpc('get_admin_business_verification_case', {
    p_case_id: caseId,
  })
  if (error) throw new Error(error.message)
  if (!data || typeof data !== 'object') throw new Error('VERIFICATION_CASE_NOT_FOUND')
  const value = data as AdminVerificationCaseDetail
  const businessId = String(value.business?.id ?? '')
  if (!businessId) throw new Error('BUSINESS_NOT_FOUND')

  const { data: marketplaceStatus, error: marketplaceError } = await client.rpc(
    'get_admin_business_marketplace_status',
    { p_business_id: businessId },
  )
  if (marketplaceError) throw new Error(marketplaceError.message)

  return {
    ...value,
    business: {
      ...value.business,
      marketplaceStatus: marketplaceStatus === 'restricted' || marketplaceStatus === 'pending_review'
        ? marketplaceStatus
        : 'active',
    },
    submissions: Array.isArray(value.submissions) ? value.submissions : [],
    evidence: Array.isArray(value.evidence) ? value.evidence : [],
    checks: Array.isArray(value.checks) ? value.checks : [],
    flags: Array.isArray(value.flags) ? value.flags : [],
    events: Array.isArray(value.events) ? value.events : [],
    reports: Array.isArray(value.reports) ? value.reports : [],
    listingReports: Array.isArray(value.listingReports) ? value.listingReports : [],
  }
}

export async function createAdminEvidencePreview(storagePath: string): Promise<string> {
  const { data, error } = await getSupabaseClient()
    .storage
    .from('business-verification')
    .createSignedUrl(storagePath, 300)
  if (error) throw new Error(error.message)
  if (!data?.signedUrl) throw new Error('VERIFICATION_EVIDENCE_PREVIEW_UNAVAILABLE')
  return data.signedUrl
}

export async function setAdminVerificationCheck(
  caseId: string,
  checkKey: VerificationCheckKey,
  status: Exclude<VerificationCheckStatus, 'pending'>,
  note: string,
): Promise<void> {
  const { error } = await getSupabaseClient().rpc(
    'set_business_verification_check',
    buildAdminCheckRpcArgs(caseId, checkKey, status, note),
  )
  if (error) throw new Error(error.message)
}

export async function createAdminVerificationFlag(
  caseId: string,
  flagType: string,
  severity: VerificationFlagSeverity,
  note: string,
): Promise<string> {
  const { data, error } = await getSupabaseClient().rpc(
    'create_business_verification_flag',
    buildAdminFlagRpcArgs(caseId, flagType, severity, note),
  )
  if (error) throw new Error(error.message)
  return String(data ?? '')
}

export async function resolveAdminVerificationFlag(flagId: string, note: string): Promise<void> {
  const { error } = await getSupabaseClient().rpc('resolve_business_verification_flag', {
    p_flag_id: flagId,
    p_note: note.trim(),
  })
  if (error) throw new Error(error.message)
}

async function runDecisionRpc(name: string, caseId: string, note: string): Promise<void> {
  const { error } = await getSupabaseClient().rpc(name, buildAdminDecisionRpcArgs(caseId, note))
  if (error) throw new Error(error.message)
}

export const requestAdminVerificationInfo = (caseId: string, note: string) =>
  runDecisionRpc('request_business_verification_info', caseId, note)

export const rejectAdminVerification = (caseId: string, note: string) =>
  runDecisionRpc('reject_business_verification', caseId, note)

export const verifyAdminVerification = (caseId: string, note: string) =>
  runDecisionRpc('verify_business_verification', caseId, note)

export const putAdminVerificationUnderReview = (caseId: string, note: string) =>
  runDecisionRpc('put_business_verification_under_review', caseId, note)

export const revokeAdminVerification = (caseId: string, note: string) =>
  runDecisionRpc('revoke_business_verification', caseId, note)

export const reopenAdminVerification = (caseId: string, note: string) =>
  runDecisionRpc('reopen_business_verification', caseId, note)

async function runMarketplaceRpc(name: string, businessId: string, note: string): Promise<void> {
  const { error } = await getSupabaseClient().rpc(name, {
    p_business_id: businessId,
    p_note: note.trim(),
  })
  if (error) throw new Error(error.message)
}

export const restrictAdminBusinessMarketplace = (businessId: string, note: string) =>
  runMarketplaceRpc('restrict_business_marketplace', businessId, note)

export const restoreAdminBusinessMarketplace = (businessId: string, note: string) =>
  runMarketplaceRpc('restore_business_marketplace', businessId, note)
