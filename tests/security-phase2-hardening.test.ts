import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')
const single = read('../supabase/migrations/20261018175531_share_preview_single_shift.sql')
const invite = read('../supabase/migrations/20261018175532_business_invite_rate_limit.sql')
const content = read('../supabase/migrations/20261018175533_cross_business_shift_content_review.sql')
const emails = read('../supabase/migrations/20261018175534_security_email_alert_queue.sql')
const api = read('../api/share-shift.js')
const edge = read('../supabase/functions/security-email-alerts/index.ts')

test('public share preview is a narrow single-id RLS-safe RPC with bounded network call', () => {
  assert.match(single, /s\.id=p_shift_id/)
  assert.match(single, /b\.marketplace_status='active'/)
  assert.match(single, /s\.status='open'/)
  assert.match(single, /limit 1/)
  assert.match(api, /rpc\/get_public_shift_share_preview/)
  assert.match(api, /AbortSignal\.timeout\(3500\)/)
  assert.doesNotMatch(api, /rpc\/get_open_shifts/)
})

test('business invitation intake locks and limits owner-account bursts', () => {
  assert.match(invite, /pg_advisory_xact_lock/)
  assert.match(invite, /created_at>now\(\)-interval '1 hour'/)
  assert.match(invite, /created_at>now\(\)-interval '24 hours'/)
  assert.match(invite, /BUSINESS_INVITE_RATE_LIMIT/)
})

test('repeated content across unrelated unverified Businesses requires admin review', () => {
  assert.match(content, /count\(distinct s\.business_id\)/)
  assert.match(content, /v_distinct<3/)
  assert.match(content, /marketplace_status='restricted'/)
  assert.match(content, /repeated_cross_business_shift_content/)
  assert.match(content, /review_cross_business_shift_content/)
})

test('critical email alerts persist privately with a service-role-only claim', () => {
  assert.match(emails, /security_email_outbox/)
  assert.match(emails, /new\.severity='critical'/)
  assert.match(emails, /for update skip locked/)
  assert.match(emails, /grant execute on function public\.claim_security_email_deliveries\(integer\) to service_role/)
  assert.match(emails, /au\.email::text/)
  assert.match(edge, /SECURITY_ALERT_DISPATCH_SECRET/)
  assert.match(edge, /RESEND_API_KEY/)
  assert.match(edge, /Authorization: `Bearer/)
  assert.match(edge, /finish_security_email_delivery/)
  assert.doesNotMatch(edge, /VITE_RESEND/)
})
