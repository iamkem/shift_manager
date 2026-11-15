import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import type { BusinessShiftSummary } from '../src/data/businessData.ts'
import { groupBusinessDashboardShifts } from '../src/domain/businessDashboard.ts'
import { isPastDueListedShift, isVisibleOnPublicFeed, resolvePublishFeedNotice } from '../src/domain/shiftVisibility.ts'

const dashboardSource = readFileSync(new URL('../src/components/BusinessDashboard.tsx', import.meta.url), 'utf8')
const verificationPanelSource = readFileSync(new URL('../src/components/BusinessVerificationPanel.tsx', import.meta.url), 'utf8')
const editorSource = readFileSync(new URL('../src/components/BusinessShiftEditor.tsx', import.meta.url), 'utf8')
const rosterSource = readFileSync(new URL('../src/components/BusinessRoster.tsx', import.meta.url), 'utf8')
const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
const createModalSource = readFileSync(new URL('../src/components/BusinessCreateModal.tsx', import.meta.url), 'utf8')
const stylesSource = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8')
const qaFixtureSource = readFileSync(new URL('../supabase/fixtures/ui-audit.sql', import.meta.url), 'utf8')

function shift(
  id: string,
  status: BusinessShiftSummary['shift']['status'],
  startsAt: string,
  pendingCompletionWorkers = 0,
): BusinessShiftSummary {
  return {
    shift: {
      id,
      businessId: 'business-1',
      jobType: 'service',
      title: id,
      description: '',
      startsAt,
      endsAt: new Date(new Date(startsAt).getTime() + 60 * 60 * 1000).toISOString(),
      slotsTotal: 2,
      payAmountVnd: 200000,
      address: 'Huế',
      requirements: [],
      benefits: [],
      status,
    },
    bookedWorkers: 0,
    completedWorkers: 0,
    pendingCompletionWorkers,
  }
}

test('Business final pass groups shifts by what the workplace needs to manage', () => {
  const now = new Date('2026-09-13T00:00:00+07:00')
  const groups = groupBusinessDashboardShifts([
    shift('draft', 'draft', '2026-09-20T08:00:00+07:00'),
    shift('running', 'in_progress', '2026-09-13T08:00:00+07:00'),
    shift('needs-completion', 'completed', '2026-09-12T08:00:00+07:00', 1),
    shift('open', 'open', '2026-09-15T08:00:00+07:00'),
    shift('filled', 'filled', '2026-09-14T08:00:00+07:00'),
    shift('done', 'completed', '2026-09-10T08:00:00+07:00'),
    shift('cancelled', 'cancelled', '2026-09-11T08:00:00+07:00'),
  ], now)

  assert.deepEqual(groups.active.map((item) => item.shift.id), ['needs-completion', 'running', 'draft'])
  assert.deepEqual(groups.upcoming.map((item) => item.shift.id), ['filled', 'open'])
  assert.deepEqual(groups.past.map((item) => item.shift.id), ['cancelled', 'done'])
})

test('past-due open and filled shifts leave upcoming and the public feed', () => {
  const now = new Date('2026-09-16T00:00:00+07:00')
  const groups = groupBusinessDashboardShifts([
    shift('future-open', 'open', '2026-09-20T08:00:00+07:00'),
    shift('past-open', 'open', '2026-09-15T08:00:00+07:00'),
    shift('past-filled', 'filled', '2026-09-14T08:00:00+07:00'),
    shift('boundary-open', 'open', '2026-09-16T00:00:00+07:00'),
    shift('past-draft', 'draft', '2026-09-12T08:00:00+07:00'),
  ], now)

  assert.deepEqual(groups.upcoming.map((item) => item.shift.id), ['future-open'])
  assert.deepEqual(groups.active.map((item) => item.shift.id), ['past-draft'])
  assert.deepEqual(groups.past.map((item) => item.shift.id), ['boundary-open', 'past-open', 'past-filled'])
  assert.equal(groups.upcoming.length, 1)
  assert.equal(isPastDueListedShift(groups.past[0].shift, now), true)
  assert.equal(isVisibleOnPublicFeed(groups.upcoming[0].shift, now), true)
  assert.equal(isVisibleOnPublicFeed(groups.past[1].shift, now), false)
  assert.equal(isVisibleOnPublicFeed({ status: 'filled', startsAt: '2026-09-20T08:00:00+07:00' }, now), false)
})

