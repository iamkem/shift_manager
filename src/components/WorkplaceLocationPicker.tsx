import { useEffect, useRef, useState } from 'react'
import { loadGoogleMapsJs, type GoogleMapsMarkerLike } from '../lib/maps.ts'

const HUE_CENTER = { latitude: 16.4637, longitude: 107.5909 }

interface WorkplaceLocationPickerProps {
  latitude: number | null
  longitude: number | null
  onChange: (location: { latitude: number; longitude: number }) => void
  onClose: () => void
}

export function WorkplaceLocationPicker({
  latitude,
  longitude,
  onChange,
  onClose,
}: WorkplaceLocationPickerProps) {
  const mapElementRef = useRef<HTMLDivElement | null>(null)
  const markerRef = useRef<GoogleMapsMarkerLike | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    const element = mapElementRef.current
    if (!element) return () => {
      active = false
    }

    const center = {
      lat: latitude ?? HUE_CENTER.latitude,
      lng: longitude ?? HUE_CENTER.longitude,
    }

    void loadGoogleMapsJs()
      .then((maps) => {
        if (!active || !mapElementRef.current) return
        const map = new maps.Map(mapElementRef.current, {
          center,
          zoom: latitude !== null && longitude !== null ? 16 : 13,
          mapTypeControl: false,
          streetViewControl: false,
        })

        markerRef.current = new maps.Marker({ map, position: center })
        map.addListener('click', (event) => {
          const point = event.latLng
          if (!point) return
          const next = { latitude: point.lat(), longitude: point.lng() }
          markerRef.current?.setPosition({ lat: next.latitude, lng: next.longitude })
          onChange({ latitude: next.latitude, longitude: next.longitude })
        })
      })
      .catch((error) => {
        if (!active) return
        const message = error instanceof Error ? error.message : String(error)
        setErrorMessage(
          message === 'GOOGLE_MAPS_KEY_MISSING'
            ? 'Bản đồ chưa được cấu hình. Bạn vẫn có thể nhập địa chỉ và lưu trước.'
            : 'Chưa mở được bản đồ. Vui lòng thử lại sau.',
        )
      })

    return () => {
      active = false
      markerRef.current = null
    }
  }, [latitude, longitude, onChange])

  return (
    <div className="workplace-location-picker">
      <div className="workplace-location-picker__heading">
        <div>
          <strong>Chọn vị trí trên bản đồ</strong>
          <span>Chạm vào vị trí nơi người làm sẽ đến.</span>
        </div>
        <button className="secondary-button" type="button" onClick={onClose}>Đóng</button>
      </div>
      {errorMessage ? (
        <div className="data-state data-state--error">
          <strong>{errorMessage}</strong>
        </div>
      ) : null}
      <div ref={mapElementRef} className="workplace-location-picker__map" aria-label="Bản đồ chọn vị trí" />
      {latitude !== null && longitude !== null ? (
        <small>Đã chọn: {latitude.toFixed(5)}, {longitude.toFixed(5)}</small>
      ) : null}
    </div>
  )
}
