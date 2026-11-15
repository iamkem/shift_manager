import type { BusinessVerificationStatus } from './businessVerification.ts'
import type { WorkplaceMarketplaceStatus } from './workplace.ts'

export type VerificationCheckKey =
  | 'business_exists'
  | 'contact_identity'
  | 'representation_right'
  | 'location_exists'

export type VerificationCheckStatus = 'pending' | 'pass' | 'fail'
export type VerificationFlagSeverity = 'warning' | 'critical'
export type VerificationFlagStatus = 'open' | 'resolved'

export type AdminVerificationAction =
  | 'request_info'
  | 'reject'
  | 'verify'
  | 'under_review'
  | 'revoke'
  | 'reopen'

export type AdminSecurityAlertKind =
  | 'account_creation_spike'
  | 'business_creation_spike'
  | 'shift_creation_spike'
  | 'single_account_business_spike'
  | 'single_account_shift_spike'
  | 'admin_mfa_anomaly'

export interface AdminSecurityAlert {
  id: string
  kind: AdminSecurityAlertKind
  severity: 'warning' | 'critical'
  observedCount: number
  threshold: number
  windowMinutes: number
  subjectUserId: string | null
  createdAt: string
}

export interface AdminVerificationListItem {
  caseId: string
  businessId: string
  businessName: string
  businessAddress: string
  caseStatus: BusinessVerificationStatus
  latestSubmittedAt: string | null
  ownerDisplayName: string
  ownerPhoneVerified: boolean
  openReportCount: number
  hasOpenDepositReport: boolean
  createdAt: string
  updatedAt: string
}

export interface AdminVerificationCheck {
  checkKey: VerificationCheckKey
  status: VerificationCheckStatus
  submissionId: string | null
  evidenceNote?: string | null
  reviewerName?: string | null
  checkedAt?: string | null
}

export interface AdminVerificationFlag {
  id: string
  flagType: string
  severity: VerificationFlagSeverity
  status: VerificationFlagStatus
  note: string
  resolvedNote?: string | null
  createdAt?: string | null
  resolvedAt?: string | null
}

export interface AdminVerificationCaseDetail {
  case: {
    id: string
    businessId: string
    status: BusinessVerificationStatus
    currentSubmissionId: string | null
    decisionNote: string | null
    verifiedAt: string | null
    verifiedBy: string | null
    createdAt: string
    updatedAt: string
  }
  business: {
    id: string
    name: string
    address: string
    contactName: string
    contactPhone: string
    marketplaceStatus: WorkplaceMarketplaceStatus
  }
  owner: {
    id: string
    displayName: string
    email: string | null
    phoneMasked: string | null
    phoneVerified: boolean
  }
  submissions: Array<Record<string, unknown> & { id: string; submittedAt: string }>
  evidence: Array<Record<string, unknown> & { id: string }>
  checks: AdminVerificationCheck[]
  flags: AdminVerificationFlag[]
  events: Array<Record<string, unknown>>
  reports: Array<Record<string, unknown>>
  listingReports?: Array<Record<string, unknown>>
}

const requiredCheckKeys: VerificationCheckKey[] = [
  'business_exists',
  'contact_identity',
  'representation_right',
  'location_exists',
]

/** Presentation guidance only. The backend is the authoritative eligibility gate. */
export function getVerificationEligibility(
  detail: AdminVerificationCaseDetail,
): { eligible: boolean; blockers: string[] } {
  const blockers: string[] = []
  const currentSubmissionId = detail.case.currentSubmissionId

  if (!currentSubmissionId) blockers.push('Chưa có hồ sơ đang được xét.')

  for (const checkKey of requiredCheckKeys) {
    const check = detail.checks.find((item) => item.checkKey === checkKey)
    if (!check || check.submissionId !== currentSubmissionId) {
      blockers.push('Có bước kiểm tra chưa thuộc hồ sơ hiện tại.')
      continue
    }
    if (check.status === 'pending') blockers.push('Còn bước kiểm tra chưa hoàn tất.')
    if (check.status === 'fail') blockers.push('Có bước kiểm tra chưa đạt.')
  }

  if (detail.flags.some((flag) => flag.severity === 'critical' && flag.status === 'open')) {
    blockers.push('Còn vấn đề nghiêm trọng chưa xử lý.')
  }

  return { eligible: blockers.length === 0, blockers }
}

export function getAdminVerificationActions(status: BusinessVerificationStatus): AdminVerificationAction[] {
  if (status === 'pending') return ['request_info', 'reject', 'verify']
  if (status === 'verified') return ['under_review', 'revoke']
  if (status === 'under_review') return ['request_info', 'revoke', 'verify']
  if (status === 'revoked') return ['reopen']
  return []
}

export function groupAdminVerificationCases(items: AdminVerificationListItem[]) {
  return {
    actionable: items.filter((item) => item.caseStatus === 'pending' || item.caseStatus === 'under_review'),
    waiting: items.filter((item) => item.caseStatus === 'needs_info' || item.caseStatus === 'draft'),
    completed: items.filter((item) => item.caseStatus === 'verified' || item.caseStatus === 'rejected' || item.caseStatus === 'revoked'),
  }
}
