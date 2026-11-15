import assert from 'node:assert/strict'
import test from 'node:test'
import {
  canOwnerSubmitVerification,
  getBusinessVerificationPrimaryAction,
  getBusinessVerificationStatusPresentation,
  getVerificationEvidenceKindPresentation,
  validateBusinessVerificationForm,
  type BusinessVerificationFormValues,
} from '../src/domain/businessVerification.ts'

const validValues: BusinessVerificationFormValues = {
  legalName: 'Công ty TNHH Mây Huế',
  organizationType: 'company',
  registrationId: '3300000000',
  operatingAddress: '12 Lê Lợi, Huế',
  googleMapsUrl: 'https://maps.example.com/may-hue',
  websiteUrl: '',
  facebookUrl: '',
  representativeRelationship: 'owner',
  authorityProofMethods: ['registered_owner'],
  explanation: '',
  evidenceIds: [],
}

test('accepts a valid business verification form', () => {
  assert.equal(validateBusinessVerificationForm(validValues), null)
})

test('requires legal name and operating address', () => {
  assert.equal(
    validateBusinessVerificationForm({ ...validValues, legalName: '' }),
    'VERIFICATION_LEGAL_NAME_REQUIRED',
  )
  assert.equal(
    validateBusinessVerificationForm({ ...validValues, operatingAddress: '' }),
    'VERIFICATION_ADDRESS_REQUIRED',
  )
})

test('requires organization type, representative relationship and authority proof', () => {
  assert.equal(
    validateBusinessVerificationForm({ ...validValues, organizationType: '' as never }),
    'VERIFICATION_ORGANIZATION_TYPE_REQUIRED',
  )
  assert.equal(
    validateBusinessVerificationForm({ ...validValues, representativeRelationship: '' as never }),
    'VERIFICATION_REPRESENTATIVE_REQUIRED',
  )
  assert.equal(
    validateBusinessVerificationForm({ ...validValues, authorityProofMethods: [] }),
    'VERIFICATION_AUTHORITY_PROOF_REQUIRED',
  )
})

test('owner can submit only in editable verification states', () => {
  assert.equal(canOwnerSubmitVerification('draft'), true)
  assert.equal(canOwnerSubmitVerification('needs_info'), true)
  assert.equal(canOwnerSubmitVerification('rejected'), true)
  assert.equal(canOwnerSubmitVerification('pending'), false)
  assert.equal(canOwnerSubmitVerification('verified'), false)
  assert.equal(canOwnerSubmitVerification('under_review'), false)
  assert.equal(canOwnerSubmitVerification('revoked'), false)
})

test('verification status copy is concise and user-facing', () => {
  assert.deepEqual(getBusinessVerificationStatusPresentation('draft'), {
    label: 'Chưa gửi',
    description: 'Gửi thông tin để ShiftHuế kiểm tra nơi làm việc.',
  })
  assert.equal(getBusinessVerificationStatusPresentation('pending').label, 'Chờ kiểm tra')
  assert.equal(getBusinessVerificationStatusPresentation('needs_info').label, 'Cần bổ sung')
  assert.equal(getBusinessVerificationStatusPresentation('verified').label, 'Đã xác minh')
  assert.equal(getBusinessVerificationStatusPresentation('under_review').label, 'Đang xem xét')
  assert.equal(getBusinessVerificationStatusPresentation('revoked').label, 'Đã thu hồi')
  assert.equal(getBusinessVerificationStatusPresentation('rejected').label, 'Chưa được xác minh')
})

test('identity evidence warns that it is only requested when ShiftHuế asks', () => {
  assert.deepEqual(getVerificationEvidenceKindPresentation('identity'), {
    label: 'Giấy tờ xác nhận danh tính',
    description: 'Chỉ gửi khi ShiftHuế yêu cầu bổ sung cho hồ sơ này.',
  })
})

test('owner verification CTA follows editable case state', () => {
  assert.equal(getBusinessVerificationPrimaryAction('draft'), 'Xác minh nơi làm việc')
  assert.equal(getBusinessVerificationPrimaryAction('needs_info'), 'Bổ sung thông tin')
  assert.equal(getBusinessVerificationPrimaryAction('rejected'), 'Gửi lại yêu cầu')
  assert.equal(getBusinessVerificationPrimaryAction('pending'), null)
  assert.equal(getBusinessVerificationPrimaryAction('verified'), null)
  assert.equal(getBusinessVerificationPrimaryAction('under_review'), null)
  assert.equal(getBusinessVerificationPrimaryAction('revoked'), null)
})
