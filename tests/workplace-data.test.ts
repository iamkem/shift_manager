import assert from 'node:assert/strict'
import test from 'node:test'
import { mapBusinessMembershipRow } from '../src/data/businessData.ts'
import { mapOpenShiftRow } from '../src/data/supabaseData.ts'
import { mapOperatorWorkplaceRow, mapPublicWorkplaceRow } from '../src/data/workplaceData.ts'

const publicWorkplaceRow = {
  business_id: 'business-1',
  business_name: 'KEM Coffee',
  category: 'cafe',
  business_description: 'Quán cà phê nhỏ tại Huế.',
  business_address: '14 Nguyễn Huệ, Huế',
  latitude: 16.46,
  longitude: 107.59,
  facebook_url: 'https://facebook.com/kemcoffee',
  website_url: null,
  marketplace_status: 'active',
  business_verified: false,
  verification_status: 'pending',
  created_at: '2026-09-16T01:00:00.000Z',
  avatar_path: 'workplaces/business-1/avatar/a.webp',
  cover_path: null,
  gallery: [
    {
      id: 'media-1',
      kind: 'gallery',
      storage_path: 'workplaces/business-1/gallery/g.webp',
      sort_order: 0,
    },
  ],
}

test('maps public workplace profile without operator contacts', () => {
  const mapped = mapPublicWorkplaceRow(publicWorkplaceRow)

  assert.equal(mapped.business.name, 'KEM Coffee')
  assert.equal(mapped.business.contactName, '')
  assert.equal(mapped.business.contactPhone, '')
  assert.equal(mapped.business.category, 'cafe')
  assert.equal(mapped.business.trustPresentation, 'pending')
  assert.equal(mapped.business.avatarPath, 'workplaces/business-1/avatar/a.webp')
  assert.equal(mapped.business.coverPath, undefined)
  assert.equal(mapped.gallery.length, 1)
  assert.equal(mapped.gallery[0]?.storagePath, 'workplaces/business-1/gallery/g.webp')
})

test('maps legacy public workplace nulls without inventing media or profile values', () => {
  const mapped = mapPublicWorkplaceRow({
    ...publicWorkplaceRow,
    category: null,
    business_description: null,
    latitude: null,
    longitude: null,
    facebook_url: null,
    website_url: null,
    verification_status: null,
    avatar_path: null,
    cover_path: null,
    gallery: null,
  })

  assert.equal(mapped.business.category, undefined)
  assert.equal(mapped.business.shortDescription, undefined)
  assert.equal(mapped.business.latitude, undefined)
  assert.equal(mapped.business.longitude, undefined)
  assert.equal(mapped.business.trustPresentation, 'unverified')
  assert.equal(mapped.business.avatarPath, undefined)
  assert.equal(mapped.business.coverPath, undefined)
  assert.deepEqual(mapped.gallery, [])
})

test('operator workplace mapping keeps removable avatar and cover media ids private to operator data', () => {
  const mapped = mapOperatorWorkplaceRow({
    ...publicWorkplaceRow,
    avatar_id: 'avatar-1',
    cover_id: 'cover-1',
    avatar_path: 'workplaces/business-1/avatar/a.webp',
    cover_path: 'workplaces/business-1/cover/c.webp',
  })

  assert.equal(mapped.avatarMedia?.id, 'avatar-1')
  assert.equal(mapped.avatarMedia?.kind, 'avatar')
  assert.equal(mapped.coverMedia?.id, 'cover-1')
  assert.equal(mapped.coverMedia?.kind, 'cover')
})

test('business membership mapping carries optional workplace identity fields', () => {
  const mapped = mapBusinessMembershipRow({
    business_id: 'business-1',
    business_name: 'KEM Coffee',
    business_verified: false,
    business_address: '14 Nguyễn Huệ, Huế',
    member_role: 'owner',
    business_category: 'cafe',
    business_description: 'Quán cà phê nhỏ tại Huế.',
    latitude: 16.46,
    longitude: 107.59,
    facebook_url: null,
    website_url: null,
    marketplace_status: 'active',
    verification_status: 'pending',
    avatar_path: 'workplaces/business-1/avatar/a.webp',
    cover_path: null,
  })

  assert.equal(mapped.business.category, 'cafe')
  assert.equal(mapped.business.trustPresentation, 'pending')
  assert.equal(mapped.business.avatarPath, 'workplaces/business-1/avatar/a.webp')
})

test('open shift mapping carries workplace presentation without public contacts', () => {
  const mapped = mapOpenShiftRow({
    shift_id: 'shift-1',
    business_id: 'business-1',
    job_type: 'service',
    title: 'Phục vụ ca tối',
    description: 'Đón khách và dọn bàn.',
    starts_at: '2026-09-17T10:00:00.000Z',
    ends_at: '2026-09-17T14:00:00.000Z',
    slots_total: 2,
    pay_amount_vnd: 150000,
    shift_address: '14 Nguyễn Huệ, Huế',
    requirements: [],
    benefits: [],
    status: 'open',
    business_name: 'KEM Coffee',
    business_verified: true,
    business_address: '14 Nguyễn Huệ, Huế',
    business_category: 'cafe',
    business_verification_status: 'verified',
    business_avatar_path: null,
    business_cover_path: 'workplaces/business-1/cover/c.webp',
    remaining_slots: 2,
  })

  assert.equal(mapped.business.contactName, '')
  assert.equal(mapped.business.contactPhone, '')
  assert.equal(mapped.business.category, 'cafe')
  assert.equal(mapped.business.trustPresentation, 'verified')
  assert.equal(mapped.business.coverPath, 'workplaces/business-1/cover/c.webp')
})
