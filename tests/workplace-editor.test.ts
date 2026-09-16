import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const editorSource = readFileSync(new URL('../src/components/WorkplaceEditor.tsx', import.meta.url), 'utf8')
const pickerSource = readFileSync(new URL('../src/components/WorkplaceLocationPicker.tsx', import.meta.url), 'utf8')
const dataSource = readFileSync(new URL('../src/data/workplaceData.ts', import.meta.url), 'utf8')
const mapSource = readFileSync(new URL('../src/lib/maps.ts', import.meta.url), 'utf8')
const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')

test('workplace editor encourages optional media without becoming a verification form', () => {
  assert.match(editorSource, /Thêm ảnh để người tìm ca dễ nhận biết nơi làm việc hơn/)
  assert.match(editorSource, /Chọn vị trí trên bản đồ/)
  assert.match(editorSource, /Không bắt buộc/)
  assert.match(editorSource, /Hình ảnh nơi làm việc/)
  assert.doesNotMatch(editorSource, /isVerified|marketplaceStatus|contactPhone|contactName/)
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
