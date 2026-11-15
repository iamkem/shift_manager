import type { BusinessCreateValues } from '../domain/businessOnboarding.ts'
import { normalizeManagerInviteEmail } from '../domain/businessOnboarding.ts'
import { getSupabaseClient } from '../lib/supabase.ts'

export interface BusinessIncomingInvite {
  id: string
  businessId: string
  businessName: string
  businessAddress: string
  inviterDisplayName?: string
  expiresAt: string
}

export interface BusinessTeamMember {
  userId: string
  displayName: string
  memberRole: 'owner' | 'manager'
}

export interface BusinessPendingInvite {
  id: string
  invitedEmail: string
  expiresAt: string
  createdAt: string
}

interface BusinessIncomingInviteRow {
  invite_id: string
  business_id: string
  business_name: string
  business_address: string
  inviter_display_name: string | null
  expires_at: string
}

interface BusinessTeamMemberRow {
  user_id: string
  display_name: string
  member_role: 'owner' | 'manager'
}

interface BusinessPendingInviteRow {
  invite_id: string
  invited_email: string
  expires_at: string
  created_at: string
}

function asRows<T>(data: unknown): T[] {
  return Array.isArray(data) ? (data as T[]) : []
}

export function buildCreateBusinessRpcArgs(values: BusinessCreateValues) {
  return {
    p_name: values.name.trim(),
    p_address: values.address.trim(),
    p_contact_name: values.contactName.trim(),
    p_contact_phone: values.contactPhone.trim(),
  }
}

export function buildInviteManagerRpcArgs(businessId: string, email: string) {
  return {
    p_business_id: businessId,
    p_email: normalizeManagerInviteEmail(email),
  }
}

export function buildAcceptInviteRpcArgs(inviteId: string) {
  return { p_invite_id: inviteId }
}

export function mapBusinessIncomingInviteRow(row: BusinessIncomingInviteRow): BusinessIncomingInvite {
  return {
    id: row.invite_id,
    businessId: row.business_id,
    businessName: row.business_name,
    businessAddress: row.business_address,
    inviterDisplayName: row.inviter_display_name ?? undefined,
    expiresAt: row.expires_at,
  }
}

export function mapBusinessTeamMemberRow(row: BusinessTeamMemberRow): BusinessTeamMember {
  return {
    userId: row.user_id,
    displayName: row.display_name,
    memberRole: row.member_role,
  }
}

export function mapBusinessPendingInviteRow(row: BusinessPendingInviteRow): BusinessPendingInvite {
  return {
    id: row.invite_id,
    invitedEmail: row.invited_email,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
  }
}

export async function createBusiness(values: BusinessCreateValues): Promise<string> {
  const { data, error } = await getSupabaseClient().rpc(
    'create_business',
    buildCreateBusinessRpcArgs(values),
  )
  if (error) throw new Error(error.message)
  if (typeof data !== 'string') throw new Error('BUSINESS_CREATE_FAILED')
  return data
}

export async function fetchMyBusinessInvites(): Promise<BusinessIncomingInvite[]> {
  const { data, error } = await getSupabaseClient().rpc('get_my_business_invites')
  if (error) throw new Error(error.message)
  return asRows<BusinessIncomingInviteRow>(data).map(mapBusinessIncomingInviteRow)
}

export async function acceptBusinessInvite(inviteId: string): Promise<string> {
  const { data, error } = await getSupabaseClient().rpc(
    'accept_business_invite',
    buildAcceptInviteRpcArgs(inviteId),
  )
  if (error) throw new Error(error.message)
  if (typeof data !== 'string') throw new Error('BUSINESS_INVITE_ACCEPT_FAILED')
  return data
}

export async function fetchBusinessTeam(businessId: string): Promise<BusinessTeamMember[]> {
  const { data, error } = await getSupabaseClient().rpc('get_business_team', {
    p_business_id: businessId,
  })
  if (error) throw new Error(error.message)
  return asRows<BusinessTeamMemberRow>(data).map(mapBusinessTeamMemberRow)
}

