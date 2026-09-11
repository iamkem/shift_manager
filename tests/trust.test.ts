import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getReportOptions,
  getReviewActionLabel,
  getReviewOptions,
  getTrustActionState,
  validateReportInput,
  validateReviewInput,
} from '../src/domain/trust.ts'

test('worker can review completed booking with worker-side tags', () => {
  assert.equal(validateReviewInput({
    side: 'worker',
    bookingStatus: 'completed',
    sentiment: 'good',
    tags: ['accurate_description', 'paid_as_agreed'],
    comment: '',
  }), null)
})

test('business cannot submit worker-side review tags', () => {
  assert.equal(validateReviewInput({
    side: 'business',
    bookingStatus: 'completed',
    sentiment: 'good',
    tags: ['paid_as_agreed'],
    comment: '',
  }), 'INVALID_REVIEW_TAG')
})

test('review requires completed booking', () => {
  assert.equal(validateReviewInput({
    side: 'worker',
    bookingStatus: 'confirmed',
    sentiment: 'okay',
    tags: [],
    comment: '',
  }), 'BOOKING_NOT_COMPLETED')
})

test('review rejects invalid sentiment', () => {
  assert.equal(validateReviewInput({
    side: 'worker',
    bookingStatus: 'completed',
    sentiment: 'great',
    tags: [],
    comment: '',
  }), 'INVALID_REVIEW_SENTIMENT')
})

test('other report requires details', () => {
  assert.equal(validateReportInput({
    side: 'worker',
    bookingStatus: 'completed',
    category: 'other',
    details: '   ',
  }), 'REPORT_DETAILS_REQUIRED')
})

test('report category is validated by interaction side', () => {
  assert.equal(validateReportInput({
    side: 'business',
    bookingStatus: 'completed',
    category: 'unpaid',
    details: '',
  }), 'INVALID_REPORT_CATEGORY')
})

test('worker can report a deposit request before the shift is completed', () => {
  assert.ok(getReportOptions('worker').some((option) => (
    option.value === 'deposit_request' && option.label === 'Yêu cầu chuyển tiền / đặt cọc'
  )))
  assert.equal(validateReportInput({
    side: 'worker',
    bookingStatus: 'confirmed',
    category: 'deposit_request',
    details: '',
  }), null)
})

test('business reporting remains completion-only', () => {
  assert.equal(validateReportInput({
    side: 'business',
    bookingStatus: 'confirmed',
    category: 'behavior',
    details: '',
  }), 'BOOKING_NOT_COMPLETED')
})

test('existing review stays editable during the first 72 hours', () => {
  const review = {
    sentiment: 'good' as const,
    tags: [],
    createdAt: '2026-09-09T10:00:00+07:00',
  }

  assert.equal(
    getReviewActionLabel(review, new Date('2026-09-12T09:59:59+07:00')),
    'Đã đánh giá · Chỉnh sửa',
  )
})

test('review becomes fixed after 72 hours without disabling report', () => {
  const state = getTrustActionState({
    bookingStatus: 'completed',
    trust: {
      review: {
        sentiment: 'good',
        tags: [],
        createdAt: '2026-09-09T10:00:00+07:00',
      },
      hasReport: false,
    },
    now: new Date('2026-09-12T10:00:00+07:00'),
  })

  assert.equal(state.canReview, false)
  assert.equal(state.reviewLabel, 'Đã đánh giá')
  assert.equal(state.canReport, true)
  assert.equal(state.reportLabel, 'Báo vấn đề')
})

test('completed booking exposes trust actions', () => {
  assert.deepEqual(getTrustActionState({
    bookingStatus: 'completed',
    trust: { hasReport: false },
  }), {
    canReview: true,
    reviewLabel: 'Đánh giá',
    canReport: true,
    reportLabel: 'Báo vấn đề',
  })
})

test('submitted report becomes a quiet terminal action state', () => {
  const state = getTrustActionState({
    bookingStatus: 'completed',
    trust: {
      review: {
        sentiment: 'good',
        tags: [],
        createdAt: '2026-09-09T10:00:00+07:00',
      },
      hasReport: true,
    },
    now: new Date('2026-09-10T10:00:00+07:00'),
  })

  assert.equal(state.reviewLabel, 'Đã đánh giá · Chỉnh sửa')
  assert.equal(state.canReport, false)
  assert.equal(state.reportLabel, 'Đã gửi báo cáo')
})

test('worker booking can report before or after completion while review stays completion-only', () => {
  assert.deepEqual(getTrustActionState({
    bookingStatus: 'confirmed',
    trust: { hasReport: false },
  }), {
    canReview: false,
    reviewLabel: 'Đánh giá',
    canReport: true,
    reportLabel: 'Báo vấn đề',
  })
})

test('review and report options are side-specific and human-readable', () => {
  assert.deepEqual(getReviewOptions('worker').tags[0], {
    value: 'accurate_description',
    label: 'Đúng mô tả',
  })
  assert.deepEqual(getReportOptions('business')[0], {
    value: 'behavior',
    label: 'Ứng xử',
  })
})
