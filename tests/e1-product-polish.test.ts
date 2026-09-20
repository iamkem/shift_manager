import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
const authSource = readFileSync(new URL('../src/components/AuthModal.tsx', import.meta.url), 'utf8')
const phoneSource = readFileSync(new URL('../src/domain/phoneVerification.ts', import.meta.url), 'utf8')
const businessOnboardingSource = readFileSync(new URL('../src/components/BusinessOnboarding.tsx', import.meta.url), 'utf8')
const businessCreateSource = readFileSync(new URL('../src/components/BusinessCreateModal.tsx', import.meta.url), 'utf8')
const businessInvitesSource = readFileSync(new URL('../src/components/BusinessIncomingInvites.tsx', import.meta.url), 'utf8')
const bookingModalSource = readFileSync(new URL('../src/components/BookingModal.tsx', import.meta.url), 'utf8')
const unverifiedBookingModalSource = readFileSync(new URL('../src/components/UnverifiedBookingModal.tsx', import.meta.url), 'utf8')
const attendanceModalSource = readFileSync(new URL('../src/components/AttendanceActionModal.tsx', import.meta.url), 'utf8')
const cancellationModalSource = readFileSync(new URL('../src/components/CancellationModal.tsx', import.meta.url), 'utf8')
const reviewModalSource = readFileSync(new URL('../src/components/ReviewModal.tsx', import.meta.url), 'utf8')
const reportModalSource = readFileSync(new URL('../src/components/ReportModal.tsx', import.meta.url), 'utf8')
const attendanceSource = readFileSync(new URL('../src/domain/attendance.ts', import.meta.url), 'utf8')
const presentationSource = readFileSync(new URL('../src/domain/presentation.ts', import.meta.url), 'utf8')
const stylesSource = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8')
const shiftCardSource = readFileSync(new URL('../src/components/ShiftCard.tsx', import.meta.url), 'utf8')
const workplaceIdentitySource = readFileSync(new URL('../src/components/WorkplaceIdentity.tsx', import.meta.url), 'utf8')
const unverifiedNoticeSource = readFileSync(new URL('../src/components/UnverifiedWorkplaceNotice.tsx', import.meta.url), 'utf8')
const shiftBrowseSource = readFileSync(new URL('../src/components/ShiftBrowseSection.tsx', import.meta.url), 'utf8')
const publicHomeSource = readFileSync(new URL('../src/components/PublicHome.tsx', import.meta.url), 'utf8')
const accountSource = readFileSync(new URL('../src/components/AccountHub.tsx', import.meta.url), 'utf8')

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
  assert.match(businessOnboardingSource, /Bạn có thể đăng ca ngay; xác minh sẽ giúp tăng độ tin cậy với người tìm ca\./)
  assert.doesNotMatch(businessCreateSource, /Bắt đầu với ShiftHuế|Ví dụ:/)
  assert.match(businessCreateSource, /Nhập tên nơi làm việc/)
  assert.doesNotMatch(businessInvitesSource, /Được mời làm Quản lý|Lời mời vừa hết hạn|Mời bởi/)
})

test('E1 worker journey uses natural Vietnamese lifecycle copy', () => {
  assert.doesNotMatch(appSource, />Setup</)
  assert.doesNotMatch(presentationSource, /Setup sự kiện/)
  assert.doesNotMatch(appSource, /Đã check-in|Đã check-out|giai đoạn beta|Lịch làm đã đặt|Gợi ý cho bạn/)
  assert.match(shiftBrowseSource, /label: 'Chuẩn bị sự kiện'/)
  assert.match(appSource, /Đã đến nơi/)
  assert.match(appSource, /Đã kết thúc ca/)
  assert.match(appSource, /Nơi làm việc trả tiền công trực tiếp sau ca\./)
  assert.match(appSource, /<h1>Ca đã đặt<\/h1>/)
})

