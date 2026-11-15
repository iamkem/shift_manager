import { useState, type ReactNode } from 'react'
import type { ShiftFeedItem } from '../data/supabaseData.ts'
import type { WorkerJobFilter } from '../domain/navigation.ts'
import { ShiftCard } from './ShiftCard.tsx'

const WORKER_FEED_PAGE_SIZE = 8

const filters: Array<{ value: WorkerJobFilter; label: string }> = [
  { value: 'all', label: 'Tất cả' },
  { value: 'service', label: 'Phục vụ' },
  { value: 'kitchen_support', label: 'Phụ bếp' },
  { value: 'event_setup', label: 'Chuẩn bị sự kiện' },
  { value: 'event_staff', label: 'Sự kiện' },
]

export interface ShiftBrowseCopy {
  kicker: string
  heading: string
  loading: string
  loadErrorHeading: string
  loadErrorBody?: string
  marketplaceEmptyHeading: string
  marketplaceEmptyBody: string
  filteredEmptyHeading: string
  filteredEmptyBody: string
  showCount: boolean
}

export interface ShiftBrowseSectionProps {
  items: ShiftFeedItem[]
  loading: boolean
  errorMessage: string | null
  filter: WorkerJobFilter
  copy: ShiftBrowseCopy
  onFilterChange: (filter: WorkerJobFilter) => void
  onOpenShift: (item: ShiftFeedItem) => void
  onOpenWorkplace?: (item: ShiftFeedItem) => void
  onRetry: () => void
  hasMore?: boolean
  onLoadMore?: () => void
  loadingMore?: boolean
  sectionId?: string
  marketplaceEmptyExtra?: ReactNode
  hideFiltersWhenEmpty?: boolean
}

export function ShiftBrowseSection({
  items,
  loading,
  errorMessage,
  filter,
  copy,
  onFilterChange,
  onOpenShift,
  onOpenWorkplace,
  onRetry,
  hasMore = false,
  onLoadMore,
  loadingMore = false,
  sectionId,
  marketplaceEmptyExtra,
  hideFiltersWhenEmpty = false,
}: ShiftBrowseSectionProps) {
  const [showAll, setShowAll] = useState(false)
  const matchingItems = items.filter((item) => filter === 'all' || item.shift.jobType === filter)
    .sort((left, right) => new Date(left.shift.startsAt).getTime() - new Date(right.shift.startsAt).getTime())
  const visibleItems = showAll ? matchingItems : matchingItems.slice(0, WORKER_FEED_PAGE_SIZE)
  const marketplaceEmpty = !loading && !errorMessage && items.length === 0
  const filteredEmpty = !loading && !errorMessage && items.length > 0 && matchingItems.length === 0
  const headingId = `${sectionId ?? 'available-shifts'}-title`

  return (
    <section className="shift-section" id={sectionId} aria-labelledby={headingId}>
      <div className="section-heading">
        <div>
          <p className="section-kicker">{copy.kicker}</p>
          <h2 id={headingId} tabIndex={sectionId ? -1 : undefined}>{copy.heading}</h2>
        </div>
        {copy.showCount ? <span className="section-count">{matchingItems.length} ca</span> : null}
      </div>

      {!(hideFiltersWhenEmpty && marketplaceEmpty) ? (
        <div className="filter-row" aria-label="Lọc theo công việc">
          {filters.map((item) => (
            <button
              className={`filter-chip${filter === item.value ? ' filter-chip--active' : ''}`}
              type="button"
              key={item.value}
              aria-pressed={filter === item.value}
              onClick={() => {
                setShowAll(false)
                onFilterChange(item.value)
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}

      {loading ? (
        <div className="data-state">
          <strong>{copy.loading}</strong>
        </div>
      ) : errorMessage ? (
        <div className="data-state data-state--error">
          <strong>{copy.loadErrorHeading}</strong>
          <span>{copy.loadErrorBody ?? errorMessage}</span>
          <button className="secondary-button" type="button" onClick={onRetry}>Thử lại</button>
        </div>
      ) : marketplaceEmpty ? (
        <div className="data-state data-state--empty">
          <strong>{copy.marketplaceEmptyHeading}</strong>
          <span>{copy.marketplaceEmptyBody}</span>
          {marketplaceEmptyExtra}
        </div>
      ) : filteredEmpty ? (
        <div className="data-state data-state--empty">
          <strong>{copy.filteredEmptyHeading}</strong>
          <span>{copy.filteredEmptyBody}</span>
        </div>
      ) : (
        <>
          <div className="shift-list">
            {visibleItems.map((item) => (
              <ShiftCard
                key={item.shift.id}
                shift={item.shift}
                business={item.business}
                remainingSlots={item.remainingSlots}
                isManagedByCurrentUser={item.isManagedByCurrentUser}
                onOpen={() => onOpenShift(item)}
                onOpenWorkplace={onOpenWorkplace ? () => onOpenWorkplace(item) : undefined}
              />
            ))}
          </div>
          {matchingItems.length > WORKER_FEED_PAGE_SIZE ? (
            <button
              className="secondary-button worker-feed-more"
              type="button"
              onClick={() => setShowAll((current) => !current)}
            >
              {showAll ? 'Thu gọn' : `Xem thêm ${matchingItems.length - WORKER_FEED_PAGE_SIZE} ca`}
            </button>
          ) : null}
          {hasMore && onLoadMore ? (
            <button
              className="secondary-button worker-feed-more"
              type="button"
              disabled={loadingMore}
              onClick={onLoadMore}
            >
              {loadingMore ? 'Đang tải…' : 'Tải thêm ca'}
            </button>
          ) : null}
        </>
      )}
    </section>
  )
}
