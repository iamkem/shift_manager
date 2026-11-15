import type { Business, BookingStatus, JobType, Shift, ShiftBooking, ShiftStatus } from '../domain/models.ts'
import type { ReviewSentiment } from '../domain/trust.ts'
import type { BusinessVerificationStatus } from '../domain/businessVerification.ts'
import {
  getWorkplaceTrustPresentation,
  type WorkplaceCategory,
  type WorkplaceMarketplaceStatus,
} from '../domain/workplace.ts'
import { isMissingPostgrestFunction } from './postgrestErrors.ts'
import { getSupabaseClient } from '../lib/supabase.ts'

export interface OpenShiftRow {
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
  business_name: string
  business_verified: boolean
  business_address: string
  business_category?: WorkplaceCategory | null
  business_verification_status?: BusinessVerificationStatus | null
  business_avatar_path?: string | null
  business_cover_path?: string | null
  business_marketplace_status?: WorkplaceMarketplaceStatus | null
  is_managed_by_current_user?: boolean | null
  remaining_slots: number
}

export interface MyBookingRow extends OpenShiftRow {
  booking_id: string
  booking_status: BookingStatus
  booked_at: string
  confirmed_at: string | null
  checked_in_at: string | null
  checked_out_at: string | null
  cancelled_at: string | null
  cancellation_source: 'worker' | 'business' | 'admin' | null
  is_late_cancellation: boolean
  no_show_at: string | null
  review_sentiment?: ReviewSentiment | null
  review_tags?: string[] | null
  review_comment?: string | null
  review_created_at?: string | null
  has_report?: boolean
}

export interface ShiftFeedItem {
  shift: Shift
  business: Business
  remainingSlots: number
  isManagedByCurrentUser?: boolean
}

export interface MyBookingItem extends ShiftFeedItem {
  booking: ShiftBooking
}

export function mapOpenShiftRow(row: OpenShiftRow): ShiftFeedItem {
  const trustPresentation = row.business_verification_status
    ? getWorkplaceTrustPresentation(row.business_verification_status)
    : row.business_verified
      ? 'verified'
      : 'unverified'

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
    business: {
      id: row.business_id,
      name: row.business_name,
      isVerified: row.business_verified,
      address: row.business_address,
      contactName: '',
      contactPhone: '',
      category: row.business_category ?? undefined,
      marketplaceStatus: row.business_marketplace_status ?? undefined,
      trustPresentation,
      avatarPath: row.business_avatar_path ?? undefined,
      coverPath: row.business_cover_path ?? undefined,
    },
    remainingSlots: Math.max(row.remaining_slots, 0),
    isManagedByCurrentUser: Boolean(row.is_managed_by_current_user),
  }
}

