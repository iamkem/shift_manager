import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'

const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
const authModalSource = readFileSync(new URL('../src/components/AuthModal.tsx', import.meta.url), 'utf8')
const browseUrl = new URL('../src/components/ShiftBrowseSection.tsx', import.meta.url)
const publicHomeUrl = new URL('../src/components/PublicHome.tsx', import.meta.url)
const shiftCardUrl = new URL('../src/components/ShiftCard.tsx', import.meta.url)
const browseSource = existsSync(browseUrl) ? readFileSync(browseUrl, 'utf8') : ''
const publicHomeSource = existsSync(publicHomeUrl) ? readFileSync(publicHomeUrl, 'utf8') : ''
const shiftCardSource = existsSync(shiftCardUrl) ? readFileSync(shiftCardUrl, 'utf8') : ''
const styles = [
  readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8'),
  readFileSync(new URL('../src/public-home.css', import.meta.url), 'utf8'),
].join('\n')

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

test('Business Ads show a Business-first hero while Round 2 gets a Business-only landing', () => {
  assert.match(appSource, /businessFirst=\{isBusinessValidationVisit\(window\.location\.href\) \|\| isFacebookOrganicBusinessVisit\(window\.location\.href\)\}/)
  assert.match(appSource, /businessOnly=\{isBusinessValidationRound2Visit\(window\.location\.href\) \|\| isFacebookOrganicBusinessVisit\(window\.location\.href\)\}/)
  assert.match(publicHomeSource, /businessFirst \? \(/)
  assert.match(publicHomeSource, /<h1 id="public-home-title">Thiếu người cho một ca\?<\/h1>/)
  assert.match(publicHomeSource, /businessOnly \? null : \(/)
  assert.match(publicHomeSource, /businessFirst && !businessOnly \? businessSection : null/)
  assert.match(publicHomeSource, /Đăng ca rõ ràng\. Theo dõi dễ dàng\./)
  assert.match(publicHomeSource, /Đăng ca cần thêm người/)
  assert.match(publicHomeSource, /businessOnly \? null : \(\s*<button type="button" className="public-home__support-float"/)
  assert.match(publicHomeSource, /Rảnh ca nào, làm ca đó\./)
  assert.match(publicHomeSource, /onClick=\{onBusinessIntent\}>Đăng ca tìm người/)
})

test('SH-FB-001 anonymous landing view does not wait for Worker feed inventory', () => {
  assert.match(appSource, /feedReady: \(!feedLoading && !feedError\) \|\| canTrackOrganicLandingWithoutFeed\(\{/)
  assert.match(appSource, /audience: analyticsAudience,/)
  assert.match(appSource, /getPublicHomeBusinessCtaAnalyticsEvent\(\)/)
})

test('hero example does not imply that a real workplace is verified', () => {
  assert.match(publicHomeSource, /className="public-home__hero-shift-example">Ví dụ ca làm/)
  assert.match(publicHomeSource, /<span>Phục vụ quán cà phê<\/span>/)
  assert.match(styles, /\.public-home__hero-shift \.public-home__hero-shift-example/)
  assert.doesNotMatch(publicHomeSource, /public-home__hero-verified|Đã xác minh/)
  assert.doesNotMatch(styles, /\.public-home__hero-verified/)
})

test('empty public inventory hides filters and provides a single Worker action without fake shifts', () => {
  assert.match(publicHomeSource, /ShiftHuế đang kết nối thêm các quán và cửa hàng tại Huế/)
  assert.match(publicHomeSource, /https:\/\/www\.facebook\.com\/shifthue/)
  assert.match(publicHomeSource, /hideFiltersWhenEmpty/)
  assert.doesNotMatch(publicHomeSource, /Bạn cần thêm người\? Đăng ca tại đây/)
  assert.match(browseSource, /hideFiltersWhenEmpty = false/)
  assert.match(browseSource, /!\(hideFiltersWhenEmpty && marketplaceEmpty\)/)
  assert.match(browseSource, /marketplaceEmpty \? \([\s\S]*?\{marketplaceEmptyExtra\}/)
  assert.match(styles, /\.public-home__empty-actions > a/)
})

test('public home leads with part-time-by-shift positioning and real shift inventory', () => {
  assert.match(publicHomeSource, /Việc part-time theo ca ở Huế/)
  assert.match(publicHomeSource, /Rảnh ca nào, làm ca đó\./)
  assert.match(publicHomeSource, /Tìm việc part-time theo thời gian rảnh của bạn\./)
  assert.match(publicHomeSource, /địa điểm và tiền công trước khi nhận ca\./)
  assert.match(publicHomeSource, /Xem ca part-time/)
  assert.match(publicHomeSource, /Tôi cần tìm người/)
  assert.match(publicHomeSource, /Chủ động chọn ca/)
  assert.match(publicHomeSource, /Biết trước tiền công/)
  assert.match(publicHomeSource, /Nhận ca không mất phí/)
  assert.doesNotMatch(publicHomeSource, /Nơi làm việc đã được xác minh/)
  assert.match(publicHomeSource, /Ca part-time ở Huế/)
  assert.match(publicHomeSource, /Các ca đang cần người/)
  assert.match(publicHomeSource, /<ShiftBrowseSection/)
  assert.match(publicHomeSource, /sectionId="public-open-shifts"/)
})

test('shift browsing uses shift image first while keeping workplace fallback and compact hierarchy', () => {
  assert.match(shiftCardSource, /shift\.imagePath \?\? business\.coverPath \?\? business\.avatarPath/)
  assert.match(shiftCardSource, /shift-card__media/)
  assert.match(shiftCardSource, /shift-card__pay/)
  assert.match(shiftCardSource, /WorkplaceIdentity/)
  assert.match(styles, /\.shift-card--visual\s*\{[\s\S]*grid-template-columns:/)
})

test('shift detail uses the shift location snapshot and map rather than current workplace address', () => {
  const detail = appSource.slice(appSource.indexOf('function ShiftDetail'), appSource.indexOf('interface MyShiftsPageProps'))
  assert.match(detail, /shift\.latitude/)
  assert.match(detail, /shift\.longitude/)
  assert.match(detail, /shift\.locationNote/)
  assert.match(detail, /<WorkplaceMapPreview/)
  assert.match(detail, /<MarketplaceImage/)
  assert.match(detail, /onOpenWorkplace/)
})

test('public home business preview reads as a part-time example rather than an internal draft state', () => {
  assert.match(publicHomeSource, /aria-label="Ví dụ ca part-time"/)
  assert.match(publicHomeSource, />Ví dụ ca part-time</)
  assert.doesNotMatch(publicHomeSource, /public-home__business-preview-status">Bản nháp/)
})

test('shift detail fallback visual and workplace card keep enough identity presence', () => {
  assert.match(styles, /\.detail-hero-media\.marketplace-image\s*\{[\s\S]*height:\s*clamp\(190px,\s*28vw,\s*280px\)/)
  assert.match(styles, /\.detail-hero-media\.marketplace-image--fallback\s*\{[\s\S]*font-size:\s*clamp\(2\.4rem,\s*7vw,\s*4\.5rem\)/)
  assert.match(styles, /\.workplace-card__visual\s*\{[\s\S]*width:\s*100px;[\s\S]*height:\s*78px/)
  assert.match(styles, /\.workplace-card--link \.workplace-identity__avatar\s*\{[\s\S]*width:\s*46px;[\s\S]*height:\s*46px/)
})

test('ordinary Home retains the Worker-first order and Ads Home moves Business immediately after Hero', () => {
  const heroEnd = publicHomeSource.indexOf('      {businessFirst && !businessOnly ? businessSection : null}')
  const benefits = publicHomeSource.indexOf('<section className="public-home__benefits"')
  const browse = publicHomeSource.indexOf('<ShiftBrowseSection')
  const how = publicHomeSource.indexOf('Làm part-time theo ca')
  const businessAtBottom = publicHomeSource.indexOf('      {!businessFirst ? businessSection : null}')
  assert.ok(heroEnd > 0 && heroEnd < benefits && benefits < browse && browse < how && how < businessAtBottom)
  assert.equal(publicHomeSource.match(/<section className="public-home__business-cta"/g)?.length, 1)
  assert.match(publicHomeSource, /businessFirst \? 'Đăng ca rõ ràng, dễ chia sẻ\.' : 'Thiếu người cho một ca\? Đăng ca tìm người\.'/)
  assert.match(styles, /\.public-home--business-first > \.public-home__business-cta\s*\{[\s\S]*?margin-top:/)
  assert.match(publicHomeSource, /businessFirst \? <p className="public-home__worker-intro">Dành cho người tìm việc<\/p> : null/)
  assert.match(styles, /\.public-home__worker-intro\s*\{[\s\S]*?font-size:/)
  assert.match(publicHomeSource, /Theo dõi người nhận ca\s+và tình trạng ca ngay trên ShiftHuế/)
  assert.equal((publicHomeSource.match(/Bạn có thể chia sẻ ca qua Facebook, Zalo hoặc Messenger/g) ?? []).length, 1)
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

test('business intent preserves create-shift intent while opening contextual auth', () => {
  assert.match(appSource, /navigate\('\/business\?intent=create_shift'\)/)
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
  assert.match(publicHomeSource, /Chưa có ca nào đang cần người/)
  assert.match(publicHomeSource, /Không có ca phù hợp với lựa chọn này/)
})

test('public home keeps guidance and business acquisition visible around inventory states', () => {
  assert.match(publicHomeSource, /<ShiftBrowseSection/)
  assert.match(publicHomeSource, /Làm part-time theo ca/)
  assert.match(publicHomeSource, /Không cần làm cố định cả tuần\. Có thời gian rảnh thì chọn một ca phù hợp\./)
  assert.match(publicHomeSource, /Thiếu người cho một ca\? Đăng ca tìm người\./)
  assert.match(publicHomeSource, /Facebook, Zalo hoặc Messenger/)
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
  assert.match(styles, /@media \(max-width: 760px\)[\s\S]*\.public-home__hero\s*\{[\s\S]*grid-template-columns:\s*1fr/)
  assert.match(styles, /@media \(max-width: 760px\)[\s\S]*\.public-home__steps\s*\{[\s\S]*grid-template-columns:\s*1fr/)
  assert.match(styles, /@media \(max-width: 760px\)[\s\S]*#public-open-shifts \.filter-row\s*\{[\s\S]*overflow-x:\s*auto[\s\S]*padding-right:\s*24px/)
  assert.doesNotMatch(styles, /\.public-home[\s\S]{0,500}backdrop-filter/)
})

test('public home turns part-time benefits into balanced lightweight icon benefits', () => {
  assert.match(publicHomeSource, /public-home__benefits/)
  assert.match(publicHomeSource, /public-home__benefit-icon/)
  assert.match(publicHomeSource, /Chủ động chọn ca/)
  assert.match(publicHomeSource, /Biết trước tiền công/)
  assert.match(publicHomeSource, /Nhận ca không mất phí/)
  assert.match(styles, /\.public-home__benefits\s*\{[\s\S]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/)
  assert.match(styles, /\.public-home__benefit-icon\s*\{[\s\S]*width:\s*46px[\s\S]*height:\s*46px/)
  assert.doesNotMatch(publicHomeSource, /public-home__trust-mark/)
})

test('public home prioritizes real inventory while giving it a clear marketplace frame', () => {
  assert.match(styles, /\.public-home\s*\{[\s\S]{0,180}gap:\s*0/)
  assert.match(styles, /#public-open-shifts\s*\{[\s\S]{0,260}margin-top:/)
  assert.match(styles, /#public-open-shifts\s*\{[\s\S]{0,360}border-radius:/)
  assert.match(styles, /#public-open-shifts \.data-state\s*\{[\s\S]{0,300}width:\s*100%/)
})

test('public home uses one visual worker journey and a product-led business CTA', () => {
  assert.match(publicHomeSource, /public-home__steps/)
  assert.match(publicHomeSource, /Xem ca/)
  assert.match(publicHomeSource, /Nhận ca/)
  assert.match(publicHomeSource, /Đi làm/)
  assert.doesNotMatch(publicHomeSource, /public-home__step-number/)
  assert.doesNotMatch(publicHomeSource, /Bạn cần người làm/)
  assert.match(publicHomeSource, /public-home__business-preview/)
  assert.match(publicHomeSource, /Nhân viên phục vụ/)
  assert.match(publicHomeSource, /2 người/)
  assert.match(publicHomeSource, /120\.000đ\/người/)
  assert.match(styles, /\.public-home__steps\s*\{[\s\S]*grid-template-columns:\s*repeat\(3,/)
  assert.match(styles, /\.public-home__step-icon\s*\{[\s\S]*width:\s*52px[\s\S]*height:\s*52px/)
  assert.match(styles, /\.public-home__step:not\(:last-child\)::after/)
  assert.match(styles, /\.public-home__business-cta\s*\{[\s\S]*grid-template-columns:/)
})

test('public home uses concise natural Vietnamese for worker and workplace actions', () => {
  assert.match(publicHomeSource, /Biết trước giờ làm, việc cần làm và tiền công\./)
  assert.match(publicHomeSource, /Chọn ca đúng lúc bạn rảnh\./)
  assert.match(publicHomeSource, /Hoàn thành ca và nhận tiền công theo thỏa thuận\./)
  assert.match(publicHomeSource, /Nhân viên nghỉ đột xuất hoặc cuối tuần đông khách\?/)
  assert.match(publicHomeSource, /Đăng ca với thời gian, công việc,/)
  assert.match(publicHomeSource, /Bạn có thể chia sẻ ca qua Facebook, Zalo hoặc Messenger/)
  assert.doesNotMatch(publicHomeSource, /Có thể xác minh\s+nơi làm việc/)
  assert.match(publicHomeSource, /Đăng ca tìm người/)
  assert.match(publicHomeSource, /ShiftHuế — Việc part-time theo ca ở Huế/)
})

test('public home hero uses a wide two-column composition with a balanced local visual', () => {
  assert.match(publicHomeSource, /public-home__hero-visual/)
  assert.match(publicHomeSource, /public-home__hero-photo/)
  assert.match(publicHomeSource, /À Ơi Cafe|Huế/)
  assert.match(publicHomeSource, /18:00–22:00/)
  assert.match(publicHomeSource, /120\.000đ/)
  assert.match(styles, /\.public-home__hero\s*\{[\s\S]*grid-template-columns:/)
  assert.match(styles, /\.public-home__hero-copy\s*\{[\s\S]*transform:\s*translateY\(-12px\)/)
  assert.match(styles, /\.public-home__hero-visual\s*\{[\s\S]*position:\s*relative/)
  assert.match(styles, /\.public-home__hero-photo\s*\{[\s\S]*object-fit:\s*cover[\s\S]*filter:\s*saturate\(0\.82\)/)
  assert.match(styles, /\.public-home__hero-shift\s*\{[\s\S]*right:\s*14px/)
})

test('public home empty state stays aligned to the marketplace frame and has a visual cue', () => {
  const publicEmptyStyles = styles.slice(
    styles.indexOf('#public-open-shifts .data-state {'),
    styles.indexOf('.public-home__how'),
  )
  assert.doesNotMatch(publicEmptyStyles, /width:\s*min\(620px,\s*100%\)/)
  assert.match(publicEmptyStyles, /width:\s*100%/)
  assert.match(browseSource, /data-state data-state--empty/)
  assert.match(styles, /#public-open-shifts \.data-state--empty::before\s*\{[\s\S]*background-image:\s*url\(/)
})

test('public home explains part-time by shift without adding a long extra section', () => {
  assert.doesNotMatch(publicHomeSource, /<p className="eyebrow">Cách dùng<\/p>/)
  assert.match(publicHomeSource, /<h2 id="public-home-how-title">Làm part-time theo ca<\/h2>/)
  assert.equal(publicHomeSource.match(/className="public-home__step"/g)?.length ?? 0, 3)
  assert.match(styles, /\.public-home__step\s*\{[\s\S]*position:\s*relative/)
})

test('public home CTA analytics stay scoped to the public feed experience', () => {
  assert.match(appSource, /getPublicHomeWorkerCtaAnalyticsEvent\(\)/)
  assert.match(appSource, /getPublicHomeBusinessCtaAnalyticsEvent\(\)/)
  assert.match(appSource, /onBusinessIntent=\{handlePublicBusinessIntent\}/)
  assert.match(appSource, /route\.kind === 'feed' \? handlePublicBusinessIntent : handleBusinessIntent/)
})
