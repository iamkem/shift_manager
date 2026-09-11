import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'

const migration = readFileSync(
  new URL('../supabase/migrations/20260909109000_pre_shift_safety_reports.sql', import.meta.url),
  'utf8',
)
const bookingModal = readFileSync(new URL('../src/components/BookingModal.tsx', import.meta.url), 'utf8')
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')

test('pre-shift safety migration allows worker deposit reports before completion', () => {
  assert.match(migration, /deposit_request/)
  assert.match(migration, /p_actor_side\s*=\s*'worker'/)
  assert.match(migration, /v_booking\.worker_id\s*<>\s*v_user_id/)
})

test('business reporting remains completion-only', () => {
  assert.match(migration, /p_actor_side\s*=\s*'business'[\s\S]*v_booking\.status\s*<>\s*'completed'/)
})

test('pre-shift report rules preserve duplicate and category guards', () => {
  assert.match(migration, /REPORT_ALREADY_SUBMITTED/)
  assert.match(migration, /INVALID_REPORT_CATEGORY/)
})

test('worker-facing safety copy is clear before accepting a shift', () => {
  assert.match(bookingModal, /Bạn không cần trả tiền hoặc đặt cọc để nhận ca trên ShiftHuế\./)
  assert.match(app, /ShiftHuế đã kiểm tra thông tin nơi làm việc và quyền quản lý của tài khoản tuyển dụng\./)
})
