import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getPhoneVerificationErrorMessage,
  getPhoneVerificationStepCopy,
  isPhoneVerified,
  normalizeVietnamPhone,
  validateOtpToken,
} from '../src/domain/phoneVerification.ts'

test('normalizes common Vietnam mobile input to E.164', () => {
  assert.equal(normalizeVietnamPhone('0905 123 456'), '+84905123456')
  assert.equal(normalizeVietnamPhone('+84 905 123 456'), '+84905123456')
  assert.equal(normalizeVietnamPhone('84-905-123-456'), '+84905123456')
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
    'Bạn vừa yêu cầu mã xác thực. Hãy đợi một chút rồi thử lại.',
  )
  assert.equal(
    getPhoneVerificationErrorMessage(new Error('Token has expired')),
    'Mã xác thực đã hết hạn. Hãy yêu cầu mã mới.',
  )
})

test('phone verification step copy reflects the gated action', () => {
  assert.equal(
    getPhoneVerificationStepCopy('phone', 'đặt ca').title,
    'Xác thực số điện thoại để đặt ca',
  )
  assert.equal(getPhoneVerificationStepCopy('otp').title, 'Nhập mã xác thực')
})
