import type { ShiftBooking } from './models.ts'

export interface BusinessCompletionState {
  canComplete: boolean
  label: string
  detail: string
}

export function getBusinessCompletionState(booking: ShiftBooking): BusinessCompletionState {
  if (booking.status === 'completed') {
    return {
      canComplete: false,
      label: 'Đã hoàn thành',
      detail: 'Ca làm đã được nơi làm việc xác nhận hoàn thành.',
    }
  }

  if (booking.status === 'cancelled') {
    return {
      canComplete: false,
      label: 'Đã huỷ',
      detail: 'Booking này đã bị huỷ.',
    }
  }

  if (booking.status === 'no_show') {
    return {
      canComplete: false,
      label: 'Vắng mặt',
      detail: 'Worker được ghi nhận vắng mặt ở ca này.',
    }
  }

  if (booking.status === 'checked_in' && booking.checkedOutAt) {
    return {
      canComplete: true,
      label: 'Chờ xác nhận hoàn thành',
      detail: 'Worker đã check-out. Xác nhận khi công việc trong ca đã hoàn tất.',
    }
  }

  if (booking.status === 'checked_in') {
    return {
      canComplete: false,
      label: 'Đang trong ca',
      detail: 'Worker đã check-in và chưa check-out.',
    }
  }

  if (booking.status === 'confirmed') {
    return {
      canComplete: false,
      label: 'Đã xác nhận sẽ đi',
      detail: 'Worker đã xác nhận tham gia ca nhưng chưa check-in.',
    }
  }

  return {
    canComplete: false,
    label: 'Đã đặt',
    detail: 'Worker đã giữ chỗ cho ca này.',
  }
}
