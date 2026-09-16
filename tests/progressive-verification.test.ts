import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  buildBusinessVerificationInitialValues,
  mapBusinessVerificationContext,
} from '../src/data/businessVerificationData.ts'

const migration = readFileSync(
  new URL('../supabase/migrations/20260916121000_progressive_verification_context.sql', import.meta.url),
  'utf8',
)
const adminMutations = readFileSync(
  new URL('../supabase/migrations/20260909107000_admin_business_verification_mutations.sql', import.meta.url),
  'utf8',
)

test('progressive verification context remains owner-only and masks account phone', () => {
  assert.match(migration, /bm\.member_role = 'owner'/)
  assert.match(migration, /BUSINESS_OWNER_REQUIRED/)
  assert.match(migration, /repeat\('•'/)
  assert.match(migration, /account_phone_masked/)
  assert.doesNotMatch(migration, /account_phone'\s*,\s*v_account_phone/)
})

test('progressive context adds public workplace profile fields without admin state', () => {
  for (const field of [
    'business_category',
    'business_description',
    'business_latitude',
    'business_longitude',
    'business_facebook_url',
    'business_website_url',
    'business_marketplace_status',
  ]) {
    assert.match(migration, new RegExp(`'${field}'`))
  }
  assert.doesNotMatch(migration, /verification_checks|verification_flags|checked_by|verified_by/)
})

test('progressive context preserves owner evidence scope and admin hard gates stay unchanged', () => {
  assert.match(migration, /business_verification_evidence/)
  assert.match(migration, /where e\.case_id = v_case\.id/)
  assert.match(adminMutations, /require_verification_admin_aal2\(\)/)
  assert.match(adminMutations, /VERIFICATION_CHECKS_INCOMPLETE/)
  assert.match(adminMutations, /business_exists/)
  assert.match(adminMutations, /contact_identity/)
  assert.match(adminMutations, /representation_right/)
  assert.match(adminMutations, /location_exists/)
})

test('maps workplace profile context and prefills first submission from current workplace data', () => {
  const context = mapBusinessVerificationContext({
    case_id: 'case-1',
    status: 'draft',
    business_id: 'b1',
    business_name: 'Kem Coffee',
    business_address: '12 Nguyễn Huệ, Huế',
    contact_name: 'Kem',
    contact_phone: '0900000000',
    business_category: 'cafe',
    business_description: 'Quán cà phê nhỏ',
    business_latitude: 16.46,
    business_longitude: 107.59,
    business_facebook_url: 'https://facebook.com/kemcoffee',
    business_website_url: 'https://kem.example',
    business_marketplace_status: 'active',
    account_phone_masked: '+849•••••12',
    account_phone_verified: true,
    latest_submission: null,
    evidence: [],
  })

  assert.ok(context)
  assert.equal(context.business.category, 'cafe')
  assert.equal(context.business.latitude, 16.46)
  const values = buildBusinessVerificationInitialValues(context)
  assert.equal(values.legalName, 'Kem Coffee')
  assert.equal(values.operatingAddress, '12 Nguyễn Huệ, Huế')
  assert.equal(values.googleMapsUrl, 'https://www.google.com/maps/search/?api=1&query=16.46%2C107.59')
  assert.equal(values.websiteUrl, 'https://kem.example')
  assert.equal(values.facebookUrl, 'https://facebook.com/kemcoffee')
  assert.equal(values.organizationType, 'other')
  assert.equal(values.representativeRelationship, 'owner')
  assert.deepEqual(values.authorityProofMethods, [])
})

test('previous submission remains authoritative when verification is resubmitted', () => {
  const context = mapBusinessVerificationContext({
    case_id: 'case-2',
    status: 'needs_info',
    business_id: 'b2',
    business_name: 'Tên mới',
    business_address: 'Địa chỉ mới',
    business_latitude: 16.4,
    business_longitude: 107.6,
    business_website_url: 'https://new.example',
    business_marketplace_status: 'active',
    account_phone_verified: true,
    latest_submission: {
      id: 'sub-1',
      legal_name: 'Tên đã gửi',
      organization_type: 'household_business',
      registration_id: 'REG-1',
      operating_address: 'Địa chỉ đã gửi',
      google_maps_url: 'https://maps.example/old',
      website_url: 'https://old.example',
      facebook_url: '',
      representative_relationship: 'authorized_manager',
      authority_proof_methods: ['written_authorization'],
      explanation: 'Đã gửi trước đó',
      submitted_at: '2026-09-10T10:00:00Z',
    },
    evidence: [],
  })

  assert.ok(context)
  const values = buildBusinessVerificationInitialValues(context)
  assert.equal(values.legalName, 'Tên đã gửi')
  assert.equal(values.organizationType, 'household_business')
  assert.equal(values.websiteUrl, 'https://old.example')
  assert.deepEqual(values.authorityProofMethods, ['written_authorization'])
})
