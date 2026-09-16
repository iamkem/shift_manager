import { useEffect, useState } from 'react'

interface MarketplaceImageProps {
  src?: string | null
  alt: string
  fallbackLabel: string
  className?: string
  loading?: 'eager' | 'lazy'
}

export function MarketplaceImage({
  src,
  alt,
  fallbackLabel,
  className = '',
  loading = 'lazy',
}: MarketplaceImageProps) {
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setFailed(false)
  }, [src])

  if (!src || failed) {
    return (
      <span className={`marketplace-image marketplace-image--fallback ${className}`.trim()} aria-hidden="true">
        {fallbackLabel.slice(0, 1).toUpperCase()}
      </span>
    )
  }

  return (
    <img
      className={`marketplace-image ${className}`.trim()}
      src={src}
      alt={alt}
      loading={loading}
      onError={() => setFailed(true)}
    />
  )
}
