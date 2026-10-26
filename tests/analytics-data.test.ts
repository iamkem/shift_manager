import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildAnalyticsRpcArgs,
  readCampaignAttribution,
  resolveSessionAttribution,
  runAnalyticsBestEffort,
} from '../src/data/analyticsData.ts'

test('analytics RPC payload contains no caller supplied user identity', () => {
  assert.deepEqual(buildAnalyticsRpcArgs({
    eventName: 'shift_viewed',
    sessionId: '11111111-1111-4111-8111-111111111111',
    shiftId: '22222222-2222-4222-8222-222222222222',
    attribution: {
      source: 'meta',
      medium: 'paid_social',
      campaign: 'business_validation_v1',
      content: 'staff_absent',
    },
  }), {
    p_event_name: 'shift_viewed',
    p_session_id: '11111111-1111-4111-8111-111111111111',
    p_shift_id: '22222222-2222-4222-8222-222222222222',
    p_utm_source: 'meta',
    p_utm_medium: 'paid_social',
    p_utm_campaign: 'business_validation_v1',
    p_utm_content: 'staff_absent',
  })
})

test('feed analytics payload sends null shift id', () => {
  assert.equal(buildAnalyticsRpcArgs({
    eventName: 'feed_viewed',
    sessionId: '11111111-1111-4111-8111-111111111111',
  }).p_shift_id, null)
})

test('public home analytics events send null shift id and no caller user id', () => {
  assert.deepEqual(buildAnalyticsRpcArgs({
    eventName: 'public_home_viewed',
    sessionId: '11111111-1111-4111-8111-111111111111',
  }), {
    p_event_name: 'public_home_viewed',
    p_session_id: '11111111-1111-4111-8111-111111111111',
    p_shift_id: null,
    p_utm_source: null,
    p_utm_medium: null,
    p_utm_campaign: null,
    p_utm_content: null,
  })
})

test('campaign attribution reads only UTM fields from the current URL', () => {
  assert.deepEqual(
    readCampaignAttribution('https://shifthue.vn/?utm_source=meta&utm_medium=paid_social&utm_campaign=business_validation_v1&utm_content=peak_hours&email=private@example.com'),
    {
      source: 'meta',
      medium: 'paid_social',
      campaign: 'business_validation_v1',
      content: 'peak_hours',
    },
  )

  assert.deepEqual(readCampaignAttribution('https://shifthue.vn/'), {})
})

test('campaign tags survive navigation and OAuth callbacks within the same analytics session', () => {
  const first = resolveSessionAttribution('session-a', {
    source: 'meta',
    medium: 'paid_social',
    campaign: 'business_validation_v1',
    content: 'staff_absent',
  }, null)
  assert.deepEqual(first?.attribution, {
    source: 'meta',
    medium: 'paid_social',
    campaign: 'business_validation_v1',
    content: 'staff_absent',
  })
  assert.deepEqual(resolveSessionAttribution('session-a', {}, first), first)
  assert.equal(resolveSessionAttribution('session-b', {}, first), null)
  assert.deepEqual(resolveSessionAttribution('session-b', { source: 'facebook' }, first), {
    sessionId: 'session-b', attribution: { source: 'facebook' },
  })
})

test('SH-FB-001 Organic UTM persists across same-session CTA navigation without user identity', () => {
  const pilot = 'https://shifthue.vn/?utm_source=facebook&utm_medium=organic_social&utm_campaign=g5b_facebook_pilot&utm_content=staff_absent_post01'
  const first = resolveSessionAttribution('organic-session', readCampaignAttribution(pilot), null)
  const afterCta = resolveSessionAttribution('organic-session', readCampaignAttribution('https://shifthue.vn/business?intent=create_shift'), first)
  assert.deepEqual(afterCta, first)
  assert.equal(resolveSessionAttribution('next-session', {}, afterCta), null)
  assert.deepEqual(buildAnalyticsRpcArgs({
    eventName: 'public_home_business_cta_clicked',
    sessionId: '11111111-1111-4111-8111-111111111111',
    attribution: afterCta?.attribution,
  }), {
    p_event_name: 'public_home_business_cta_clicked',
    p_session_id: '11111111-1111-4111-8111-111111111111',
    p_shift_id: null,
    p_utm_source: 'facebook',
    p_utm_medium: 'organic_social',
    p_utm_campaign: 'g5b_facebook_pilot',
    p_utm_content: 'staff_absent_post01',
  })
})

test('analytics failure is swallowed', async () => {
  await assert.doesNotReject(() => runAnalyticsBestEffort(async () => {
    throw new Error('analytics offline')
  }))
})
