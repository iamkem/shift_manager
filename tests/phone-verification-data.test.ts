import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildPhoneOtpPayload,
  buildPhoneUpdatePayload,
  mapPhoneVerificationUser,
} from '../src/data/phoneVerificationData.ts'

test('builds canonical phone update payload', () => {
  assert.deepEqual(buildPhoneUpdatePayload('0905123456'), {
    phone: '+84905123456',
  })
})

test('builds phone-change OTP payload', () => {
  assert.deepEqual(buildPhoneOtpPayload('+84905123456', '123456'), {
    phone: '+84905123456',
    token: '123456',
    type: 'phone_change',
  })
})

test('rejects invalid phone before SDK use', () => {
  assert.throws(() => buildPhoneUpdatePayload('12345'), /PHONE_INVALID/)
})

test('rejects invalid OTP before SDK use', () => {
  assert.throws(
    () => buildPhoneOtpPayload('+84905123456', '1234'),
    /OTP_INVALID/,
  )
})

test('maps Supabase auth user into phone verification state', () => {
  assert.deepEqual(
    mapPhoneVerificationUser({
      id: 'user-1',
      phone: '+84905123456',
      phone_confirmed_at: '2026-09-10T08:00:00Z',
    }),
    {
      phone: '+84905123456',
      phoneConfirmedAt: '2026-09-10T08:00:00Z',
      verified: true,
    },
  )

  assert.deepEqual(mapPhoneVerificationUser(null), { verified: false })
})
