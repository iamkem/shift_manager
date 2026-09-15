import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'

const appSource = fs.readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
const accountSource = fs.existsSync(new URL('../src/components/AccountHub.tsx', import.meta.url))
  ? fs.readFileSync(new URL('../src/components/AccountHub.tsx', import.meta.url), 'utf8')
  : ''
const stylesSource = fs.readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8')

test('authenticated account control opens Account instead of signing out immediately', () => {
  assert.match(appSource, /onClick=\{\(\) => navigate\(buildAccountUrl\(\)\)\}/)
  assert.match(appSource, /account-button__label">Tài khoản</)
  assert.doesNotMatch(appSource, /className="account-button"[^>]*onClick=\{\(\) => void handleSignOut\(\)\}/)
})

test('Account hub keeps canonical Worker and workplace navigation plus sign out', () => {
  assert.match(accountSource, /Tài khoản/)
  assert.match(accountSource, /Thông tin của bạn/)
  assert.match(accountSource, /Ca của tôi/)
  assert.match(accountSource, /Nơi làm việc/)
  assert.match(accountSource, /Đăng xuất/)
  assert.match(accountSource, /onOpenMyShifts/)
  assert.match(accountSource, /onOpenBusiness/)
  assert.match(accountSource, /onSignOut/)
  assert.doesNotMatch(accountSource, /Ví|Số dư|Đã thanh toán|Account Center|Profile Dashboard/)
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

test('Account hub has compact responsive styling', () => {
  assert.match(stylesSource, /\.account-hub\b/)
  assert.match(stylesSource, /\.account-hub__identity\b/)
  assert.match(stylesSource, /\.account-hub__links\b/)
  assert.match(stylesSource, /@media[^]*\.account-hub/s)
})
