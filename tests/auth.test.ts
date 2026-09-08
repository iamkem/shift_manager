import assert from 'node:assert/strict'
import test from 'node:test'
import { validateAuthForm } from '../src/domain/auth.ts'

test('login requires both email and password', () => {
  assert.equal(
    validateAuthForm({ mode: 'login', email: 'kem@example.com', password: '', displayName: '' }),
    'Nhập email và mật khẩu để tiếp tục.',
  )
})

test('signup requires a display name', () => {
  assert.equal(
    validateAuthForm({ mode: 'signup', email: 'kem@example.com', password: 'secret123', displayName: '  ' }),
    'Nhập tên bạn muốn hiển thị trên ShiftHuế.',
  )
})

test('valid auth form returns no validation error', () => {
  assert.equal(
    validateAuthForm({ mode: 'signup', email: 'kem@example.com', password: 'secret123', displayName: 'Kem' }),
    null,
  )
})
