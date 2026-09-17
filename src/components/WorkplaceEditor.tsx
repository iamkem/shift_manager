import { useCallback, useEffect, useMemo, useState } from 'react'
import type { WorkplaceProfileData } from '../data/workplaceData.ts'
import {
  validateWorkplaceProfile,
  type WorkplaceCategory,
  type WorkplaceMedia,
  type WorkplaceProfileValues,
} from '../domain/workplace.ts'
import { getMarketplaceMediaPublicUrl } from '../lib/marketplaceMedia.ts'
import { MarketplaceImage } from './MarketplaceImage.tsx'
import { WorkplaceLocationPicker } from './WorkplaceLocationPicker.tsx'
import { WorkplaceMapPreview } from './WorkplaceMapPreview.tsx'

const categoryOptions: Array<{ value: WorkplaceCategory | ''; label: string }> = [
  { value: '', label: 'Chọn loại hình' },
  { value: 'cafe', label: 'Quán cà phê' },
  { value: 'restaurant', label: 'Nhà hàng / quán ăn' },
  { value: 'retail', label: 'Cửa hàng' },
  { value: 'event', label: 'Sự kiện' },
  { value: 'hospitality', label: 'Lưu trú' },
  { value: 'other', label: 'Khác' },
]

interface WorkplaceEditorProps {
  profile: WorkplaceProfileData
  isSaving: boolean
  mediaBusy: boolean
  errorMessage: string | null
  onBack: () => void
  onSave: (values: WorkplaceProfileValues) => void
  onUploadMedia: (kind: WorkplaceMedia['kind'], file: File) => void
  onRemoveMedia: (media: WorkplaceMedia) => void
}

function toValues(profile: WorkplaceProfileData): WorkplaceProfileValues {
  return {
    name: profile.business.name,
    category: profile.business.category ?? '',
    description: profile.business.shortDescription ?? '',
    address: profile.business.address,
    latitude: profile.business.latitude ?? null,
    longitude: profile.business.longitude ?? null,
    facebookUrl: profile.business.facebookUrl ?? '',
    websiteUrl: profile.business.websiteUrl ?? '',
  }
}

function validationMessage(code: string | null) {
  if (code === 'WORKPLACE_NAME_REQUIRED') return 'Nhập tên nơi làm việc.'
  if (code === 'WORKPLACE_ADDRESS_REQUIRED') return 'Nhập địa chỉ nơi làm việc.'
  if (code === 'WORKPLACE_LOCATION_INCOMPLETE' || code === 'WORKPLACE_LOCATION_INVALID') {
    return 'Vị trí trên bản đồ chưa hợp lệ. Hãy chọn lại vị trí.'
  }
  if (code === 'WORKPLACE_URL_INVALID') return 'Liên kết Facebook hoặc website chưa đúng.'
  return null
}

function UnsavedChangesModal({ onStay, onLeave }: { onStay: () => void; onLeave: () => void }) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onStay()
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onStay])

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onStay}>
      <section
        className="business-team-action-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="workplace-unsaved-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <p className="eyebrow">Thay đổi chưa lưu</p>
        <h2 id="workplace-unsaved-title">Rời trang mà không lưu?</h2>
        <p>Thông tin bạn vừa chỉnh sẽ không được giữ lại.</p>
        <div className="business-team-action-modal__buttons">
          <button className="secondary-button" type="button" onClick={onStay}>Ở lại</button>
          <button className="danger-button" type="button" onClick={onLeave}>Rời trang</button>
        </div>
      </section>
    </div>
  )
}

function MediaSlot({
  label,
  media,
  fallbackLabel,
  kind,
  busy,
  onUpload,
  onRemove,
}: {
  label: string
  media?: WorkplaceMedia
  fallbackLabel: string
  kind: WorkplaceMedia['kind']
  busy: boolean
  onUpload: (kind: WorkplaceMedia['kind'], file: File) => void
  onRemove: (media: WorkplaceMedia) => void
}) {
  const src = getMarketplaceMediaPublicUrl(media?.storagePath)

  return (
    <div className="workplace-editor-media-card">
      {media ? (
        <MarketplaceImage
          src={src}
          alt={label}
          fallbackLabel={fallbackLabel}
          className="workplace-editor-media-card__image"
        />
      ) : (
        <div className="workplace-editor-media-card__empty" aria-hidden="true">
          <svg viewBox="0 0 24 24" focusable="false">
            <path d="M4 6.5h16v11H4zM7.5 14l2.7-2.8 2.4 2.2 1.9-1.8 2.5 2.4M8.2 9.2h.1" />
          </svg>
          <span>Chưa có ảnh</span>
        </div>
      )}
      <div className="workplace-editor-media-card__actions">
        <label className="secondary-button workplace-editor-upload">
          {media ? 'Đổi ảnh' : 'Thêm ảnh'}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.currentTarget.value = ''
              if (file) onUpload(kind, file)
            }}
          />
        </label>
        {media ? (
          <button className="text-button" type="button" disabled={busy} onClick={() => onRemove(media)}>
            Xóa
          </button>
        ) : null}
      </div>
    </div>
  )
}

