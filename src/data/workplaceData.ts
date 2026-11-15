import type { Business } from '../domain/models.ts'
import type { BusinessVerificationStatus } from '../domain/businessVerification.ts'
import {
  getWorkplaceTrustPresentation,
  type WorkplaceCategory,
  type WorkplaceMarketplaceStatus,
  type WorkplaceMedia,
  type WorkplaceProfileValues,
} from '../domain/workplace.ts'
import { isVisibleOnPublicFeed } from '../domain/shiftVisibility.ts'
import { getSupabaseClient } from '../lib/supabase.ts'
import { prepareMarketplaceImage } from '../lib/marketplaceMedia.ts'
import { mapOpenShiftRow, type OpenShiftRow, type ShiftFeedItem } from './supabaseData.ts'

export interface PublicWorkplaceRow {
  business_id: string
  business_name: string
  category: WorkplaceCategory | null
  business_description: string | null
  business_address: string
  latitude: number | null
  longitude: number | null
  facebook_url: string | null
  website_url: string | null
  marketplace_status: WorkplaceMarketplaceStatus
  business_verified: boolean
  verification_status: BusinessVerificationStatus | null
  created_at: string
  avatar_path: string | null
  cover_path: string | null
  gallery: unknown
}

export interface WorkplaceProfileData {
  business: Business
  avatarMedia?: WorkplaceMedia
  coverMedia?: WorkplaceMedia
  gallery: WorkplaceMedia[]
  createdAt: string
}

interface OperatorWorkplaceRow extends PublicWorkplaceRow {
  avatar_id: string | null
  cover_id: string | null
}

interface PreparedWorkplaceMediaRow {
  media_id: string
  storage_path: string
}

function asRows<T>(data: unknown): T[] {
  return Array.isArray(data) ? (data as T[]) : []
}

function mapGallery(value: unknown): WorkplaceMedia[] {
  if (!Array.isArray(value)) return []

  return value.flatMap((item): WorkplaceMedia[] => {
    if (!item || typeof item !== 'object') return []
    const row = item as Record<string, unknown>
    if (
      typeof row.id !== 'string'
      || row.kind !== 'gallery'
      || typeof row.storage_path !== 'string'
    ) {
      return []
    }

    return [{
      id: row.id,
      kind: 'gallery',
      storagePath: row.storage_path,
      sortOrder: typeof row.sort_order === 'number' ? row.sort_order : 0,
    }]
  })
}

function resolveTrustPresentation(row: Pick<PublicWorkplaceRow, 'business_verified' | 'verification_status'>) {
  if (row.verification_status) return getWorkplaceTrustPresentation(row.verification_status)
  return row.business_verified ? 'verified' : 'unverified'
}

export function mapPublicWorkplaceRow(row: PublicWorkplaceRow): WorkplaceProfileData {
  return {
    business: {
      id: row.business_id,
      name: row.business_name,
      isVerified: row.business_verified,
      address: row.business_address,
      contactName: '',
      contactPhone: '',
      category: row.category ?? undefined,
      shortDescription: row.business_description ?? undefined,
      latitude: row.latitude ?? undefined,
      longitude: row.longitude ?? undefined,
      facebookUrl: row.facebook_url ?? undefined,
      websiteUrl: row.website_url ?? undefined,
      marketplaceStatus: row.marketplace_status,
      trustPresentation: resolveTrustPresentation(row),
      avatarPath: row.avatar_path ?? undefined,
      coverPath: row.cover_path ?? undefined,
    },
    gallery: mapGallery(row.gallery),
    createdAt: row.created_at,
  }
}

export async function fetchPublicWorkplace(businessId: string) {
  const { data, error } = await getSupabaseClient().rpc('get_public_workplace', {
    p_business_id: businessId,
  })
  if (error) throw new Error(error.message)

  const row = asRows<PublicWorkplaceRow>(data)[0]
  return row ? mapPublicWorkplaceRow(row) : null
}

export async function fetchPublicWorkplaceOpenShifts(businessId: string): Promise<ShiftFeedItem[]> {
  const { data, error } = await getSupabaseClient().rpc('get_public_workplace_open_shifts', {
    p_business_id: businessId,
  })
  if (error) throw new Error(error.message)
  return asRows<OpenShiftRow>(data)
    .map(mapOpenShiftRow)
    .filter((item) => isVisibleOnPublicFeed(item.shift))
}

export function mapOperatorWorkplaceRow(row: OperatorWorkplaceRow): WorkplaceProfileData {
  const mapped = mapPublicWorkplaceRow(row)
  return {
    ...mapped,
    avatarMedia: row.avatar_id && row.avatar_path
      ? { id: row.avatar_id, kind: 'avatar', storagePath: row.avatar_path, sortOrder: 0 }
      : undefined,
    coverMedia: row.cover_id && row.cover_path
      ? { id: row.cover_id, kind: 'cover', storagePath: row.cover_path, sortOrder: 0 }
      : undefined,
  }
}

export async function fetchBusinessWorkplaceProfile(businessId: string) {
  const { data, error } = await getSupabaseClient().rpc('get_business_workplace_profile', {
    p_business_id: businessId,
  })
  if (error) throw new Error(error.message)

  const row = asRows<OperatorWorkplaceRow>(data)[0]
  return row ? mapOperatorWorkplaceRow(row) : null
}

