import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const adminListSource = readFileSync(new URL('../src/components/AdminBusinessVerificationList.tsx', import.meta.url), 'utf8')
const adminMfaSource = readFileSync(new URL('../src/components/AdminMfaGate.tsx', import.meta.url), 'utf8')
const adminCaseSource = readFileSync(new URL('../src/components/AdminBusinessVerificationCase.tsx', import.meta.url), 'utf8')
const adminChecksSource = readFileSync(new URL('../src/components/AdminVerificationChecks.tsx', import.meta.url), 'utf8')
const adminFlagsSource = readFileSync(new URL('../src/components/AdminVerificationFlags.tsx', import.meta.url), 'utf8')
const businessVerificationSource = readFileSync(new URL('../src/domain/businessVerification.ts', import.meta.url), 'utf8')
const businessVerificationFormSource = readFileSync(new URL('../src/components/BusinessVerificationForm.tsx', import.meta.url), 'utf8')
const businessVerificationDataSource = readFileSync(new URL('../src/data/businessVerificationData.ts', import.meta.url), 'utf8')
const qaFixtureSource = readFileSync(new URL('../supabase/fixtures/ui-audit.sql', import.meta.url), 'utf8')
const stylesSource = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8')

test('E4 admin queue uses direct Vietnamese labels for verification work', () => {
  assert.match(adminListSource, /Hồ sơ xác minh/)
  assert.match(adminListSource, /Điện thoại đã xác minh/)
  assert.match(adminListSource, /Điện thoại chưa xác minh/)
  assert.match(adminListSource, /item\.latestSubmittedAt \? `Gửi lúc \$\{formatDateTime\(item\.latestSubmittedAt\)\}` : 'Chưa gửi hồ sơ'/)
  assert.match(adminListSource, /admin-queue-tabs/)
  assert.match(adminListSource, /admin-queue-tab/)
  assert.match(adminListSource, /Có báo cáo về đặt cọc\/chuyển tiền/)
  assert.doesNotMatch(adminListSource, /Số tài khoản đã xác nhận|Số tài khoản chưa xác nhận|Hồ sơ doanh nghiệp gửi lên/)
})

test('admin queue surfaces security anomaly monitoring without exposing raw metadata', () => {
  assert.match(adminListSource, /Theo dõi bất thường/)
  assert.match(adminListSource, /Tài khoản mới tăng nhanh/)
  assert.match(adminListSource, /Số ca tăng đột biến/)
  assert.match(adminListSource, /Không ghi nhận đợt tăng bất thường/)
  assert.match(adminListSource, /items\.slice\(0, 5\)/)
  assert.doesNotMatch(adminListSource, /metadata/)
  assert.match(stylesSource, /\.admin-security-panel/)
})

test('E4 admin MFA gate explains the security step without system-like copy', () => {
  assert.match(adminMfaSource, /Quản trị ShiftHuế/)
  assert.match(adminMfaSource, /Xác nhận bảo mật/)
  assert.match(adminMfaSource, /Thiết lập ứng dụng xác thực một lần để bảo vệ khu vực quản trị/)
  assert.match(adminMfaSource, /Nhập mã 6 số từ ứng dụng xác thực để tiếp tục/)
  assert.doesNotMatch(adminMfaSource, /Xác nhận thêm một bước|Khu vực này có quyền xem hồ sơ xác minh/)
})

test('E4 admin queue uses tabs for manageable verification groups', () => {
  assert.match(adminListSource, /activeTab:\s*AdminQueueTab/)
  assert.match(adminListSource, /onTabChange:\s*\(tab:\s*AdminQueueTab\)\s*=>\s*void/)
  assert.doesNotMatch(adminListSource, /useState<AdminQueueTab>/)
  assert.match(adminListSource, /role="tablist"/)
  assert.match(adminListSource, /Cần xử lý/)
  assert.match(adminListSource, /Chờ bổ sung/)
  assert.match(adminListSource, /Đã xử lý/)
  assert.match(adminListSource, /grouped\[activeTab\]/)
  assert.doesNotMatch(adminListSource, /<CaseSection/)

  assert.match(stylesSource, /\.admin-queue-tabs[\s\S]*?overflow-x:\s*auto/)
  assert.match(stylesSource, /\.admin-queue-tab--active/)
})

