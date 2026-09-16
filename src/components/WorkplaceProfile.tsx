import type { ShiftFeedItem } from '../data/supabaseData.ts'
import type { WorkplaceProfileData } from '../data/workplaceData.ts'
import type { WorkplaceCategory } from '../domain/workplace.ts'
import { getMarketplaceMediaPublicUrl } from '../lib/marketplaceMedia.ts'
import { MarketplaceImage } from './MarketplaceImage.tsx'
import { ShiftCard } from './ShiftCard.tsx'
import { WorkplaceIdentity } from './WorkplaceIdentity.tsx'
import { WorkplaceMapPreview } from './WorkplaceMapPreview.tsx'

const categoryLabels: Record<WorkplaceCategory, string> = {
  cafe: 'Quán cà phê',
  restaurant: 'Nhà hàng / quán ăn',
  retail: 'Cửa hàng',
  event: 'Sự kiện',
  hospitality: 'Lưu trú / dịch vụ',
  other: 'Nơi làm việc',
}

interface WorkplaceProfileProps {
  profile: WorkplaceProfileData
  shifts: ShiftFeedItem[]
  shiftsLoading: boolean
  shiftsError: string | null
  onBack: () => void
  onOpenShift: (item: ShiftFeedItem) => void
  onRetryShifts: () => void
}

export function WorkplaceProfile({
  profile,
  shifts,
  shiftsLoading,
  shiftsError,
  onBack,
  onOpenShift,
  onRetryShifts,
}: WorkplaceProfileProps) {
  const { business, gallery } = profile
  const coverUrl = getMarketplaceMediaPublicUrl(business.coverPath ?? business.avatarPath)
  const category = business.category ? categoryLabels[business.category] : null

  return (
    <main className="page-container workplace-profile-page">
      <button className="back-button" type="button" onClick={onBack}>
        <span aria-hidden="true">←</span>
        Quay lại
      </button>

      <section className="workplace-profile-hero">
        <MarketplaceImage
          className="workplace-profile-hero__cover"
          src={coverUrl}
          alt={coverUrl ? `Không gian ${business.name}` : ''}
          fallbackLabel={business.name}
          loading="eager"
        />
        <div className="workplace-profile-hero__content">
          <WorkplaceIdentity business={business} />
          {category ? <p className="workplace-profile-hero__category">{category} · Huế</p> : null}
          {business.shortDescription ? <p>{business.shortDescription}</p> : null}
        </div>
      </section>

      <div className="workplace-profile-layout">
        <div className="workplace-profile-main">
          <WorkplaceMapPreview
            location={{
              address: business.address,
              latitude: business.latitude ?? null,
              longitude: business.longitude ?? null,
            }}
          />

          {(business.facebookUrl || business.websiteUrl) ? (
            <section className="workplace-profile-links" aria-label="Liên kết nơi làm việc">
              {business.facebookUrl ? (
                <a href={business.facebookUrl} target="_blank" rel="noreferrer">Facebook</a>
              ) : null}
              {business.websiteUrl ? (
                <a href={business.websiteUrl} target="_blank" rel="noreferrer">Website</a>
              ) : null}
            </section>
          ) : null}

          {gallery.length > 0 ? (
            <section className="workplace-gallery">
              <div className="section-heading">
                <div>
                  <p className="section-kicker">Không gian</p>
                  <h2>Hình ảnh nơi làm việc</h2>
                </div>
              </div>
              <div className="workplace-gallery__grid">
                {gallery.map((media, index) => (
                  <MarketplaceImage
                    key={media.id}
                    src={getMarketplaceMediaPublicUrl(media.storagePath)}
                    alt={`Hình ${index + 1} của ${business.name}`}
                    fallbackLabel={business.name}
                  />
                ))}
              </div>
            </section>
          ) : null}
        </div>

        <section className="workplace-profile-shifts" aria-labelledby="workplace-open-shifts-title">
          <div className="section-heading">
            <div>
              <p className="section-kicker">Cơ hội đang mở</p>
              <h2 id="workplace-open-shifts-title">Ca đang cần người</h2>
            </div>
          </div>

          {shiftsLoading ? (
            <div className="data-state"><strong>Đang tải ca…</strong></div>
          ) : shiftsError ? (
            <div className="data-state data-state--error">
              <strong>Chưa tải được các ca đang mở</strong>
              <button className="secondary-button" type="button" onClick={onRetryShifts}>Thử lại</button>
            </div>
          ) : shifts.length === 0 ? (
            <div className="data-state data-state--empty">
              <strong>Hiện chưa có ca nào đang cần người.</strong>
              <span>Bạn có thể quay lại sau để xem ca mới.</span>
            </div>
          ) : (
            <div className="shift-list workplace-profile-shifts__list">
              {shifts.map((item) => (
                <ShiftCard
                  key={item.shift.id}
                  shift={item.shift}
                  business={item.business}
                  remainingSlots={item.remainingSlots}
                  onOpen={() => onOpenShift(item)}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
