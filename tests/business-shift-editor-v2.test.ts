import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const editorSource = readFileSync(new URL('../src/components/BusinessShiftEditor.tsx', import.meta.url), 'utf8')
const imageSource = readFileSync(new URL('../src/components/ShiftImageControl.tsx', import.meta.url), 'utf8')
const dataSource = readFileSync(new URL('../src/data/businessData.ts', import.meta.url), 'utf8')
const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')

test('shift editor keeps image optional and location override inside the existing sections', () => {
  assert.match(editorSource, /<ShiftImageControl/)
  assert.match(imageSource, /Ảnh ca/)
  assert.match(imageSource, /Không bắt buộc/)
  assert.match(imageSource, /Mặc định ShiftHuế sẽ dùng ảnh của/)
  assert.match(editorSource, /Đổi địa điểm cho ca này/)
  assert.match(editorSource, /Dùng địa điểm của nơi làm việc/)
  assert.match(editorSource, /Ghi chú tìm đường/)
  assert.doesNotMatch(editorSource, /<span>4<\/span>/)
})

test('shift image control previews locally but does not upload on selection', () => {
  assert.match(imageSource, /URL\.createObjectURL/)
  assert.match(imageSource, /Dùng ảnh khác/)
  assert.match(imageSource, /Xóa ảnh/)
  assert.match(imageSource, /onChange/)
  assert.doesNotMatch(imageSource, /storage\.from|prepare_shift_image_upload|finalize_shift_image_upload/)
})

test('shift image adapter uses prepare upload finalize and old-object cleanup', () => {
  assert.match(dataSource, /prepare_shift_image_upload/)
  assert.match(dataSource, /finalize_shift_image_upload/)
  assert.match(dataSource, /clear_shift_image/)
  assert.match(dataSource, /prepareMarketplaceImage/)
  assert.match(dataSource, /storage\.from\('marketplace-media'\)/)
  assert.match(dataSource, /storage\.upload/)
  assert.match(dataSource, /storage\.remove/)
})

test('new shift with image creates one draft then reuses its id for publish', () => {
  const save = appSource.slice(
    appSource.indexOf('async function handleSaveBusinessShift'),
    appSource.indexOf('async function handleSaveBusinessWorkplaceProfile'),
  )

  assert.match(save, /const needsDraftForImage/)
  assert.match(save, /publish:\s*false/)
  assert.match(save, /uploadShiftImage\(shiftId, imageChange\.file\)/)
  assert.match(save, /shiftId,\s*input,\s*publish:\s*true/)
  assert.match(save, /replace\(buildBusinessShiftUrl/)
})
