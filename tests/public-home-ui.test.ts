import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'

const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
const authModalSource = readFileSync(new URL('../src/components/AuthModal.tsx', import.meta.url), 'utf8')
const browseUrl = new URL('../src/components/ShiftBrowseSection.tsx', import.meta.url)
const publicHomeUrl = new URL('../src/components/PublicHome.tsx', import.meta.url)
const browseSource = existsSync(browseUrl) ? readFileSync(browseUrl, 'utf8') : ''
const publicHomeSource = existsSync(publicHomeUrl) ? readFileSync(publicHomeUrl, 'utf8') : ''

test('worker feed delegates reusable shift browsing to one shared component', () => {
  assert.match(appSource, /<ShiftBrowseSection/)
  assert.match(browseSource, /items\.filter/)
  assert.match(browseSource, /WORKER_FEED_PAGE_SIZE\s*=\s*8/)
  assert.match(browseSource, /<ShiftCard/)
  assert.match(browseSource, /aria-pressed=\{filter === item\.value\}/)
  assert.match(browseSource, /setShowAll\(false\)/)

  const shiftFeed = appSource.slice(
    appSource.indexOf('function ShiftFeed'),
    appSource.indexOf('interface ShiftDetailProps'),
  )
  assert.doesNotMatch(shiftFeed, /visibleItems\.map/)
  assert.doesNotMatch(shiftFeed, /<ShiftCard/)
})

test('public home leads with approved local copy and real shift inventory', () => {
  assert.match(publicHomeSource, /Ca làm linh hoạt tại Huế/)
  assert.match(publicHomeSource, /Rảnh ca nào, làm ca đó\./)
  assert.match(publicHomeSource, /Xem rõ công việc, thời gian và tiền công trước khi nhận ca\./)
  assert.match(publicHomeSource, /Xem ca đang mở/)
  assert.match(publicHomeSource, /Tôi cần người làm/)
  assert.match(publicHomeSource, /Rõ tiền công trước khi nhận/)
  assert.match(publicHomeSource, /Nơi làm việc đã xác minh/)
  assert.match(publicHomeSource, /Không thu phí đặt ca/)
  assert.match(publicHomeSource, /<ShiftBrowseSection/)
  assert.match(publicHomeSource, /sectionId="public-open-shifts"/)
})

test('public home keeps real inventory before explanatory and business sections', () => {
  const browse = publicHomeSource.indexOf('<ShiftBrowseSection')
  const how = publicHomeSource.indexOf('Dùng ShiftHuế rất đơn giản')
  const business = publicHomeSource.indexOf('Thiếu người cho một ca?')
  assert.ok(browse >= 0 && how > browse && business > how)
})

test('public home avoids fake social proof and user-facing HR or SaaS wording', () => {
  assert.doesNotMatch(publicHomeSource, /testimonials?|10\.000|logo đối tác/i)
  assert.doesNotMatch(publicHomeSource, /['"`](ứng viên|nhà tuyển dụng|workforce|nguồn lực|tối ưu nhân sự)['"`]/i)
  assert.doesNotMatch(publicHomeSource, />\s*(Worker|Business|Marketplace|Matching)\s*</i)
})

test('anonymous root waits for auth readiness then renders Public Home instead of Worker feed', () => {
  assert.match(appSource, /route\.kind === 'feed'/)
  assert.match(appSource, /!authReady/)
  assert.match(appSource, /session\s*\?\s*\(/)
  assert.match(appSource, /<PublicHome/)
  assert.match(appSource, /<ShiftFeed/)
})

test('business intent keeps the business route while opening contextual auth', () => {
  assert.match(appSource, /navigate\('\/business'\)/)
  assert.match(appSource, /setAuthContext\('business'\)/)
  assert.match(appSource, /setAuthOpen\(true\)/)
  assert.match(authModalSource, /business/)
  assert.match(authModalSource, /Đăng nhập để đăng ca/)
})

test('booking auth context explains the intended shift and keeps pending booking authoritative', () => {
  assert.match(appSource, /setPendingBooking\(item\)/)
  assert.match(appSource, /setAuthContext\('book_shift'\)/)
  assert.match(authModalSource, /Đăng nhập để đặt ca này/)
  assert.match(authModalSource, /Bạn sẽ quay lại đúng ca này sau khi đăng nhập\./)
})
