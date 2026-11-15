import type { Business, JobType, Shift } from './models.ts'

export interface BusinessShiftFormValues {
  jobType: JobType
  title: string
  description: string
  startsAtLocal: string
  endsAtLocal: string
  slotsTotal: string
  payAmountVnd: string
  address: string
  latitude: number | null
  longitude: number | null
  locationNote: string
  requirementsText: string
  benefitsText: string
}

export interface ShiftMutationInput {
  jobType: JobType
  title: string
  description: string
  startsAt: string
  endsAt: string
  slotsTotal: number
  payAmountVnd: number
  address: string
  latitude: number | null
  longitude: number | null
  locationNote: string
  requirements: string[]
  benefits: string[]
}

function padDatePart(part: number) {
  return String(part).padStart(2, '0')
}

function formatLocalDate(date: Date) {
  return `${date.getFullYear()}-${padDatePart(date.getMonth() + 1)}-${padDatePart(date.getDate())}`
}

function formatDateTimeLocal(value: string) {
  const date = new Date(value)
  return `${formatLocalDate(date)}T${padDatePart(date.getHours())}:${padDatePart(date.getMinutes())}`
}

function nextLocalDate(value: string) {
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  date.setDate(date.getDate() + 1)
  return formatLocalDate(date)
}

export function normalizeBusinessShiftTimeToHalfHour(value: string) {
  const [hours, minutes] = value.split(':').map(Number)
  if (!Number.isInteger(hours) || !Number.isInteger(minutes) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return value
  }
  if (minutes === 0 || minutes === 30) return value

  const roundedMinutes = Math.min(23 * 60 + 30, Math.max(0, Math.round((hours * 60 + minutes) / 30) * 30))
  return `${padDatePart(Math.floor(roundedMinutes / 60))}:${padDatePart(roundedMinutes % 60)}`
}

export function composeBusinessShiftSchedule(
  date: string,
  startTime: string,
  endTime: string,
): Pick<BusinessShiftFormValues, 'startsAtLocal' | 'endsAtLocal'> {
  if (!date || !startTime || !endTime) {
    return {
      startsAtLocal: date ? `${date}T${startTime}` : '',
      endsAtLocal: '',
    }
  }

  const endsNextDay = endTime <= startTime
  return {
    startsAtLocal: `${date}T${startTime}`,
    endsAtLocal: `${endsNextDay ? nextLocalDate(date) : date}T${endTime}`,
  }
}

export function splitBusinessShiftSchedule(startsAtLocal: string, endsAtLocal: string) {
  const [date = '', startTime = ''] = startsAtLocal.split('T')
  const [endDate = '', endTime = ''] = endsAtLocal.split('T')

  return {
    date,
    startTime: startTime.slice(0, 5),
    endTime: endTime.slice(0, 5),
    endsNextDay: Boolean(date && endDate && endDate !== date),
  }
}

export function formatBusinessShiftDuration(startsAtLocal: string, endsAtLocal: string) {
  if (!startsAtLocal || !endsAtLocal) return ''

  const startsAt = new Date(startsAtLocal)
  const endsAt = new Date(endsAtLocal)
  const durationMinutes = Math.round((endsAt.getTime() - startsAt.getTime()) / 60_000)
  if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) return ''

  const hours = Math.floor(durationMinutes / 60)
  const minutes = durationMinutes % 60
  if (hours && minutes) return `${hours} giờ ${minutes} phút`
  if (hours) return `${hours} giờ`
  return `${minutes} phút`
}

export function normalizeBusinessIntegerInput(value: string) {
  return value.replace(/\D/g, '')
}

export function formatBusinessPayInput(value: string) {
  const digits = normalizeBusinessIntegerInput(value)
  if (!digits) return ''
  return Number(digits).toLocaleString('vi-VN')
}

export function createNewBusinessShiftLocation(business: Business) {
  return {
    address: business.address,
    latitude: business.latitude ?? null,
    longitude: business.longitude ?? null,
    locationNote: '',
  }
}