export async function fetchBusinessPendingInvites(businessId: string): Promise<BusinessPendingInvite[]> {
  const { data, error } = await getSupabaseClient().rpc('get_business_pending_invites', {
    p_business_id: businessId,
  })
  if (error) throw new Error(error.message)
  return asRows<BusinessPendingInviteRow>(data).map(mapBusinessPendingInviteRow)
}

export async function inviteBusinessManager(businessId: string, email: string): Promise<string> {
  const { data, error } = await getSupabaseClient().rpc(
    'invite_business_manager',
    buildInviteManagerRpcArgs(businessId, email),
  )
  if (error) throw new Error(error.message)
  if (typeof data !== 'string') throw new Error('BUSINESS_INVITE_CREATE_FAILED')
  return data
}

export async function revokeBusinessInvite(inviteId: string): Promise<void> {
  const { error } = await getSupabaseClient().rpc('revoke_business_invite', {
    p_invite_id: inviteId,
  })
  if (error) throw new Error(error.message)
}

export async function removeBusinessManager(businessId: string, managerUserId: string): Promise<void> {
  const { error } = await getSupabaseClient().rpc('remove_business_manager', {
    p_business_id: businessId,
    p_manager_user_id: managerUserId,
  })
  if (error) throw new Error(error.message)
}

export function getBusinessOnboardingErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)

  if (message.includes('BUSINESS_FIELDS_REQUIRED')) return 'Hãy điền đủ thông tin nơi làm việc.'
  if (message.includes('BUSINESS_ACCOUNT_LIMIT')) {
    return 'Tài khoản này đã có đủ 20 nơi làm việc. Hãy dùng một nơi làm việc hiện có, hoặc liên hệ ShiftHuế nếu bạn cần thêm.'
  }
  if (message.includes('ADDITIONAL_BUSINESS_PHONE_REQUIRED')) {
    return 'Bạn đã có một nơi làm việc. Hãy xác thực số điện thoại trong Tài khoản trước khi tạo thêm.'
  }
  if (message.includes('BUSINESS_CREATION_RATE_LIMIT')) {
    return 'Bạn vừa tạo nhiều nơi làm việc liên tiếp. Hãy thử lại sau.'
  }
  if (message.includes('BUSINESS_OWNER_REQUIRED')) return 'Chỉ Chủ nơi làm việc mới có thể quản lý đội ngũ.'
  if (message.includes('INVITE_EMAIL_REQUIRED')) return 'Hãy nhập email người quản lý.'
  if (message.includes('BUSINESS_INVITE_RATE_LIMIT')) return 'Bạn đã gửi nhiều lời mời. Hãy thử lại sau hoặc xử lý các lời mời đang chờ.'
  if (message.includes('INVITE_SELF_NOT_ALLOWED')) return 'Bạn không cần tự mời chính mình.'
  if (message.includes('BUSINESS_MEMBER_ALREADY_EXISTS')) return 'Người này đã có quyền quản lý nơi làm việc.'
  if (message.includes('BUSINESS_INVITE_ALREADY_PENDING')) return 'Email này đã có lời mời đang chờ.'
  if (message.includes('BUSINESS_INVITE_EXPIRED')) return 'Lời mời đã hết hạn. Hãy nhờ Chủ nơi làm việc gửi lại.'
  if (message.includes('BUSINESS_INVITE_EMAIL_MISMATCH')) return 'Lời mời này không dành cho tài khoản đang đăng nhập.'
  if (message.includes('BUSINESS_INVITE_NOT_PENDING')) return 'Lời mời này không còn chờ xử lý.'
  if (message.includes('BUSINESS_INVITE_NOT_FOUND')) return 'Không tìm thấy lời mời này.'
  if (message.includes('BUSINESS_MANAGER_NOT_FOUND')) return 'Không tìm thấy Manager này trong nơi làm việc.'
  if (message.includes('AUTH_REQUIRED')) return 'Bạn cần đăng nhập để quản lý nơi làm việc.'

  return 'Chưa thể xử lý lúc này. Vui lòng thử lại.'
}
