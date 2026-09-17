import { useEffect, useMemo } from 'react'
import { getMarketplaceMediaPublicUrl } from '../lib/marketplaceMedia.ts'

export interface ShiftImageChange {
  file?: File
  remove?: boolean
}

interface ShiftImageControlProps {
  existingImagePath?: string
  workplaceName: string
  value: ShiftImageChange
  disabled?: boolean
  onChange: (change: ShiftImageChange) => void
}

export function ShiftImageControl({
  existingImagePath,
  workplaceName,
  value,
  disabled = false,
  onChange,
}: ShiftImageControlProps) {
  const objectUrl = useMemo(
    () => value.file ? URL.createObjectURL(value.file) : null,
    [value.file],
  )

  useEffect(() => () => {
    if (objectUrl) URL.revokeObjectURL(objectUrl)
  }, [objectUrl])

  const existingUrl = value.remove ? null : getMarketplaceMediaPublicUrl(existingImagePath)
  const previewUrl = objectUrl ?? existingUrl
  const hasImage = Boolean(previewUrl)

  function handleFile(file?: File) {
    if (!file) return
    onChange({ file })
  }

  function handleRemove() {
    if (existingImagePath) {
      onChange({ remove: true })
      return
    }
    onChange({})
  }

  return (
    <div className="shift-image-control">
      <div className="shift-image-control__heading">
        <div>
          <strong>Ảnh ca</strong>
          <span>Không bắt buộc</span>
        </div>
        <p>Nếu không chọn ảnh riêng, ShiftHuế sẽ dùng ảnh của {workplaceName}.</p>
      </div>

      <div className="shift-image-control__body">
        {hasImage ? (
          <div className="shift-image-control__preview">
            <img src={previewUrl ?? ''} alt="Ảnh minh họa ca làm" />
          </div>
        ) : (
          <div className="shift-image-control__empty" aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <rect x="3.5" y="5" width="17" height="14" rx="2" />
              <circle cx="9" cy="10" r="1.5" />
              <path d="m6 17 4.2-4 3.1 2.8 2.4-2.1 2.3 3.3" />
            </svg>
            <strong>Chưa có ảnh riêng</strong>
            <span>Sẽ dùng ảnh nơi làm việc khi hiển thị ca.</span>
          </div>
        )}

        <div className="shift-image-control__actions">
          <label className="secondary-button shift-image-control__pick">
            <span>{hasImage ? 'Dùng ảnh khác' : 'Chọn ảnh cho ca'}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={disabled}
              onChange={(event) => {
                handleFile(event.target.files?.[0])
                event.currentTarget.value = ''
              }}
            />
          </label>
          {hasImage || value.file || existingImagePath ? (
            <button
              className="text-button"
              type="button"
              disabled={disabled}
              onClick={handleRemove}
            >
              Xóa ảnh
            </button>
          ) : null}
        </div>
      </div>
    </div>
  )
}
