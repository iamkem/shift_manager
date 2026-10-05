import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'

const appSource = fs.readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
const accountSource = fs.existsSync(new URL('../src/components/AccountHub.tsx', import.meta.url))
  ? fs.readFileSync(new URL('../src/components/AccountHub.tsx', import.meta.url), 'utf8')
  : ''
const stylesSource = fs.readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8')
const releaseRunbook = fs.readFileSync(new URL('../docs/runbooks/public-beta-release.md', import.meta.url), 'utf8')

test('authenticated account control opens Account without repeating the text label', () => {
  assert.match(appSource, /onClick=\{\(\) => navigate\(buildAccountUrl\(\)\)\}/)
  assert.match(appSource, /aria-label="Tài khoản"/)
  assert.doesNotMatch(appSource, /account-button__label/)
  assert.doesNotMatch(appSource, /className="account-button"[^>]*onClick=\{\(\) => void handleSignOut\(\)\}/)
})

test('Account hub keeps canonical Worker and workplace navigation plus sign out', () => {
  assert.match(accountSource, /Tài khoản/)
  assert.match(accountSource, /Thông tin của bạn/)
  assert.match(accountSource, /Ca của tôi/)
  assert.match(accountSource, /Nơi làm việc/)
  assert.match(accountSource, /Hồ sơ người làm/)
  assert.match(accountSource, /Đăng xuất/)
  assert.match(accountSource, /onOpenMyShifts/)
  assert.match(accountSource, /onOpenBusiness/)
  assert.match(accountSource, /onOpenWorkerProfile/)
  assert.match(accountSource, /onSignOut/)
  assert.doesNotMatch(accountSource, /Ví|Số dư|Đã thanh toán|Account Center|Profile Dashboard/)
})

test('Account hub uses one clear heading and natural Vietnamese actions', () => {
  assert.equal(accountSource.match(/<h1\b/g)?.length ?? 0, 1)
  assert.match(accountSource, /<h1 id="account-heading">Thông tin của bạn<\/h1>/)
  assert.doesNotMatch(accountSource, /<p className="eyebrow">Tài khoản<\/p>/)
  assert.match(accountSource, /<button className="account-hub__link"[^>]*onClick=\{onOpenMyShifts\}/)
  assert.match(accountSource, /<button className="account-hub__link"[^>]*onClick=\{onOpenBusiness\}/)
  assert.match(accountSource, /<button className="account-hub__link"[^>]*onClick=\{onOpenWorkerProfile\}/)
  assert.match(accountSource, /<button className="danger-outline-button"[^>]*onClick=\{onSignOut\}>Đăng xuất<\/button>/)
  assert.match(accountSource, /Truy cập nhanh/)
  assert.match(accountSource, /Ca đã đặt và lịch sử làm ca/)
  assert.match(accountSource, /Đăng ca và quản lý nơi làm việc/)
  assert.match(accountSource, /Ảnh, giới thiệu và kỹ năng của bạn/)
  assert.doesNotMatch(accountSource, /Đi nhanh|Account Center|Profile Dashboard|Worker profile|Business profile|Ví|Số dư|Đã thanh toán/)
})

test('Account route waits for auth readiness and gates anonymous users', () => {
  assert.match(appSource, /route\.kind === 'account'/)
  assert.match(appSource, /!authReady/)
  assert.match(appSource, /Đang mở ShiftHuế…/)
  assert.match(appSource, /Đăng nhập để xem tài khoản/)
  assert.match(appSource, /<AccountHub/)
})

test('Account hub reuses existing sign-out cleanup path', () => {
  assert.match(appSource, /onSignOut=\{\(\) => void handleSignOut\(\)\}/)
})

test('Account summary loads only for the authenticated Account route', () => {
  assert.match(appSource, /fetchMyAccountSummary/)
  assert.match(appSource, /const \[accountSummary, setAccountSummary\]/)
  assert.match(appSource, /route\.kind !== 'account'/)
  assert.match(appSource, /void refreshAccountSummary\(\)/)
  assert.match(appSource, /phoneVerified=\{Boolean\(session\.user\.phone_confirmed_at\)\}/)
})

