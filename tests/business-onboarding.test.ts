import assert from 'node:assert/strict'
import test from 'node:test'
import {
  filterBusinessOperatorMemberships,
  getBusinessCapabilities,
  isBusinessInviteExpired,
  isBusinessOperatorRole,
  normalizeManagerInviteEmail,
  validateBusinessCreateInput,
} from '../src/domain/businessOnboarding.ts'

test('create workplace requires all four beta fields', () => {
  assert.equal(validateBusinessCreateInput({
    name: 'Mây Coffee',
    address: '12 Lê Lợi',
    contactName: '',
    contactPhone: '0905000000',
  }), 'BUSINESS_FIELDS_REQUIRED')
})

test('owner can operate and manage team but cannot publish before verification', () => {
  assert.deepEqual(getBusinessCapabilities({ memberRole: 'owner', isVerified: false }), {
    canOperate: true,
    canManageTeam: true,
    canPublish: false,
  })
})

test('manager can operate but cannot manage team', () => {
  assert.deepEqual(getBusinessCapabilities({ memberRole: 'manager', isVerified: true }), {
    canOperate: true,
    canManageTeam: false,
    canPublish: true,
  })
})

test('legacy member is not a beta business operator', () => {
  assert.equal(isBusinessOperatorRole('member'), false)
  assert.equal(getBusinessCapabilities({ memberRole: 'member', isVerified: true }).canOperate, false)
})

test('manager invite email is normalized', () => {
  assert.equal(normalizeManagerInviteEmail('  Manager@Example.COM '), 'manager@example.com')
})

test('legacy member membership is excluded from beta operator workplaces', () => {
  assert.deepEqual(filterBusinessOperatorMemberships([
    { id: 'a', memberRole: 'member' },
    { id: 'b', memberRole: 'manager' },
  ]), [{ id: 'b', memberRole: 'manager' }])
})

test('invite is expired at its exact server deadline', () => {
  assert.equal(
    isBusinessInviteExpired(
      '2026-09-10T10:00:00.000Z',
      Date.parse('2026-09-10T10:00:00.000Z'),
    ),
    true,
  )
})
