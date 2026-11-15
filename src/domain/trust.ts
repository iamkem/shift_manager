import type { BookingStatus } from './models.ts'

export type ReviewSentiment = 'good' | 'okay' | 'problem'
export type TrustSide = 'worker' | 'business'

export interface BookingReviewState {
  sentiment: ReviewSentiment
  tags: string[]
  comment?: string
  createdAt?: string
}

export interface BookingTrustState {
  review?: BookingReviewState
  hasReport: boolean
}

export interface TrustOption {
  value: string
  label: string
}

export interface ReviewOptions {
  sentiments: Array<TrustOption & { value: ReviewSentiment }>
  tags: TrustOption[]
}

const sentiments: ReviewOptions['sentiments'] = [
  { value: 'good', label: 'Tốt' },
  { value: 'okay', label: 'Ổn' },
  { value: 'problem', label: 'Có vấn đề' },
]

const reviewTags: Record<TrustSide, TrustOption[]> = {
  worker: [
    { value: 'accurate_description', label: 'Đúng mô tả' },
    { value: 'paid_as_agreed', label: 'Trả công đúng' },
    { value: 'easy_to_work_with', label: 'Dễ làm việc' },
    { value: 'work_changed', label: 'Công việc khác mô tả' },
    { value: 'payment_delayed', label: 'Thanh toán chậm' },
  ],
  business: [
    { value: 'on_time', label: 'Đúng giờ' },
    { value: 'good_work', label: 'Làm việc tốt' },
    { value: 'proactive', label: 'Chủ động' },
    { value: 'late', label: 'Đi muộn' },
    { value: 'needed_guidance', label: 'Cần hướng dẫn nhiều' },
  ],
}

const reportCategories: Record<TrustSide, TrustOption[]> = {
  worker: [
    { value: 'unpaid', label: 'Chưa được trả công' },
    { value: 'work_mismatch', label: 'Công việc khác mô tả' },
    { value: 'safety', label: 'An toàn' },
    { value: 'behavior', label: 'Ứng xử' },
    { value: 'deposit_request', label: 'Yêu cầu chuyển tiền / đặt cọc' },
    { value: 'other', label: 'Khác' },
  ],
  business: [
    { value: 'behavior', label: 'Ứng xử' },
    { value: 'agreement_breach', label: 'Không làm đúng thỏa thuận' },
    { value: 'damage', label: 'Thiệt hại' },
    { value: 'other', label: 'Khác' },
  ],
}

const validSentiments = new Set<string>(sentiments.map((option) => option.value))

export function getReviewOptions(side: TrustSide): ReviewOptions {
  return {
    sentiments,
    tags: reviewTags[side],
  }
}

export function getReportOptions(side: TrustSide): TrustOption[] {
  return reportCategories[side]
}

export const listingReportCategories: TrustOption[] = [
  { value: 'deposit_request', label: 'Yêu cầu chuyển tiền / đặt cọc' },
  { value: 'safety', label: 'An toàn' },
  { value: 'work_mismatch', label: 'Công việc khác mô tả' },
  { value: 'behavior', label: 'Ứng xử' },
  { value: 'other', label: 'Khác' },
]

interface ValidateReviewInput {
  side: TrustSide
  bookingStatus: BookingStatus
  sentiment: string
  tags: string[]
  comment?: string
}

export function validateReviewInput({
  side,
  bookingStatus,
  sentiment,
  tags,
}: ValidateReviewInput): string | null {
  if (bookingStatus !== 'completed') return 'BOOKING_NOT_COMPLETED'
  if (!validSentiments.has(sentiment)) return 'INVALID_REVIEW_SENTIMENT'

  const allowedTags = new Set(reviewTags[side].map((option) => option.value))
  if (tags.some((tag) => !allowedTags.has(tag))) return 'INVALID_REVIEW_TAG'

  return null
}

interface ValidateReportInput {
  side: TrustSide
  bookingStatus: BookingStatus
  category: string
  details?: string
}

export function validateReportInput({
  side,
  bookingStatus,
  category,
  details,
}: ValidateReportInput): string | null {
  if (side === 'business' && bookingStatus !== 'completed') return 'BOOKING_NOT_COMPLETED'

  const allowedCategories = new Set(reportCategories[side].map((option) => option.value))
  if (!allowedCategories.has(category)) return 'INVALID_REPORT_CATEGORY'
  if (category === 'other' && !details?.trim()) return 'REPORT_DETAILS_REQUIRED'

  return null
}

const REVIEW_EDIT_WINDOW_MS = 72 * 60 * 60 * 1000

export function isReviewEditable(review: BookingReviewState, now = new Date()) {
  if (!review.createdAt) return false
  return now.getTime() < new Date(review.createdAt).getTime() + REVIEW_EDIT_WINDOW_MS
}

export function getReviewActionLabel(review?: BookingReviewState, now = new Date()) {
  if (!review) return 'Đánh giá'
  return isReviewEditable(review, now) ? 'Đã đánh giá · Chỉnh sửa' : 'Đã đánh giá'
}

export function getTrustActionState({
  bookingStatus,
  trust,
  now = new Date(),
}: {
  bookingStatus: BookingStatus
  trust?: BookingTrustState
  now?: Date
}) {
  const completed = bookingStatus === 'completed'
  const hasReport = trust?.hasReport ?? false
  const canEditReview = trust?.review ? isReviewEditable(trust.review, now) : true

  return {
    canReview: completed && canEditReview,
    reviewLabel: getReviewActionLabel(trust?.review, now),
    canReport: !hasReport,
    reportLabel: hasReport ? 'Đã gửi báo cáo' : 'Báo vấn đề',
  }
}
