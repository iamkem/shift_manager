import { isPublishableMarketplaceStatus, type WorkplaceMarketplaceStatus } from './workplace.ts'

export type BusinessMemberRole = 'owner' | 'manager' | 'member'
export type BusinessOperatorRole = 'owner' | 'manager'

export interface BusinessCreateValues {
  name: string
  address: string
  contactName: string
  contactPhone: string
}

export interface BusinessCapabilities {
  canOperate: boolean
  canManageTeam: boolean
  canPublish: boolean
}

export function isBusinessOperatorRole(role: string): role is BusinessOperatorRole {
  return role === 'owner' || role === 'manager'
}

export function filterBusinessOperatorMemberships<T extends { memberRole: string }>(items: T[]): T[] {
  return items.filter((item) => isBusinessOperatorRole(item.memberRole))
}

export function getBusinessCapabilities({
  memberRole,
  marketplaceStatus,
}: {
  memberRole: string
  marketplaceStatus: WorkplaceMarketplaceStatus
}): BusinessCapabilities {
  const canOperate = isBusinessOperatorRole(memberRole)

  return {
    canOperate,
    canManageTeam: memberRole === 'owner',
    canPublish: canOperate && isPublishableMarketplaceStatus(marketplaceStatus),
  }
}

export function validateBusinessCreateInput(values: BusinessCreateValues): string | null {
  if (
    !values.name.trim()
    || !values.address.trim()
    || !values.contactName.trim()
    || !values.contactPhone.trim()
  ) {
    return 'BUSINESS_FIELDS_REQUIRED'
  }

  return null
}

export function normalizeManagerInviteEmail(email: string): string {
  return email.trim().toLowerCase()
}

export function isBusinessInviteExpired(expiresAt: string, nowMs = Date.now()): boolean {
  return Date.parse(expiresAt) <= nowMs
}
