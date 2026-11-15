import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  getBusinessErrorMessage,
  mapBusinessMembershipRow,
  mapBusinessRosterRow,
  mapBusinessShiftRow,
  readSavedBusinessShift,
} from '../src/data/businessData.ts'

const membershipRow = {
  business_id: 'business-1',
  business_name: 'Mây Coffee',
  business_verified: true,
  business_address: '12 Võ Thị Sáu, Huế',
  member_role: 'owner',
}

const shiftRow = {
  shift_id: 'shift-1',
  business_id: 'business-1',
  job_type: 'service',
  title: 'Phục vụ ca tối',
  description: 'Đón khách và dọn bàn.',
  starts_at: '2026-09-08T14:00:00.000Z',
  ends_at: '2026-09-08T18:00:00.000Z',
  slots_total: 3,
  pay_amount_vnd: 150000,
  shift_address: '12 Võ Thị Sáu, Huế',
  requirements: ['Có mặt đúng giờ'],
  benefits: ['Có nước uống'],
  status: 'in_progress',
  booked_workers: 2,
  completed_workers: 0,
  pending_completion_workers: 1,
}

test('maps business membership identity', () => {
  const item = mapBusinessMembershipRow(membershipRow)

  assert.equal(item.business.name, 'Mây Coffee')
  assert.equal(item.business.isVerified, true)
  assert.equal(item.memberRole, 'owner')
})

test('maps business shift summary counters', () => {
  const item = mapBusinessShiftRow(shiftRow)

  assert.equal(item.shift.id, 'shift-1')
  assert.equal(item.bookedWorkers, 2)
  assert.equal(item.pendingCompletionWorkers, 1)
})

test('maps roster worker and booking lifecycle', () => {
  const item = mapBusinessRosterRow({
    booking_id: 'booking-1',
    booking_status: 'checked_in',
    booked_at: '2026-09-08T10:00:00.000Z',
    confirmed_at: '2026-09-08T11:00:00.000Z',
    checked_in_at: '2026-09-08T13:45:00.000Z',
    checked_out_at: '2026-09-08T17:55:00.000Z',
    worker_id: 'worker-1',
    worker_display_name: 'Kem',
    worker_completed_shifts: 4,
    worker_school: null,
    worker_recent_late_cancellations: 1,
    worker_recent_no_shows: 2,
    worker_phone_verified: true,
  })

  assert.equal(item.worker.displayName, 'Kem')
  assert.equal(item.worker.completedShifts, 4)
  assert.equal(item.worker.recentLateCancellations, 1)
  assert.equal(item.worker.recentNoShows, 2)
  assert.equal(item.worker.phoneVerified, true)
  assert.equal('phone' in item.worker, false)
  assert.equal(item.booking.checkedOutAt, '2026-09-08T17:55:00.000Z')
})

test('maps business-authored trust state from roster rows', () => {
  const item = mapBusinessRosterRow({
    booking_id: 'booking-2',
    booking_status: 'completed',
    booked_at: '2026-09-08T10:00:00.000Z',
    confirmed_at: '2026-09-08T11:00:00.000Z',
    checked_in_at: '2026-09-08T13:45:00.000Z',
    checked_out_at: '2026-09-08T17:55:00.000Z',
    worker_id: 'worker-1',
    worker_display_name: 'Kem',
    worker_completed_shifts: 4,
    worker_school: null,
    worker_recent_late_cancellations: 1,
    worker_recent_no_shows: 2,
    review_sentiment: 'okay',
    review_tags: ['on_time'],
    review_comment: null,
    review_created_at: '2026-09-09T03:00:00.000Z',
    has_report: false,
  })

  assert.equal(item.booking.trust?.review?.sentiment, 'okay')
  assert.deepEqual(item.booking.trust?.review?.tags, ['on_time'])
  assert.equal(item.booking.trust?.review?.createdAt, '2026-09-09T03:00:00.000Z')
  assert.equal(item.booking.trust?.hasReport, false)
})

test('maps business completion errors into useful copy', () => {
  assert.equal(
    getBusinessErrorMessage(new Error('CHECK_OUT_REQUIRED')),
    'Người này chưa kết thúc ca nên chưa thể xác nhận hoàn thành.',
  )
  assert.equal(
    getBusinessErrorMessage(new Error('BUSINESS_ACCESS_DENIED')),
    'Tài khoản này không có quyền quản lý nơi làm việc này.',
  )
})

test('maps business shift edit errors into useful copy', () => {
  assert.equal(
    getBusinessErrorMessage(new Error('BUSINESS_EDIT_DENIED')),
    'Bạn cần quyền chủ hoặc quản lý để chỉnh ca.',
  )
  assert.equal(
    getBusinessErrorMessage(new Error('SLOTS_BELOW_BOOKED')),
    'Số người không thể thấp hơn số người đã đặt ca.',
  )
  assert.equal(
    getBusinessErrorMessage(new Error('BUSINESS_NOT_VERIFIED')),
    'Chưa thể xử lý lúc này. Vui lòng thử lại.',
  )
  assert.doesNotMatch(
    readFileSync(new URL('../src/data/businessData.ts', import.meta.url), 'utf8'),
    /BUSINESS_NOT_VERIFIED/,
  )
})

test('maps business no-show errors into useful copy', () => {
  assert.equal(
    getBusinessErrorMessage(new Error('NO_SHOW_TOO_EARLY')),
    'Chỉ có thể ghi nhận vắng mặt sau 30 phút kể từ giờ bắt đầu ca.',
  )
  assert.equal(
    getBusinessErrorMessage(new Error('NO_SHOW_LOCKED')),
    'Người này đã có trạng thái tham gia nên không thể ghi nhận vắng mặt.',
  )
})

test('maps business cancellation errors into useful copy', () => {
  assert.equal(
    getBusinessErrorMessage(new Error('SHIFT_CANCEL_LOCKED')),
    'Ca đã bắt đầu hoặc đã kết thúc nên không thể huỷ.',
  )
  assert.equal(
    getBusinessErrorMessage(new Error('SHIFT_NOT_PUBLISHED')),
    'Bản nháp không cần huỷ. Bạn có thể tiếp tục chỉnh sửa hoặc đăng ca sau.',
  )
})

test('save response accepts a shift id or a status payload', () => {
  assert.deepEqual(readSavedBusinessShift('shift-1'), {
    shiftId: 'shift-1',
    shiftStatus: null,
    marketplaceStatus: null,
  })
  assert.deepEqual(readSavedBusinessShift({
    shift_id: 'shift-2',
    shift_status: 'open',
    marketplace_status: 'pending_review',
  }), {
    shiftId: 'shift-2',
    shiftStatus: 'open',
    marketplaceStatus: 'pending_review',
  })
  assert.throws(() => readSavedBusinessShift({ marketplace_status: 'active' }), /SHIFT_SAVE_FAILED/)
  assert.throws(() => readSavedBusinessShift(null), /SHIFT_SAVE_FAILED/)
})
