import type {
  BookingStatus,
  Business,
  JobType,
  Shift,
  ShiftBooking,
  ShiftStatus,
} from '../domain/models.ts'
import type { ShiftMutationInput } from '../domain/businessShiftForm.ts'
import type { BusinessMemberRole } from '../domain/businessOnboarding.ts'
import type { ReviewSentiment } from '../domain/trust.ts'
import type { BusinessVerificationStatus } from '../domain/businessVerification.ts'
import {
  getWorkplaceTrustPresentation,
  type WorkplaceCategory,
  type WorkplaceMarketplaceStatus,
} from '../domain/workplace.ts'
import { getSupabaseClient } from '../lib/supabase.ts'
import { prepareMarketplaceImage } from '../lib/marketplaceMedia.ts'
import { createWorkerAvatarSignedUrl } from './workerProfileData.ts'

export interface BusinessMembershipRow {
  business_id: string
  business_name: string
  business_verified: boolean
  business_address: string
  member_role: BusinessMemberRole
  business_category?: WorkplaceCategory | null
  business_description?: string | null
  latitude?: number | null
  longitude?: number | null
  facebook_url?: string | null
  website_url?: string | null
  marketplace_status?: WorkplaceMarketplaceStatus | null
  verification_status?: BusinessVerificationStatus | null
  avatar_path?: string | null
  cover_path?: string | null
}

export interface BusinessShiftRow {
  shift_id: string
  business_id: string
  job_type: JobType
  title: string
  description: string
  starts_at: string
  ends_at: string
  slots_total: number
  pay_amount_vnd: number
  shift_address: string
  shift_latitude?: number | null
  shift_longitude?: number | null
  shift_location_note?: string | null
  shift_image_path?: string | null
  requirements: string[]
  benefits: string[]
  status: ShiftStatus
  business_name?: string
  business_verified?: boolean
  business_address?: string
  business_category?: WorkplaceCategory | null
  business_verification_status?: BusinessVerificationStatus | null
  business_avatar_path?: string | null
  business_cover_path?: string | null
  business_marketplace_status?: WorkplaceMarketplaceStatus | null
  booked_workers: number
  completed_workers: number
  pending_completion_workers: number
}

export interface BusinessRosterRow {
  booking_id: string
  booking_status: BookingStatus
  booked_at: string
  confirmed_at: string | null
  checked_in_at: string | null
  checked_out_at: string | null
  worker_id: string
  worker_display_name: string
  worker_avatar_path?: string | null
  worker_completed_shifts: number
  worker_school: string | null
  worker_recent_late_cancellations: number
  worker_recent_no_shows: number
  worker_phone_verified: boolean
  review_sentiment?: ReviewSentiment | null
  review_tags?: string[] | null
  review_comment?: string | null
  review_created_at?: string | null
  has_report?: boolean
}

export interface BusinessMembership {
  business: Business
  memberRole: BusinessMemberRole
}

export interface BusinessShiftSummary {
  shift: Shift
  bookedWorkers: number
  completedWorkers: number
  pendingCompletionWorkers: number
}

export interface BusinessRosterWorker {
  id: string
  displayName: string
  avatarPath?: string
  avatarUrl?: string
  completedShifts: number
  recentLateCancellations: number
  recentNoShows: number
  phoneVerified: boolean
  school?: string
}

export interface BusinessRosterItem {
  booking: ShiftBooking
  worker: BusinessRosterWorker
}

export function mapBusinessMembershipRow(row: BusinessMembershipRow): BusinessMembership {
  const trustPresentation = row.verification_status
    ? getWorkplaceTrustPresentation(row.verification_status)
    : row.business_verified
      ? 'verified'
      : 'unverified'

  return {
    business: {
      id: row.business_id,
      name: row.business_name,
      isVerified: row.business_verified,
      address: row.business_address,
      contactName: '',
      contactPhone: '',
      category: row.business_category ?? undefined,
      shortDescription: row.business_description ?? undefined,
      latitude: row.latitude ?? undefined,
      longitude: row.longitude ?? undefined,
      facebookUrl: row.facebook_url ?? undefined,
      websiteUrl: row.website_url ?? undefined,
      marketplaceStatus: row.marketplace_status ?? undefined,
      trustPresentation,
      avatarPath: row.avatar_path ?? undefined,
      coverPath: row.cover_path ?? undefined,
    },
    memberRole: row.member_role,
  }
}

