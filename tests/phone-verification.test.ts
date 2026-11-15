import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getPhoneRequiredActionLabel,
  getPhoneVerificationErrorMessage,
  getPhoneVerificationStepCopy,
  isPhoneVerificationRequiredError,
  isPhoneVerified,
  getVietnamMobilePhoneWarning,
  normalizeVietnamPhone,
  validateOtpToken,
} from '../src/domain/phoneVerification.ts'

test('normalizes common Vietnam mobile input to E.164', () => {
  assert.equal(normalizeVietnamPhone('0905 123 456'), '+84905123456')
  assert.equal(normalizeVietnamPhone('+84 905 123 456'), '+84905123456')
  assert.equal(normalizeVietnamPhone('84-905-123-456'), '+84905123456')
})

test('warns on contact phones that are not Vietnamese mobile numbers without blocking them', () => {
  assert.equal(getVietnamMobilePhoneWarning(''), null)
  assert.equal(getVietnamMobilePhoneWarning('  0905 123 456  '), null)
  assert.equal(getVietnamMobilePhoneWarning('+84 905 123 456'), null)
  assert.equal(getVietnamMobilePhoneWarning('028 123 4567'), 'Số này chưa đúng định dạng di động Việt Nam. Hãy dùng 10 số bắt đầu bằng 03, 05, 07, 08 hoặc 09. Bạn vẫn có thể tiếp tục.')
  assert.equal(getVietnamMobilePhoneWarning('12345'), 'Số này chưa đúng định dạng di động Việt Nam. Hãy dùng 10 số bắt đầu bằng 03, 05, 07, 08 hoặc 09. Bạn vẫn có thể tiếp tục.')
})

test('rejects malformed phone input', () => {
  assert.equal(normalizeVietnamPhone(''), null)
  assert.equal(normalizeVietnamPhone('12345'), null)
  assert.equal(normalizeVietnamPhone('+12025550123'), null)
})

test('phone is verified only when both phone and confirmation time exist', () => {
  assert.equal(isPhoneVerified(null), false)
  assert.equal(isPhoneVerified({ phone: '+84905123456' }), false)
  assert.equal(
    isPhoneVerified({ phone: '+84905123456', phoneConfirmedAt: '2026-09-09T10:00:00Z' }),
    true,
  )
})

test('OTP token must contain six digits', () => {
  assert.equal(validateOtpToken('123456'), null)
  assert.equal(validateOtpToken('12 34'), 'OTP_INVALID')
})

test('maps duplicate phone errors without exposing account ownership', () => {
  assert.equal(
    getPhoneVerificationErrorMessage(new Error('User already registered')),
    'Số điện thoại này chưa thể dùng. Hãy thử số khác hoặc liên hệ ShiftHuế.',
  )
})

test('maps rate-limit and expired OTP errors into concise Vietnamese', () => {
  assert.equal(
    getPhoneVerificationErrorMessage(new Error('SMS rate limit exceeded')),
    'Bạn vừa yêu cầu mã. Hãy đợi một chút rồi thử lại.',
  )
  assert.equal(
    getPhoneVerificationErrorMessage(new Error('Token has expired')),
    'Mã xác minh đã hết hạn. Hãy yêu cầu mã mới.',
  )
})

test('phone verification step copy reflects the gated action', () => {
  assert.equal(
    getPhoneVerificationStepCopy('phone', 'đặt ca').title,
    'Xác minh số điện thoại để đặt ca',
  )
  assert.equal(getPhoneVerificationStepCopy('otp').title, 'Nhập mã 6 số')
})

test('phone-gated actions expose concise Vietnamese labels', () => {
  assert.equal(getPhoneRequiredActionLabel({ kind: 'book_shift', shiftId: 's1' }), 'đặt ca')
  assert.equal(getPhoneRequiredActionLabel({ kind: 'verify_phone' }), 'tăng độ tin cậy')
  assert.equal(
    getPhoneRequiredActionLabel({ kind: 'open_business_verification', businessId: 'b1' }),
    'xác minh nơi làm việc',
  )
  assert.equal(
    getPhoneRequiredActionLabel({ kind: 'accept_business_invite', inviteId: 'i1' }),
    'nhận quyền quản lý',
  )
})

test('detects the stable backend phone verification gate error', () => {
  assert.equal(isPhoneVerificationRequiredError(new Error('PHONE_VERIFICATION_REQUIRED')), true)
  assert.equal(isPhoneVerificationRequiredError(new Error('AUTH_REQUIRED')), false)
})
