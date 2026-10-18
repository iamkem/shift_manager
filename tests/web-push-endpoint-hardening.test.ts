import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const sql = readFileSync(
  new URL('../supabase/migrations/20261018174158_web_push_endpoint_hardening.sql', import.meta.url),
  'utf8',
)
const probes = readFileSync(
  new URL('./sql/security_abuse_audit_probes.sql', import.meta.url),
  'utf8',
)

test('trusted web push domains are private, exact-match and admin managed', () => {
  assert.match(sql, /private\.allowed_web_push_endpoint_hosts/)
  assert.match(sql, /revoke all on table private\.allowed_web_push_endpoint_hosts/)
  assert.match(sql, /web\.push\.apple\.com/)
  assert.match(sql, /updates\.push\.services\.mozilla\.com/)
  assert.match(sql, /fcm\.googleapis\.com/)
  assert.match(sql, /where h\.hostname = lower\(v_endpoint_host\)/)
})

test('authenticated RPC rejects unsafe origins before adding push subscriptions', () => {
  assert.match(sql, /substring\(btrim\(p_endpoint\) from '\^https:\/\/\(\[\^\/\?#\]\+\)\/'\)/)
  assert.match(sql, /PUSH_ENDPOINT_UNTRUSTED/)
  assert.match(sql, /create or replace function public\.register_push_subscription/)
  assert.match(sql, /grant execute on function public\.register_push_subscription/)
})

test('local SQL proves access controls, blocks unsafe URLs and accepts real provider URLs', () => {
  assert.match(probes, /PASS cross-business mutation denied/)
  assert.match(probes, /PASS admin role not gained via AAL2 claim/)
  assert.match(probes, /127\.0\.0\.1/)
  assert.match(probes, /PUSH_ENDPOINT_UNTRUSTED/)
  assert.match(probes, /PASS Apple\/Mozilla\/FCM endpoints admitted/)
  assert.match(probes, /ROLLBACK;/)
})
