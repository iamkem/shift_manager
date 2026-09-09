import type { Shift, ShiftBooking } from './models.ts'

export type WorkerShiftActionKind = 'confirm' | 'check_in' | 'check_out' | 'none'

export interface WorkerShiftAction {
  kind: WorkerShiftActionKind
  label: string
  hint: string
}

interface GetWorkerShiftActionInput {
  shift: Shift
  booking: ShiftBooking
  now?: Date
}

const RECONFIRM_WINDOW_MS = 24 * 60 * 60 * 1000
const CHECK_IN_WINDOW_MS = 30 * 60 * 1000

export function getWorkerShiftAction({
  shift,
  booking,
  now = new Date(),
}: GetWorkerShiftActionInput): WorkerShiftAction {
  const nowMs = now.getTime()
  const startsAtMs = new Date(shift.startsAt).getTime()
  const endsAtMs = new Date(shift.endsAt).getTime()

  if (booking.status === 'booked') {
    if (nowMs >= startsAtMs - RECONFIRM_WINDOW_MS && nowMs < startsAtMs) {
      return {
        kind: 'confirm',
        label: 'Xác nhận sẽ đi',
        hint: 'Xác nhận lại để nơi làm việc biết bạn vẫn tham gia ca này.',
      }
    }

    return {
      kind: 'none',
      label: nowMs >= startsAtMs ? 'Đã qua giờ xác nhận' : 'Đã đặt ca',
      hint: nowMs >= startsAtMs
        ? 'Ca đã bắt đầu. Trạng thái tham gia sẽ được nơi làm việc cập nhật.'
        : 'Bạn sẽ có thể xác nhận lại trong 24 giờ trước ca.',
    }
  }

  if (booking.status === 'confirmed') {
    if (nowMs >= startsAtMs - CHECK_IN_WINDOW_MS && nowMs < endsAtMs) {
      return {
        kind: 'check_in',
        label: 'Check-in',
        hint: 'Check-in khi bạn đã đến nơi làm việc.',
      }
    }

    return {
      kind: 'none',
      label: nowMs >= endsAtMs ? 'Ca đã kết thúc' : 'Đã xác nhận',
      hint: nowMs >= endsAtMs
        ? 'Ca đã qua giờ check-in. Nơi làm việc sẽ cập nhật trạng thái nếu cần.'
        : 'Check-in sẽ mở từ 30 phút trước giờ bắt đầu.',
    }
  }

  if (booking.status === 'checked_in') {
    if (booking.checkedOutAt) {
      return {
        kind: 'none',
        label: 'Đã check-out',
        hint: 'Đang chờ nơi làm việc xác nhận hoàn thành ca.',
      }
    }

    if (nowMs >= startsAtMs) {
      return {
        kind: 'check_out',
        label: 'Check-out',
        hint: 'Check-out khi bạn đã kết thúc công việc tại ca này.',
      }
    }

    return {
      kind: 'none',
      label: 'Đã check-in',
      hint: 'Check-out sẽ mở khi ca bắt đầu.',
    }
  }

  if (booking.status === 'completed') {
    return {
      kind: 'none',
      label: 'Hoàn thành',
      hint: 'Ca này đã được nơi làm việc xác nhận hoàn thành.',
    }
  }

  if (booking.status === 'cancelled') {
    if (booking.cancellationSource === 'worker' && booking.isLateCancellation) {
      return {
        kind: 'none',
        label: 'Huỷ sát giờ',
        hint: 'Ca này được ghi nhận là huỷ sát giờ.',
      }
    }

    return {
      kind: 'none',
      label: 'Đã huỷ',
      hint: booking.cancellationSource === 'business'
        ? 'Nơi làm việc đã huỷ ca này.'
        : 'Bạn đã huỷ ca này.',
    }
  }

  return {
    kind: 'none',
    label: 'Vắng mặt',
    hint: 'Ca này được ghi nhận là vắng mặt.',
  }
}
