import type { ShiftFeedItem } from '../data/supabaseData.ts'
import type { WorkerJobFilter } from '../domain/navigation.ts'
import { ShiftBrowseSection, type ShiftBrowseCopy } from './ShiftBrowseSection.tsx'

const publicHomeBrowseCopy: ShiftBrowseCopy = {
  kicker: 'Ca làm tại Huế',
  heading: 'Ca đang mở',
  loading: 'Đang tải ca đang mở…',
  loadErrorHeading: 'Chưa tải được danh sách ca',
  loadErrorBody: 'Thử lại sau một chút nhé.',
  marketplaceEmptyHeading: 'Chưa có ca nào đang mở',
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
          <p className="eyebrow">Ca làm linh hoạt tại Huế</p>
          <h1 id="public-home-title">Rảnh ca nào, làm ca đó.</h1>
          <p>Xem rõ công việc, thời gian và tiền công trước khi nhận ca.</p>
          <div className="public-home__hero-actions">
            <button type="button" className="primary-button" onClick={onWorkerCta}>Xem ca đang mở</button>
            <button type="button" className="secondary-button" onClick={onBusinessIntent}>Tôi cần người làm</button>
          </div>
        </div>
      </section>

      <section className="public-home__trust" aria-label="Điểm cần biết">
        <span>Rõ tiền công trước khi nhận</span>
        <span>Nơi làm việc đã xác minh</span>
        <span>Không thu phí đặt ca</span>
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
        <p className="eyebrow">Cách hoạt động</p>
        <h2 id="public-home-how-title">Dùng ShiftHuế rất đơn giản</h2>
        <div className="public-home__paths">
          <article className="public-home__path">
            <h3>Bạn muốn tìm ca</h3>
            <ol>
              <li><strong>Xem ca</strong><span>Xem công việc, giờ làm và tiền công.</span></li>
              <li><strong>Chọn ca phù hợp</strong><span>Nhận ca hợp với thời gian của bạn.</span></li>
              <li><strong>Đi làm</strong><span>Hoàn thành ca và nhận tiền công trực tiếp từ nơi làm việc.</span></li>
            </ol>
          </article>
          <article className="public-home__path">
            <h3>Bạn cần người làm</h3>
            <ol>
              <li><strong>Đăng ca</strong><span>Ghi rõ việc cần làm, thời gian và tiền công.</span></li>
              <li><strong>Có người nhận ca</strong><span>Theo dõi những người đã nhận ca.</span></li>
              <li><strong>Hoàn tất ca</strong><span>Xác nhận khi công việc đã xong.</span></li>
            </ol>
          </article>
        </div>
      </section>

      <section className="public-home__business-cta" aria-labelledby="public-home-business-title">
        <div>
          <p className="eyebrow">Dành cho nơi làm việc</p>
          <h2 id="public-home-business-title">Thiếu người cho một ca?</h2>
          <p>Đăng công việc, thời gian và tiền công. Người phù hợp tại Huế có thể nhận ca.</p>
          <small>Chỉ đăng được ca sau khi nơi làm việc được xác minh.</small>
        </div>
        <button type="button" className="primary-button" onClick={onBusinessIntent}>Đăng ca cần người</button>
      </section>

      <footer className="public-home__footer">ShiftHuế — Ca làm linh hoạt tại Huế</footer>
    </main>
  )
}
