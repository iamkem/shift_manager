import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'

const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
const authModalSource = readFileSync(new URL('../src/components/AuthModal.tsx', import.meta.url), 'utf8')
const browseUrl = new URL('../src/components/ShiftBrowseSection.tsx', import.meta.url)
const publicHomeUrl = new URL('../src/components/PublicHome.tsx', import.meta.url)
const browseSource = existsSync(browseUrl) ? readFileSync(browseUrl, 'utf8') : ''
const publicHomeSource = existsSync(publicHomeUrl) ? readFileSync(publicHomeUrl, 'utf8') : ''
const styles = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8')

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
  assert.match(publicHomeSource, /Tìm ca làm tại Huế/)
  assert.match(publicHomeSource, /Rảnh ca nào, làm ca đó\./)
  assert.match(publicHomeSource, /Biết rõ công việc, giờ làm và tiền công trước khi nhận ca\./)
  assert.match(publicHomeSource, /Xem ca cần người/)
  assert.match(publicHomeSource, /Tôi cần người làm/)
  assert.match(publicHomeSource, /Biết trước tiền công/)
  assert.match(publicHomeSource, /Nơi làm việc đã được xác minh/)
  assert.match(publicHomeSource, /Nhận ca không mất phí/)
  assert.match(publicHomeSource, /<ShiftBrowseSection/)
  assert.match(publicHomeSource, /sectionId="public-open-shifts"/)
})

