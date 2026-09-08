import type { JobType, Shift } from './models.ts'

export interface BusinessShiftFormValues {
  jobType: JobType
  title: string
  description: string
  startsAtLocal: string
  endsAtLocal: string
  slotsTotal: string
  payAmountVnd: string
  address: string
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
  requirements: string[]
  benefits: string[]
}

function formatDateTimeLocal(value: string) {
  const date = new Date(value)
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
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

export function getBusinessShiftFormError(
  values: BusinessShiftFormValues,
  now = new Date(),
): string | null {
  if (!values.title.trim()) return 'Nhập tên ca để worker biết mình sẽ làm gì.'
  if (!values.description.trim()) return 'Nhập mô tả ngắn về công việc trong ca.'
  if (!values.address.trim()) return 'Nhập địa chỉ nơi làm việc.'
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
    return 'Số lượng worker phải từ 1 trở lên.'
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
    requirements: parseLines(values.requirementsText),
    benefits: parseLines(values.benefitsText),
  }
}
