import type { Shift } from './models.ts'
import { buildFeedShiftUrl } from './navigation.ts'
import {
  formatShiftDate,
  formatShiftTimeRangeWithDayContext,
  formatVnd,
} from './presentation.ts'

interface BuildShiftShareDataInput {
  shift: Shift
  businessName: string
  remainingSlots: number
  origin: string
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
    url: new URL(buildFeedShiftUrl(shift.id), origin).toString(),
  }
}
