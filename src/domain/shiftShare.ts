import type { Shift } from './models.ts'
import {
  formatShiftDate,
  formatShiftTimeRangeWithDayContext,
  formatVnd,
} from './presentation.ts'

const PRODUCTION_ORIGIN = 'https://shifthue.vn'

interface BuildShiftShareDataInput {
  shift: Shift
  businessName: string
  remainingSlots: number
  origin: string
}

function resolveShareOrigin(origin: string) {
  const url = new URL(origin)
  if (
    url.hostname === 'shifthue.vn'
    || url.hostname === 'www.shifthue.vn'
    || url.hostname === 'shifthue.vercel.app'
  ) {
    return PRODUCTION_ORIGIN
  }
  return url.origin
}

export interface ShiftShareData {
  title: string
  text: string
  url: string
}

export function buildShiftShareData({
  shift,
  businessName,
  remainingSlots,
  origin,
}: BuildShiftShareDataInput): ShiftShareData {
  const slotLabel = `${remainingSlots} chỗ còn lại`

  return {
    title: `Ca part-time tại ${businessName}`,
    text: [
      shift.title,
      `${formatShiftDate(shift.startsAt)} ${formatShiftTimeRangeWithDayContext(shift)}`,
      `${formatVnd(shift.payAmountVnd)}/ca`,
      slotLabel,
      shift.address,
    ].join(' · '),
    url: new URL(`/share/shifts/${encodeURIComponent(shift.id)}?v=2`, resolveShareOrigin(origin)).toString(),
  }
}

export function buildShiftShareCopyText(input: BuildShiftShareDataInput) {
  const { shift, businessName, remainingSlots } = input
  const data = buildShiftShareData(input)
  const peopleLabel = remainingSlots === 1 ? '1 bạn' : `${remainingSlots} bạn`

  return [
    `Cần ${peopleLabel} làm part-time – ${shift.title}`,
    businessName,
    `${formatShiftDate(shift.startsAt)} · ${formatShiftTimeRangeWithDayContext(shift)}`,
    `${formatVnd(shift.payAmountVnd)}/ca · ${shift.address}`,
    `Còn ${remainingSlots} chỗ`,
    `Xem và nhận ca: ${data.url}`,
  ].join('\n')
}
