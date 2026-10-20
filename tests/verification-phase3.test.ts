import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const runner = readFileSync(new URL('../scripts/verify-browser-business-e2e.mjs', import.meta.url), 'utf8')
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

test('Phase 3 runner is wired to the isolated local Edge browser harness', () => {
  assert.equal(pkg.scripts['verify:phase3'], 'node scripts/verify-browser-business-e2e.mjs --phase3')
  assert.match(runner, /process\.argv\.includes\('--phase3'\)/)
  assert.match(runner, /http:\/\/127\.0\.0\.1:54321/)
  assert.match(runner, /assert\.equal\(s\.API_URL, supabase/)
  assert.match(runner, /assert\.equal\(new URL\(s\.DB_URL\)\.hostname, '127\.0\.0\.1'/)
  assert.match(runner, /Port 5173 is occupied: refusing to drive an existing server/)
})

test('Phase 3 validates actual booking, explicit trust gates and restricted workplace server behavior', () => {
  assert.match(runner, /phone_confirmed_at is not null/)
  assert.match(runner, /#phone-verification-title/)
  assert.match(runner, /#unverified-booking-title/)
  assert.match(runner, /booking-modal input\[type=checkbox\]/)
  assert.match(runner, /from public\.shift_bookings where shift_id=/)
  assert.match(runner, /SELF_BUSINESS_BOOKING_NOT_ALLOWED/)
  assert.match(runner, /WORKPLACE_RESTRICTED/)
  assert.match(runner, /marketplace_status='restricted'/)
  assert.match(runner, /\.verification-results/)
})

test('Phase 3 cleanup is scoped to unique QA records and evidence checks the cleanup result', () => {
  assert.match(runner, /delete from public\.businesses where name=/)
  assert.match(runner, /delete from auth\.users where email in/)
  assert.match(runner, /Local QA booking remains after cleanup/)
  assert.match(runner, /status:ok&&cleanupOk\?'UI_PASS':'FAILED_OR_BLOCKED'/)
  assert.doesNotMatch(runner, /supabase\s+db\s+reset|truncate\s+table/i)
})
