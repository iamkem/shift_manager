import type { ShiftFeedItem } from '../data/supabaseData.ts'
import type { WorkerJobFilter } from '../domain/navigation.ts'
import { ShiftBrowseSection, type ShiftBrowseCopy } from './ShiftBrowseSection.tsx'

const HERO_PHOTO_URL = 'https://images.unsplash.com/photo-1762390111542-fbd098059ee2?auto=format&fit=crop&w=1200&q=82'

const publicHomeBrowseCopy: ShiftBrowseCopy = {
  kicker: 'Ca làm tại Huế',
  heading: 'Ca đang cần người',
  loading: 'Đang tải các ca đang cần người…',
  loadErrorHeading: 'Chưa tải được danh sách ca',
  loadErrorBody: 'Thử lại sau một chút nhé.',
  marketplaceEmptyHeading: 'Hiện chưa có ca nào cần người',
  marketplaceEmptyBody: 'Bạn có thể quay lại sau để xem ca mới.',
  filteredEmptyHeading: 'Không có ca phù hợp với lựa chọn này',
  filteredEmptyBody: 'Thử xem loại công việc khác.',
  showCount: false,
}

export interface PublicHomeProps {
  items: ShiftFeedItem[]
  loading: boolean
  errorMessage: string | null
  filter: WorkerJobFilter
  onFilterChange: (filter: WorkerJobFilter) => void
  onOpenShift: (item: ShiftFeedItem) => void
  onOpenWorkplace: (item: ShiftFeedItem) => void
  onRetry: () => void
  onWorkerCta: () => void
  onBusinessIntent: () => void
}

function BenefitIcon({ kind }: { kind: 'money' | 'verified' | 'free' }) {
  if (kind === 'money') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M8 5h8l1.4 3H6.6L8 5Z" />
        <path d="M6.5 9h11l2 4.4v4.1a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-4.1L6.5 9Z" />
        <path d="M12 11.5v5M14 13h-3a1.5 1.5 0 0 0 0 3h2a1.5 1.5 0 0 0 0-3" />
      </svg>
    )
  }

  if (kind === 'verified') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="m12 3 7 3v5c0 4.6-2.9 8-7 10-4.1-2-7-5.4-7-10V6l7-3Z" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    )
  }

  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="8" />
      <path d="M8.8 8.8 15.2 15.2M15.2 8.8 8.8 15.2" />
    </svg>
  )
}

function StepIcon({ kind }: { kind: 'browse' | 'choose' | 'work' }) {
  if (kind === 'browse') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="4" y="5" width="16" height="14" rx="3" />
        <path d="M8 9h8M8 13h5" />
      </svg>
    )
  }

  if (kind === 'choose') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="8" />
        <path d="m8.5 12 2.2 2.2 4.8-5" />
      </svg>
    )
  }

  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 8V6.5A2.5 2.5 0 0 1 9.5 4h5A2.5 2.5 0 0 1 17 6.5V8" />
      <rect x="4" y="8" width="16" height="11" rx="3" />
      <path d="M4 12.5c2.6 1 5.3 1.5 8 1.5s5.4-.5 8-1.5M10 13.5h4" />
    </svg>
  )
}