export function mapMyBookingRow(row: MyBookingRow): MyBookingItem {
  return {
    ...mapOpenShiftRow(row),
    booking: {
      id: row.booking_id,
      shiftId: row.shift_id,
      workerId: '',
      status: row.booking_status,
      bookedAt: row.booked_at,
      confirmedAt: row.confirmed_at ?? undefined,
      checkedInAt: row.checked_in_at ?? undefined,
      checkedOutAt: row.checked_out_at ?? undefined,
      cancelledAt: row.cancelled_at ?? undefined,
      cancellationSource: row.cancellation_source ?? undefined,
      isLateCancellation: row.is_late_cancellation,
      noShowAt: row.no_show_at ?? undefined,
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
  }
}

function asRows<T>(data: unknown): T[] {
  return Array.isArray(data) ? (data as T[]) : []
}

export const OPEN_SHIFT_PAGE_SIZE = 200

export async function fetchOpenShifts(offset = 0) {
  const client = getSupabaseClient()
  const paged = await client.rpc('get_open_shifts', {
    p_limit: OPEN_SHIFT_PAGE_SIZE,
    p_offset: offset,
  })
  if (isMissingPostgrestFunction(paged.error)) {
    if (offset > 0) return []
    const legacy = await client.rpc('get_open_shifts')
    if (legacy.error) throw new Error(legacy.error.message)
    return asRows<OpenShiftRow>(legacy.data).map(mapOpenShiftRow)
  }
  if (paged.error) throw new Error(paged.error.message)
  return asRows<OpenShiftRow>(paged.data).map(mapOpenShiftRow)
}

export async function fetchMyBookings() {
  const { data, error } = await getSupabaseClient().rpc('get_my_bookings')
  if (error) throw new Error(error.message)
  return asRows<MyBookingRow>(data).map(mapMyBookingRow)
}

export async function bookShift(shiftId: string) {
  const { error } = await getSupabaseClient().rpc('book_shift', { p_shift_id: shiftId })
  if (error) throw new Error(error.message)
}

export async function acknowledgeUnverifiedWorkplace(businessId: string) {
  const { error } = await getSupabaseClient().rpc('acknowledge_unverified_workplace', {
    p_business_id: businessId,
  })
  if (error) throw new Error(error.message)
}

export async function confirmBooking(bookingId: string) {
  const { error } = await getSupabaseClient().rpc('confirm_booking', { p_booking_id: bookingId })
  if (error) throw new Error(error.message)
}

export async function checkInBooking(bookingId: string) {
  const { error } = await getSupabaseClient().rpc('check_in_booking', { p_booking_id: bookingId })
  if (error) throw new Error(error.message)
}

export async function checkOutBooking(bookingId: string) {
  const { error } = await getSupabaseClient().rpc('check_out_booking', { p_booking_id: bookingId })
  if (error) throw new Error(error.message)
}

export async function cancelWorkerBooking(bookingId: string) {
  const { error } = await getSupabaseClient().rpc('cancel_worker_booking', { p_booking_id: bookingId })
  if (error) throw new Error(error.message)
}

export function getCancellationErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : String(error)

  if (message.includes('CANCELLATION_LOCKED')) {
    return 'Ca này không còn huỷ được nữa.'
  }
  if (message.includes('SHIFT_STARTED')) return 'Ca đã bắt đầu nên bạn không thể huỷ nữa.'
  if (message.includes('BOOKING_NOT_FOUND')) return 'Không tìm thấy ca này trong lịch của bạn.'
  if (message.includes('SHIFT_UNAVAILABLE')) return 'Ca này không còn khả dụng để huỷ.'
  if (message.includes('AUTH_REQUIRED')) return 'Bạn cần đăng nhập để huỷ ca.'

  return 'Chưa thể huỷ ca lúc này. Vui lòng thử lại.'
}

export function getAttendanceErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : String(error)

  if (message.includes('CONFIRM_TOO_EARLY')) return 'Bạn có thể xác nhận lại trong 24 giờ trước ca.'
  if (message.includes('CHECK_IN_TOO_EARLY')) return 'Bạn có thể xác nhận đã đến từ 30 phút trước giờ bắt đầu.'
  if (message.includes('CHECK_OUT_TOO_EARLY')) return 'Bạn chỉ có thể xác nhận kết thúc sau khi ca bắt đầu.'
  if (message.includes('SHIFT_STARTED')) return 'Ca đã bắt đầu nên không thể xác nhận lại nữa.'
  if (message.includes('SHIFT_ENDED')) return 'Ca đã kết thúc nên không thể xác nhận đã đến nữa.'
  if (message.includes('BOOKING_NOT_FOUND')) return 'Không tìm thấy ca này trong lịch của bạn.'
  if (message.includes('SHIFT_UNAVAILABLE')) return 'Ca này không còn khả dụng.'
  if (message.includes('INVALID_BOOKING_STATUS')) return 'Trạng thái ca vừa thay đổi. Hãy tải lại lịch rồi thử lại.'
  if (message.includes('AUTH_REQUIRED')) return 'Bạn cần đăng nhập để cập nhật ca.'

  return 'Chưa thể cập nhật ca lúc này. Vui lòng thử lại.'
}

export function getBookingErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : String(error)

  if (message.includes('SELF_BUSINESS_BOOKING_NOT_ALLOWED')) {
    return 'Bạn đang quản lý nơi làm việc này nên không thể tự đặt ca.'
  }
  if (message.includes('WORKPLACE_RESTRICTED') || message.includes('WORKPLACE_UNAVAILABLE')) {
    return 'Nơi làm việc này hiện không nhận đặt ca mới.'
  }
  if (message.includes('ALREADY_BOOKED')) return 'Bạn đã đặt ca này rồi.'
  if (message.includes('SHIFT_FULL')) return 'Ca vừa đủ người. Bạn thử chọn ca khác nhé.'
  if (message.includes('SHIFT_STARTED')) return 'Ca này đã bắt đầu nên không thể đặt nữa.'
  if (message.includes('SHIFT_UNAVAILABLE') || message.includes('SHIFT_NOT_FOUND')) {
    return 'Ca này không còn nhận đặt.'
  }
  if (message.includes('AUTH_REQUIRED')) return 'Bạn cần đăng nhập trước khi đặt ca.'

  return 'Chưa thể đặt ca lúc này. Vui lòng thử lại.'
}
