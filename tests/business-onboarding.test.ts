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

test('active unverified owner can operate manage team and publish', () => {
  assert.deepEqual(getBusinessCapabilities({ memberRole: 'owner', marketplaceStatus: 'active' }), {
    canOperate: true,
    canManageTeam: true,
    canPublish: true,
  })
})

test('manager can operate and publish but cannot manage team', () => {
  assert.deepEqual(getBusinessCapabilities({ memberRole: 'manager', marketplaceStatus: 'active' }), {
    canOperate: true,
    canManageTeam: false,
    canPublish: true,
  })
})

test('pending review cannot publish while operator access remains available', () => {
  assert.deepEqual(getBusinessCapabilities({ memberRole: 'owner', marketplaceStatus: 'pending_review' }), {
    canOperate: true,
    canManageTeam: true,
    canPublish: false,
  })
})

test('restricted workplace cannot publish while operator access remains available', () => {
  assert.deepEqual(getBusinessCapabilities({ memberRole: 'owner', marketplaceStatus: 'restricted' }), {
    canOperate: true,
    canManageTeam: true,
    canPublish: false,
  })
})

test('legacy member is not a beta business operator', () => {
  assert.equal(isBusinessOperatorRole('member'), false)
  assert.equal(getBusinessCapabilities({ memberRole: 'member', marketplaceStatus: 'active' }).canOperate, false)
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
