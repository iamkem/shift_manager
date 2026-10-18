import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const sql = readFileSync(
  new URL('../supabase/migrations/20261018165850_marketplace_automation_review_gate.sql', import.meta.url),
  'utf8',
)
const antiAbuse = readFileSync(
  new URL('../supabase/migrations/20261006065139_business_anti_abuse.sql', import.meta.url),
  'utf8',
)
const ageFix = readFileSync(
  new URL('../supabase/migrations/20261018170457_marketplace_automation_account_age_fix.sql', import.meta.url),
  'utf8',
)
const editor = readFileSync(new URL('../src/components/BusinessShiftEditor.tsx', import.meta.url), 'utf8')
const businessData = readFileSync(new URL('../src/data/businessData.ts', import.meta.url), 'utf8')

test('cross-account review is enforced by a DB trigger on owner membership', () => {
  assert.match(sql, /create trigger review_new_business_on_abuse[\s\S]*after insert on public\.business_members/)
  assert.match(sql, /new\.member_role <> 'owner'/)
  assert.match(sql, /pg_advisory_xact_lock/)
  assert.match(sql, /hashtextextended\('shifthue-cross-account-business-review'/)
})

test('isolated legitimate owner can activate without phone OTP', () => {
  assert.match(sql, /coalesce\(v_phone_verified, false\)/)
  assert.match(sql, /v_recent_accounts >= 5 and v_recent_businesses >= 4/)
  assert.match(sql, /v_created_at < now\(\) - interval '2 hours'/)
  assert.match(sql, /v_reason is null then[\s\S]*return new/)
  assert.match(antiAbuse, /not v_phone_verified and v_owned_business_count >= 1/)
})

test('known abused domains remain gated even when the attacker ages an account', () => {
  const earlyExit = ageFix.slice(0, ageFix.indexOf('select exists ('))
  assert.doesNotMatch(earlyExit, /v_created_at < now\(\) - interval '2 hours'/)
  assert.match(ageFix, /if v_known_abuse_domain then[\s\S]*elsif v_created_at >= now\(\) - interval '2 hours' then/)
  assert.match(ageFix, /v_recent_accounts >= 5 and v_recent_businesses >= 4/)
  assert.match(ageFix, /create or replace function private\.review_new_business_on_abuse/)
  assert.match(ageFix, /revoke all on function private\.review_new_business_on_abuse/)
})

test('review holds explain the restriction and keep drafts available', () => {
  assert.match(editor, /Nơi làm việc đang chờ kiểm tra/)
  assert.match(editor, /Bạn có thể lưu nháp và liên hệ ShiftHuế/)
  assert.match(businessData, /WORKPLACE_RESTRICTED/)
  assert.match(businessData, /Bạn vẫn có thể lưu nháp/)
})

test('known abuse domains are stored privately and high-risk businesses held for admin review', () => {
  assert.match(sql, /create table if not exists private\.marketplace_abuse_email_domains/)
  assert.match(sql, /revoke all on table private\.marketplace_abuse_email_domains/)
  assert.match(sql, /'bbjbinin\.mn'/)
  assert.match(sql, /'manornewtech\.org'/)
  assert.match(sql, /marketplace_status = 'restricted'/)
  assert.match(sql, /ensure_business_marketplace_admin_case/)
  assert.match(sql, /'automated_abuse_review'/)
  assert.doesNotMatch(sql, /delete from (auth\.users|public\.businesses|public\.shifts)/i)
})