test('publish confirmation claims the home feed only for an open future shift at an active workplace', () => {
  const future = { status: 'open', startsAt: '2026-11-20T08:00:00+07:00' }
  const now = new Date('2026-11-15T08:00:00+07:00')

  assert.equal(resolvePublishFeedNotice({
    shiftId: 'shift-1',
    reportedShiftStatus: 'open',
    reportedMarketplaceStatus: 'active',
    fallbackStartsAt: future.startsAt,
    now,
  }).onFeed, true)

  assert.equal(resolvePublishFeedNotice({
    shiftId: 'shift-1',
    reportedShiftStatus: 'open',
    reportedMarketplaceStatus: 'pending_review',
    fallbackStartsAt: future.startsAt,
    now,
  }).onFeed, false)

  assert.equal(resolvePublishFeedNotice({
    shiftId: 'shift-1',
    reportedShiftStatus: null,
    reportedMarketplaceStatus: null,
    listedShift: future,
    workplaceMarketplaceStatus: 'active',
    now,
  }).onFeed, true)

  assert.equal(resolvePublishFeedNotice({
    shiftId: 'shift-1',
    reportedShiftStatus: 'open',
    reportedMarketplaceStatus: null,
    listedShift: { status: 'open', startsAt: '2026-11-14T08:00:00+07:00' },
    workplaceMarketplaceStatus: 'active',
    now,
  }).onFeed, false)

  assert.equal(resolvePublishFeedNotice({
    shiftId: 'shift-1',
    reportedShiftStatus: 'draft',
    reportedMarketplaceStatus: 'active',
    listedShift: future,
    now,
  }).onFeed, false)
})

test('Business final pass keeps the dashboard compact and manageable', () => {
  assert.match(dashboardSource, /Cần xử lý/)
  assert.match(dashboardSource, /Sắp tới/)
  assert.match(dashboardSource, /Đã kết thúc/)
  assert.match(dashboardSource, /BUSINESS_SHIFT_PAGE_SIZE\s*=\s*5/)
  assert.match(dashboardSource, /Xem thêm/)
  assert.match(dashboardSource, /Ca sắp tới/)
  assert.match(dashboardSource, /Chờ hoàn thành/)
  assert.doesNotMatch(dashboardSource, /Ca đã tạo/)
  assert.doesNotMatch(dashboardSource, /section-count">\{shifts\.length\} ca/)
  assert.match(dashboardSource, /Hiện không có ca nào cần bạn xử lý\./)
  assert.match(dashboardSource, /<select[\s\S]*?aria-label="Chọn nơi làm việc"/)
  assert.doesNotMatch(dashboardSource, /className="business-switcher"/)
  assert.doesNotMatch(dashboardSource, />Chờ xác nhận</)

  assert.match(stylesSource, /\.business-shift-tabs[\s\S]*?overflow-x:\s*auto/)
  assert.match(stylesSource, /\.business-workplace-select/)
  assert.match(stylesSource, /\.business-title-row h1[\s\S]*?font-size:\s*clamp\(1\.9rem,\s*4vw,\s*2\.8rem\)/)
  assert.match(stylesSource, /@media \(max-width:\s*760px\)[\s\S]*?\.business-metrics\s*\{[\s\S]*?grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/)
})

test('Business dashboard surfaces workplace identity and profile editing before verification', () => {
  assert.match(dashboardSource, /<p className="eyebrow">Nơi làm việc<\/p>/)
  assert.match(dashboardSource, /<WorkplaceIdentity[\s\S]*?titleAs="h1"/)
  assert.match(dashboardSource, /MarketplaceImage/)
  assert.match(dashboardSource, /Chỉnh sửa thông tin/)
  assert.match(dashboardSource, /Thêm ảnh bìa/)
  assert.doesNotMatch(dashboardSource, /Chờ xác minh/)
})

test('Business roster header keeps share actions on the same desktop baseline', () => {
  assert.match(stylesSource, /\.business-roster-heading \.shift-share\s*\{[^}]*display:\s*flex[^}]*align-items:\s*center[^}]*gap:\s*8px/s)
  assert.match(stylesSource, /\.business-roster-heading \.shift-share__copy-content\s*\{[^}]*min-height:\s*40px/s)
  assert.match(stylesSource, /\.business-roster-heading \.shift-share__status\s*\{[^}]*position:\s*absolute[^}]*top:\s*calc\(100% \+ 3px\)/s)
  assert.match(stylesSource, /@media \(max-width:\s*760px\)[\s\S]*?\.business-roster-heading \.shift-share\s*\{[^}]*display:\s*grid/s)
})

