import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const profileSource = readFileSync(new URL('../src/components/WorkplaceProfile.tsx', import.meta.url), 'utf8')
const identitySource = readFileSync(new URL('../src/components/WorkplaceIdentity.tsx', import.meta.url), 'utf8')
const imageSource = readFileSync(new URL('../src/components/MarketplaceImage.tsx', import.meta.url), 'utf8')
const mapSource = readFileSync(new URL('../src/components/WorkplaceMapPreview.tsx', import.meta.url), 'utf8')
const shiftCardSource = readFileSync(new URL('../src/components/ShiftCard.tsx', import.meta.url), 'utf8')
const browseSource = readFileSync(new URL('../src/components/ShiftBrowseSection.tsx', import.meta.url), 'utf8')
const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')

test('public workplace profile focuses on identity location and open shifts without private contacts', () => {
  assert.match(profileSource, /Ca đang cần người/)
  assert.match(profileSource, /Hiện chưa có ca nào đang cần người/)
  assert.match(profileSource, /WorkplaceMapPreview/)
  assert.match(profileSource, /WorkplaceIdentity/)
  assert.doesNotMatch(profileSource, /contactPhone|contactName|Số điện thoại|Email/)
})

test('workplace identity presents the three approved public trust labels', () => {
  assert.match(identitySource, /Chưa xác minh/)
  assert.match(identitySource, /Đang xác minh/)
  assert.match(identitySource, /Đã xác minh/)
  assert.doesNotMatch(identitySource, /rejected|revoked|under_review|needs_info/)
})

test('marketplace image owns graceful fallback instead of broken images', () => {
  assert.match(imageSource, /onError/)
  assert.match(imageSource, /fallbackLabel/)
  assert.match(imageSource, /loading/)
})

test('workplace map keeps address text and external Maps action even without embed', () => {
  assert.match(mapSource, /Mở Google Maps/)
  assert.match(mapSource, /loading="lazy"/)
  assert.match(mapSource, /location\.address/)
  assert.match(mapSource, /VITE_GOOGLE_MAPS_API_KEY/)
})

test('shift cards expose workplace identity as a sibling action instead of nesting controls', () => {
  assert.match(shiftCardSource, /onOpenWorkplace/)
  assert.match(shiftCardSource, /WorkplaceIdentity/)
  assert.match(shiftCardSource, /shift-card__media-button/)
  assert.match(shiftCardSource, /shift-card__open-button/)
  assert.match(shiftCardSource, /<WorkplaceIdentity[^>]*onOpen=\{onOpenWorkplace\}/)
  assert.match(browseSource, /onOpenWorkplace/)
})

test('app renders the public workplace route through narrow workplace data functions', () => {
  assert.match(appSource, /route\.kind === 'workplace_profile'/)
  assert.match(appSource, /fetchPublicWorkplace/)
  assert.match(appSource, /fetchPublicWorkplaceOpenShifts/)
  assert.match(appSource, /buildWorkplaceUrl/)
})
