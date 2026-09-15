import type { ShiftFeedItem } from '../data/supabaseData.ts'
import type { WorkerJobFilter } from '../domain/navigation.ts'
import { ShiftBrowseSection, type ShiftBrowseCopy } from './ShiftBrowseSection.tsx'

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
  onRetry: () => void
  onWorkerCta: () => void
  onBusinessIntent: () => void
}

export function PublicHome({
  items,
  loading,
  errorMessage,
  filter,
  onFilterChange,
  onOpenShift,
  onRetry,
  onWorkerCta,
  onBusinessIntent,
}: PublicHomeProps) {
  return (
    <main className="page-container public-home">
      <section className="public-home__hero" aria-labelledby="public-home-title">
        <div>
          <p className="eyebrow">Tìm ca làm tại Huế</p>
          <h1 id="public-home-title">Rảnh ca nào, làm ca đó.</h1>
          <p>Biết rõ công việc, giờ làm và tiền công trước khi nhận ca.</p>
          <div className="public-home__hero-actions">
            <button type="button" className="primary-button" onClick={onWorkerCta}>Xem ca cần người</button>
            <button type="button" className="secondary-button" onClick={onBusinessIntent}>Tôi cần người làm</button>
          </div>
        </div>
      </section>

      <section className="public-home__trust" aria-label="Điểm cần biết">
        <div className="public-home__trust-item">
          <span className="public-home__trust-mark" aria-hidden="true">✓</span>
          <span>Biết trước tiền công</span>
        </div>
        <div className="public-home__trust-item">
          <span className="public-home__trust-mark" aria-hidden="true">✓</span>
          <span>Nơi làm việc đã được xác minh</span>
        </div>
        <div className="public-home__trust-item">
          <span className="public-home__trust-mark" aria-hidden="true">✓</span>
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
        onRetry={onRetry}
      />

      <section className="public-home__how" aria-labelledby="public-home-how-title">
        <h2 id="public-home-how-title">Cách dùng ShiftHuế</h2>
        <div className="public-home__paths">
          <article className="public-home__path">
            <h3>Bạn muốn tìm ca</h3>
            <ol>
              <li><strong>Xem ca</strong><span>Xem công việc, giờ làm và tiền công.</span></li>
              <li><strong>Chọn ca phù hợp</strong><span>Nhận ca phù hợp với lịch của bạn.</span></li>
              <li><strong>Đi làm</strong><span>Đi làm đúng giờ và nhận tiền công trực tiếp từ nơi làm việc.</span></li>
            </ol>
          </article>
          <article className="public-home__path">
            <h3>Bạn cần người làm</h3>
            <ol>
              <li><strong>Đăng ca</strong><span>Ghi rõ công việc, giờ làm và tiền công.</span></li>
              <li><strong>Xem ai nhận ca</strong><span>Biết ai sẽ đến làm.</span></li>
              <li><strong>Xác nhận ca đã xong</strong><span>Xác nhận sau khi ca kết thúc.</span></li>
            </ol>
          </article>
        </div>
      </section>

      <section className="public-home__business-cta" aria-labelledby="public-home-business-title">
        <div>
          <p className="eyebrow">Dành cho nơi làm việc</p>
          <h2 id="public-home-business-title">Cần thêm người cho một ca?</h2>
          <p>Đăng giờ làm, công việc và tiền công để tìm người phù hợp tại Huế.</p>
          <small>Nơi làm việc cần được xác minh trước khi đăng ca.</small>
        </div>
        <button type="button" className="primary-button" onClick={onBusinessIntent}>Đăng ca tìm người</button>
      </section>

      <footer className="public-home__footer">ShiftHuế — Việc làm theo ca tại Huế</footer>
    </main>
  )
}
