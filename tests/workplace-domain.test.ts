import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getWorkplaceTrustPresentation,
  validateWorkplaceProfile,
} from '../src/domain/workplace.ts'
import {
  buildGoogleMapsEmbedUrl,
  buildGoogleMapsExternalUrl,
} from '../src/lib/maps.ts'

test('public verification language collapses internal states into three trust states', () => {
  assert.equal(getWorkplaceTrustPresentation('verified'), 'verified')
  assert.equal(getWorkplaceTrustPresentation('pending'), 'pending')
  assert.equal(getWorkplaceTrustPresentation('under_review'), 'pending')
  assert.equal(getWorkplaceTrustPresentation('needs_info'), 'pending')
  assert.equal(getWorkplaceTrustPresentation('draft'), 'unverified')
  assert.equal(getWorkplaceTrustPresentation('rejected'), 'unverified')
  assert.equal(getWorkplaceTrustPresentation('revoked'), 'unverified')
  assert.equal(getWorkplaceTrustPresentation(null), 'unverified')
})

test('workplace editing keeps media optional and validates coordinate pairs', () => {
  assert.equal(validateWorkplaceProfile({
    name: 'KEM Coffee',
    category: 'cafe',
    description: '',
    address: 'Huế',
    latitude: null,
    longitude: null,
    facebookUrl: '',
    websiteUrl: '',
  }), null)

  assert.equal(validateWorkplaceProfile({
    name: 'KEM Coffee',
    category: 'cafe',
    description: '',
    address: 'Huế',
    latitude: 16.46,
    longitude: null,
    facebookUrl: '',
    websiteUrl: '',
  }), 'WORKPLACE_LOCATION_INCOMPLETE')
})

test('workplace editing rejects invalid coordinate ranges and unsafe public links', () => {
  assert.equal(validateWorkplaceProfile({
    name: 'KEM Coffee',
    category: 'cafe',
    description: '',
    address: 'Huế',
    latitude: 91,
    longitude: 107.59,
    facebookUrl: '',
    websiteUrl: '',
  }), 'WORKPLACE_LOCATION_INVALID')

  assert.equal(validateWorkplaceProfile({
    name: 'KEM Coffee',
    category: '',
    description: '',
    address: 'Huế',
    latitude: null,
    longitude: null,
    facebookUrl: 'javascript:alert(1)',
    websiteUrl: '',
  }), 'WORKPLACE_URL_INVALID')
})

test('external map URL prefers coordinates and does not require a Google place id', () => {
  assert.equal(
    buildGoogleMapsExternalUrl({ address: '14 Nguyễn Huệ, Huế', latitude: 16.46, longitude: 107.59 }),
    'https://www.google.com/maps/search/?api=1&query=16.46%2C107.59',
  )
})

test('map URLs fall back to address and embed URL keeps key and query encoded', () => {
  const location = { address: '14 Nguyễn Huệ, Huế', latitude: null, longitude: null }
  assert.equal(
    buildGoogleMapsExternalUrl(location),
    'https://www.google.com/maps/search/?api=1&query=14%20Nguy%E1%BB%85n%20Hu%E1%BB%87%2C%20Hu%E1%BA%BF',
  )
  assert.equal(
    buildGoogleMapsEmbedUrl(location, 'key with space'),
    'https://www.google.com/maps/embed/v1/place?key=key%20with%20space&q=14%20Nguy%E1%BB%85n%20Hu%E1%BB%87%2C%20Hu%E1%BA%BF',
  )
})
