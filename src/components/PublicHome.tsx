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
  marketplaceEmptyHeading: 'Chưa có ca nào đang cần người',
  marketplaceEmptyBody: 'ShiftHuế đang kết nối thêm các quán và cửa hàng tại Huế. Theo dõi Fanpage để biết khi có ca mới.',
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
  hasMore?: boolean
  onLoadMore?: () => void
  loadingMore?: boolean
  onWorkerCta: () => void
  onBusinessIntent: () => void
  onOpenSupport: () => void
  businessFirst?: boolean
  businessOnly?: boolean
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
  hasMore = false,
  onLoadMore,
  loadingMore = false,
  onWorkerCta,
  onBusinessIntent,
  onOpenSupport,
  businessFirst = false,
  businessOnly = false,
}: PublicHomeProps) {
  const businessSection = (
    <section className="public-home__business-cta" aria-labelledby="public-home-business-title">
      <div className="public-home__business-copy">
        <p className="eyebrow">Dành cho quán và cửa hàng</p>
        <h2 id="public-home-business-title">
          {businessFirst ? 'Đăng ca rõ ràng, dễ chia sẻ.' : 'Thiếu người cho một ca? Đăng ca tìm người.'}
        </h2>
        {businessFirst ? (
          <p>
            Đăng ca với công việc, thời gian và tiền công rõ ràng. Theo dõi người nhận ca
            và tình trạng ca ngay trên ShiftHuế.
          </p>
        ) : (
          <p>
            Nhân viên nghỉ đột xuất hoặc cuối tuần đông khách? Đăng ca với thời gian, công việc,
            địa điểm và tiền công rõ ràng để người đang rảnh tại Huế có thể xem và nhận.
          </p>
        )}
        <button type="button" className="primary-button" onClick={onBusinessIntent}>Đăng ca tìm người</button>
        <small>
          Bạn có thể chia sẻ ca qua Facebook, Zalo hoặc Messenger để tiếp cận thêm người tìm việc.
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
  )

  return (
    <main className={`page-container public-home${businessFirst ? ' public-home--business-first' : ''}${businessOnly ? ' public-home--business-only' : ''}`}>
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
                {businessOnly ? null : (
                  <button type="button" className="secondary-button" onClick={onWorkerCta}>Tôi đang tìm việc part-time</button>
                )}
              </div>
            </>
          ) : (
            <>
              <p className="eyebrow">Việc part-time theo ca ở Huế</p>
              <h1 id="public-home-title">Rảnh ca nào, làm ca đó.</h1>
              <p>
                Tìm việc part-time theo thời gian rảnh của bạn. Xem rõ giờ làm, công việc,
                địa điểm và tiền công trước khi nhận ca.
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
            <span className="public-home__hero-shift-example">Ví dụ ca làm</span>
            <span>Phục vụ quán cà phê</span>
            <strong>18:00–22:00</strong>
            <b>120.000đ</b>
          </div>
        </div>
      </section>

      {businessFirst && !businessOnly ? businessSection : null}

      {businessOnly ? (
        <section className="public-home__business-flow" aria-labelledby="public-home-business-flow-title">
          <div className="public-home__section-heading">
            <p className="eyebrow">Một ca cụ thể, thông tin rõ ràng</p>
            <h2 id="public-home-business-flow-title">Đăng ca rõ ràng. Theo dõi dễ dàng.</h2>
            <p>
              Chỉ cần đăng đúng ca đang thiếu người với giờ làm, công việc, địa điểm và tiền công rõ ràng.
              Người đang rảnh tại Huế có thể xem và nhận ca phù hợp.
            </p>
          </div>
          <div className="public-home__business-flow-steps">
            <article>
              <span>01</span>
              <div>
                <h3>Đăng ca cần thêm người</h3>
                <p>Ghi rõ giờ làm, công việc, địa điểm, tiền công và số người cần.</p>
              </div>
            </article>
            <article>
              <span>02</span>
              <div>
                <h3>Người phù hợp có thể nhận</h3>
                <p>Người đang rảnh tại Huế có thể xem thông tin và đăng ký nhận ca.</p>
              </div>
            </article>
            <article>
              <span>03</span>
              <div>
                <h3>Theo dõi và xác nhận</h3>
                <p>Xem người đã nhận, xác nhận tham gia và theo dõi tình trạng của ca.</p>
              </div>
            </article>
          </div>
          <button type="button" className="primary-button public-home__business-flow-cta" onClick={onBusinessIntent}>
            Đăng ca tìm người
          </button>
        </section>
      ) : (
        <>
          {businessFirst ? <p className="public-home__worker-intro">Dành cho người tìm việc</p> : null}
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
            hasMore={hasMore}
            onLoadMore={onLoadMore}
            loadingMore={loadingMore}
            hideFiltersWhenEmpty
            marketplaceEmptyExtra={(
              <div className="public-home__empty-actions">
                <a href="https://www.facebook.com/shifthue" target="_blank" rel="noopener noreferrer">Theo dõi ShiftHuế trên Facebook ↗</a>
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
                <p>Hoàn thành ca và nhận tiền công theo thỏa thuận.</p>
              </article>
            </div>
          </section>

          {!businessFirst ? businessSection : null}
        </>
      )}

      <footer className="public-home__footer">ShiftHuế — Việc part-time theo ca ở Huế</footer>
      {businessOnly ? null : (
        <button type="button" className="public-home__support-float" onClick={onOpenSupport}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.7-3.4A7.5 7.5 0 1 1 20 11.5Z" />
            <path d="M9 11.5h7" />
          </svg>
          <span>Góp ý &amp; liên hệ</span>
        </button>
      )}
    </main>
  )
}
