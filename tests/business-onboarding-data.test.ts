import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildAcceptInviteRpcArgs,
  buildCreateBusinessRpcArgs,
  buildInviteManagerRpcArgs,
  getBusinessOnboardingErrorMessage,
  mapBusinessIncomingInviteRow,
  mapBusinessPendingInviteRow,
  mapBusinessTeamMemberRow,
} from '../src/data/businessOnboardingData.ts'

test('create business payload contains no owner or verification fields', () => {
  assert.deepEqual(buildCreateBusinessRpcArgs({
    name: ' Mây Coffee ',
    address: ' 12 Lê Lợi ',
    contactName: ' Kem ',
    contactPhone: ' 0905000000 ',
  }), {
    p_name: 'Mây Coffee',
    p_address: '12 Lê Lợi',
    p_contact_name: 'Kem',
    p_contact_phone: '0905000000',
  })
})

test('manager invite payload cannot submit role or inviter identity', () => {
  assert.deepEqual(buildInviteManagerRpcArgs('business-1', ' Manager@Example.com '), {
    p_business_id: 'business-1',
    p_email: 'manager@example.com',
  })
})

test('accept invite payload contains invite id only', () => {
  assert.deepEqual(buildAcceptInviteRpcArgs('invite-1'), { p_invite_id: 'invite-1' })
})

test('maps onboarding rows into narrow UI models', () => {
  assert.deepEqual(mapBusinessIncomingInviteRow({
    invite_id: 'invite-1',
    business_id: 'business-1',
    business_name: 'Mây Coffee',
    business_address: '12 Lê Lợi',
    inviter_display_name: 'Kem',
    expires_at: '2026-09-16T10:00:00.000Z',
  }), {
    id: 'invite-1',
    businessId: 'business-1',
    businessName: 'Mây Coffee',
    businessAddress: '12 Lê Lợi',
    inviterDisplayName: 'Kem',
    expiresAt: '2026-09-16T10:00:00.000Z',
  })

  assert.deepEqual(mapBusinessTeamMemberRow({
    user_id: 'user-1',
    display_name: 'Kem',
    member_role: 'owner',
  }), {
    userId: 'user-1',
    displayName: 'Kem',
    memberRole: 'owner',
  })

  assert.deepEqual(mapBusinessPendingInviteRow({
    invite_id: 'invite-2',
    invited_email: 'manager@example.com',
    expires_at: '2026-09-16T10:00:00.000Z',
    created_at: '2026-09-09T10:00:00.000Z',
  }), {
    id: 'invite-2',
    invitedEmail: 'manager@example.com',
    expiresAt: '2026-09-16T10:00:00.000Z',
    createdAt: '2026-09-09T10:00:00.000Z',
  })
})

test('maps business onboarding errors into concise Vietnamese', () => {
  const cases: Array<[string, string]> = [
    ['BUSINESS_FIELDS_REQUIRED', 'Hãy điền đủ thông tin nơi làm việc.'],
    ['BUSINESS_ACCOUNT_LIMIT', 'Tài khoản này đã có đủ 20 nơi làm việc. Hãy dùng một nơi làm việc hiện có, hoặc liên hệ ShiftHuế nếu bạn cần thêm.'],
    ['BUSINESS_OWNER_REQUIRED', 'Chỉ Chủ nơi làm việc mới có thể quản lý đội ngũ.'],
    ['INVITE_EMAIL_REQUIRED', 'Hãy nhập email người quản lý.'],
    ['INVITE_SELF_NOT_ALLOWED', 'Bạn không cần tự mời chính mình.'],
    ['BUSINESS_INVITE_RATE_LIMIT', 'Bạn đã gửi nhiều lời mời. Hãy thử lại sau hoặc xử lý các lời mời đang chờ.'],
    ['BUSINESS_MEMBER_ALREADY_EXISTS', 'Người này đã có quyền quản lý nơi làm việc.'],
    ['BUSINESS_INVITE_ALREADY_PENDING', 'Email này đã có lời mời đang chờ.'],
    ['BUSINESS_INVITE_EXPIRED', 'Lời mời đã hết hạn. Hãy nhờ Chủ nơi làm việc gửi lại.'],
    ['BUSINESS_INVITE_EMAIL_MISMATCH', 'Lời mời này không dành cho tài khoản đang đăng nhập.'],
    ['BUSINESS_INVITE_NOT_PENDING', 'Lời mời này không còn chờ xử lý.'],
    ['BUSINESS_MANAGER_NOT_FOUND', 'Không tìm thấy Manager này trong nơi làm việc.'],
    ['AUTH_REQUIRED', 'Bạn cần đăng nhập để quản lý nơi làm việc.'],
  ]

  for (const [code, expected] of cases) {
    assert.equal(getBusinessOnboardingErrorMessage(new Error(code)), expected)
  }
})
