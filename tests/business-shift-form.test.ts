import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getBusinessShiftFormError,
  getBusinessShiftPayWarning,
  shiftToBusinessShiftFormValues,
  toShiftMutationInput,
  type BusinessShiftFormValues,
} from '../src/domain/businessShiftForm.ts'

const validValues: BusinessShiftFormValues = {
  jobType: 'service',
  title: 'Phục vụ ca tối',
  description: 'Đón khách, nhận món và dọn bàn trong giờ cao điểm.',
  startsAtLocal: '2026-09-10T17:30',
  endsAtLocal: '2026-09-10T22:00',
  slotsTotal: '3',
  payAmountVnd: '150000',
  address: '12 Võ Thị Sáu, Thuận Hóa, Huế',
  latitude: null,
  longitude: null,
  locationNote: '',
  requirementsText: 'Có mặt trước ca 10 phút\nMặc quần dài tối màu',
  benefitsText: 'Có nước uống\nĐược hướng dẫn đầu ca',
}

// The form accepts local date-time strings; use local clock components in every TZ.
const now = new Date(2026, 8, 8, 21, 30)

test('very low pay warns without blocking the form', () => {
  assert.equal(getBusinessShiftPayWarning(''), null)
  assert.equal(getBusinessShiftPayWarning('150000'), null)
  assert.equal(getBusinessShiftPayWarning('50000'), null)
  assert.match(getBusinessShiftPayWarning('15000') ?? '', /dưới 50\.000đ/)
  assert.equal(getBusinessShiftFormError({ ...validValues, payAmountVnd: '15000' }, now), null)
})

test('valid business shift form can be saved', () => {
  assert.equal(getBusinessShiftFormError(validValues, now), null)
})

test('shift must start in the future', () => {
  const values = { ...validValues, startsAtLocal: '2026-09-08T20:00', endsAtLocal: '2026-09-08T22:00' }
  assert.equal(getBusinessShiftFormError(values, now), 'Ca phải bắt đầu trong tương lai.')
})

test('shift end must be after start', () => {
  const values = { ...validValues, endsAtLocal: validValues.startsAtLocal }
  assert.equal(getBusinessShiftFormError(values, now), 'Giờ kết thúc phải sau giờ bắt đầu.')
})

test('shift requires at least one worker slot', () => {
  assert.equal(
    getBusinessShiftFormError({ ...validValues, slotsTotal: '0' }, now),
    'Số người phải từ 1 trở lên.',
  )
})

test('existing shift can be converted back into editable form values', () => {
  const values = shiftToBusinessShiftFormValues({
    id: 'shift-1',
    businessId: 'business-1',
    jobType: 'event_staff',
    title: 'Nhân sự check-in sự kiện',
    description: 'Đón khách và kiểm tra danh sách.',
    startsAt: '2026-09-10T10:00:00.000Z',
    endsAt: '2026-09-10T14:30:00.000Z',
    slotsTotal: 4,
    payAmountVnd: 190000,
    address: 'Trung tâm Huế',
    requirements: ['Trang phục gọn gàng'],
    benefits: ['Được brief trước ca'],
    status: 'open',
  })

  assert.equal(values.jobType, 'event_staff')
  assert.equal(values.title, 'Nhân sự check-in sự kiện')
  assert.equal(values.slotsTotal, '4')
  assert.equal(values.payAmountVnd, '190000')
  assert.equal(values.requirementsText, 'Trang phục gọn gàng')
  assert.doesNotMatch(values.startsAtLocal, /Z$/)
})

test('mutation input trims lines and converts local dates to ISO', () => {
  const input = toShiftMutationInput({
    ...validValues,
    requirementsText: '  Có mặt trước ca 10 phút  \n\nMặc quần dài tối màu ',
    benefitsText: ' Có nước uống ',
  })

  assert.deepEqual(input.requirements, ['Có mặt trước ca 10 phút', 'Mặc quần dài tối màu'])
  assert.deepEqual(input.benefits, ['Có nước uống'])
  assert.equal(input.slotsTotal, 3)
  assert.equal(input.payAmountVnd, 150000)
  assert.match(input.startsAt, /^2026-09-10T/)
})