export function shiftToBusinessShiftFormValues(shift: Shift): BusinessShiftFormValues {
  return {
    jobType: shift.jobType,
    title: shift.title,
    description: shift.description,
    startsAtLocal: formatDateTimeLocal(shift.startsAt),
    endsAtLocal: formatDateTimeLocal(shift.endsAt),
    slotsTotal: String(shift.slotsTotal),
    payAmountVnd: String(shift.payAmountVnd),
    address: shift.address,
    latitude: shift.latitude ?? null,
    longitude: shift.longitude ?? null,
    locationNote: shift.locationNote ?? '',
    requirementsText: shift.requirements.join('\n'),
    benefitsText: shift.benefits.join('\n'),
  }
}

function parsePositiveInteger(value: string) {
  const parsed = Number(value)
  return Number.isInteger(parsed) ? parsed : Number.NaN
}

function parseLines(value: string) {
  return value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}

export const LOW_SHIFT_PAY_WARNING_VND = 50_000

export function getBusinessShiftPayWarning(payAmountVnd: string): string | null {
  if (!payAmountVnd.trim()) return null
  const amount = Number(payAmountVnd)
  if (!Number.isInteger(amount) || amount < 0 || amount >= LOW_SHIFT_PAY_WARNING_VND) return null
  return 'Tiền công dưới 50.000đ cho cả ca là khá thấp. Bạn vẫn có thể đăng, nhưng ca sẽ khó tìm người hơn.'
}

export function getBusinessShiftFormError(
  values: BusinessShiftFormValues,
  now = new Date(),
): string | null {
  if (!values.title.trim()) return 'Nhập tên ca để người làm biết mình sẽ làm gì.'
  if (!values.description.trim()) return 'Nhập mô tả ngắn về công việc trong ca.'
  if (!values.address.trim()) return 'Nhập địa chỉ nơi làm việc.'
  if ((values.latitude === null) !== (values.longitude === null)) {
    return 'Chọn đầy đủ vị trí trên bản đồ hoặc bỏ vị trí đã chọn.'
  }
  if (values.latitude !== null && (values.latitude < -90 || values.latitude > 90)) {
    return 'Vị trí trên bản đồ chưa hợp lệ.'
  }
  if (values.longitude !== null && (values.longitude < -180 || values.longitude > 180)) {
    return 'Vị trí trên bản đồ chưa hợp lệ.'
  }
  if (!values.startsAtLocal || !values.endsAtLocal) return 'Chọn đầy đủ giờ bắt đầu và kết thúc.'

  const startsAt = new Date(values.startsAtLocal)
  const endsAt = new Date(values.endsAtLocal)

  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
    return 'Thời gian ca chưa hợp lệ.'
  }
  if (startsAt.getTime() <= now.getTime()) return 'Ca phải bắt đầu trong tương lai.'
  if (endsAt.getTime() <= startsAt.getTime()) return 'Giờ kết thúc phải sau giờ bắt đầu.'

  const slotsTotal = parsePositiveInteger(values.slotsTotal)
  if (!Number.isFinite(slotsTotal) || slotsTotal < 1) {
    return 'Số người phải từ 1 trở lên.'
  }

  const payAmountVnd = parsePositiveInteger(values.payAmountVnd)
  if (!Number.isFinite(payAmountVnd) || payAmountVnd < 0) {
    return 'Tiền công chưa hợp lệ.'
  }

  return null
}

export function toShiftMutationInput(values: BusinessShiftFormValues): ShiftMutationInput {
  return {
    jobType: values.jobType,
    title: values.title.trim(),
    description: values.description.trim(),
    startsAt: new Date(values.startsAtLocal).toISOString(),
    endsAt: new Date(values.endsAtLocal).toISOString(),
    slotsTotal: Number(values.slotsTotal),
    payAmountVnd: Number(values.payAmountVnd),
    address: values.address.trim(),
    latitude: values.latitude,
    longitude: values.longitude,
    locationNote: values.locationNote.trim(),
    requirements: parseLines(values.requirementsText),
    benefits: parseLines(values.benefitsText),
  }
}