export function PublicHome({
  items,
  loading,
  errorMessage,
  filter,
  onFilterChange,
  onOpenShift,
  onOpenWorkplace,
  onRetry,
  onWorkerCta,
  onBusinessIntent,
}: PublicHomeProps) {
  return (
    <main className="page-container public-home">
      <section className="public-home__hero" aria-labelledby="public-home-title">
        <div className="public-home__hero-copy">
          <p className="eyebrow">Tìm ca làm tại Huế</p>
          <h1 id="public-home-title">Rảnh ca nào, làm ca đó.</h1>
          <p>Biết rõ công việc, giờ làm và tiền công trước khi nhận ca.</p>
          <div className="public-home__hero-actions">
            <button type="button" className="primary-button" onClick={onWorkerCta}>Xem ca cần người</button>
            <button type="button" className="secondary-button" onClick={onBusinessIntent}>Tôi cần người làm</button>
          </div>
        </div>

        <div className="public-home__hero-visual" aria-label="Minh họa một ca làm tại Huế">
          <img
            className="public-home__hero-photo"
            src={HERO_PHOTO_URL}
            alt="Nhân viên pha chế đang làm việc tại một quán cà phê ở Huế"
            loading="eager"
            fetchPriority="high"
          />
          <div className="public-home__hero-shift" aria-hidden="true">
            <span>Phục vụ quán cà phê</span>
            <strong>18:00–22:00</strong>
            <b>120.000đ</b>
          </div>
          <div className="public-home__hero-verified" aria-hidden="true">
            <span>✓</span>
            Đã xác minh
          </div>
        </div>
      </section>

      <section className="public-home__benefits" aria-label="Điểm cần biết">
        <div className="public-home__benefit">
          <span className="public-home__benefit-icon"><BenefitIcon kind="money" /></span>
          <span>Biết trước tiền công</span>
        </div>
        <div className="public-home__benefit">
          <span className="public-home__benefit-icon"><BenefitIcon kind="verified" /></span>
          <span>Nơi làm việc đã được xác minh</span>
        </div>
        <div className="public-home__benefit">
          <span className="public-home__benefit-icon"><BenefitIcon kind="free" /></span>
          <span>Nhận ca không mất phí</span>
        </div>
      </section>

      <ShiftBrowseSection
        sectionId="public-open-shifts"
        items={items}
        loading={loading}
        errorMessage={errorMessage}
        filter={filter}
        copy={publicHomeBrowseCopy}
        onFilterChange={onFilterChange}
        onOpenShift={onOpenShift}
        onOpenWorkplace={onOpenWorkplace}
        onRetry={onRetry}
      />

      <section className="public-home__how" aria-labelledby="public-home-how-title">
        <div className="public-home__section-heading">
          <h2 id="public-home-how-title">Cách dùng ShiftHuế</h2>
          <p>Chọn một ca hợp lịch, rồi đi làm như đã hẹn.</p>
        </div>
        <div className="public-home__steps">
          <article className="public-home__step">
            <span className="public-home__step-icon"><StepIcon kind="browse" /></span>
            <h3>Xem ca</h3>
            <p>Biết công việc, giờ làm và tiền công.</p>
          </article>
          <article className="public-home__step">
            <span className="public-home__step-icon"><StepIcon kind="choose" /></span>
            <h3>Nhận ca</h3>
            <p>Chọn ca phù hợp với lịch của bạn.</p>
          </article>
          <article className="public-home__step">
            <span className="public-home__step-icon"><StepIcon kind="work" /></span>
            <h3>Đi làm</h3>
            <p>Đến đúng giờ và nhận tiền công trực tiếp.</p>
          </article>
        </div>
      </section>

      <section className="public-home__business-cta" aria-labelledby="public-home-business-title">
        <div className="public-home__business-copy">
          <p className="eyebrow">Dành cho nơi làm việc</p>
          <h2 id="public-home-business-title">Cần thêm người cho một ca?</h2>
          <p>Đăng giờ làm, công việc và tiền công để tìm người phù hợp tại Huế.</p>
          <button type="button" className="primary-button" onClick={onBusinessIntent}>Đăng ca tìm người</button>
          <small>Có thể đăng ca ngay. Xác minh nơi làm việc để tăng độ tin cậy.</small>
        </div>

        <div className="public-home__business-preview" aria-label="Ví dụ thông tin một ca đăng">
          <div className="public-home__business-preview-top">
            <span className="public-home__business-preview-mark" aria-hidden="true">S</span>
            <div>
              <small>Ca cần người</small>
              <strong>Nhân viên phục vụ</strong>
            </div>
            <span className="public-home__business-preview-status">Bản nháp</span>
          </div>
          <div className="public-home__business-preview-time">
            <span>Thứ 7</span>
            <strong>18:00–22:00</strong>
          </div>
          <div className="public-home__business-preview-meta">
            <span><small>Số người</small><strong>2 người</strong></span>
            <span><small>Tiền công</small><strong>120.000đ/người</strong></span>
          </div>
        </div>
      </section>

      <footer className="public-home__footer">ShiftHuế — Việc làm theo ca tại Huế</footer>
    </main>
  )
}
