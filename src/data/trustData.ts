import type { ReviewSentiment, TrustSide } from '../domain/trust.ts'
import { getSupabaseClient } from '../lib/supabase.ts'

export async function saveBookingReview(input: {
  bookingId: string
  actorSide: TrustSide
  sentiment: ReviewSentiment
  tags: string[]
  comment?: string
}): Promise<void> {
  const { error } = await getSupabaseClient().rpc('save_booking_review', {
    p_booking_id: input.bookingId,
    p_actor_side: input.actorSide,
    p_sentiment: input.sentiment,
    p_tags: input.tags,
    p_comment: input.comment ?? '',
  })

  if (error) throw new Error(error.message)
}

export async function createBookingReport(input: {
  bookingId: string
  actorSide: TrustSide
  category: string
  details?: string
}): Promise<void> {
  const { error } = await getSupabaseClient().rpc('create_booking_report', {
    p_booking_id: input.bookingId,
    p_actor_side: input.actorSide,
    p_category: input.category,
    p_details: input.details ?? '',
  })

  if (error) throw new Error(error.message)
}

export function getTrustErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : String(error)

  if (message.includes('BOOKING_NOT_COMPLETED')) {
    return 'Chỉ có thể đánh giá hoặc báo vấn đề sau khi ca đã hoàn thành.'
  }
  if (message.includes('TRUST_ACCESS_DENIED')) {
    return 'Bạn không có quyền đánh giá hoặc báo vấn đề cho ca này.'
  }
  if (message.includes('REVIEW_EDIT_WINDOW_CLOSED')) {
    return 'Đánh giá đã được giữ nguyên sau 72 giờ và không thể chỉnh sửa nữa.'
  }
  if (message.includes('REPORT_ALREADY_SUBMITTED')) {
    return 'Bạn đã gửi báo cáo cho ca này rồi.'
  }
  if (message.includes('REPORT_DETAILS_REQUIRED')) {
    return 'Hãy mô tả thêm vấn đề khi chọn “Khác”.'
  }
  if (message.includes('INVALID_REVIEW_SENTIMENT') || message.includes('INVALID_REVIEW_TAG')) {
    return 'Lựa chọn đánh giá vừa thay đổi. Hãy kiểm tra lại rồi thử tiếp.'
  }
  if (message.includes('INVALID_REPORT_CATEGORY')) {
    return 'Loại vấn đề vừa chọn không còn hợp lệ. Hãy chọn lại.'
  }
  if (message.includes('BOOKING_NOT_FOUND')) {
    return 'Không tìm thấy ca này để đánh giá hoặc báo vấn đề.'
  }
  if (message.includes('AUTH_REQUIRED')) {
    return 'Bạn cần đăng nhập để đánh giá hoặc báo vấn đề.'
  }

  return 'Chưa thể lưu lúc này. Vui lòng thử lại.'
}
