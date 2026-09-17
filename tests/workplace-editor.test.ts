import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const editorSource = readFileSync(new URL('../src/components/WorkplaceEditor.tsx', import.meta.url), 'utf8')
const pickerSource = readFileSync(new URL('../src/components/WorkplaceLocationPicker.tsx', import.meta.url), 'utf8')
const dataSource = readFileSync(new URL('../src/data/workplaceData.ts', import.meta.url), 'utf8')
const mapSource = readFileSync(new URL('../src/lib/maps.ts', import.meta.url), 'utf8')
const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
const stylesSource = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8')

test('workplace editor stays compact and focused on three editable groups', () => {
  assert.match(editorSource, /<h1>Thông tin nơi làm việc<\/h1>/)
  assert.match(editorSource, /Những thông tin này sẽ hiển thị cho người tìm ca\./)
  assert.match(editorSource, /<h2>Thông tin cơ bản<\/h2>/)
  assert.match(editorSource, /<h2>Hình ảnh<\/h2>/)
  assert.match(editorSource, /<h2>Địa điểm & liên hệ<\/h2>/)
  assert.doesNotMatch(editorSource, /<span>1<\/span>|<span>2<\/span>|<span>3<\/span>|<span>4<\/span>/)
  assert.doesNotMatch(editorSource, /<h2>Liên kết<\/h2>/)
  assert.doesNotMatch(editorSource, /isVerified|marketplaceStatus|contactPhone|contactName/)
})

test('workplace editor makes location and save state reflect existing profile state', () => {
  assert.match(editorSource, /values\.latitude !== null && values\.longitude !== null\s*\? 'Chỉnh vị trí trên bản đồ'\s*: 'Chọn vị trí trên bản đồ'/)
  assert.match(editorSource, /<WorkplaceMapPreview[\s\S]*compact/)
  assert.match(editorSource, /const isDirty =/)
  assert.match(editorSource, /Có thay đổi chưa lưu/)
  assert.match(editorSource, /Lưu thay đổi/)
  assert.match(editorSource, /disabled=\{busy \|\| !isDirty\}/)
})

test('workplace editor keeps optional media compact instead of repeating helper copy', () => {
  assert.match(editorSource, /Hình ảnh/)
  assert.match(editorSource, /Ảnh đại diện/)
  assert.match(editorSource, /Ảnh bìa/)
  assert.match(editorSource, /Ảnh không gian/)
  assert.doesNotMatch(editorSource, /Thêm ảnh để người tìm ca dễ nhận biết nơi làm việc hơn\. Không bắt buộc\./)
  assert.match(stylesSource, /\.marketplace-image\.workplace-editor-media-card__image\s*\{[\s\S]*?height:\s*120px/)
  assert.match(stylesSource, /workplace-map--compact \.workplace-map__frame\s*\{[\s\S]*?height:\s*150px/)
})

test('workplace media adapter uses prepared paths finalize and abort cleanup', () => {
  assert.match(dataSource, /prepare_workplace_media_upload/)
  assert.match(dataSource, /finalize_workplace_media_upload/)
  assert.match(dataSource, /abort_workplace_media_upload/)
  assert.match(dataSource, /remove_workplace_media/)
  assert.match(dataSource, /prepareMarketplaceImage/)
  assert.match(dataSource, /storage\.from\('marketplace-media'\)/)
  assert.match(dataSource, /storage\.upload/)
  assert.match(dataSource, /storage\.remove/)
})

test('location picker loads Google Maps only on demand and emits coordinates only', () => {
  assert.match(mapSource, /loadGoogleMapsJs/)
  assert.match(mapSource, /GOOGLE_MAPS_KEY_MISSING/)
  assert.match(pickerSource, /16\.4637/)
  assert.match(pickerSource, /107\.5909/)
  assert.match(pickerSource, /onChange\(\{ latitude:/)
  assert.doesNotMatch(pickerSource, /geocode|reverseGeocode|setAddress|onAddress/)
})

test('business workplace profile editor route is protected by operator membership', () => {
  assert.match(appSource, /route\.kind === 'business_workplace_profile_edit'/)
  assert.match(appSource, /fetchBusinessWorkplaceProfile/)
  assert.match(appSource, /saveBusinessWorkplaceProfile/)
  assert.match(appSource, /buildBusinessWorkplaceProfileEditUrl/)
  assert.match(appSource, /Bạn không có quyền chỉnh thông tin nơi làm việc này/)
})
