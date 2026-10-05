import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getAttendanceErrorMessage,
  getBookingErrorMessage,
  getCancellationErrorMessage,
  mapOpenShiftRow,
  mapMyBookingRow,
} from '../src/data/supabaseData.ts'

const openShiftRow = {
  shift_id: '21111111-1111-4111-8111-111111111111',
  business_id: '11111111-1111-4111-8111-111111111111',
  job_type: 'service',
  title: 'Phục vụ ca tối',
  description: 'Đón khách và dọn bàn.',
  starts_at: '2026-09-10T10:30:00.000Z',
  ends_at: '2026-09-10T15:00:00.000Z',
  slots_total: 3,
  pay_amount_vnd: 150000,
  shift_address: '12 Võ Thị Sáu, Huế',
  requirements: ['Có mặt trước ca 10 phút'],
  benefits: ['Có nước uống'],
  status: 'open',
  business_name: 'Mây Coffee',
  business_verified: true,
  business_address: '12 Võ Thị Sáu, Huế',
  is_managed_by_current_user: false,
  remaining_slots: 2,
}

test('maps open-shift RPC rows into the UI domain shape', () => {
  const item = mapOpenShiftRow(openShiftRow)

  assert.equal(item.shift.id, openShiftRow.shift_id)
  assert.equal(item.shift.businessId, openShiftRow.business_id)
  assert.equal(item.business.name, 'Mây Coffee')
  assert.equal(item.remainingSlots, 2)
  assert.equal(item.isManagedByCurrentUser, false)
})

test('maps own workplace shifts without hiding them from the Worker feed', () => {
  const item = mapOpenShiftRow({
    ...openShiftRow,
    is_managed_by_current_user: true,
  })

  assert.equal(item.shift.id, openShiftRow.shift_id)
  assert.equal(item.isManagedByCurrentUser, true)
})

test('maps my-bookings RPC rows and preserves booking lifecycle fields', () => {
  const item = mapMyBookingRow({
    booking_id: 'booking-1',
    booking_status: 'confirmed',
    booked_at: '2026-09-08T12:00:00.000Z',
    confirmed_at: '2026-09-08T13:00:00.000Z',
    checked_in_at: null,
    checked_out_at: null,
    cancelled_at: null,
    ...openShiftRow,
  })

  assert.equal(item.booking.status, 'confirmed')
  assert.equal(item.booking.confirmedAt, '2026-09-08T13:00:00.000Z')
  assert.equal(item.shift.title, 'Phục vụ ca tối')
  assert.equal(item.business.isVerified, true)
})

test('maps attendance timing errors into worker-friendly copy', () => {
  assert.equal(
    getAttendanceErrorMessage(new Error('CONFIRM_TOO_EARLY')),
    'Bạn có thể xác nhận lại trong 24 giờ trước ca.',
  )
  assert.equal(
    getAttendanceErrorMessage(new Error('CHECK_IN_TOO_EARLY')),
    'Bạn có thể xác nhận đã đến từ 30 phút trước giờ bắt đầu.',
  )
})

test('maps worker reliability fields from booking rows', () => {
  const item = mapMyBookingRow({
    booking_id: 'booking-2',
    booking_status: 'cancelled',
    booked_at: '2026-09-08T12:00:00.000Z',
    confirmed_at: null,
    checked_in_at: null,
    checked_out_at: null,
    cancelled_at: '2026-09-10T01:00:00.000Z',
    cancellation_source: 'worker',
    is_late_cancellation: true,
    no_show_at: null,
    ...openShiftRow,
  })

  assert.equal(item.booking.cancellationSource, 'worker')
  assert.equal(item.booking.isLateCancellation, true)
})

test('maps worker-authored trust state from completed booking rows', () => {
  const item = mapMyBookingRow({
    booking_id: 'booking-3',
    booking_status: 'completed',
    booked_at: '2026-09-08T12:00:00.000Z',
    confirmed_at: '2026-09-08T13:00:00.000Z',
    checked_in_at: '2026-09-10T10:20:00.000Z',
    checked_out_at: '2026-09-10T14:55:00.000Z',
    cancelled_at: null,
    cancellation_source: null,
    is_late_cancellation: false,
    no_show_at: null,
    review_sentiment: 'good',
    review_tags: ['paid_as_agreed'],
    review_comment: 'Thanh toán nhanh.',
    review_created_at: '2026-09-09T03:00:00.000Z',
    has_report: true,
    ...openShiftRow,
  })

  assert.equal(item.booking.trust?.review?.sentiment, 'good')
  assert.deepEqual(item.booking.trust?.review?.tags, ['paid_as_agreed'])
  assert.equal(item.booking.trust?.review?.comment, 'Thanh toán nhanh.')
  assert.equal(item.booking.trust?.review?.createdAt, '2026-09-09T03:00:00.000Z')
  assert.equal(item.booking.trust?.hasReport, true)
})

test('maps self-business booking guard into useful copy', () => {
  assert.equal(
    getBookingErrorMessage(new Error('SELF_BUSINESS_BOOKING_NOT_ALLOWED')),
    'Bạn đang quản lý nơi làm việc này nên không thể tự đặt ca.',
  )
})

test('maps worker cancellation errors into useful copy', () => {
  assert.equal(
    getCancellationErrorMessage(new Error('CANCELLATION_LOCKED')),
    'Ca này không còn huỷ được nữa.',
  )
  assert.equal(
    getCancellationErrorMessage(new Error('SHIFT_STARTED')),
    'Ca đã bắt đầu nên bạn không thể huỷ nữa.',
  )
})
