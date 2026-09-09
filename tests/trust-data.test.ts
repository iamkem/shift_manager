import assert from 'node:assert/strict'
import test from 'node:test'
import { getTrustErrorMessage } from '../src/data/trustData.ts'

test('maps trust access and lifecycle errors into useful copy', () => {
  assert.equal(
    getTrustErrorMessage(new Error('BOOKING_NOT_COMPLETED')),
    'Chỉ có thể đánh giá hoặc báo vấn đề sau khi ca đã hoàn thành.',
  )
  assert.equal(
    getTrustErrorMessage(new Error('TRUST_ACCESS_DENIED')),
    'Bạn không có quyền đánh giá hoặc báo vấn đề cho ca này.',
  )
})

test('maps expired review edit window into useful copy', () => {
  assert.equal(
    getTrustErrorMessage(new Error('REVIEW_EDIT_WINDOW_CLOSED')),
    'Đánh giá đã được giữ nguyên sau 72 giờ và không thể chỉnh sửa nữa.',
  )
})

test('maps report submission errors into useful copy', () => {
  assert.equal(
    getTrustErrorMessage(new Error('REPORT_ALREADY_SUBMITTED')),
    'Bạn đã gửi báo cáo cho ca này rồi.',
  )
  assert.equal(
    getTrustErrorMessage(new Error('REPORT_DETAILS_REQUIRED')),
    'Hãy mô tả thêm vấn đề khi chọn “Khác”.',
  )
})

test('maps invalid trust input errors into useful copy', () => {
  assert.equal(
    getTrustErrorMessage(new Error('INVALID_REVIEW_TAG')),
    'Lựa chọn đánh giá vừa thay đổi. Hãy kiểm tra lại rồi thử tiếp.',
  )
  assert.equal(
    getTrustErrorMessage(new Error('INVALID_REPORT_CATEGORY')),
    'Loại vấn đề vừa chọn không còn hợp lệ. Hãy chọn lại.',
  )
})
