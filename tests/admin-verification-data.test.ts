import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getAdminMfaGateMode,
  getAdminVerificationErrorMessage,
  mapAdminContextRow,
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