test('public home keeps real inventory before explanatory and business sections', () => {
  const browse = publicHomeSource.indexOf('<ShiftBrowseSection')
  const how = publicHomeSource.indexOf('Cách dùng ShiftHuế')
  const business = publicHomeSource.indexOf('Cần thêm người cho một ca?')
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

test('public home distinguishes marketplace empty from filtered empty copy', () => {
  assert.match(browseSource, /items\.length === 0/)
  assert.match(browseSource, /items\.length > 0 && matchingItems\.length === 0/)
  assert.match(publicHomeSource, /Hiện chưa có ca nào cần người/)
  assert.match(publicHomeSource, /Không có ca phù hợp với lựa chọn này/)
})

test('public home keeps guidance and business acquisition visible around inventory states', () => {
  assert.match(publicHomeSource, /<ShiftBrowseSection/)
  assert.match(publicHomeSource, /Cách dùng ShiftHuế/)
  assert.match(publicHomeSource, /Cần thêm người cho một ca\?/)
  assert.match(browseSource, /loading/)
  assert.match(browseSource, /errorMessage/)
})

test('public home worker CTA respects reduced motion and targets the real inventory section', () => {
  assert.match(appSource, /prefers-reduced-motion: reduce/)
  assert.match(appSource, /public-open-shifts/)
  assert.match(appSource, /scrollIntoView/)
  assert.match(browseSource, /tabIndex=\{sectionId \? -1 : undefined\}/)
})

test('public home has responsive styles without carousel or dominant glass treatment', () => {
  assert.match(styles, /\.public-home/)
  assert.match(styles, /@media[\s\S]*\.public-home/)
  assert.doesNotMatch(styles, /\.public-home[\s\S]{0,500}backdrop-filter/)
})

test('public home trust points read as lightweight reassurance instead of a table header', () => {
  assert.match(publicHomeSource, /public-home__trust-item/)
  assert.match(publicHomeSource, /public-home__trust-mark/)
  assert.match(publicHomeSource, /aria-hidden="true"/)

  const trustStyles = styles.slice(
    styles.indexOf('.public-home__trust {'),
    styles.indexOf('.public-home__how,'),
  )
  assert.doesNotMatch(trustStyles, /border-block/)
  assert.doesNotMatch(trustStyles, /justify-content:\s*space-between/)
  assert.match(styles, /\.public-home__trust-item\s*\{[\s\S]*display:\s*inline-flex/)
  assert.match(styles, /\.public-home__trust-mark\s*\{[\s\S]*border-radius:\s*999px/)
})

test('public home prioritizes real inventory over landing-page spacing', () => {
  assert.match(styles, /\.public-home\s*\{[\s\S]{0,180}gap:\s*0/)
  assert.match(styles, /#public-open-shifts\s*\{[\s\S]{0,180}margin-top:\s*36px/)
  assert.match(styles, /#public-open-shifts \.data-state\s*\{[\s\S]{0,260}width:\s*100%/)
  assert.match(styles, /#public-open-shifts \.data-state\s*\{[\s\S]{0,260}padding:\s*10px 0 2px/)
})

test('public home keeps how-to and business acquisition visually secondary', () => {
  assert.match(styles, /\.public-home__how h2\s*\{[\s\S]{0,180}font-size:\s*clamp\(1\.55rem,\s*2\.5vw,\s*2rem\)/)
  assert.match(styles, /\.public-home__business-cta\s*\{[\s\S]{0,360}padding:\s*20px/)
  assert.doesNotMatch(styles, /\.public-home__business-cta\s*\{[\s\S]{0,360}box-shadow:\s*var\(--shadow\)/)
})

test('public home uses natural Vietnamese for worker and workplace actions', () => {
  assert.match(publicHomeSource, /Nhận ca phù hợp với lịch của bạn\./)
  assert.match(publicHomeSource, /Đi làm đúng giờ và nhận tiền công trực tiếp từ nơi làm việc\./)
  assert.match(publicHomeSource, /Xem ai nhận ca/)
  assert.match(publicHomeSource, /Biết ai sẽ đến làm\./)
  assert.match(publicHomeSource, /Xác nhận ca đã xong/)
  assert.match(publicHomeSource, /Xác nhận sau khi ca kết thúc\./)
  assert.match(publicHomeSource, /Đăng giờ làm, công việc và tiền công để tìm người phù hợp tại Huế\./)
  assert.match(publicHomeSource, /Nơi làm việc cần được xác minh trước khi đăng ca\./)
  assert.match(publicHomeSource, /Đăng ca tìm người/)
  assert.match(publicHomeSource, /ShiftHuế — Việc làm theo ca tại Huế/)
})

test('public home uses one consistent content rail below the topbar', () => {
  const heroStyles = styles.slice(
    styles.indexOf('.public-home__hero {'),
    styles.indexOf('.public-home__hero h1'),
  )
  const inventoryStyles = styles.slice(
    styles.indexOf('#public-open-shifts {'),
    styles.indexOf('#public-open-shifts .data-state'),
  )
  assert.match(heroStyles, /width:\s*min\(860px,\s*100%\)/)
  assert.match(heroStyles, /margin-inline:\s*auto/)
  assert.match(styles, /\.public-home__trust\s*\{[\s\S]*width:\s*min\(860px,\s*100%\)/)
  assert.match(inventoryStyles, /width:\s*min\(860px,\s*100%\)/)
  assert.match(inventoryStyles, /margin-inline:\s*auto/)
  assert.match(styles, /\.public-home__how,[\s\S]*\.public-home__footer\s*\{[\s\S]*width:\s*min\(860px,\s*100%\)/)
})

test('public home empty state stays aligned to inventory without a separate narrow card rail', () => {
  const publicEmptyStyles = styles.slice(
    styles.indexOf('#public-open-shifts .data-state {'),
    styles.indexOf('.public-home__how,'),
  )
  assert.doesNotMatch(publicEmptyStyles, /width:\s*min\(620px,\s*100%\)/)
  assert.match(publicEmptyStyles, /width:\s*100%/)
  assert.match(publicEmptyStyles, /border:\s*0/)
  assert.match(publicEmptyStyles, /background:\s*transparent/)
})

test('public home how-to avoids repeated labeling and stays compact', () => {
  assert.doesNotMatch(publicHomeSource, /<p className="eyebrow">Cách dùng<\/p>/)
  assert.match(publicHomeSource, /<h2 id="public-home-how-title">Cách dùng ShiftHuế<\/h2>/)
  assert.match(styles, /\.public-home__path\s*\{[\s\S]*padding:\s*16px 18px/)
  assert.match(styles, /\.public-home__path ol\s*\{[\s\S]*gap:\s*11px/)
})

test('public home CTA analytics stay scoped to the public feed experience', () => {
  assert.match(appSource, /getPublicHomeWorkerCtaAnalyticsEvent\(\)/)
  assert.match(appSource, /getPublicHomeBusinessCtaAnalyticsEvent\(\)/)
  assert.match(appSource, /onBusinessIntent=\{handlePublicBusinessIntent\}/)
  assert.match(appSource, /route\.kind === 'feed' \? handlePublicBusinessIntent : handleBusinessIntent/)
})
