import type { BusinessVerificationStatus } from './businessVerification.ts'

export type WorkplaceCategory = 'cafe' | 'restaurant' | 'retail' | 'event' | 'hospitality' | 'other'
export type WorkplaceMarketplaceStatus = 'active' | 'restricted' | 'pending_review'

export function isPublishableMarketplaceStatus(status: string | null | undefined) {
  return status === 'active'
}
export type WorkplaceTrustPresentation = 'unverified' | 'pending' | 'verified'
export type WorkplaceMediaKind = 'avatar' | 'cover' | 'gallery'

export interface WorkplaceMedia {
  id: string
  kind: WorkplaceMediaKind
  storagePath: string
  sortOrder: number
}

export interface WorkplaceLocation {
  address: string
  latitude: number | null
  longitude: number | null
}

export interface WorkplaceProfileValues extends WorkplaceLocation {
  name: string
  category: WorkplaceCategory | ''
  description: string
  facebookUrl: string
  websiteUrl: string
}

export function getWorkplaceTrustPresentation(
  status: BusinessVerificationStatus | null,
): WorkplaceTrustPresentation {
  if (status === 'verified') return 'verified'
  if (status === 'pending' || status === 'under_review' || status === 'needs_info') return 'pending'
  return 'unverified'
}

function isOptionalHttpUrl(value: string) {
  if (!value.trim()) return true

  try {
    const url = new URL(value.trim())
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

export function validateWorkplaceProfile(values: WorkplaceProfileValues): string | null {
  if (!values.name.trim()) return 'WORKPLACE_NAME_REQUIRED'
  if (!values.address.trim()) return 'WORKPLACE_ADDRESS_REQUIRED'
  if ((values.latitude === null) !== (values.longitude === null)) return 'WORKPLACE_LOCATION_INCOMPLETE'
  if (values.latitude !== null && (values.latitude < -90 || values.latitude > 90)) {
    return 'WORKPLACE_LOCATION_INVALID'
  }
  if (values.longitude !== null && (values.longitude < -180 || values.longitude > 180)) {
    return 'WORKPLACE_LOCATION_INVALID'
  }
  if (!isOptionalHttpUrl(values.facebookUrl) || !isOptionalHttpUrl(values.websiteUrl)) {
    return 'WORKPLACE_URL_INVALID'
  }

  return null
}
