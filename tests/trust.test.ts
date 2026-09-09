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

test('existing review switches CTA to edit state', () => {
  assert.equal(getReviewActionLabel({ sentiment: 'good', tags: [] }), 'Đã đánh giá · Chỉnh sửa')
  assert.equal(getReviewActionLabel(undefined), 'Đánh giá')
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
      review: { sentiment: 'good', tags: [] },
      hasReport: true,
    },
  })

  assert.equal(state.reviewLabel, 'Đã đánh giá · Chỉnh sửa')
  assert.equal(state.canReport, false)
  assert.equal(state.reportLabel, 'Đã gửi báo cáo')
})

test('non-completed booking hides trust actions', () => {
  assert.deepEqual(getTrustActionState({
    bookingStatus: 'no_show',
    trust: { hasReport: false },
  }), {
    canReview: false,
    reviewLabel: 'Đánh giá',
    canReport: false,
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