test('Account hub separates work activity from account and notification state', () => {
  assert.match(accountSource, /Hoạt động làm ca/)
  assert.match(accountSource, /Ca đã hoàn thành/)
  assert.match(accountSource, /Đúng giờ/)
  assert.match(accountSource, /Tài khoản &amp; thông báo/)
  assert.match(accountSource, />Số điện thoại</)
  assert.match(accountSource, />Thông báo</)
  assert.match(accountSource, /Đã xác thực/)
  assert.match(accountSource, /Chưa xác thực/)
  assert.match(accountSource, /onVerifyPhone/)
  assert.match(accountSource, />\s*Xác thực\s*</)
  assert.match(accountSource, /Đang bật/)
  assert.match(accountSource, /Chưa bật/)
  assert.match(accountSource, /onRetrySummary/)
  assert.match(accountSource, /summary\?\.displayName/)
  assert.doesNotMatch(accountSource, /session\.user\.phone|phone[^\n]*\{[^}]*\}/i)
})

test('Account activity uses existing bookings and operator workplaces without another data source', () => {
  assert.match(appSource, /buildAccountActivitySummary/)
  assert.match(appSource, /buildAccountActivitySummary\(myBookings, operatorMemberships\)/)
  assert.match(appSource, /const accountNotificationStatus/)
  assert.doesNotMatch(appSource, /fetchMyAccountActivity|fetchAccountPayments|fetchWallet/)
})

test('Account activity copy describes completed-shift money without claiming payout state', () => {
  assert.match(accountSource, /Tiền công từ ca hoàn thành/)
  assert.match(accountSource, /formatVnd\(activitySummary\.completedShiftPayVnd\)/)
  assert.match(accountSource, /activitySummary\.workplaceCount > 0/)
  assert.match(accountSource, />Nơi làm việc</)
  assert.doesNotMatch(accountSource, /Tiền công từ ca đã hoàn thành|Nơi đang quản lý|Đã thanh toán|Ví|Số dư|Có thể rút/)
})

test('Account hub has compact responsive styling', () => {
  assert.match(stylesSource, /\.account-hub\b/)
  assert.match(stylesSource, /\.account-hub__identity\b/)
  assert.match(stylesSource, /\.account-hub__stats\b/)
  assert.match(stylesSource, /grid-template-columns:\s*repeat\(auto-fit,\s*minmax\(150px,\s*1fr\)\)/)
  assert.match(stylesSource, /\.account-hub__status-list\b/)
  assert.match(stylesSource, /\.account-hub__status-row\s*\{[^}]*display:\s*grid[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s+auto/s)
  assert.match(stylesSource, /\.account-hub__status-actions\b/)
  assert.match(stylesSource, /\.account-hub__status-value\s*\{[^}]*display:\s*grid[^}]*grid-template-columns:\s*20px\s+minmax\(0,\s*1fr\)/s)
  assert.match(stylesSource, /\.account-hub__status-value\s*\{[^}]*width:\s*124px/s)
  assert.match(stylesSource, /\.account-hub__summary-error\b/)
  assert.match(stylesSource, /\.account-hub__links\b/)
  assert.match(stylesSource, /\.account-hub__link-icon\b/)
  assert.match(stylesSource, /\.account-hub__signout\b/)
  assert.match(stylesSource, /@media \(max-width: 700px\)[^]*\.account-hub__stats\s*\{[^}]*grid-template-columns:\s*1fr/s)
  assert.match(stylesSource, /@media \(max-width: 700px\)[^]*\.account-hub__signout \.danger-outline-button[^]*width:\s*100%/s)
  assert.doesNotMatch(stylesSource, /\.account-hub\s*\{[^}]*\bheight:/s)
  assert.doesNotMatch(stylesSource, /\.account-hub__identity\s*\{[^}]*\bheight:/s)
  assert.doesNotMatch(stylesSource, /\.account-hub__section\s*\{[^}]*\bheight:/s)
})

test('public beta runbook includes Account MVP smoke before final go or no-go', () => {
  assert.match(releaseRunbook, /Account MVP smoke/)
  assert.match(releaseRunbook, /avatar[^\n]*\/account/i)
  assert.match(releaseRunbook, /Ca của tôi[^\n]*Back[^\n]*Account/i)
  assert.match(releaseRunbook, /Nơi làm việc[^\n]*Back[^\n]*Account/i)
  assert.match(releaseRunbook, /dual-role/i)
  assert.match(releaseRunbook, /tiền công[^\n]*không[^\n]*đã thanh toán/i)
})