test('Business dashboard header keeps workplace identity compact and shift creation with shift operations', () => {
  assert.match(dashboardSource, /className="business-heading__cover"/)
  assert.match(dashboardSource, /className="business-heading__identity-row"/)
  assert.match(dashboardSource, /selectedMembership\.business\.shortDescription/)
  assert.match(dashboardSource, /className="business-shifts-section__actions"[\s\S]*?\+ Tạo ca mới/)
  assert.doesNotMatch(dashboardSource, /className="business-heading__actions"/)
  assert.doesNotMatch(dashboardSource, /className="business-heading__profile"/)

  assert.match(stylesSource, /\.marketplace-image\.business-heading__cover\s*\{[\s\S]*?height:\s*clamp\(180px,\s*20vw,\s*220px\)/)
  assert.match(stylesSource, /\.business-heading__identity-row\s*\{[\s\S]*?grid-template-columns:\s*minmax\(0,\s*1fr\)\s+auto/)
  assert.match(stylesSource, /\.business-heading__identity-row \.workplace-identity__text h1/)
  assert.match(stylesSource, /\.business-heading__description/)
  assert.match(stylesSource, /\.business-shifts-section__actions/)
  assert.match(stylesSource, /@media \(max-width:\s*760px\)[\s\S]*?\.marketplace-image\.business-heading__cover\s*\{[\s\S]*?height:\s*150px/)
  assert.match(stylesSource, /\.business-shifts-section__actions \.primary-button\s*\{\s*width:\s*auto;\s*\}/)
})

test('Business dashboard uses a compact actionable empty cover without repeating the image hint', () => {
  assert.match(dashboardSource, /selectedMembership\.business\.coverPath\s*\?\s*\(/)
  assert.match(dashboardSource, /className="business-heading__cover business-heading__cover--empty"/)
  assert.match(dashboardSource, /onClick=\{onEditWorkplace\}/)
  assert.match(dashboardSource, /Thêm ảnh bìa/)
  assert.match(dashboardSource, /Giúp người tìm ca dễ nhận biết nơi làm việc hơn/)
  assert.doesNotMatch(dashboardSource, /business-heading__media-hint/)
  assert.match(stylesSource, /\.business-heading__cover--empty\s*\{[\s\S]*?min-height:\s*132px/)
})

test('Verification stays a secondary trust action and phone verification is optional trust', () => {
  assert.match(verificationPanelSource, /workplaceVerified && phoneVerified/)
  assert.match(verificationPanelSource, /Tăng độ tin cậy/)
  assert.match(verificationPanelSource, /marketplaceStatus === 'active'/)
  assert.match(verificationPanelSource, /Bạn vẫn có thể đăng ca ngay/)
  assert.match(verificationPanelSource, /Xác thực số điện thoại/)
  assert.match(verificationPanelSource, /Không bắt buộc cho 3 ca đầu/)
  assert.match(verificationPanelSource, /secondary-button/)
  assert.doesNotMatch(verificationPanelSource, /primary-button/)
  assert.doesNotMatch(verificationPanelSource, /Yêu cầu xác minh/)
})

test('past-due shifts and first publish stay explicit on the business surfaces', () => {
  assert.match(dashboardSource, /Đã hết giờ/)
  assert.match(dashboardSource, /không còn trên trang chính/)
  assert.match(dashboardSource, /Tạo ca mới/)
  assert.match(dashboardSource, /groupBusinessDashboardShifts\(shifts, now\)/)
  assert.match(editorSource, /Đã hết giờ/)
  assert.match(editorSource, /Ca này không còn trên trang chính/)
  assert.match(editorSource, /getBusinessShiftPayWarning/)
  assert.match(editorSource, /Thêm ghim trên bản đồ/)
  assert.match(rosterSource, /Ca đã hiện trên trang chính/)
  assert.match(rosterSource, /Xem trên trang chính/)
  assert.match(rosterSource, /Ca đã được lưu/)
  assert.match(rosterSource, /Ca này chưa hiện trên trang chính/)
  assert.match(rosterSource, /marketplaceStatus === 'active'/)
  assert.match(appSource, /function handleBusinessIntent\(\) \{\s*navigate\('\/business\?intent=create_shift'\)/)
  assert.match(appSource, /resolvePublishFeedNotice\(/)
  assert.match(createModalSource, /getVietnamMobilePhoneWarning/)
  assert.match(createModalSource, /Số di động Việt Nam/)
})

test('Business QA copy stays natural Vietnamese for visual review', () => {
  assert.doesNotMatch(qaFixtureSource, /Setup sự kiện đang diễn ra|Ca bị doanh nghiệp hủy/)
  assert.match(qaFixtureSource, /Chuẩn bị sự kiện đang diễn ra/)
  assert.match(qaFixtureSource, /Ca đã bị nơi làm việc huỷ/)
})
