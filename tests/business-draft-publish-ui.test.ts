import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
const businessRosterSource = readFileSync(new URL('../src/components/BusinessRoster.tsx', import.meta.url), 'utf8')

test('draft shift detail keeps edit available and exposes publish action', () => {
  assert.match(businessRosterSource, /shift\.shift\.status === 'draft'/)
  assert.match(businessRosterSource, /const canPublishDraft = isDraft && canPublish\n/)
  assert.match(businessRosterSource, /onPublish/)
  assert.match(businessRosterSource, /disabled=\{publishing \|\| !startsInFuture\}/)
  assert.match(businessRosterSource, /'Đăng ca'/)
  assert.match(businessRosterSource, /Chỉnh sửa thời gian trước khi đăng ca/)
})

test('draft publish action updates the existing shift instead of creating another shift', () => {
  assert.match(appSource, /async function handlePublishBusinessShift/)
  assert.match(appSource, /shiftId:\s*shift\.shift\.id/)
  assert.match(appSource, /publish:\s*true/)
  assert.match(appSource, /onPublish=\{\(\) => void handlePublishBusinessShift\(selectedBusinessShift\)\}/)
})
