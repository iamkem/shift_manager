import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getAdminVerificationActions,
  getVerificationEligibility,
  groupAdminVerificationCases,
  type AdminVerificationCaseDetail,
} from '../src/domain/adminVerification.ts'

function makeDetail(): AdminVerificationCaseDetail {
  return {
    case: {
      id: 'case-1',
      businessId: 'business-1',
      status: 'pending',
      currentSubmissionId: 'submission-1',
      decisionNote: null,
      verifiedAt: null,
      verifiedBy: null,
      createdAt: '2026-09-11T12:00:00Z',
      updatedAt: '2026-09-11T12:00:00Z',
    },
    business: {
      id: 'business-1',
      name: 'Mây Coffee',
      address: 'Huế',
      contactName: 'An',
      contactPhone: '0900000000',
      marketplaceStatus: 'active',
    },
    owner: {
      id: 'owner-1',
      displayName: 'Owner',
      email: 'owner@example.com',
      phoneMasked: '+849•••••12',
      phoneVerified: true,
    },
    submissions: [{ id: 'submission-1', submittedAt: '2026-09-11T12:00:00Z' }],
    evidence: [],
    checks: [
      { checkKey: 'business_exists', status: 'pass', submissionId: 'submission-1' },
      { checkKey: 'contact_identity', status: 'pass', submissionId: 'submission-1' },
      { checkKey: 'representation_right', status: 'pass', submissionId: 'submission-1' },
      { checkKey: 'location_exists', status: 'pass', submissionId: 'submission-1' },
    ],
    flags: [],
    events: [],
    reports: [],
  }
}

test('all four current checks passing with no open critical flag is eligible', () => {
  assert.deepEqual(getVerificationEligibility(makeDetail()), { eligible: true, blockers: [] })
})

test('pending, failed, stale checks and open critical flags block verification', () => {
  const pending = makeDetail()
  pending.checks[0] = { ...pending.checks[0], status: 'pending' }
  assert.equal(getVerificationEligibility(pending).eligible, false)

  const failed = makeDetail()
  failed.checks[1] = { ...failed.checks[1], status: 'fail' }
  assert.equal(getVerificationEligibility(failed).eligible, false)

  const stale = makeDetail()
  stale.checks[2] = { ...stale.checks[2], submissionId: 'older-submission' }
  assert.equal(getVerificationEligibility(stale).eligible, false)

  const flagged = makeDetail()
  flagged.flags.push({
    id: 'flag-1',
    flagType: 'representation_unclear',
    severity: 'critical',
    status: 'open',
    note: 'Cần kiểm tra thêm',
  })
  assert.equal(getVerificationEligibility(flagged).eligible, false)
})

test('resolved critical flag no longer blocks when checks pass', () => {
  const detail = makeDetail()
  detail.flags.push({
    id: 'flag-1',
    flagType: 'representation_unclear',
    severity: 'critical',
    status: 'resolved',
    note: 'Đã kiểm tra',
  })
  assert.deepEqual(getVerificationEligibility(detail), { eligible: true, blockers: [] })
})

test('admin action visibility follows verification lifecycle', () => {
  assert.deepEqual(getAdminVerificationActions('pending'), ['request_info', 'reject', 'verify'])
  assert.deepEqual(getAdminVerificationActions('needs_info'), [])
  assert.deepEqual(getAdminVerificationActions('verified'), ['under_review', 'revoke'])
  assert.deepEqual(getAdminVerificationActions('under_review'), ['request_info', 'revoke', 'verify'])
  assert.deepEqual(getAdminVerificationActions('revoked'), ['reopen'])
  assert.deepEqual(getAdminVerificationActions('rejected'), [])
})

test('admin queue groups cases into actionable, waiting and completed sections', () => {
  const makeItem = (status: AdminVerificationCaseDetail['case']['status']) => ({
    caseId: status,
    businessId: `b-${status}`,
    businessName: status,
    businessAddress: 'Huế',
    caseStatus: status,
    latestSubmittedAt: null,
    ownerDisplayName: 'Owner',
    ownerPhoneVerified: true,
    openReportCount: 0,
    hasOpenDepositReport: false,
    createdAt: '',
    updatedAt: '',
  })
  const grouped = groupAdminVerificationCases([
    makeItem('pending'),
    makeItem('under_review'),
    makeItem('needs_info'),
    makeItem('draft'),
    makeItem('verified'),
    makeItem('rejected'),
    makeItem('revoked'),
  ])
  assert.deepEqual(grouped.actionable.map((item) => item.caseStatus), ['pending', 'under_review'])
  assert.deepEqual(grouped.waiting.map((item) => item.caseStatus), ['needs_info', 'draft'])
  assert.deepEqual(grouped.completed.map((item) => item.caseStatus), ['verified', 'rejected', 'revoked'])
})
