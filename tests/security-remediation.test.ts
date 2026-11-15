import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const hold = readFileSync(
  new URL('../supabase/migrations/20261115120000_low_trust_marketplace_hold.sql', import.meta.url),
  'utf8',
)
const followups = readFileSync(
  new URL('../supabase/migrations/20261115120100_security_signal_followups.sql', import.meta.url),
  'utf8',
)
const runbook = readFileSync(
  new URL('../docs/runbooks/security-remediation-followups.md', import.meta.url),
  'utf8',
)
const businessData = readFileSync(new URL('../src/data/businessData.ts', import.meta.url), 'utf8')
const editor = readFileSync(new URL('../src/components/BusinessShiftEditor.tsx', import.meta.url), 'utf8')
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
const gitignore = readFileSync(new URL('../.gitignore', import.meta.url), 'utf8')
const telegram = readFileSync(
  new URL('../supabase/functions/security-telegram-alerts/index.ts', import.meta.url),
  'utf8',
)
const emailAlerts = readFileSync(
  new URL('../supabase/functions/security-email-alerts/index.ts', import.meta.url),
  'utf8',
)
const push = readFileSync(
  new URL('../supabase/functions/dispatch-web-push/index.ts', import.meta.url),
  'utf8',
)
const cleanup = readFileSync(
  new URL('../supabase/functions/cleanup-business-verification-evidence/index.ts', import.meta.url),
  'utf8',
)
const scenarios = readFileSync(
  new URL('../tests/sql/low_trust_marketplace_scenarios.sql', import.meta.url),
  'utf8',
)
const review = readFileSync(
  new URL('../supabase/migrations/20261115140000_security_review_fixes.sql', import.meta.url),
  'utf8',
)
const workflow = readFileSync(
  new URL('../.github/workflows/marketplace-hold-db.yml', import.meta.url),
  'utf8',
)

test('low-trust shops are held only for a shared session IP, and a clean café can publish', () => {
  assert.match(hold, /marketplace_status in \('active', 'pending_review', 'restricted'\)/)
  assert.match(hold, /revoke all on function private\.current_session_ip\(\) from public, anon, authenticated/)
  assert.doesNotMatch(hold, /grant execute on function private\.current_session_ip/)
  assert.match(hold, /coalesce\(v_exact, 0\) >= 5/)
  assert.match(hold, /BUSINESS_CREATION_RATE_LIMIT/)
  assert.match(hold, /coalesce\(v_prefix, 0\) < 8/)
  assert.match(hold, /WORKPLACE_PENDING_REVIEW/)
  assert.match(hold, /approve_owned_businesses_on_phone_verification/)
  assert.match(businessData, /WORKPLACE_PENDING_REVIEW/)
  assert.match(businessData, /đang được duyệt, thường trong vài giờ/)
  assert.match(editor, /đang được duyệt, thường trong vài giờ/)
  assert.match(runbook, /not applied literally/)
  assert.match(runbook, /phone OTP step-up, not Turnstile/)
})

test('listing reports are phone-verified, rate-limited, and can hold a shop', () => {
  assert.match(followups, /function public\.report_listing/)
  assert.match(followups, /PHONE_VERIFICATION_REQUIRED/)
  assert.match(followups, /REPORT_RATE_LIMIT/)
  assert.match(followups, /target_type = 'shift'/)
  assert.match(followups, /listing_safety_report/)
  assert.match(followups, /listing_report_cluster/)
  assert.match(app, /Báo cáo tin đăng/)
  assert.match(app, /reportListing/)
})

test('alert routing keeps email critical-only and adds Telegram without enabling it', () => {
  assert.match(followups, /severity in \('warning', 'critical'\)/)
  assert.match(followups, /security_telegram_dispatch_configuration/)
  assert.match(followups, /enabled boolean not null default false/)
  assert.match(followups, /0 1 \* \* \*/)
  assert.match(followups, /signup_ip_spike/)
  assert.match(followups, /young_account_business_spike/)
  assert.match(followups, /review_queue_aging/)
  assert.match(followups, /dispatch_auth_failures/)
  assert.match(telegram, /TELEGRAM_BOT_TOKEN/)
  assert.match(telegram, /TELEGRAM_CHAT_ID/)
  assert.doesNotMatch(telegram, /bot[0-9]{6,}:/)
  assert.match(emailAlerts, /secretsMatch/)
  assert.match(push, /secretsMatch/)
  assert.match(cleanup, /secretsMatch/)
  assert.match(runbook, /update private\.security_email_dispatch_configuration/)
  assert.match(runbook, /not run by this change/)
})

