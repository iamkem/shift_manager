import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  createNewBusinessShiftLocation,
  getBusinessShiftFormError,
  shiftToBusinessShiftFormValues,
  toShiftMutationInput,
  type BusinessShiftFormValues,
} from '../src/domain/businessShiftForm.ts'
import { mapBusinessShiftRow } from '../src/data/businessData.ts'
import { mapOpenShiftRow } from '../src/data/supabaseData.ts'
import type { Business } from '../src/domain/models.ts'

const business: Business = {
  id: 'business-1',
  name: 'Kem Coffee',
  isVerified: true,
  address: '14 Nguyễn Huệ, Huế',
  contactName: '',
  contactPhone: '',
  latitude: 16.46,
  longitude: 107.59,
}

const validValues: BusinessShiftFormValues = {
  jobType: 'service',
  title: 'Phục vụ ca tối',
  description: 'Đón khách và dọn bàn.',
  startsAtLocal: '2026-09-20T18:00',
  endsAtLocal: '2026-09-20T22:00',
  slotsTotal: '2',
  payAmountVnd: '150000',
  address: business.address,
  latitude: business.latitude ?? null,
  longitude: business.longitude ?? null,
  locationNote: '',
  requirementsText: '',
  benefitsText: '',
}

const now = new Date('2026-09-16T20:00:00+07:00')

test('new shift location snapshots the current workplace location', () => {
  assert.deepEqual(createNewBusinessShiftLocation(business), {
    address: '14 Nguyễn Huệ, Huế',
    latitude: 16.46,
    longitude: 107.59,
    locationNote: '',
  })
})

test('shift form requires a complete coordinate pair when a pin exists', () => {
  assert.equal(
    getBusinessShiftFormError({ ...validValues, longitude: null }, now),
    'Chọn đầy đủ vị trí trên bản đồ hoặc bỏ vị trí đã chọn.',
  )
})

test('shift mutation carries location snapshot and trims direction note', () => {
  const input = toShiftMutationInput({
    ...validValues,
    locationNote: '  Lối vào bên hông  ',
  })

  assert.equal(input.latitude, 16.46)
  assert.equal(input.longitude, 107.59)
  assert.equal(input.locationNote, 'Lối vào bên hông')
})

test('legacy shifts map missing coordinates and note safely', () => {
  const values = shiftToBusinessShiftFormValues({
    id: 'shift-legacy',
    businessId: business.id,
    jobType: 'service',
    title: 'Ca cũ',
    description: 'Ca chưa có tọa độ.',
    startsAt: '2026-09-20T11:00:00.000Z',
    endsAt: '2026-09-20T15:00:00.000Z',
    slotsTotal: 1,
    payAmountVnd: 100000,
    address: business.address,
    requirements: [],
    benefits: [],
    status: 'open',
  })

  assert.equal(values.latitude, null)
  assert.equal(values.longitude, null)
  assert.equal(values.locationNote, '')
})

test('worker and business row mappers carry shift location and image presentation', () => {
  const open = mapOpenShiftRow({
    shift_id: 'shift-1',
    business_id: business.id,
    job_type: 'service',
    title: 'Phục vụ',
    description: 'Đón khách.',
    starts_at: '2026-09-20T11:00:00.000Z',
    ends_at: '2026-09-20T15:00:00.000Z',
    slots_total: 2,
    pay_amount_vnd: 150000,
    shift_address: business.address,
    shift_latitude: 16.46,
    shift_longitude: 107.59,
    shift_location_note: 'Lối vào bên hông',
    shift_image_path: 'shifts/shift-1/photo.webp',
    requirements: [],
    benefits: [],
    status: 'open',
    business_name: business.name,
    business_verified: true,
    business_address: business.address,
    business_category: 'cafe',
    business_verification_status: 'verified',
    business_avatar_path: null,
    business_cover_path: null,
    business_marketplace_status: 'active',
    remaining_slots: 2,
  })

  assert.equal(open.shift.latitude, 16.46)
  assert.equal(open.shift.longitude, 107.59)
  assert.equal(open.shift.locationNote, 'Lối vào bên hông')
  assert.equal(open.shift.imagePath, 'shifts/shift-1/photo.webp')
  assert.equal(open.business.marketplaceStatus, 'active')

  const summary = mapBusinessShiftRow({
    shift_id: 'shift-1',
    business_id: business.id,
    job_type: 'service',
    title: 'Phục vụ',
    description: 'Đón khách.',
    starts_at: '2026-09-20T11:00:00.000Z',
    ends_at: '2026-09-20T15:00:00.000Z',
    slots_total: 2,
    pay_amount_vnd: 150000,
    shift_address: business.address,
    shift_latitude: 16.46,
    shift_longitude: 107.59,
    shift_location_note: null,
    shift_image_path: null,
    requirements: [],
    benefits: [],
    status: 'open',
    business_name: business.name,
    business_verified: true,
    business_address: business.address,
    business_category: 'cafe',
    business_verification_status: 'verified',
    business_avatar_path: null,
    business_cover_path: null,
    business_marketplace_status: 'active',
    booked_workers: 1,
    completed_workers: 0,
    pending_completion_workers: 0,
  })

  assert.equal(summary.shift.latitude, 16.46)
  assert.equal(summary.shift.longitude, 107.59)
})

test('business save adapter targets the v2 shift mutation contract', () => {
  const source = readFileSync(new URL('../src/data/businessData.ts', import.meta.url), 'utf8')
  assert.match(source, /rpc\('save_business_shift_v2'/)
  assert.match(source, /p_latitude:\s*input\.latitude/)
  assert.match(source, /p_longitude:\s*input\.longitude/)
  assert.match(source, /p_location_note:\s*input\.locationNote/)
})
