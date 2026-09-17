import type { WorkplaceLocation } from '../domain/workplace.ts'
import { buildGoogleMapsEmbedUrl, buildGoogleMapsExternalUrl } from '../lib/maps.ts'

interface WorkplaceMapPreviewProps {
  location: WorkplaceLocation
  compact?: boolean
  showEmbed?: boolean
}

export function WorkplaceMapPreview({ location, compact = false, showEmbed = true }: WorkplaceMapPreviewProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim()
  const externalUrl = buildGoogleMapsExternalUrl(location)
  const embedUrl = apiKey ? buildGoogleMapsEmbedUrl(location, apiKey) : null

  return (
    <section className={`workplace-map${compact ? ' workplace-map--compact' : ''}`} aria-label="Vị trí nơi làm việc">
      <div className="workplace-map__heading">
        <div>
          <span>Nơi làm việc</span>
          <strong>{location.address}</strong>
        </div>
        <a href={externalUrl} target="_blank" rel="noreferrer">Mở Google Maps</a>
      </div>

      {showEmbed && embedUrl ? (
        <div className="workplace-map__frame">
          <iframe
            title={`Bản đồ ${location.address}`}
            src={embedUrl}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            allowFullScreen
          />
        </div>
      ) : showEmbed ? (
        <a className="workplace-map__fallback" href={externalUrl} target="_blank" rel="noreferrer">
          <span aria-hidden="true">⌖</span>
          <strong>Xem vị trí trên bản đồ</strong>
        </a>
      ) : null}
    </section>
  )
}