test('E4 admin detail translates stored verification values into product language', () => {
  assert.match(adminCaseSource, /Tài liệu đã gửi/)
  assert.doesNotMatch(adminCaseSource, /Tệp riêng tư/)
  assert.match(adminCaseSource, /Chủ nơi làm việc/)
  assert.match(adminCaseSource, /Quản lý \/ người được giao tuyển người/)
  assert.match(adminCaseSource, /getVerificationEvidenceKindPresentation/)
  assert.match(businessVerificationSource, /Thông tin đăng ký kinh doanh/)
  assert.match(adminCaseSource, /Điện thoại đã xác minh/)
  assert.match(adminCaseSource, /Phản hồi từ người làm/)
  assert.match(adminCaseSource, /Có thể xác minh/)
  assert.doesNotMatch(adminCaseSource, /<span className="section-count">\{detail\.(?:submissions|evidence)\.length\}<\/span>/)
  assert.doesNotMatch(adminCaseSource, /Đã xác nhận số tài khoản|Chưa xác nhận số tài khoản|Phản hồi từ Worker|Hồ sơ đã đủ điều kiện kiểm tra/)
})

test('E4 admin detail does not expose raw verification codes in primary content', () => {
  assert.match(adminCaseSource, /formatRepresentativeRelationship/)
  assert.match(adminCaseSource, /formatAuthorityProofMethod/)
  assert.match(adminCaseSource, /getVerificationEvidenceKindPresentation/)
  assert.match(adminCaseSource, /formatVerificationEvent/)
  assert.doesNotMatch(adminCaseSource, /<strong>\{stringValue\(event\.eventType\)\}<\/strong>/)
})

test('E4 local admin fixture keeps visible review notes in Vietnamese', () => {
  assert.doesNotMatch(qaFixtureSource, /QA submission verified\.|QA submission pending\.|QA needs more information\.|QA under review\.|QA revoked\.|Hồ sơ mẫu/)
  assert.match(qaFixtureSource, /'check_updated'/)
  assert.match(qaFixtureSource, /'flag_created'/)
})

test('E4 admin detail separates profile, checks and history into focused tabs', () => {
  assert.match(adminCaseSource, /activeTab:\s*AdminCaseView/)
  assert.match(adminCaseSource, /onTabChange:\s*\(tab:\s*AdminCaseView\)\s*=>\s*void/)
  assert.doesNotMatch(adminCaseSource, /useState<AdminCaseTab>/)
  assert.match(adminCaseSource, /Hồ sơ/)
  assert.match(adminCaseSource, /Kiểm tra/)
  assert.match(adminCaseSource, /Lịch sử/)
  assert.match(adminCaseSource, /role="tablist"/)
  assert.match(adminCaseSource, /activeTab === 'profile'/)
  assert.match(adminCaseSource, /activeTab === 'checks'/)
  assert.match(adminCaseSource, /activeTab === 'history'/)
})