export function WorkplaceEditor({
  profile,
  isSaving,
  mediaBusy,
  errorMessage,
  onBack,
  onSave,
  onUploadMedia,
  onRemoveMedia,
}: WorkplaceEditorProps) {
  const [values, setValues] = useState<WorkplaceProfileValues>(() => toValues(profile))
  const [validationError, setValidationError] = useState<string | null>(null)
  const [locationPickerOpen, setLocationPickerOpen] = useState(false)
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false)
  const busy = isSaving || mediaBusy

  const gallery = useMemo(
    () => [...profile.gallery].sort((left, right) => left.sortOrder - right.sortOrder),
    [profile.gallery],
  )
  const savedValues = toValues(profile)
  const isDirty =
    values.name !== savedValues.name
    || values.category !== savedValues.category
    || values.description !== savedValues.description
    || values.address !== savedValues.address
    || values.latitude !== savedValues.latitude
    || values.longitude !== savedValues.longitude
    || values.facebookUrl !== savedValues.facebookUrl
    || values.websiteUrl !== savedValues.websiteUrl

  useEffect(() => {
    if (!isDirty) return undefined

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }

    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [isDirty])

  const updateField = <K extends keyof WorkplaceProfileValues>(key: K, value: WorkplaceProfileValues[K]) => {
    setValues((current) => ({ ...current, [key]: value }))
    setValidationError(null)
  }

  const handleLocationChange = useCallback((location: { latitude: number; longitude: number }) => {
    setValues((current) => ({ ...current, ...location }))
    setValidationError(null)
  }, [])

  const handleBack = () => {
    if (isDirty) {
      setLeaveConfirmOpen(true)
      return
    }
    onBack()
  }

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const code = validateWorkplaceProfile(values)
    const message = validationMessage(code)
    setValidationError(message)
    if (code || !isDirty) return
    onSave(values)
  }

  return (
    <main className="page-container workplace-editor-page">
      <button className="back-button" type="button" onClick={handleBack} disabled={busy}>
        <span aria-hidden="true">←</span>
        Nơi làm việc
      </button>

      <section className="workplace-editor-heading">
        <p className="eyebrow">Nơi làm việc</p>
        <h1>Thông tin nơi làm việc</h1>
        <p>Những thông tin này sẽ hiển thị cho người tìm ca.</p>
      </section>

      <form className="workplace-editor-form" onSubmit={handleSubmit}>
        <section className="business-editor-section">
          <div className="business-editor-section__heading workplace-editor-section__heading">
            <div>
              <h2>Thông tin cơ bản</h2>
              <p>Tên, loại hình và mô tả ngắn về nơi làm việc.</p>
            </div>
          </div>
          <div className="business-editor-grid workplace-editor-basic-grid">
            <label className="business-editor-field--wide">
              <span>Tên nơi làm việc</span>
              <input
                type="text"
                value={values.name}
                disabled={busy}
                onChange={(event) => updateField('name', event.target.value)}
              />
            </label>
            <label>
              <span>Loại hình</span>
              <select
                value={values.category}
                disabled={busy}
                onChange={(event) => updateField('category', event.target.value as WorkplaceCategory | '')}
              >
                {categoryOptions.map((option) => (
                  <option key={option.value || 'empty'} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
            <label className="business-editor-field--full">
              <span>Mô tả ngắn <small>Không bắt buộc</small></span>
              <textarea
                rows={3}
                maxLength={600}
                value={values.description}
                placeholder="Ví dụ: Quán cà phê nhỏ gần trung tâm, không gian yên tĩnh và có khu vực ngoài trời."
                disabled={busy}
                onChange={(event) => updateField('description', event.target.value)}
              />
            </label>
          </div>
        </section>

        <section className="business-editor-section">
          <div className="business-editor-section__heading workplace-editor-section__heading">
            <div>
              <h2>Hình ảnh</h2>
              <p>Ảnh đại diện và ảnh bìa giúp người tìm ca nhận ra nơi làm việc nhanh hơn.</p>
            </div>
          </div>

          <div className="workplace-editor-media-primary">
            <div>
              <strong>Ảnh đại diện</strong>
              <MediaSlot
                label={`Ảnh đại diện ${values.name}`}
                media={profile.avatarMedia}
                fallbackLabel={values.name}
                kind="avatar"
                busy={mediaBusy}
                onUpload={onUploadMedia}
                onRemove={onRemoveMedia}
              />
            </div>
            <div>
              <strong>Ảnh bìa</strong>
              <MediaSlot
                label={`Ảnh bìa ${values.name}`}
                media={profile.coverMedia}
                fallbackLabel={values.name}
                kind="cover"
                busy={mediaBusy}
                onUpload={onUploadMedia}
                onRemove={onRemoveMedia}
              />
            </div>
          </div>

          <div className="workplace-editor-gallery-heading">
            <div>
              <strong>Ảnh không gian</strong>
              <span className="workplace-editor-gallery-count">{gallery.length}/6</span>
            </div>
            {gallery.length < 6 ? (
              <label className="secondary-button workplace-editor-upload">
                Thêm ảnh
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={mediaBusy}
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    event.currentTarget.value = ''
                    if (file) onUploadMedia('gallery', file)
                  }}
                />
              </label>
            ) : null}
          </div>
          {gallery.length > 0 ? (
            <div className="workplace-editor-gallery">
              {gallery.map((media) => (
                <div key={media.id} className="workplace-editor-gallery__item">
                  <MarketplaceImage
                    src={getMarketplaceMediaPublicUrl(media.storagePath)}
                    alt={`Ảnh không gian ${values.name}`}
                    fallbackLabel={values.name}
                  />
                  <button className="text-button" type="button" disabled={mediaBusy} onClick={() => onRemoveMedia(media)}>
                    Xóa ảnh
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="workplace-editor-hint">Có thể thêm tối đa 6 ảnh về không gian hoặc khu vực làm việc.</p>
          )}
        </section>

        <section className="business-editor-section">
          <div className="business-editor-section__heading workplace-editor-section__heading">
            <div>
              <h2>Địa điểm & liên kết</h2>
              <p>Địa chỉ, vị trí bản đồ và các liên kết công khai để người làm dễ tìm đúng nơi.</p>
            </div>
          </div>
          <div className="business-editor-grid">
            <label className="business-editor-field--full">
              <span>Địa chỉ</span>
              <input
                type="text"
                value={values.address}
                disabled={busy}
                onChange={(event) => updateField('address', event.target.value)}
              />
            </label>
          </div>

          <div className="workplace-editor-location-actions">
            <button className="secondary-button" type="button" disabled={busy} onClick={() => setLocationPickerOpen((open) => !open)}>
              {locationPickerOpen
                ? 'Đóng bản đồ'
                : values.latitude !== null && values.longitude !== null
                  ? 'Chỉnh vị trí trên bản đồ'
                  : 'Chọn vị trí trên bản đồ'}
            </button>
            {values.latitude !== null && values.longitude !== null ? (
              <button
                className="text-button"
                type="button"
                disabled={busy}
                onClick={() => {
                  setValues((current) => ({ ...current, latitude: null, longitude: null }))
                  setLocationPickerOpen(false)
                  setValidationError(null)
                }}
              >
                Bỏ ghim bản đồ
              </button>
            ) : null}
          </div>

          {locationPickerOpen ? (
            <WorkplaceLocationPicker
              latitude={values.latitude}
              longitude={values.longitude}
              onChange={handleLocationChange}
              onClose={() => setLocationPickerOpen(false)}
            />
          ) : (
            <WorkplaceMapPreview
              compact
              location={{ address: values.address, latitude: values.latitude, longitude: values.longitude }}
            />
          )}

          <div className="workplace-editor-links-heading">
            <strong>Liên kết công khai</strong>
            <span>Không bắt buộc</span>
          </div>
          <div className="business-editor-grid workplace-editor-links-grid">
            <label>
              <span>Facebook</span>
              <input
                type="url"
                inputMode="url"
                value={values.facebookUrl}
                placeholder="https://facebook.com/..."
                disabled={busy}
                onChange={(event) => updateField('facebookUrl', event.target.value)}
              />
            </label>
            <label>
              <span>Website</span>
              <input
                type="url"
                inputMode="url"
                value={values.websiteUrl}
                placeholder="https://..."
                disabled={busy}
                onChange={(event) => updateField('websiteUrl', event.target.value)}
              />
            </label>
          </div>
        </section>

        {validationError || errorMessage ? (
          <p className="form-message form-message--error">{validationError ?? errorMessage}</p>
        ) : null}

        <div className={`business-editor-actions workplace-editor-actions${isDirty ? ' workplace-editor-actions--dirty' : ''}`}>
          {isDirty ? (
            <div className="workplace-editor-save-state" aria-live="polite">
              <strong>Có thay đổi chưa lưu</strong>
            </div>
          ) : null}
          <button className="primary-button" type="submit" disabled={busy || !isDirty}>
            {isSaving ? 'Đang lưu…' : 'Lưu thay đổi'}
          </button>
        </div>
      </form>

      {leaveConfirmOpen ? (
        <UnsavedChangesModal
          onStay={() => setLeaveConfirmOpen(false)}
          onLeave={onBack}
        />
      ) : null}
    </main>
  )
}
