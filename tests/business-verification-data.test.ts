import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildPrepareEvidenceRpcArgs,
  buildSubmitVerificationRpcArgs,
  getBusinessVerificationErrorMessage,
  getVerificationFileExtension,
  mapBusinessVerificationContext,
  resolveEnsuredBusinessVerificationContext,
} from '../src/data/businessVerificationData.ts'
import type { BusinessVerificationFormValues } from '../src/domain/businessVerification.ts'

const values: BusinessVerificationFormValues = {
  legalName: ' Công ty TNHH Mây Huế ',
  organizationType: 'company',
  registrationId: ' 3300000000 ',
  operatingAddress: ' 12 Lê Lợi, Huế ',
  googleMapsUrl: ' https://maps.example.com/may ',
  websiteUrl: '',
  facebookUrl: ' https://facebook.com/may ',
  representativeRelationship: 'owner',
  authorityProofMethods: ['registered_owner'],
  explanation: ' Tôi là chủ nơi làm việc. ',
  evidenceIds: ['evidence-1'],
}

test('prepare evidence payload contains only business, kind and canonical extension', () => {
  assert.deepEqual(buildPrepareEvidenceRpcArgs('business-1', 'hiring_authority', 'pdf'), {
    p_business_id: 'business-1',
    p_kind: 'hiring_authority',
    p_extension: 'pdf',
  })
})

test('submit payload trims form text and cannot send verification decisions', () => {
  assert.deepEqual(buildSubmitVerificationRpcArgs('business-1', values), {
    p_business_id: 'business-1',
    p_legal_name: 'Công ty TNHH Mây Huế',
    p_organization_type: 'company',
    p_registration_id: '3300000000',
    p_operating_address: '12 Lê Lợi, Huế',
    p_google_maps_url: 'https://maps.example.com/may',
    p_website_url: '',
    p_facebook_url: 'https://facebook.com/may',
    p_representative_relationship: 'owner',
    p_authority_proof_methods: ['registered_owner'],
    p_explanation: 'Tôi là chủ nơi làm việc.',
    p_evidence_ids: ['evidence-1'],
  })
})

test('verification file type is derived from MIME, never filename', () => {
  assert.equal(getVerificationFileExtension({ type: 'application/pdf', size: 1024 }), 'pdf')
  assert.equal(getVerificationFileExtension({ type: 'image/jpeg', size: 1024 }), 'jpg')
  assert.equal(getVerificationFileExtension({ type: 'image/png', size: 1024 }), 'png')
  assert.throws(
    () => getVerificationFileExtension({ type: 'image/webp', size: 1024 }),
    /VERIFICATION_EVIDENCE_FILE_INVALID/,
  )
})

test('verification files larger than 10 MB are rejected locally', () => {
  assert.throws(
    () => getVerificationFileExtension({ type: 'application/pdf', size: 10 * 1024 * 1024 + 1 }),
    /VERIFICATION_EVIDENCE_FILE_TOO_LARGE/,
  )
})

test('verification errors are mapped to natural user-facing copy', () => {
  assert.equal(
    getBusinessVerificationErrorMessage(new Error('VERIFICATION_EVIDENCE_FILE_TOO_LARGE')),
    'Mỗi file tối đa 10 MB.',
  )
  assert.equal(
    getBusinessVerificationErrorMessage(new Error('BUSINESS_OWNER_REQUIRED')),
    'Chỉ Chủ nơi làm việc mới có thể quản lý phần xác minh.',
  )
  assert.equal(
    getBusinessVerificationErrorMessage(new Error('VERIFICATION_CASE_NOT_EDITABLE')),
    'Hồ sơ đang được kiểm tra nên chưa thể chỉnh sửa lúc này.',
  )
})

test('ensured verification context must come back with the real server case id', () => {
  const context = mapBusinessVerificationContext({
    case_id: 'case-1',
    status: 'draft',
    current_submission_id: null,
    decision_note: null,
    business_id: 'business-1',
    business_name: 'Mây Coffee',
    business_address: '12 Lê Lợi',
    contact_name: 'Kem',
    contact_phone: '0905000000',
    account_email: 'kem@example.com',
    account_phone_masked: '+849•••••56',
    account_phone_verified: true,
    latest_submission: null,
    evidence: [],
  })

  assert.equal(resolveEnsuredBusinessVerificationContext('case-1', context).status, 'draft')
  assert.throws(
    () => resolveEnsuredBusinessVerificationContext('case-1', null),
    /VERIFICATION_CONTEXT_NOT_READY/,
  )
})

test('maps owner verification context into narrow camelCase model', () => {
  assert.deepEqual(mapBusinessVerificationContext({
    case_id: 'case-1',
    status: 'needs_info',
    current_submission_id: 'submission-1',
    decision_note: 'Bổ sung giấy xác nhận quyền tuyển người.',
    business_id: 'business-1',
    business_name: 'Mây Coffee',
    business_address: '12 Lê Lợi',
    contact_name: 'Kem',
    contact_phone: '0905000000',
    account_email: 'kem@example.com',
    account_phone_masked: '+849•••••56',
    account_phone_verified: true,
    latest_submission: {
      id: 'submission-1',
      legal_name: 'Công ty TNHH Mây Huế',
      organization_type: 'company',
      registration_id: '3300000000',
      operating_address: '12 Lê Lợi',
      google_maps_url: null,
      website_url: null,
      facebook_url: null,
      representative_relationship: 'owner',
      authority_proof_methods: ['registered_owner'],
      explanation: null,
      submitted_at: '2026-09-11T10:00:00Z',
    },
    evidence: [{
      id: 'evidence-1',
      kind: 'hiring_authority',
      storage_path: 'business-1/case-1/random.pdf',
      created_at: '2026-09-11T09:00:00Z',
      deleted_at: null,
      submitted: true,
    }],
  }), {
    caseId: 'case-1',
    status: 'needs_info',
    currentSubmissionId: 'submission-1',
    decisionNote: 'Bổ sung giấy xác nhận quyền tuyển người.',
    business: {
      id: 'business-1',
      name: 'Mây Coffee',
      address: '12 Lê Lợi',
      contactName: 'Kem',
      contactPhone: '0905000000',
    },
    account: {
      email: 'kem@example.com',
      phoneMasked: '+849•••••56',
      phoneVerified: true,
    },
    latestSubmission: {
      id: 'submission-1',
      legalName: 'Công ty TNHH Mây Huế',
      organizationType: 'company',
      registrationId: '3300000000',
      operatingAddress: '12 Lê Lợi',
      googleMapsUrl: '',
      websiteUrl: '',
      facebookUrl: '',
      representativeRelationship: 'owner',
      authorityProofMethods: ['registered_owner'],
      explanation: '',
      submittedAt: '2026-09-11T10:00:00Z',
    },
    evidence: [{
      id: 'evidence-1',
      kind: 'hiring_authority',
      storagePath: 'business-1/case-1/random.pdf',
      createdAt: '2026-09-11T09:00:00Z',
      submitted: true,
    }],
  })
})