test('analytics ignores the client-controlled forwarded hop and caps ingestion', () => {
  assert.match(followups, /x-real-ip/)
  assert.match(followups, /leftmost X-Forwarded-For value is client-controlled/)
  assert.match(followups, /v_count > 300/)
  assert.match(followups, /event_name = 'public_home_viewed'/)
  assert.match(followups, /Người dùng /)
  assert.match(followups, /p_limit integer default 200/)
  assert.match(followups, /status in \('pending', 'retry'\)/)
  assert.match(followups, /has_relationship/)
  assert.match(hold, /verified_profile_changed/)
})

test('review fixes keep a publish hold, isolate report holds, and replay as authenticated', () => {
  assert.match(review, /v_status_before_publish/)
  assert.match(review, /v_next_status := 'draft'/)
  assert.match(review, /SHIFT_PUBLISH_IP_RATE_LIMIT/)
  assert.match(review, /listing_reports/)
  assert.match(review, /release_automatic_marketplace_holds/)
  assert.match(review, /marketplace_ip_hold_exemptions/)
  assert.match(review, /missing_session_signal/)
  assert.match(review, /shifthue-ip:/)
  assert.match(review, /review_queue_aging:' \|\| v_row\.business_id::text/)
  assert.match(review, /drop policy if exists "users_update_self"/)
  assert.match(review, /listing_report_ip_hmac_key/)
  assert.match(review, /extensions\.hmac/)
  assert.doesNotMatch(review, /md5\(pg_catalog\.host/)
  assert.match(review, /Captcha failures are not scanned/)
  assert.doesNotMatch(review, /from auth\.audit_log_entries/)
  assert.match(review, /support_request_spike/)
  assert.match(review, /exemption is permanent/)
  assert.match(review, /status = 'under_review'/)
  assert.doesNotMatch(review, /public_home_viewed'\) then/)
  assert.match(scenarios, /SET ROLE authenticated/)
  assert.match(scenarios, /publish hold persisted/)
  assert.match(scenarios, /report hold survived phone/)
  assert.match(scenarios, /restore then publish/)
  assert.match(scenarios, /verified shop not held/)
  assert.match(scenarios, /normal café published/)
  assert.match(scenarios, /phone OTP released shared IP/)
  assert.match(scenarios, /phone OTP released missing session/)
  assert.match(scenarios, /missing session at publish held/)
  assert.match(scenarios, /abuse domain escalated pending shop/)
  assert.match(scenarios, /verified profile moved under review/)
  assert.match(scenarios, /ineligible reporters excluded/)
  assert.match(scenarios, /publish IP cap/)
  assert.match(scenarios, /198\.51\.100\.10/)
  assert.match(scenarios, /203\.0\.113\.10/)
  assert.match(workflow, /supabase start/)
  assert.match(workflow, /run-local-trust-scenarios/)
  assert.match(gitignore, /\.env\.\*/)
  assert.match(gitignore, /!\.env\.example/)
  assert.match(gitignore, /\*\.local/)
  assert.match(runbook, /ban_duration/)
  assert.match(runbook, /876000h` is 100 years/)
  assert.doesNotMatch(runbook, /year-long/)
  assert.doesNotMatch(runbook, /treated as a clean IP/)
  assert.doesNotMatch(runbook, /sessions with no `public_home_viewed` event are dropped/)
  assert.match(runbook, /listing_report_ip_hmac_key/)
  assert.match(runbook, /exemption is permanent/)
  assert.match(runbook, /auth\.audit_log_entries/)
  assert.match(runbook, /Apply the database first/)
  const appPublish = app.slice(
    app.indexOf('async function handlePublishBusinessShift'),
    app.indexOf('async function handleUploadBusinessVerificationEvidence'),
  )
  assert.match(appPublish, /refreshBusinessMemberships\(\)/)
  assert.match(appPublish, /heldDraft/)
  assert.match(appPublish, /setBusinessShiftPublishIssue\('pending_review'\)/)
  const trackAt = appPublish.indexOf('trackAnalyticsEventBestEffort(getBusinessShiftPublishedAnalyticsEvent')
  const heldAt = appPublish.indexOf('if (heldDraft)')
  assert.ok(heldAt >= 0 && trackAt > heldAt)
})