test('E4 admin checks and issue tracking stay compact until an admin needs to edit them', () => {
  assert.match(adminChecksSource, /expandedKey/)
  assert.match(adminChecksSource, /4 mục cần xác nhận/)
  assert.match(adminChecksSource, /Thông tin người liên hệ khớp/)
  assert.match(adminChecksSource, /Địa chỉ nơi làm việc khớp/)
  assert.match(adminChecksSource, /Kiểm tra|Chỉnh sửa/)
  assert.match(adminChecksSource, /Chưa ghi nhận căn cứ/)
  assert.match(adminFlagsSource, /showCreateForm/)
  assert.match(adminFlagsSource, /resolvingFlagId/)
  assert.match(adminFlagsSource, /Điểm cần lưu ý/)
  assert.match(adminFlagsSource, /Ghi nhận vấn đề/)
  assert.doesNotMatch(adminFlagsSource, /Vấn đề cần theo dõi/)
  assert.match(stylesSource, /\.admin-case-tabs[\s\S]*?overflow-x:\s*auto/)
  assert.match(stylesSource, /\.admin-check-card--expanded/)
  assert.match(stylesSource, /\.admin-check-card\s*\{[\s\S]*?grid-template-columns:\s*minmax\(0,\s*1fr\)\s*auto\s*auto/)
})

test('E4 admin detail uses concise profile language and action labels', () => {
  assert.match(adminCaseSource, /Người gửi hồ sơ/)
  assert.match(adminCaseSource, /Nội dung hồ sơ/)
  assert.match(adminCaseSource, /Địa chỉ nơi làm việc/)
  assert.match(adminCaseSource, /Vai trò của người gửi/)
  assert.match(adminCaseSource, /Cách xác nhận quyền tuyển người/)
  assert.match(adminCaseSource, /label: 'Không xác minh'/)
  assert.doesNotMatch(adminCaseSource, /Tài khoản chủ|Rủi ro nghiêm trọng|Các lần gửi|Căn cứ quyền tuyển người/)
})

test('E4 admin separates marketplace restriction from verification decisions', () => {
  assert.match(adminCaseSource, /Hoạt động trên ShiftHuế/)
  assert.match(adminCaseSource, /Hạn chế nơi làm việc/)
  assert.match(adminCaseSource, /Cho hoạt động lại/)
  assert.match(adminCaseSource, /Trạng thái hoạt động này tách biệt với xác minh/)
  assert.match(adminCaseSource, /marketplace_restricted/)
  assert.match(adminCaseSource, /marketplace_restored/)
  assert.doesNotMatch(adminCaseSource, /Sau khi xác nhận, nơi làm việc có thể đăng ca công khai/)
  assert.doesNotMatch(adminCaseSource, /Nơi làm việc sẽ tạm không được đăng ca mới/)
})

test('E4 admin history explains what changed instead of showing event names only', () => {
  assert.match(adminCaseSource, /formatVerificationEventDetail/)
  assert.match(adminCaseSource, /checkKey/)
  assert.match(adminCaseSource, /oldStatus/)
  assert.match(adminCaseSource, /newStatus/)
  assert.match(adminCaseSource, /flagType/)
  assert.match(adminCaseSource, /payload\.note/)
  assert.match(adminCaseSource, /flag\.note/)
  assert.match(adminCaseSource, /resolvedNote/)
  assert.match(adminCaseSource, /formatVerificationEventDetail\(event, detail\.flags\)/)
  assert.match(adminCaseSource, /admin-timeline__detail/)
  assert.match(stylesSource, /\.admin-timeline__item/)
  assert.match(stylesSource, /\.admin-timeline__detail/)
})

test('E4 admin text actions use ShiftHuế styling instead of browser default buttons', () => {
  assert.match(stylesSource, /\.text-button\s*\{[\s\S]*?border:\s*0;[\s\S]*?background:\s*transparent;/)
})

test('E4 final consistency keeps verification copy fully Vietnamese', () => {
  assert.doesNotMatch(businessVerificationSource, /Worker/)
  assert.doesNotMatch(businessVerificationFormSource, /Worker/)
  assert.doesNotMatch(businessVerificationDataSource, /Worker/)
  assert.match(businessVerificationSource, /nơi người làm sẽ đến làm/)
  assert.match(businessVerificationFormSource, /Thông tin nơi làm việc chưa đầy đủ/)
  assert.match(businessVerificationFormSource, /Cách ShiftHuế có thể xác nhận quyền đăng ca/)
})

test('E4 admin queue, detail and MFA hierarchy stay compact', () => {
  assert.match(stylesSource, /\.admin-page-heading h1[\s\S]*?font-size:\s*clamp\(2\.1rem,\s*4vw,\s*3\.1rem\)/)
  assert.match(stylesSource, /\.admin-case-heading h1[\s\S]*?font-size:\s*clamp\(1\.95rem,\s*3\.4vw,\s*2\.75rem\)/)
  assert.match(stylesSource, /\.admin-mfa-card[\s\S]*?width:\s*min\(520px,\s*100%\)/)
  assert.match(stylesSource, /\.admin-mfa-card h1[\s\S]*?font-size:\s*clamp\(2rem,\s*4vw,\s*2\.5rem\)/)
  assert.match(stylesSource, /\.admin-case-card[\s\S]*?gap:\s*10px;[\s\S]*?padding:\s*14px 16px;/)
})
