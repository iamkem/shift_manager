import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildAnalyticsRpcArgs,
  runAnalyticsBestEffort,
} from '../src/data/analyticsData.ts'

test('analytics RPC payload contains no caller supplied user identity', () => {
  assert.deepEqual(buildAnalyticsRpcArgs({
    eventName: 'shift_viewed',
    sessionId: '11111111-1111-4111-8111-111111111111',
    shiftId: '22222222-2222-4222-8222-222222222222',
  }), {
    p_event_name: 'shift_viewed',
    p_session_id: '11111111-1111-4111-8111-111111111111',
    p_shift_id: '22222222-2222-4222-8222-222222222222',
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
  })
})

test('analytics failure is swallowed', async () => {
  await assert.doesNotReject(() => runAnalyticsBestEffort(async () => {
    throw new Error('analytics offline')
  }))
})
