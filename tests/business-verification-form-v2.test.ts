import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const form = readFileSync(new URL('../src/components/BusinessVerificationForm.tsx', import.meta.url), 'utf8')
const panel = readFileSync(new URL('../src/components/BusinessVerificationPanel.tsx', import.meta.url), 'utf8')
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')

test('verification starts from a read-only workplace summary instead of duplicate profile fields', () => {
  assert.match(form, /Xác minh nơi làm việc/)
  assert.match(form, /Thông tin nơi làm việc/)
  assert.match(form, /context\.business\.address/)
  assert.match(form, /Chỉnh sửa thông tin nơi làm việc/)
  assert.doesNotMatch(form, /Tên đầy đủ của nơi làm việc/)
  assert.doesNotMatch(form, />Loại hình</)
  assert.doesNotMatch(form, /Mã đăng ký \/ mã số thuế/)
  assert.doesNotMatch(form, />Địa chỉ làm việc</)
  assert.doesNotMatch(form, />Google Maps/)
  assert.doesNotMatch(form, />Website/)
  assert.doesNotMatch(form, />Facebook/)
})

test('initial verification asks only role authority and optional context', () => {
  assert.match(form, /Vai trò của bạn/)
  assert.match(form, /Cách ShiftHuế có thể xác nhận quyền đăng ca/)
  assert.match(form, /Thông tin thêm/)
  assert.doesNotMatch(form, /Người phụ trách/)
  assert.doesNotMatch(form, /Quyền tuyển người/)
  assert.match(form, /buildBusinessVerificationInitialValues/)
})

test('evidence is optional at first and expands when ShiftHuế requests more information', () => {
  assert.match(form, /Thêm thông tin đối chiếu/)
  assert.match(form, /context\.status === 'needs_info'/)
  assert.match(form, /ShiftHuế cần bạn bổ sung/)
  assert.match(form, /allowIdentity=\{context\.status === 'needs_info'\}/)
  assert.doesNotMatch(form, /Giấy tờ xác nhận danh tính[^]*context\.status !== 'needs_info'/)
})

test('verification stays a trust improvement rather than a publishing permission gate', () => {
  assert.match(panel, /Tăng độ tin cậy/)
  assert.match(panel, /người tìm ca biết ShiftHuế đã kiểm tra/)
  assert.doesNotMatch(panel, /cần xác minh[^.\n]*đăng ca|xác minh[^.\n]*mới[^.\n]*đăng ca/i)
  assert.match(app, /onEditWorkplace=/)
  assert.match(app, /selectedBusinessMembership\?\.memberRole === 'owner'[\s\S]*refreshBusinessVerification\(currentBusinessId\)/)
})