export function mapBusinessShiftRow(row: BusinessShiftRow): BusinessShiftSummary {
  return {
    shift: {
      id: row.shift_id,
      businessId: row.business_id,
      jobType: row.job_type,
      title: row.title,
      description: row.description,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      slotsTotal: row.slots_total,
      payAmountVnd: row.pay_amount_vnd,
      address: row.shift_address,
      latitude: row.shift_latitude ?? undefined,
      longitude: row.shift_longitude ?? undefined,
      locationNote: row.shift_location_note ?? undefined,
      imagePath: row.shift_image_path ?? undefined,
      requirements: row.requirements ?? [],
      benefits: row.benefits ?? [],
      status: row.status,
    },
    bookedWorkers: Math.max(row.booked_workers, 0),
    completedWorkers: Math.max(row.completed_workers, 0),
    pendingCompletionWorkers: Math.max(row.pending_completion_workers, 0),
  }
}

export function mapBusinessRosterRow(row: BusinessRosterRow): BusinessRosterItem {
  return {
    booking: {
      id: row.booking_id,
      shiftId: '',
      workerId: row.worker_id,
      status: row.booking_status,
      bookedAt: row.booked_at,
      confirmedAt: row.confirmed_at ?? undefined,
      checkedInAt: row.checked_in_at ?? undefined,
      checkedOutAt: row.checked_out_at ?? undefined,
      trust: {
        review: row.review_sentiment
          ? {
              sentiment: row.review_sentiment,
              tags: row.review_tags ?? [],
              comment: row.review_comment ?? undefined,
              createdAt: row.review_created_at ?? undefined,
            }
          : undefined,
        hasReport: Boolean(row.has_report),
      },
    },
    worker: {
      id: row.worker_id,
      displayName: row.worker_display_name,
      avatarPath: row.worker_avatar_path ?? undefined,
      completedShifts: Math.max(row.worker_completed_shifts, 0),
      recentLateCancellations: Math.max(row.worker_recent_late_cancellations, 0),
      recentNoShows: Math.max(row.worker_recent_no_shows, 0),
      phoneVerified: Boolean(row.worker_phone_verified),
      school: row.worker_school ?? undefined,
    },
  }
}

function asRows<T>(data: unknown): T[] {
  return Array.isArray(data) ? (data as T[]) : []
}

export async function fetchMyBusinesses() {
  const { data, error } = await getSupabaseClient().rpc('get_my_businesses')
  if (error) throw new Error(error.message)
  return asRows<BusinessMembershipRow>(data).map(mapBusinessMembershipRow)
}

export async function fetchBusinessShifts(businessId: string) {
  const { data, error } = await getSupabaseClient().rpc('get_business_shifts', {
    p_business_id: businessId,
  })
  if (error) throw new Error(error.message)
  return asRows<BusinessShiftRow>(data).map(mapBusinessShiftRow)
}

export async function fetchBusinessRoster(shiftId: string) {
  const { data, error } = await getSupabaseClient().rpc('get_business_shift_roster', {
    p_shift_id: shiftId,
  })
  if (error) throw new Error(error.message)

  const items = asRows<BusinessRosterRow>(data).map(mapBusinessRosterRow)
  return Promise.all(items.map(async (item) => {
    if (!item.worker.avatarPath) return item
    try {
      const avatarUrl = await createWorkerAvatarSignedUrl(item.worker.avatarPath)
      return { ...item, worker: { ...item.worker, avatarUrl } }
    } catch {
      return item
    }
  }))
}

export async function completeBusinessBooking(bookingId: string) {
  const { error } = await getSupabaseClient().rpc('complete_business_booking', {
    p_booking_id: bookingId,
  })
  if (error) throw new Error(error.message)
}

export async function markBusinessNoShow(bookingId: string) {
  const { error } = await getSupabaseClient().rpc('mark_business_no_show', {
    p_booking_id: bookingId,
  })
  if (error) throw new Error(error.message)
}

export async function cancelBusinessShift(shiftId: string) {
  const { error } = await getSupabaseClient().rpc('cancel_business_shift', {
    p_shift_id: shiftId,
  })
  if (error) throw new Error(error.message)
}

interface SaveBusinessShiftOptions {
  businessId: string
  shiftId?: string
  input: ShiftMutationInput
  publish: boolean
}

export interface SavedBusinessShift {
  shiftId: string
  shiftStatus: string | null
  marketplaceStatus: string | null
}

function readOptionalText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null
}

