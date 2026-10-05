import type { Business, Shift } from '../domain/models.ts'
import { getMarketplaceMediaPublicUrl } from '../lib/marketplaceMedia.ts'
import {
  formatDuration,
  formatShiftDate,
  formatShiftTimeRange,
  formatVnd,
  jobTypeLabels,
} from '../domain/presentation.ts'
import { MarketplaceImage } from './MarketplaceImage.tsx'
import { WorkplaceIdentity } from './WorkplaceIdentity.tsx'

interface ShiftCardProps {
  shift: Shift
  business: Business
  remainingSlots: number
  isManagedByCurrentUser?: boolean
  onOpen: () => void
  onOpenWorkplace?: () => void
}

export function ShiftCard({
  shift,
  business,
  remainingSlots,
  isManagedByCurrentUser = false,
  onOpen,
  onOpenWorkplace,
}: ShiftCardProps) {
  const visualPath = shift.imagePath ?? business.coverPath ?? business.avatarPath
  const visualUrl = getMarketplaceMediaPublicUrl(visualPath)
  const visualAlt = shift.imagePath
    ? `Ảnh ca ${shift.title}`
    : visualUrl
      ? `Không gian ${business.name}`
      : ''

  return (
    <article className="shift-card shift-card--visual">
      <button
        className="shift-card__media-button"
        type="button"
        onClick={onOpen}
        aria-label={`Xem ca ${shift.title}`}
      >
        <MarketplaceImage
          className="shift-card__media"
          src={visualUrl}
          alt={visualAlt}
          fallbackLabel={business.name}
        />
      </button>

      <div className="shift-card__body">
        <WorkplaceIdentity business={business} onOpen={onOpenWorkplace} compact />

        <button className="shift-card__button shift-card__open-button" type="button" onClick={onOpen}>
          <div className="shift-card__topline">
            <div className="shift-card__labels">
              <span className="shift-card__type">{jobTypeLabels[shift.jobType]}</span>
              {isManagedByCurrentUser ? (
                <span className="shift-card__own">Ca của nơi làm việc bạn</span>
              ) : null}
            </div>
            <span className="shift-card__slots">Còn {remainingSlots} chỗ</span>
          </div>

          <div className="shift-card__main">
            <h2>{shift.title}</h2>
            <strong className="shift-card__pay">{formatVnd(shift.payAmountVnd)}</strong>
          </div>

          <div className="shift-card__meta">
            <span>{formatShiftDate(shift.startsAt)}</span>
            <span>{formatShiftTimeRange(shift)}</span>
            <span>{formatDuration(shift)}</span>
          </div>

          <p className="shift-card__address">{shift.address}</p>
        </button>
      </div>
    </article>
  )
}
