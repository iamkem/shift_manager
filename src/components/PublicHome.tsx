import type { ShiftFeedItem } from '../data/supabaseData.ts'
import type { WorkerJobFilter } from '../domain/navigation.ts'
import { ShiftBrowseSection, type ShiftBrowseCopy } from './ShiftBrowseSection.tsx'

const HERO_PHOTO_URL = 'https://images.unsplash.com/photo-1762390111542-fbd098059ee2?auto=format&fit=crop&w=1200&q=82'

const publicHomeBrowseCopy: ShiftBrowseCopy = {
  kicker: 'Ca part-time ở Huế',
  heading: 'Các ca đang cần người',
  loading: 'Đang tải các ca đang cần người…',
  loadErrorHeading: 'Chưa tải được danh sách ca',
  loadErrorBody: 'Thử lại sau một chút nhé.',
  marketplaceEmptyHeading: 'Hiện chưa có ca nào cần người',
  marketplaceEmptyBody: 'ShiftHuế đang kết nối thêm các nơi làm việc tại Huế. Theo dõi Fanpage để biết khi có ca mới.',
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
  onOpenSupport: () => void
  businessFirst?: boolean
}

function BenefitIcon({ kind }: { kind: 'schedule' | 'money' | 'free' }) {
  if (kind === 'money') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M8 5h8l1.4 3H6.6L8 5Z" />
        <path d="M6.5 9h11l2 4.4v4.1a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-4.1L6.5 9Z" />
        <path d="M12 11.5v5M14 13h-3a1.5 1.5 0 0 0 0 3h2a1.5 1.5 0 0 0 0-3" />
      </svg>
    )
  }

  if (kind === 'schedule') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="4" y="5" width="16" height="15" rx="3" />
        <path d="M8 3v4M16 3v4M4 10h16M8 14h3" />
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
  onOpenSupport,
  businessFirst = false,
}: PublicHomeProps) {
  return (
    <main className="page-container public-home">
      <section className="public-home__hero" aria-labelledby="public-home-title">
        <div className="public-home__hero-copy">
          {businessFirst ? (
            <>
              <p className="eyebrow">Tìm người làm part-time theo ca ở Huế</p>
              <h1 id="public-home-title">Thiếu người cho một ca?</h1>
              <p>
                Nhân viên nghỉ đột xuất hoặc cần thêm người phụ vài tiếng?
                Đăng rõ giờ làm, công việc, địa điểm và tiền công để người đang rảnh tại Huế có thể xem và nhận ca.
              </p>
              <div className="public-home__hero-actions">
                <button type="button" className="primary-button" onClick={onBusinessIntent}>Đăng ca tìm người</button>
                <button type="button" className="secondary-button" onClick={onWorkerCta}>Tôi đang tìm việc part-time</button>
              </div>
            </>
          ) : (
            <>
              <p className="eyebrow">Việc part-time theo ca ở Huế</p>
              <h1 id="public-home-title">Rảnh ca nào, làm ca đó.</h1>
              <p>
                Tìm ca part-time vào lúc bạn rảnh. Biết trước làm gì, lúc nào, ở đâu và tiền công
                bao nhiêu — không cần theo lịch cố định cả tuần.
              </p>
              <div className="public-home__hero-actions">
                <button type="button" className="primary-button" onClick={onWorkerCta}>Xem ca part-time</button>
                <button type="button" className="secondary-button" onClick={onBusinessIntent}>Tôi cần tìm người</button>
              </div>
            </>
          )}
        </div>

        <div className="public-home__hero-visual" aria-label="Minh họa một ca làm tại Huế">
          <img
            className="public-home__hero-photo"
            src={HERO_PHOTO_URL}
            alt="Minh họa nhân viên đang làm việc trong quán cà phê"
            loading="eager"
            fetchPriority="high"
          />
          <div className="public-home__hero-shift" aria-hidden="true">
            <span>Ví dụ ca làm · Phục vụ quán cà phê</span>
            <strong>18:00–22:00</strong>
            <b>120.000đ</b>
          </div>
        </div>
      </section>

      <section className="public-home__benefits" aria-label="Lợi ích khi tìm ca part-time">
        <div className="public-home__benefit">
          <span className="public-home__benefit-icon"><BenefitIcon kind="schedule" /></span>
          <span>Chủ động chọn ca</span>
        </div>
        <div className="public-home__benefit">
          <span className="public-home__benefit-icon"><BenefitIcon kind="money" /></span>
          <span>Biết trước tiền công</span>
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
        marketplaceEmptyExtra={(
          <div className="public-home__empty-actions">
            <a href="https://www.facebook.com/shifthue" target="_blank" rel="noopener noreferrer">Theo dõi ShiftHuế trên Facebook ↗</a>
            <button type="button" className="secondary-button" onClick={onBusinessIntent}>Bạn cần thêm người? Đăng ca tại đây</button>
          </div>
        )}
      />

      <section className="public-home__how" aria-labelledby="public-home-how-title">
        <div className="public-home__section-heading">
          <h2 id="public-home-how-title">Làm part-time theo ca</h2>
          <p>Không cần làm cố định cả tuần. Có thời gian rảnh thì chọn một ca phù hợp.</p>
        </div>
        <div className="public-home__steps">
          <article className="public-home__step">
            <span className="public-home__step-icon"><StepIcon kind="browse" /></span>
            <h3>Xem ca đang cần người</h3>
            <p>Biết trước giờ làm, việc cần làm và tiền công.</p>
          </article>
          <article className="public-home__step">
            <span className="public-home__step-icon"><StepIcon kind="choose" /></span>
            <h3>Nhận ca phù hợp</h3>
            <p>Chọn ca đúng lúc bạn rảnh.</p>
          </article>
          <article className="public-home__step">
            <span className="public-home__step-icon"><StepIcon kind="work" /></span>
            <h3>Đi làm đúng hẹn</h3>
            <p>Đến đúng giờ và nhận tiền công trực tiếp.</p>
          </article>
        </div>
      </section>

      <section className="public-home__business-cta" aria-labelledby="public-home-business-title">
        <div className="public-home__business-copy">
          <p className="eyebrow">Dành cho nơi cần người làm</p>
          <h2 id="public-home-business-title">Thiếu người cho một ca? Đăng ca tìm người.</h2>
          <p>
            Nhân viên nghỉ đột xuất, cuối tuần đông khách hoặc cần thêm người phụ vài tiếng?
            Đăng ca lên ShiftHuế để người đang rảnh có thể xem và nhận.
          </p>
          <button type="button" className="primary-button" onClick={onBusinessIntent}>Đăng ca tìm người</button>
          <small>
            Đăng ca xong, bạn có thể chia sẻ qua Facebook, Zalo hoặc Messenger. Có thể xác minh
            nơi làm việc để người nhận ca yên tâm hơn.
          </small>
        </div>

        <div className="public-home__business-preview" aria-label="Ví dụ ca part-time">
          <div className="public-home__business-preview-top">
            <span className="public-home__business-preview-mark" aria-hidden="true">S</span>
            <div>
              <small>Ví dụ ca part-time</small>
              <strong>Nhân viên phục vụ</strong>
            </div>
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

      <footer className="public-home__footer">ShiftHuế — Việc part-time theo ca ở Huế</footer>
      <button type="button" className="public-home__support-float" onClick={onOpenSupport}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.7-3.4A7.5 7.5 0 1 1 20 11.5Z" />
          <path d="M9 11.5h7" />
        </svg>
        <span>Góp ý &amp; liên hệ</span>
      </button>
    </main>
  )
}
