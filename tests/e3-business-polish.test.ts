import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'

const businessDashboardSource = readFileSync(new URL('../src/components/BusinessDashboard.tsx', import.meta.url), 'utf8')
const businessRosterSource = readFileSync(new URL('../src/components/BusinessRoster.tsx', import.meta.url), 'utf8')
const businessWorkerProfileUrl = new URL('../src/components/BusinessWorkerProfile.tsx', import.meta.url)
const businessWorkerProfileSource = existsSync(businessWorkerProfileUrl)
  ? readFileSync(businessWorkerProfileUrl, 'utf8')
  : ''
const businessShiftEditorSource = readFileSync(new URL('../src/components/BusinessShiftEditor.tsx', import.meta.url), 'utf8')
const businessCompletionSource = readFileSync(new URL('../src/components/BusinessCompletionModal.tsx', import.meta.url), 'utf8')
const noShowSource = readFileSync(new URL('../src/components/NoShowModal.tsx', import.meta.url), 'utf8')
const businessTeamSource = readFileSync(new URL('../src/components/BusinessTeamPanel.tsx', import.meta.url), 'utf8')
const businessInviteSource = readFileSync(new URL('../src/components/BusinessInviteModal.tsx', import.meta.url), 'utf8')
const businessTeamActionSource = readFileSync(new URL('../src/components/BusinessTeamActionModal.tsx', import.meta.url), 'utf8')
const businessVerificationPanelSource = readFileSync(new URL('../src/components/BusinessVerificationPanel.tsx', import.meta.url), 'utf8')
const businessCompletionDomainSource = readFileSync(new URL('../src/domain/businessCompletion.ts', import.meta.url), 'utf8')
const businessShiftFormSource = readFileSync(new URL('../src/domain/businessShiftForm.ts', import.meta.url), 'utf8')
const businessDataSource = readFileSync(new URL('../src/data/businessData.ts', import.meta.url), 'utf8')
const stylesSource = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8')

test('E3 business dashboard and shift editor use direct Vietnamese product language', () => {
  assert.doesNotMatch(businessDashboardSource, /Khu vực doanh nghiệp|Worker-shift hoàn thành|\/\{item\.shift\.slotsTotal\} worker/)
  assert.doesNotMatch(businessShiftEditorSource, /Setup \/ dọn sự kiện|Roster ca|Dashboard|Số worker|Tiền công \/ worker|Worker cần chuẩn bị|với worker|lịch của worker/)
  assert.doesNotMatch(businessShiftFormSource, /để worker biết|Số lượng worker/)

  assert.match(businessDashboardSource, /<p className="eyebrow">Nơi làm việc<\/p>/)
  assert.match(businessDashboardSource, /Lượt làm đã hoàn thành/)
  assert.match(businessShiftEditorSource, /Chuẩn bị \/ dọn sự kiện/)
  assert.match(businessShiftEditorSource, /Số người/)
  assert.match(businessShiftEditorSource, /Tiền công \/ người/)
})

test('E3 dashboard hierarchy and team copy stay compact and fully Vietnamese', () => {
  assert.doesNotMatch(businessDashboardSource, /business\.address}\s*·/)
  assert.doesNotMatch(businessTeamSource, />Mời Manager<|>Manager</)
  assert.doesNotMatch(businessInviteSource, />Mời Manager<|Email Manager/)
  assert.doesNotMatch(businessTeamActionSource, /Gỡ Manager|quyền Worker/)
  assert.doesNotMatch(businessVerificationPanelSource, /verification-pending-badge/)

  assert.match(businessTeamSource, /Mời quản lý/)
  assert.match(businessTeamSource, /business-team-grid--single/)
  assert.match(businessTeamSource, /pendingInvites\.length > 0/)
  assert.match(businessTeamSource, /business-team-member__title-row/)
  assert.match(stylesSource, /\.business-team-grid--single\s*\{[\s\S]*?grid-template-columns:\s*1fr/)
  assert.match(businessInviteSource, /Email người quản lý/)
  assert.match(businessTeamActionSource, /Gỡ quyền quản lý/)
})

test('E3 business worker identity uses avatar and profile action without exposing contacts', () => {
  assert.match(businessRosterSource, /WorkerAvatar/)
  assert.match(businessRosterSource, /Xem hồ sơ/)
  assert.match(businessRosterSource, /onOpenWorkerProfile/)

  assert.match(businessWorkerProfileSource, /Ca tại nơi làm việc của bạn/)
  assert.match(businessWorkerProfileSource, /profile\.hasRelationship/)
  assert.doesNotMatch(businessWorkerProfileSource, /email|phone|số điện thoại|review_comment|Đánh giá sao/i)
})

test('E3 business roster avoids roster, dashboard and worker lifecycle jargon', () => {
  assert.doesNotMatch(businessRosterSource, /Dashboard|Roster ca làm|Tiền công \/ worker|Tình trạng roster|Đang tải roster|Chưa tải được roster|Chưa có worker đặt ca|Roster sẽ cập nhật|Check-in|Check-out|Đánh giá worker/i)
  assert.match(businessRosterSource, /Danh sách người làm/)
  assert.match(businessRosterSource, /Đến nơi/)
  assert.match(businessRosterSource, /Kết thúc ca/)
  assert.match(businessRosterSource, /Chưa có ai đặt ca/)
})

test('E3 roster detail stays compact when a shift has several workers', () => {
  assert.doesNotMatch(businessRosterSource, /if \(!value\) return '—'/)
  assert.match(businessRosterSource, /Chưa xác nhận/)
  assert.match(businessRosterSource, /Chưa đến/)
  assert.match(businessRosterSource, /Chưa kết thúc/)
  assert.match(businessRosterSource, /Chờ hoàn thành/)
  assert.doesNotMatch(businessRosterSource, />Chờ xác nhận</)
  assert.match(businessRosterSource, /!\['booked', 'confirmed'\]\.includes\(item\.booking\.status\)/)

  assert.match(stylesSource, /\.business-roster-heading h1[\s\S]*?font-size:\s*clamp\(2\.1rem,\s*4vw,\s*3rem\)/)
  assert.match(stylesSource, /\.business-worker-timeline > div[\s\S]*?border-left:/)
  assert.doesNotMatch(stylesSource, /\.business-worker-timeline > div[\s\S]{0,220}?background:\s*#f4f6f2/)
})

test('E3 business completion and absence actions explain states in plain Vietnamese', () => {
  assert.doesNotMatch(businessCompletionSource, /Worker đã hoàn tất|worker-shift|<span>Worker<\/span>|Đã check-out|Xác nhận worker/i)
  assert.doesNotMatch(noShowSource, /khi worker|chưa check-in|tín hiệu reliability/i)
  assert.doesNotMatch(businessCompletionDomainSource, /Booking này|Worker được|Worker đã|check-in|check-out/i)

  assert.match(businessCompletionSource, /Xác nhận đã hoàn thành/)
  assert.match(businessCompletionSource, /Người làm/)
  assert.match(noShowSource, /lịch sử đi làm/)
})

test('E3 business errors use people and booking concepts users understand', () => {
  assert.doesNotMatch(businessDataSource, /Số lượng worker|Worker này|check-out|Booking này|booking này/i)
  assert.match(businessDataSource, /Số người/)
  assert.match(businessDataSource, /lượt đặt ca/)
})