export function readSavedBusinessShift(data: unknown): SavedBusinessShift {
  if (typeof data === 'string') {
    const shiftId = data.trim()
    if (!shiftId) throw new Error('SHIFT_SAVE_FAILED')
    return { shiftId, shiftStatus: null, marketplaceStatus: null }
  }

  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const row = data as Record<string, unknown>
    const shiftId = readOptionalText(row.shift_id)
    if (!shiftId) throw new Error('SHIFT_SAVE_FAILED')
    return {
      shiftId,
      shiftStatus: readOptionalText(row.shift_status),
      marketplaceStatus: readOptionalText(row.marketplace_status),
    }
  }

  throw new Error('SHIFT_SAVE_FAILED')
}

export async function saveBusinessShift({
  businessId,
  shiftId,
  input,
  publish,
}: SaveBusinessShiftOptions) {
  const { data, error } = await getSupabaseClient().rpc('save_business_shift_v2', {
    p_business_id: businessId,
    p_shift_id: shiftId ?? null,
    p_job_type: input.jobType,
    p_title: input.title,
    p_description: input.description,
    p_starts_at: input.startsAt,
    p_ends_at: input.endsAt,
    p_slots_total: input.slotsTotal,
    p_pay_amount_vnd: input.payAmountVnd,
    p_address: input.address,
    p_latitude: input.latitude,
    p_longitude: input.longitude,
    p_location_note: input.locationNote || null,
    p_requirements: input.requirements,
    p_benefits: input.benefits,
    p_publish: publish,
  })
  if (error) throw new Error(error.message)
  return readSavedBusinessShift(data)
}

export async function uploadShiftImage(shiftId: string, rawFile: File) {
  const supabase = getSupabaseClient()
  const { data: preparedPath, error: prepareError } = await supabase.rpc('prepare_shift_image_upload', {
    p_shift_id: shiftId,
  })
  if (prepareError) throw new Error(prepareError.message)
  if (typeof preparedPath !== 'string' || !preparedPath) throw new Error('SHIFT_IMAGE_PREPARE_FAILED')

  const storage = supabase.storage.from('marketplace-media')
  let uploaded = false
  let finalized = false

  try {
    const file = await prepareMarketplaceImage(rawFile)
    const { error: uploadError } = await storage.upload(preparedPath, file, {
      contentType: 'image/webp',
      upsert: false,
    })
    if (uploadError) throw new Error(uploadError.message)
    uploaded = true

    const { data: previousPath, error: finalizeError } = await supabase.rpc('finalize_shift_image_upload', {
      p_shift_id: shiftId,
      p_storage_path: preparedPath,
    })
    if (finalizeError) throw new Error(finalizeError.message)
    finalized = true

    if (typeof previousPath === 'string' && previousPath) {
      const { error: cleanupError } = await storage.remove([previousPath])
      if (cleanupError) throw new Error('SHIFT_IMAGE_CLEANUP_FAILED')
    }
  } catch (error) {
    if (uploaded && !finalized) {
      await storage.remove([preparedPath]).catch(() => undefined)
    }
    throw error
  }
}

export async function clearShiftImage(shiftId: string) {
  const supabase = getSupabaseClient()
  const { data: previousPath, error } = await supabase.rpc('clear_shift_image', {
    p_shift_id: shiftId,
  })
  if (error) throw new Error(error.message)

  if (typeof previousPath === 'string' && previousPath) {
    const { error: cleanupError } = await supabase.storage.from('marketplace-media').remove([previousPath])
    if (cleanupError) throw new Error('SHIFT_IMAGE_CLEANUP_FAILED')
  }
}

export type BusinessShiftPublishIssue = 'unverified_limit' | 'account_unverified_limit' | 'restricted'

export function getBusinessShiftPublishIssue(error: unknown): BusinessShiftPublishIssue | null {
  const message = error instanceof Error ? error.message : String(error)
  if (message.includes('UNVERIFIED_ACCOUNT_OPEN_SHIFT_LIMIT')) return 'account_unverified_limit'
  if (message.includes('UNVERIFIED_OPEN_SHIFT_LIMIT')) return 'unverified_limit'
  if (message.includes('WORKPLACE_RESTRICTED')) return 'restricted'
  return null
}

