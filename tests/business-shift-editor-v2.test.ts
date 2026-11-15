import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const editorSource = readFileSync(new URL('../src/components/BusinessShiftEditor.tsx', import.meta.url), 'utf8')
const imageSource = readFileSync(new URL('../src/components/ShiftImageControl.tsx', import.meta.url), 'utf8')
const mapPreviewSource = readFileSync(new URL('../src/components/WorkplaceMapPreview.tsx', import.meta.url), 'utf8')
const stylesSource = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8')
const dataSource = readFileSync(new URL('../src/data/businessData.ts', import.meta.url), 'utf8')
const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')

test('shift editor keeps image optional and location override inside the existing sections', () => {
  assert.match(editorSource, /<ShiftImageControl/)
  assert.match(imageSource, /Ảnh ca/)
  assert.match(imageSource, /Không bắt buộc/)
  assert.match(imageSource, /Nếu không chọn ảnh riêng, ShiftHuế sẽ dùng ảnh của/)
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

test('shift editor protects unfinished work before leaving', () => {
  assert.match(editorSource, /const isDirty =/)
  assert.match(editorSource, /beforeunload/)
  assert.match(editorSource, /Rời trang mà không lưu\?/)
  assert.match(editorSource, /Thông tin ca bạn vừa nhập sẽ không được giữ lại\./)
  assert.match(editorSource, /onClick=\{handleBack\}/)
})

test('shift image and default workplace location stay visually compact', () => {
  assert.match(imageSource, /shift-image-control__body/)
  assert.match(imageSource, /Chưa có ảnh riêng/)
  assert.match(stylesSource, /\.shift-image-control__body\s*\{[\s\S]*?align-items:\s*center/)
  assert.match(stylesSource, /\.shift-image-control__actions\s*\{[\s\S]*?align-self:\s*center/)
  assert.match(editorSource, /business-editor-location__change/)
  assert.match(editorSource, /showEmbed=\{false\}/)
  assert.match(mapPreviewSource, /showEmbed\s*=\s*true/)
  assert.match(mapPreviewSource, /showEmbed\s*&&\s*embedUrl/)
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
  assert.match(save, /uploadShiftImage\(saved\.shiftId, imageChange\.file\)/)
  assert.match(save, /shiftId: saved\.shiftId,\s*input,\s*publish:\s*true/)
  assert.match(save, /replace\(buildBusinessShiftUrl/)
})

test('unverified three-open-shift limit is explained after the authoritative server response', () => {
  assert.match(dataSource, /UNVERIFIED_OPEN_SHIFT_LIMIT/)
  assert.match(dataSource, /return 'unverified_limit'/)
  assert.match(editorSource, /Bạn đang có 3 ca đang mở/)
  assert.match(editorSource, /Xác minh nơi làm việc để có thể đăng thêm ca\./)
  assert.match(editorSource, /Xác minh nơi làm việc/)
  assert.match(editorSource, />\s*Đóng\s*</)
  assert.match(appSource, /getBusinessShiftPublishIssue\(error\)/)
  assert.doesNotMatch(editorSource, /openShifts\.length|futureOpen|>=\s*3/)
})

test('restricted workplace publishing stays separate from verification language', () => {
  assert.match(dataSource, /WORKPLACE_RESTRICTED/)
  assert.match(dataSource, /return 'restricted'/)
  assert.match(editorSource, /Ca chưa thể đăng công khai.*Bạn có thể lưu nháp và liên hệ ShiftHuế để được hỗ trợ/)
  assert.match(editorSource, /isRestricted/)
  assert.doesNotMatch(editorSource, /Bạn có thể lưu nháp trong khi chờ xác minh/)
})
