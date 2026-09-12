import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
const authSource = readFileSync(new URL('../src/components/AuthModal.tsx', import.meta.url), 'utf8')
const phoneSource = readFileSync(new URL('../src/domain/phoneVerification.ts', import.meta.url), 'utf8')
const businessOnboardingSource = readFileSync(new URL('../src/components/BusinessOnboarding.tsx', import.meta.url), 'utf8')
const businessCreateSource = readFileSync(new URL('../src/components/BusinessCreateModal.tsx', import.meta.url), 'utf8')
const businessInvitesSource = readFileSync(new URL('../src/components/BusinessIncomingInvites.tsx', import.meta.url), 'utf8')
const stylesSource = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8')

test('E1 auth and phone copy avoids technical or machine-translated wording', () => {
  assert.doesNotMatch(authSource, /Tạo tài khoản worker/)
  assert.doesNotMatch(authSource, /Ca vẫn miễn phí để đặt/)
  assert.doesNotMatch(phoneSource, /Một bước để tăng độ tin cậy/)
  assert.doesNotMatch(phoneSource, /kiểm soát số điện thoại/)
  assert.match(authSource, /Tạo tài khoản/)
  assert.match(phoneSource, /Xác minh số điện thoại/)
})

test('E1 auth modal uses direct Vietnamese copy and neutral placeholders', () => {
  assert.match(authSource, /mode === 'login' \? 'Đăng nhập' : 'Đăng ký tài khoản'/)
  assert.match(authSource, /Nhập email và mật khẩu để tiếp tục\./)
  assert.match(authSource, /Tạo tài khoản để tìm ca hoặc quản lý nơi làm việc\./)
  assert.match(authSource, /placeholder="Nhập tên của bạn"/)
  assert.match(authSource, /Đăng ký thành công\. Hãy kiểm tra email để xác nhận tài khoản, rồi đăng nhập\./)
  assert.doesNotMatch(authSource, /Mừng bạn quay lại|Bắt đầu với ShiftHuế|Ví dụ: Kem/)
})

test('E1 global UI hides backend wording and uses workplace navigation', () => {
  assert.doesNotMatch(appSource, /Kiểm tra kết nối Supabase/)
  assert.doesNotMatch(appSource, /Cấu hình Supabase chưa sẵn sàng/)
  assert.doesNotMatch(appSource, />\s*Doanh nghiệp\s*</)
  assert.match(appSource, />\s*Nơi làm việc\s*</)
})

test('E1 mobile shell keeps navigation compact on small screens', () => {
  assert.match(stylesSource, /@media \(max-width: 760px\)[\s\S]*\.topbar\s*\{[\s\S]*height:\s*64px/)
  assert.match(stylesSource, /@media \(max-width: 430px\)[\s\S]*\.topbar-link[\s\S]*font-size:/)
  assert.match(stylesSource, /@media \(max-width: 430px\)[\s\S]*\.brand\s*>\s*span:last-child[\s\S]*display:\s*none/)
})

test('E1 entry states avoid English product jargon and system-like copy', () => {
  assert.doesNotMatch(appSource, /Về dashboard|Roster ca làm|xem roster|Không mở được roster|Một chút nhé/)
  assert.doesNotMatch(appSource, /Phần xác minh chưa sẵn sàng|Khu vực doanh nghiệp/)
  assert.match(appSource, /Quay lại nơi làm việc/)
  assert.match(appSource, /Danh sách người làm/)
})

test('E1 loading and error states use short actionable Vietnamese', () => {
  assert.doesNotMatch(appSource, /ShiftHuế đang lấy những ca còn chỗ/)
  assert.doesNotMatch(appSource, /Chưa tải được các ca bạn đã đặt/)
  assert.match(appSource, /Đang tải các ca đang mở/)
  assert.match(appSource, /Vui lòng thử lại sau một chút/)
})

test('E1 workplace onboarding is direct and avoids translated product language', () => {
  assert.doesNotMatch(businessOnboardingSource, /Tuyển người theo từng ca|worker/)
  assert.match(businessOnboardingSource, /Tạo nơi làm việc/)
  assert.match(businessOnboardingSource, /xác minh nơi làm việc trước khi đăng ca/)
  assert.doesNotMatch(businessCreateSource, /Bắt đầu với ShiftHuế|Ví dụ:/)
  assert.match(businessCreateSource, /Nhập tên nơi làm việc/)
  assert.doesNotMatch(businessInvitesSource, /Được mời làm Quản lý|Lời mời vừa hết hạn|Mời bởi/)
})