test('E1 workplace trust stays explicit after identity extraction', () => {
  assert.match(shiftCardSource, /WorkplaceIdentity/)
  assert.match(workplaceIdentitySource, /Đã xác minh/)
  assert.match(workplaceIdentitySource, /Đang xác minh/)
  assert.match(workplaceIdentitySource, /Chưa xác minh/)
  assert.match(stylesSource, /\.workplace-trust--verified/)
})

test('E1 worker feed stays compact and easy to scan at normal zoom', () => {
  assert.match(appSource, /kicker: 'Ca dành cho bạn'/)
  assert.match(appSource, /Chọn ca làm phù hợp với bạn, xem rõ việc và tiền công trước khi đặt\./)
  assert.doesNotMatch(appSource, /<p className="section-kicker">Ca đang mở<\/p>/)
  assert.match(shiftBrowseSource, /WORKER_FEED_PAGE_SIZE\s*=\s*8/)
  assert.match(shiftBrowseSource, /Xem thêm \$\{matchingItems\.length - WORKER_FEED_PAGE_SIZE\} ca/)
  assert.match(stylesSource, /\.feed-hero\s*\{[\s\S]*?padding:\s*clamp\(22px,\s*4vw,\s*38px\)/)
  assert.match(stylesSource, /\.feed-hero h1\s*\{[\s\S]*?font-size:\s*clamp\(2\.15rem,\s*4\.2vw,\s*3\.7rem\)/)
  assert.match(stylesSource, /\.shift-card__button\s*\{[\s\S]*?padding:\s*18px/)
})

test('E1 worker shift detail stays compact and avoids repeated booking facts', () => {
  assert.match(appSource, /<WorkplaceIdentity business=\{business\}/)
  assert.match(appSource, /formatShiftTimeRangeWithDayContext\(shift\)/)
  assert.doesNotMatch(appSource, /<div className="detail-facts">[\s\S]{0,800}?<span>Chỗ còn lại<\/span>/)
  assert.match(stylesSource, /\.detail-heading h1\s*\{[\s\S]*?font-size:\s*clamp\(2rem,\s*4vw,\s*3\.15rem\)/)
  assert.match(stylesSource, /\.detail-facts\s*\{[\s\S]*?grid-template-columns:\s*repeat\(2,\s*1fr\)/)
})

test('E1 unverified workplace notice is calm specific and deposit-aware', () => {
  assert.match(unverifiedNoticeSource, /Nơi làm việc này chưa được ShiftHuế xác minh/)
  assert.match(unverifiedNoticeSource, /Hãy xem kỹ thông tin nơi làm việc, địa điểm và công việc trước khi nhận ca\./)
  assert.match(unverifiedNoticeSource, /Không chuyển tiền hoặc đặt cọc để được nhận ca\./)
  assert.doesNotMatch(unverifiedNoticeSource, /nguy hiểm|rủi ro cao|cảnh báo đỏ/i)
  assert.match(appSource, /business\.trustPresentation === 'unverified'/)
})

test('E1 my shifts keeps lifecycle management compact and avoids repeated support blocks', () => {
  assert.match(appSource, /Sắp tới/)
  assert.match(appSource, /Đang làm/)
  assert.match(appSource, /Đã kết thúc/)
  assert.match(appSource, /Việc cần làm/)
  assert.doesNotMatch(appSource, /Bước tiếp theo/)
  assert.doesNotMatch(appSource, /<strong>An toàn & hỗ trợ<\/strong>/)
  assert.match(stylesSource, /\.my-shifts-tabs/)
  assert.match(stylesSource, /\.my-shifts-heading h1[\s\S]*?font-size:\s*clamp\(2rem,\s*5vw,\s*3\.8rem\)/)
})

test('E1 public home keeps local part-time language without HR or SaaS copy', () => {
  assert.doesNotMatch(publicHomeSource, /['"`](ứng viên|nhà tuyển dụng|workforce|nguồn lực|tối ưu nhân sự)['"`]/i)
  assert.doesNotMatch(publicHomeSource, />\s*(Worker|Business|Marketplace|Matching)\s*</i)
  assert.doesNotMatch(publicHomeSource, /Ca làm linh hoạt tại Huế|Cách hoạt động|Dùng ShiftHuế rất đơn giản|Đăng ca cần người/)
  assert.doesNotMatch(publicHomeSource, /cam kết lịch làm cố định|đăng ký một lịch làm cố định|khoảng thời gian bạn đang rảnh/)
  assert.match(publicHomeSource, /Rảnh ca nào, làm ca đó\./)
  assert.match(publicHomeSource, /Việc part-time theo ca ở Huế/)
  assert.match(publicHomeSource, /Ca part-time ở Huế/)
  assert.match(publicHomeSource, /Các ca đang cần người/)
  assert.match(publicHomeSource, /Làm part-time theo ca/)
  assert.match(publicHomeSource, /Đăng ca tìm người/)
})

test('E1 account hub keeps concise Vietnamese and avoids finance or role jargon', () => {
  assert.match(accountSource, /Thông tin của bạn/)
  assert.match(accountSource, /Tài khoản &amp; thông báo/)
  assert.match(accountSource, /Truy cập nhanh/)
  assert.match(accountSource, /Tiền công từ ca hoàn thành/)
  assert.doesNotMatch(accountSource, /Tiền công từ ca đã hoàn thành|Nơi đang quản lý|Đi nhanh|Account Center|Profile Dashboard|Worker profile|Business profile|Ví|Số dư|Đã thanh toán|Có thể rút/)
})

test('E1 worker action copy avoids English and internal marketplace wording', () => {
  assert.doesNotMatch(attendanceSource, /Check-in|Check-out/)
  assert.doesNotMatch(attendanceModalSource, /Check-in|Check-out/)
  assert.doesNotMatch(cancellationModalSource, /worker khác|reliability 90 ngày|ảnh hưởng reliability/)
  assert.doesNotMatch(reviewModalSource, /chất lượng beta/)
  assert.doesNotMatch(reportModalSource, /hạ uy tín tài khoản/)
  assert.match(bookingModalSource, /Chỉ đặt khi bạn chắc chắn có thể đến đúng giờ\./)
  assert.match(attendanceModalSource, /Xác nhận đã đến/)
  assert.match(attendanceModalSource, /Xác nhận kết thúc ca/)
  assert.match(reviewModalSource, /Chọn mức đánh giá và những điểm đúng với trải nghiệm của ca này\./)
  assert.match(reportModalSource, /ShiftHuế sẽ xem lại thông tin trước khi xử lý\./)
})

test('E1 unverified booking confirmation is short specific and not a legal waiver', () => {
  assert.match(unverifiedBookingModalSource, /Kiểm tra trước khi nhận ca/)
  assert.match(unverifiedBookingModalSource, /Nơi làm việc này chưa được ShiftHuế xác minh/)
  assert.match(unverifiedBookingModalSource, /Không chuyển tiền hoặc đặt cọc để được nhận ca\./)
  assert.match(unverifiedBookingModalSource, /Xem lại/)
  assert.match(unverifiedBookingModalSource, /Vẫn nhận ca/)
  assert.doesNotMatch(unverifiedBookingModalSource, /checkbox|miễn trừ|chịu trách nhiệm|cam kết pháp lý/i)

  const confirmFlow = appSource.slice(
    appSource.indexOf('async function handleConfirmUnverifiedBooking'),
    appSource.indexOf('function handleAttendanceRequest'),
  )
  assert.match(confirmFlow, /await acknowledgeUnverifiedWorkplace\(item\.business\.id\)[\s\S]*await bookShift\(item\.shift\.id\)/)
  assert.doesNotMatch(confirmFlow, /bookShift\([\s\S]*acknowledgeUnverifiedWorkplace/)
})
