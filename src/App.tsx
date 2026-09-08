import { useEffect, useState } from 'react'
import { BookingModal } from './components/BookingModal.tsx'
import { ShiftCard } from './components/ShiftCard.tsx'
import { getBookingGuard, getRemainingSlots } from './domain/booking.ts'
import { demoBookings, demoBusinesses, demoShifts } from './domain/fixtures.ts'
import type { JobType, Shift, ShiftBooking } from './domain/models.ts'
import {
  formatDuration,
  formatShiftDate,
  formatShiftTimeRange,
  formatVnd,
  jobTypeLabels,
} from './domain/presentation.ts'

const CURRENT_WORKER_ID = 'worker-demo'
type ShiftFilter = 'all' | JobType

const filters: Array<{ value: ShiftFilter; label: string }> = [
  { value: 'all', label: 'Tất cả' },
  { value: 'service', label: 'Phục vụ' },
  { value: 'kitchen_support', label: 'Phụ bếp' },
  { value: 'event_setup', label: 'Setup' },
  { value: 'event_staff', label: 'Sự kiện' },
]

function usePathname() {
  const [pathname, setPathname] = useState(() => window.location.pathname)

  useEffect(() => {
    const handlePopState = () => setPathname(window.location.pathname)
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  function navigate(path: string) {
    if (path === pathname) return
    window.history.pushState({}, '', path)
    setPathname(path)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return { pathname, navigate }
}

export function App() {
  const { pathname, navigate } = usePathname()
  const [bookings, setBookings] = useState<ShiftBooking[]>(demoBookings)
  const [filter, setFilter] = useState<ShiftFilter>('all')
  const [bookingShift, setBookingShift] = useState<Shift | null>(null)

  const shiftMatch = pathname.match(/^\/shifts\/([^/]+)$/)
  const selectedShift = shiftMatch
    ? demoShifts.find((shift) => shift.id === shiftMatch[1])
    : undefined

  function getBusiness(shift: Shift) {
    return demoBusinesses.find((business) => business.id === shift.businessId)!
  }

  function handleConfirmBooking(shift: Shift) {
    const guard = getBookingGuard({
      shift,
      bookings,
      workerId: CURRENT_WORKER_ID,
    })

    if (!guard.allowed) {
      setBookingShift(null)
      return
    }

    setBookings((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        shiftId: shift.id,
        workerId: CURRENT_WORKER_ID,
        status: 'booked',
        bookedAt: new Date().toISOString(),
      },
    ])
    setBookingShift(null)
  }

  return (
    <div className="site-shell">
      <header className="topbar">
        <button className="brand" type="button" onClick={() => navigate('/')} aria-label="Về danh sách ca">
          <span className="brand__mark">S</span>
          <span>ShiftHuế</span>
        </button>
        <div className="topbar__location" aria-label="Khu vực hiện tại">
          <span className="location-dot" />
          Huế
        </div>
      </header>

      {pathname === '/' ? (
        <ShiftFeed
          bookings={bookings}
          filter={filter}
          onFilterChange={setFilter}
          onOpenShift={(shift) => navigate(`/shifts/${shift.id}`)}
          getBusiness={getBusiness}
        />
      ) : selectedShift ? (
        <ShiftDetail
          shift={selectedShift}
          bookings={bookings}
          onBack={() => navigate('/')}
          onBook={() => setBookingShift(selectedShift)}
          business={getBusiness(selectedShift)}
        />
      ) : (
        <main className="page-container empty-state">
          <p className="eyebrow">Không tìm thấy ca</p>
          <h1>Ca này không còn ở đây.</h1>
          <p>Có thể đường dẫn đã cũ. Quay lại danh sách để xem những ca đang mở.</p>
          <button className="primary-button" type="button" onClick={() => navigate('/')}>
            Xem ca đang mở
          </button>
        </main>
      )}

      {bookingShift ? (
        <BookingModal
          shift={bookingShift}
          business={getBusiness(bookingShift)}
          onClose={() => setBookingShift(null)}
          onConfirm={() => handleConfirmBooking(bookingShift)}
        />
      ) : null}
    </div>
  )
}

interface ShiftFeedProps {
  bookings: ShiftBooking[]
  filter: ShiftFilter
  onFilterChange: (filter: ShiftFilter) => void
  onOpenShift: (shift: Shift) => void
  getBusiness: (shift: Shift) => ReturnType<typeof demoBusinesses.find>
}

function ShiftFeed({
  bookings,
  filter,
  onFilterChange,
  onOpenShift,
  getBusiness,
}: ShiftFeedProps) {
  const visibleShifts = demoShifts.filter(
    (shift) => shift.status === 'open' && (filter === 'all' || shift.jobType === filter),
  )

  return (
    <main className="page-container feed-page">
      <section className="feed-hero" aria-labelledby="feed-title">
        <div>
          <p className="eyebrow">Ca làm tại Huế</p>
          <h1 id="feed-title">Rảnh ca nào, làm ca đó.</h1>
          <p>Chọn ca hợp lịch, xem rõ việc và tiền công trước khi đặt.</p>
        </div>
        <div className="feed-hero__stat">
          <strong>{demoShifts.length}</strong>
          <span>ca đang mở</span>
        </div>
      </section>

      <section className="shift-section" aria-labelledby="available-shifts-title">
        <div className="section-heading">
          <div>
            <p className="section-kicker">Gợi ý cho bạn</p>
            <h2 id="available-shifts-title">Ca sắp tới</h2>
          </div>
          <span className="section-count">{visibleShifts.length} ca</span>
        </div>

        <div className="filter-row" aria-label="Lọc theo công việc">
          {filters.map((item) => (
            <button
              className={`filter-chip${filter === item.value ? ' filter-chip--active' : ''}`}
              type="button"
              key={item.value}
              aria-pressed={filter === item.value}
              onClick={() => onFilterChange(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="shift-list">
          {visibleShifts.map((shift) => {
            const business = getBusiness(shift)
            if (!business) return null

            return (
              <ShiftCard
                key={shift.id}
                shift={shift}
                business={business}
                remainingSlots={getRemainingSlots(shift, bookings)}
                onOpen={() => onOpenShift(shift)}
              />
            )
          })}
        </div>
      </section>
    </main>
  )
}

interface ShiftDetailProps {
  shift: Shift
  business: NonNullable<ReturnType<typeof demoBusinesses.find>>
  bookings: ShiftBooking[]
  onBack: () => void
  onBook: () => void
}

function ShiftDetail({ shift, business, bookings, onBack, onBook }: ShiftDetailProps) {
  const remainingSlots = getRemainingSlots(shift, bookings)
  const bookingGuard = getBookingGuard({
    shift,
    bookings,
    workerId: CURRENT_WORKER_ID,
  })

  const actionLabel = bookingGuard.allowed
    ? 'Đặt ca này'
    : bookingGuard.reason === 'already_booked'
      ? 'Bạn đã đặt ca này'
      : bookingGuard.reason === 'shift_full'
        ? 'Ca đã đủ người'
        : 'Ca không còn nhận đặt'

  return (
    <main className="page-container detail-page">
      <button className="back-button" type="button" onClick={onBack}>
        <span aria-hidden="true">←</span>
        Danh sách ca
      </button>

      <div className="detail-layout">
        <article className="detail-content">
          <div className="detail-heading">
            <span className="shift-card__type">{jobTypeLabels[shift.jobType]}</span>
            <p className="detail-business">
              {business.name}
              {business.isVerified ? <span className="verified-badge">✓ Đã xác minh</span> : null}
            </p>
            <h1>{shift.title}</h1>
            <p className="detail-address">{shift.address}</p>
          </div>

          <div className="detail-facts">
            <div>
              <span>Ngày làm</span>
              <strong>{formatShiftDate(shift.startsAt)}</strong>
            </div>
            <div>
              <span>Thời gian</span>
              <strong>{formatShiftTimeRange(shift)}</strong>
              <small>{formatDuration(shift)}</small>
            </div>
            <div>
              <span>Chỗ còn lại</span>
              <strong>{remainingSlots}/{shift.slotsTotal} chỗ</strong>
            </div>
          </div>

          <section className="detail-section">
            <h2>Công việc trong ca</h2>
            <p>{shift.description}</p>
          </section>

          <section className="detail-section">
            <h2>Bạn cần chuẩn bị</h2>
            <ul className="detail-list">
              {shift.requirements.map((requirement) => (
                <li key={requirement}>{requirement}</li>
              ))}
            </ul>
          </section>

          {shift.benefits.length > 0 ? (
            <section className="detail-section">
              <h2>Trong ca có</h2>
              <ul className="detail-list detail-list--positive">
                {shift.benefits.map((benefit) => (
                  <li key={benefit}>{benefit}</li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="workplace-card">
            <div className="workplace-card__avatar">{business.name.charAt(0)}</div>
            <div>
              <p>Nơi làm việc</p>
              <strong>{business.name}</strong>
              <span>{business.address}</span>
            </div>
            {business.isVerified ? <span className="verified-badge">✓ Đã xác minh</span> : null}
          </section>
        </article>

        <aside className="booking-panel" aria-label="Thông tin đặt ca">
          <p className="booking-panel__label">Tiền công</p>
          <div className="booking-panel__pay">
            <strong>{formatVnd(shift.payAmountVnd)}</strong>
            <span>/ ca</span>
          </div>
          <p className="booking-panel__payment">Nơi làm việc trả trực tiếp sau ca trong giai đoạn beta.</p>
          <div className="booking-panel__divider" />
          <div className="booking-panel__row">
            <span>{formatShiftDate(shift.startsAt)}</span>
            <strong>{formatShiftTimeRange(shift)}</strong>
          </div>
          <div className="booking-panel__row">
            <span>Chỗ còn lại</span>
            <strong>{remainingSlots} chỗ</strong>
          </div>
          <button
            className="primary-button primary-button--full"
            type="button"
            disabled={!bookingGuard.allowed}
            onClick={onBook}
          >
            {actionLabel}
          </button>
          <p className="booking-panel__free">Đặt ca miễn phí · Không cần nộp CV</p>
        </aside>
      </div>
    </main>
  )
}
