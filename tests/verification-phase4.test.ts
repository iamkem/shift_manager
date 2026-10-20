import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const runner = readFileSync(new URL('../scripts/verify-browser-business-e2e.mjs', import.meta.url), 'utf8')
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

test('Phase 4 executes local lifecycle after Phase 3 prerequisite and preserves earlier commands', () => {
  assert.equal(pkg.scripts['verify:phase4'], 'node scripts/verify-browser-business-e2e.mjs --phase4')
  assert.match(runner, /const phase4 = phase5 \|\| process\.argv\.includes\('--phase4'\)/)
  assert.match(runner, /const phase3 = phase4 \|\| process\.argv\.includes\('--phase3'\)/)
  assert.match(runner, /if\(phase4\)await phase4Scenario\(anon\)/)
  assert.match(runner, /phase4-e2e-latest\.json/)
})

test('Phase 4 exercises worker and Business lifecycle and negative authorization paths', () => {
  const start=runner.indexOf('async function phase4Scenario(')
  const end=runner.indexOf('async function scenario(){',start)
  assert.ok(start!==-1 && end>start)
  const suite=runner.slice(start,end)
  for(const phrase of [
    'Huỷ ca đã đặt','CONFIRM_TOO_EARLY','CHECK_IN_TOO_EARLY',
    'CHECK_OUT_TOO_EARLY','CHECK_OUT_REQUIRED','CANCELLATION_LOCKED','SHIFT_CANCEL_LOCKED','complete_business_booking','BUSINESS_ACCESS_DENIED',
    'cancelled','is_late_cancellation','cancellation_source','Xác nhận sẽ đi',
    'Xác nhận đã đến','Xác nhận kết thúc ca','Xác nhận đã hoàn thành',
    'Xác nhận huỷ','completed_shifts','phase4-business-cancellation.png'
  ]) assert.ok(suite.includes(phrase), 'Missing Phase 4 verification: '+phrase)
  assert.match(suite, /await cdp\.call\('Page\.navigate'/)
  assert.match(suite, /await assertBooking\(/)
})

test('Phase 4 test clock and records are scoped to unique local QA Business', () => {
  assert.match(runner, /assert\.equal\(s\.API_URL, supabase/)
  assert.match(runner, /assert\.equal\(new URL\(s\.DB_URL\)\.hostname, '127\.0\.0\.1'/)
  assert.match(runner, /where id='\$\{shiftId\}' and business_id='\$\{businessId\}'/)
  assert.match(runner, /where id='\$\{businessId\}' and name='\$\{safeSql\(businessName\)\}'/)
  assert.match(runner, /Extra QA lifecycle shift remains/)
  assert.match(runner, /cleanup:cleanupOk\?'VERIFIED':'FAILED'/)
  assert.doesNotMatch(runner, /supabase\s+db\s+reset|truncate\s+table/i)
})