export function getBusinessErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : String(error)

  if (message.includes('BUSINESS_ACCESS_DENIED')) {
    return 'Tài khoản này không có quyền quản lý nơi làm việc này.'
  }
  if (message.includes('BUSINESS_EDIT_DENIED')) {
    return 'Bạn cần quyền chủ hoặc quản lý để chỉnh ca.'
  }
  if (message.includes('SLOTS_BELOW_BOOKED')) {
    return 'Số người không thể thấp hơn số người đã đặt ca.'
  }
  if (message.includes('UNVERIFIED_ACCOUNT_OPEN_SHIFT_LIMIT')) {
    return 'Bạn đang có 3 ca đang mở trên tài khoản này. Xác thực số điện thoại để có thể đăng thêm ca.'
  }
  if (message.includes('UNVERIFIED_OPEN_SHIFT_LIMIT')) {
    return 'Bạn đang có 3 ca đang mở. Xác minh nơi làm việc để có thể đăng thêm ca.'
  }
  if (message.includes('SHIFT_CREATION_RATE_LIMIT')) {
    return 'Bạn vừa tạo nhiều ca liên tiếp. Hãy thử lại sau ít phút.'
  }
  if (message.includes('MEDIA_UPLOAD_RATE_LIMIT')) {
    return 'Bạn vừa tải nhiều ảnh liên tiếp. Hãy chờ một chút rồi thử lại.'
  }
  if (message.includes('MEDIA_UPLOAD_EXPIRED') || message.includes('MEDIA_UPLOAD_NOT_PREPARED')) {
    return 'Phiên tải ảnh đã hết hạn. Hãy chọn lại ảnh.'
  }
  if (message.includes('WORKPLACE_RESTRICTED')) {
    return 'Nơi làm việc đang tạm ngưng đăng ca công khai để kiểm tra. Bạn vẫn có thể lưu nháp và liên hệ ShiftHuế để được hỗ trợ.'
  }
  if (message.includes('SHIFT_LOCATION_INVALID')) {
    return 'Vị trí của ca chưa hợp lệ. Hãy chọn lại vị trí trên bản đồ.'
  }
  if (message.includes('MARKETPLACE_IMAGE_TYPE_INVALID')) {
    return 'Chọn ảnh JPG, PNG hoặc WebP.'
  }
  if (message.includes('MARKETPLACE_IMAGE_TOO_LARGE')) {
    return 'Ảnh quá lớn. Hãy chọn ảnh dưới 12 MB.'
  }
  if (message.includes('SHIFT_IMAGE_CLEANUP_FAILED')) {
    return 'Ảnh đã được cập nhật nhưng chưa dọn được tệp cũ. Bạn có thể tiếp tục sử dụng ca.'
  }
  if (message.includes('SHIFT_IMAGE_')) {
    return 'Chưa cập nhật được ảnh ca. Hãy thử lại.'
  }
  if (message.includes('NO_SHOW_TOO_EARLY')) {
    return 'Chỉ có thể ghi nhận vắng mặt sau 30 phút kể từ giờ bắt đầu ca.'
  }
  if (message.includes('NO_SHOW_LOCKED')) {
    return 'Người này đã có trạng thái tham gia nên không thể ghi nhận vắng mặt.'
  }
  if (message.includes('SHIFT_ALREADY_STARTED')) {
    return 'Ca đã bắt đầu nên không thể chỉnh sửa nữa.'
  }
  if (message.includes('SHIFT_EDIT_LOCKED')) {
    return 'Ca này đã kết thúc hoặc bị huỷ nên không thể chỉnh sửa.'
  }
  if (message.includes('SHIFT_CANCEL_LOCKED')) {
    return 'Ca đã bắt đầu hoặc đã kết thúc nên không thể huỷ.'
  }
  if (message.includes('SHIFT_NOT_PUBLISHED')) {
    return 'Bản nháp không cần huỷ. Bạn có thể tiếp tục chỉnh sửa hoặc đăng ca sau.'
  }
  if (message.includes('CHECK_OUT_REQUIRED')) {
    return 'Người này chưa kết thúc ca nên chưa thể xác nhận hoàn thành.'
  }
  if (message.includes('INVALID_BOOKING_STATUS')) {
    return 'Lượt đặt ca này chưa ở trạng thái có thể xác nhận hoàn thành.'
  }
  if (message.includes('BOOKING_NOT_FOUND') || message.includes('SHIFT_NOT_FOUND')) {
    return 'Không tìm thấy ca hoặc lượt đặt ca này.'
  }
  if (message.includes('AUTH_REQUIRED')) {
    return 'Bạn cần đăng nhập để quản lý ca.'
  }

  return 'Chưa thể xử lý lúc này. Vui lòng thử lại.'
}
