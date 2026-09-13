import type { Business, Shift } from '../domain/models.ts'
import {
  formatDuration,
  formatShiftDate,
  formatShiftTimeRange,
  formatVnd,
  jobTypeLabels,
} from '../domain/presentation.ts'

interface ShiftCardProps {
  shift: Shift
  business: Business
  remainingSlots: number
  onOpen: () => void
}

export function ShiftCard({ shift, business, remainingSlots, onOpen }: ShiftCardProps) {
  return (
    <article className="shift-card">
      <button className="shift-card__button" type="button" onClick={onOpen}>
        <div className="shift-card__topline">
          <span className="shift-card__type">{jobTypeLabels[shift.jobType]}</span>
          <span className="shift-card__slots">Còn {remainingSlots} chỗ</span>
        </div>

        <div className="shift-card__main">
          <div>
            <p className="shift-card__business">
              {business.name}
              {business.isVerified ? (
                <span
                  className="shift-card__verified-mark"
                  aria-label="Đã xác minh bởi ShiftHuế"
                  data-tooltip="Đã xác minh bởi ShiftHuế"
                >
                  ✓
                </span>
              ) : null}
            </p>
            <h2>{shift.title}</h2>
          </div>
          <strong className="shift-card__pay">{formatVnd(shift.payAmountVnd)}</strong>
        </div>

        <div className="shift-card__meta">
          <span>{formatShiftDate(shift.startsAt)}</span>
          <span>{formatShiftTimeRange(shift)}</span>
          <span>{formatDuration(shift)}</span>
        </div>

        <p className="shift-card__address">{shift.address}</p>
      </button>
    </article>
  )
}
