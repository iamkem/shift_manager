import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  buildAdminCheckRpcArgs,
  buildAdminDecisionRpcArgs,
  buildAdminFlagRpcArgs,
  getAdminMfaGateMode,
  getAdminVerificationErrorMessage,
  mapAdminContextRow,
  mapAdminSecurityAlertRow,
  mapAdminVerificationListRow,
  type AdminMfaState,
} from '../src/data/adminVerificationData.ts'

const aal1NoFactor: AdminMfaState = {
  currentLevel: 'aal1',
  nextLevel: 'aal2',
  verifiedTotpFactors: [],
}

const aal1WithFactor: AdminMfaState = {
  currentLevel: 'aal1',
  nextLevel: 'aal2',
  verifiedTotpFactors: [{ id: 'factor-1', friendlyName: 'ShiftHuế Admin' }],
}

const adminMfaGateSource = readFileSync(new URL('../src/components/AdminMfaGate.tsx', import.meta.url), 'utf8')
const localSupabaseConfig = readFileSync(new URL('../supabase/config.toml', import.meta.url), 'utf8')

test('maps admin context row into narrow client model', () => {
  assert.deepEqual(mapAdminContextRow({
    is_admin: true,
    aal: 'aal1',
    can_review_verification: false,
  }), {
    isAdmin: true,
    aal: 'aal1',
    canReviewVerification: false,
  })
})

test('admin verification errors use natural user-facing copy', () => {
  assert.equal(
    getAdminVerificationErrorMessage(new Error('ADMIN_ACCESS_DENIED')),
    'Bạn không có quyền quản trị ShiftHuế.',
  )
  assert.equal(
    getAdminVerificationErrorMessage(new Error('ADMIN_MFA_REQUIRED')),
    'Hãy xác nhận bảo mật trước khi tiếp tục.',
  )
  assert.equal(
    getAdminVerificationErrorMessage(new Error('Invalid TOTP code')),
    'Mã xác nhận chưa đúng. Hãy kiểm tra và thử lại.',
  )
})

test('admin MFA gate mode separates enrollment, challenge and ready states', () => {
  assert.equal(getAdminMfaGateMode({ isAdmin: false, aal: 'aal1', canReviewVerification: false }, aal1NoFactor), 'denied')
  assert.equal(getAdminMfaGateMode({ isAdmin: true, aal: 'aal1', canReviewVerification: false }, aal1NoFactor), 'enroll')
  assert.equal(getAdminMfaGateMode({ isAdmin: true, aal: 'aal1', canReviewVerification: false }, aal1WithFactor), 'challenge')
  assert.equal(getAdminMfaGateMode({ isAdmin: true, aal: 'aal2', canReviewVerification: true }, { ...aal1WithFactor, currentLevel: 'aal2', nextLevel: 'aal2' }), 'ready')
})

test('local QA enables TOTP enrollment and verification for admin MFA', () => {
  assert.match(localSupabaseConfig, /\[auth\.mfa\.totp\][\s\S]*enroll_enabled\s*=\s*true/)
  assert.match(localSupabaseConfig, /\[auth\.mfa\.totp\][\s\S]*verify_enabled\s*=\s*true/)
})

test('admin MFA enrollment errors are visible before the enrollment action', () => {
  assert.match(
    adminMfaGateSource,
    /\{errorMessage \? <p className="form-message form-message--error">\{errorMessage\}<\/p> : null\}[\s\S]*\{mode === 'enroll'/,
  )
})

test('maps admin verification queue row without evidence or private contact data', () => {
  assert.deepEqual(mapAdminVerificationListRow({
    case_id: 'c1',
    business_id: 'b1',
    business_name: 'Mây Coffee',
    business_address: 'Huế',
    case_status: 'pending',
    latest_submitted_at: '2026-09-11T12:00:00Z',
    owner_display_name: 'An',
    owner_phone_verified: true,
    open_report_count: 2,
    has_open_deposit_report: true,
    created_at: '2026-09-11T10:00:00Z',
    updated_at: '2026-09-11T12:00:00Z',
  }), {
    caseId: 'c1',
    businessId: 'b1',
    businessName: 'Mây Coffee',
    businessAddress: 'Huế',
    caseStatus: 'pending',
    latestSubmittedAt: '2026-09-11T12:00:00Z',
    ownerDisplayName: 'An',
    ownerPhoneVerified: true,
    openReportCount: 2,
    hasOpenDepositReport: true,
    createdAt: '2026-09-11T10:00:00Z',
    updatedAt: '2026-09-11T12:00:00Z',
  })
})

test('maps security alerts without exposing arbitrary metadata', () => {
  assert.deepEqual(mapAdminSecurityAlertRow({
    alert_id: 'a1',
    kind: 'shift_creation_spike',
    severity: 'critical',
    observed_count: 12,
    threshold: 10,
    window_minutes: 10,
    subject_user_id: 'u1',
    metadata: { ignored: 'private detail' },
    created_at: '2026-10-06T07:40:00Z',
  }), {
    id: 'a1',
    kind: 'shift_creation_spike',
    severity: 'critical',
    observedCount: 12,
    threshold: 10,
    windowMinutes: 10,
    subjectUserId: 'u1',
    createdAt: '2026-10-06T07:40:00Z',
  })
})

test('admin review payload builders cannot send server-owned verification state', () => {
  assert.deepEqual(buildAdminCheckRpcArgs('c1', 'business_exists', 'pass', 'Đã đối chiếu'), {
    p_case_id: 'c1',
    p_check_key: 'business_exists',
    p_status: 'pass',
    p_evidence_note: 'Đã đối chiếu',
  })
  assert.deepEqual(buildAdminFlagRpcArgs('c1', 'representation_unclear', 'critical', 'Cần làm rõ'), {
    p_case_id: 'c1',
    p_flag_type: 'representation_unclear',
    p_severity: 'critical',
    p_note: 'Cần làm rõ',
  })
  assert.deepEqual(buildAdminDecisionRpcArgs('c1', 'Ghi chú'), {
    p_case_id: 'c1',
    p_note: 'Ghi chú',
  })
})
