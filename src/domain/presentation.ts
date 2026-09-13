import type { JobType, Shift } from './models.ts'

export const jobTypeLabels: Record<JobType, string> = {
  service: 'Phục vụ',
  kitchen_support: 'Phụ bếp',
  event_setup: 'Chuẩn bị sự kiện',
  event_staff: 'Nhân sự sự kiện',
}

const currencyFormatter = new Intl.NumberFormat('vi-VN')
const weekdayFormatter = new Intl.DateTimeFormat('vi-VN', {
  weekday: 'short',
  day: '2-digit',
  month: '2-digit',
})
const timeFormatter = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
})

export function formatVnd(value: number) {
  return `${currencyFormatter.format(value)}đ`
}

export function formatShiftDate(iso: string) {
  const value = weekdayFormatter.format(new Date(iso))
  return value.charAt(0).toUpperCase() + value.slice(1)
}

export function formatShiftTimeRange(shift: Pick<Shift, 'startsAt' | 'endsAt'>) {
  return `${timeFormatter.format(new Date(shift.startsAt))}–${timeFormatter.format(new Date(shift.endsAt))}`
}

export function formatShiftTimeRangeWithDayContext(shift: Pick<Shift, 'startsAt' | 'endsAt'>) {
  const startsAt = new Date(shift.startsAt)
  const endsAt = new Date(shift.endsAt)
  const crossesDay = startsAt.getFullYear() !== endsAt.getFullYear()
    || startsAt.getMonth() !== endsAt.getMonth()
    || startsAt.getDate() !== endsAt.getDate()

  return `${formatShiftTimeRange(shift)}${crossesDay ? ' hôm sau' : ''}`
}

export function formatDuration(shift: Pick<Shift, 'startsAt' | 'endsAt'>) {
  const milliseconds = new Date(shift.endsAt).getTime() - new Date(shift.startsAt).getTime()
  const totalMinutes = Math.max(Math.round(milliseconds / 60000), 0)
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60

  if (hours === 0) return `${minutes} phút`
  if (minutes === 0) return `${hours} giờ`
  return `${hours} giờ ${minutes} phút`
}