export async function saveBusinessWorkplaceProfile(
  businessId: string,
  values: WorkplaceProfileValues,
) {
  const { error } = await getSupabaseClient().rpc('save_business_workplace_profile', {
    p_business_id: businessId,
    p_name: values.name.trim(),
    p_category: values.category || null,
    p_description: values.description.trim() || null,
    p_address: values.address.trim(),
    p_latitude: values.latitude,
    p_longitude: values.longitude,
    p_facebook_url: values.facebookUrl.trim() || null,
    p_website_url: values.websiteUrl.trim() || null,
  })
  if (error) throw new Error(error.message)
}

async function prepareWorkplaceMediaUpload(
  businessId: string,
  kind: WorkplaceMedia['kind'],
) {
  const { data, error } = await getSupabaseClient().rpc('prepare_workplace_media_upload', {
    p_business_id: businessId,
    p_kind: kind,
    p_extension: 'webp',
  })
  if (error) throw new Error(error.message)

  const row = asRows<PreparedWorkplaceMediaRow>(data)[0]
  if (!row?.media_id || !row.storage_path) throw new Error('WORKPLACE_MEDIA_PREPARE_FAILED')
  return { mediaId: row.media_id, storagePath: row.storage_path }
}

async function finalizeWorkplaceMediaUpload(mediaId: string) {
  const { data, error } = await getSupabaseClient().rpc('finalize_workplace_media_upload', {
    p_media_id: mediaId,
  })
  if (error) throw new Error(error.message)
  return Array.isArray(data) ? data.filter((item): item is string => typeof item === 'string') : []
}

async function abortWorkplaceMediaUpload(mediaId: string) {
  const { error } = await getSupabaseClient().rpc('abort_workplace_media_upload', {
    p_media_id: mediaId,
  })
  if (error) throw new Error(error.message)
}

export async function uploadWorkplaceMedia(
  businessId: string,
  kind: WorkplaceMedia['kind'],
  rawFile: File,
) {
  const prepared = await prepareWorkplaceMediaUpload(businessId, kind)
  const storage = getSupabaseClient().storage.from('marketplace-media')
  let objectUploaded = false
  let finalized = false

  try {
    const file = await prepareMarketplaceImage(rawFile)
    const { error: uploadError } = await storage.upload(prepared.storagePath, file, {
      contentType: 'image/webp',
      upsert: false,
    })
    if (uploadError) throw new Error(uploadError.message)
    objectUploaded = true

    const replacedPaths = await finalizeWorkplaceMediaUpload(prepared.mediaId)
    finalized = true
    if (replacedPaths.length > 0) {
      const { error: cleanupError } = await storage.remove(replacedPaths)
      if (cleanupError) throw new Error('WORKPLACE_MEDIA_CLEANUP_FAILED')
    }

    return prepared.mediaId
  } catch (error) {
    if (!finalized) {
      await abortWorkplaceMediaUpload(prepared.mediaId).catch(() => undefined)
      if (objectUploaded) {
        await storage.remove([prepared.storagePath]).catch(() => undefined)
      }
    }
    throw error
  }
}

export async function removeWorkplaceMedia(mediaId: string) {
  const { data, error } = await getSupabaseClient().rpc('remove_workplace_media', {
    p_media_id: mediaId,
  })
  if (error) throw new Error(error.message)
  if (typeof data !== 'string' || !data) throw new Error('WORKPLACE_MEDIA_REMOVE_FAILED')

  const { error: removeError } = await getSupabaseClient().storage.from('marketplace-media').remove([data])
  if (removeError) throw new Error('WORKPLACE_MEDIA_CLEANUP_FAILED')
}

export function getWorkplaceProfileErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : String(error)

  if (message.includes('BUSINESS_ACCESS_DENIED')) return 'Bạn không có quyền chỉnh thông tin nơi làm việc này.'
  if (message.includes('WORKPLACE_NAME_REQUIRED')) return 'Nhập tên nơi làm việc.'
  if (message.includes('WORKPLACE_ADDRESS_REQUIRED')) return 'Nhập địa chỉ nơi làm việc.'
  if (message.includes('WORKPLACE_LOCATION_INCOMPLETE') || message.includes('WORKPLACE_LOCATION_INVALID')) {
    return 'Vị trí trên bản đồ chưa hợp lệ. Hãy chọn lại vị trí.'
  }
  if (message.includes('WORKPLACE_URL_INVALID')) return 'Liên kết Facebook hoặc website chưa đúng.'
  if (message.includes('WORKPLACE_MEDIA_GALLERY_LIMIT')) return 'Nơi làm việc đã có đủ 6 ảnh không gian.'
  if (message.includes('MEDIA_UPLOAD_RATE_LIMIT')) return 'Bạn vừa tải nhiều ảnh liên tiếp. Hãy chờ một chút rồi thử lại.'
  if (message.includes('MARKETPLACE_IMAGE_TYPE_INVALID')) return 'Chọn ảnh JPG, PNG hoặc WebP.'
  if (message.includes('MARKETPLACE_IMAGE_TOO_LARGE')) return 'Ảnh quá lớn. Hãy chọn ảnh dưới 12 MB.'
  if (message.includes('WORKPLACE_MEDIA_CLEANUP_FAILED')) {
    return 'Ảnh đã được cập nhật nhưng chưa dọn được tệp cũ. Vui lòng thử lại sau.'
  }
  if (message.includes('AUTH_REQUIRED')) return 'Bạn cần đăng nhập để chỉnh nơi làm việc.'

  return 'Chưa lưu được thông tin nơi làm việc. Vui lòng thử lại.'
}
