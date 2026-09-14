import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const runner = await readFile(new URL('../scripts/smoke-notifications.mjs', import.meta.url), 'utf8')
const fixture = await readFile(new URL('../supabase/fixtures/notification-smoke.sql', import.meta.url), 'utf8')
const packageJson = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')) as {
  scripts?: Record<string, string>
}

test('notification smoke runner is strictly local-only', () => {
  assert.match(runner, /QA_LOCAL_ONLY/)
  assert.match(runner, /127\.0\.0\.1|localhost/)
  assert.match(runner, /::1/)
  assert.match(runner, /notification-smoke\.sql/)
  assert.match(runner, /com\.supabase\.cli\.project/)
  assert.doesNotMatch(runner, /--linked/)
  assert.doesNotMatch(runner, /db\s+push|migration\s+up|functions\s+deploy/i)
  assert.equal(packageJson.scripts?.['qa:notifications'], 'node scripts/smoke-notifications.mjs')
})

test('notification smoke fixture is transactional and covers approved semantics', () => {
  assert.match(fixture, /^begin;/im)
  assert.match(fixture, /rollback;/i)
  assert.match(fixture, /worker_booking_created/i)
  assert.match(fixture, /business_booking_received/i)
  assert.match(fixture, /worker_booking_cancelled/i)
  assert.match(fixture, /shift_materially_changed/i)
  assert.match(fixture, /booking_reconfirm_due/i)
  assert.match(fixture, /shift_start_soon/i)
  assert.match(fixture, /mark_notification_read/i)
  assert.match(fixture, /get_my_unread_notification_count/i)
  assert.match(fixture, /register_push_subscription/i)
  assert.match(fixture, /claim_due_push_jobs/i)
  assert.match(fixture, /push_jobs/i)
  assert.match(fixture, /raise exception/i)
})
