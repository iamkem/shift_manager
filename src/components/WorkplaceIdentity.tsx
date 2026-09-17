import type { Business } from '../domain/models.ts'
import { getMarketplaceMediaPublicUrl } from '../lib/marketplaceMedia.ts'
import { MarketplaceImage } from './MarketplaceImage.tsx'

interface WorkplaceIdentityProps {
  business: Business
  onOpen?: () => void
  compact?: boolean
  titleAs?: 'strong' | 'h1' | 'h2'
}

function trustLabel(business: Business) {
  const trust = business.trustPresentation ?? (business.isVerified ? 'verified' : 'unverified')
  if (trust === 'verified') return 'Đã xác minh'
  if (trust === 'pending') return 'Đang xác minh'
  return 'Chưa xác minh'
}

export function WorkplaceIdentity({ business, onOpen, compact = false, titleAs = 'strong' }: WorkplaceIdentityProps) {
  const Title = titleAs
  const content = (
    <>
      <MarketplaceImage
        className="workplace-identity__avatar"
        src={getMarketplaceMediaPublicUrl(business.avatarPath)}
        alt={business.avatarPath ? `Ảnh đại diện ${business.name}` : ''}
        fallbackLabel={business.name}
      />
      <span className="workplace-identity__text">
        <Title>{business.name}</Title>
        <small className={`workplace-trust workplace-trust--${business.trustPresentation ?? (business.isVerified ? 'verified' : 'unverified')}`}>
          {business.isVerified ? <span aria-hidden="true">✓ </span> : null}
          {trustLabel(business)}
        </small>
      </span>
    </>
  )

  if (onOpen) {
    return (
      <button
        className={`workplace-identity workplace-identity--button${compact ? ' workplace-identity--compact' : ''}`}
        type="button"
        onClick={onOpen}
        aria-label={`Xem nơi làm việc ${business.name}`}
      >
        {content}
      </button>
    )
  }

  return (
    <div className={`workplace-identity${compact ? ' workplace-identity--compact' : ''}`}>
      {content}
    </div>
  )
}
