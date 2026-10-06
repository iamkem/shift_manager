import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const authModal = readFileSync(new URL('../src/components/AuthModal.tsx', import.meta.url), 'utf8')
const supabaseSource = readFileSync(new URL('../src/lib/supabase.ts', import.meta.url), 'utf8')
const envExample = readFileSync(new URL('../.env.example', import.meta.url), 'utf8')
const notificationDomain = readFileSync(new URL('../src/domain/notifications.ts', import.meta.url), 'utf8')
const monitoring = readFileSync(
  new URL('../supabase/migrations/20261006071656_security_monitoring.sql', import.meta.url),
  'utf8',
)

test('email auth is ready for Cloudflare Turnstile enforcement', () => {
  assert.match(authModal, /@marsidev\/react-turnstile/)
  assert.match(authModal, /VITE_TURNSTILE_SITE_KEY/)
  assert.match(authModal, /captchaToken/)
  assert.match(authModal, /signInWithPassword[\s\S]*captchaToken/)
  assert.match(authModal, /signUp[\s\S]*captchaToken/)
  assert.match(authModal, /Hãy hoàn tất bước xác minh chống bot/)
  assert.match(supabaseSource, /captchaToken\?: string/)
  assert.match(envExample, /VITE_TURNSTILE_SITE_KEY=/)
})

test('security monitoring keeps telemetry private and scans production spikes', () => {
  assert.match(monitoring, /create table public\.security_alerts/)
  assert.match(monitoring, /alter table public\.security_alerts enable row level security/)
  assert.match(monitoring, /revoke all on table public\.security_alerts from public, anon, authenticated/)
  assert.match(monitoring, /account_creation_spike/)
  assert.match(monitoring, /business_creation_spike/)
  assert.match(monitoring, /shift_creation_spike/)
  assert.match(monitoring, /single_account_business_spike/)
  assert.match(monitoring, /single_account_shift_spike/)
  assert.match(monitoring, /auth\.users/)
})

test('security monitoring alerts admins through the existing important notification pipeline', () => {
  assert.match(monitoring, /'security_alert'/)
  assert.match(notificationDomain, /'security_alert'/)
  assert.match(monitoring, /where u\.role = 'admin'/)
  assert.match(monitoring, /public\.create_user_notification/)
  assert.match(monitoring, /'important'/)
  assert.match(monitoring, /'\/admin\/businesses'/)
})

test('security anomaly scanner runs every five minutes and cannot be invoked by app clients', () => {
  assert.match(monitoring, /create or replace function public\.scan_security_anomalies/)
  assert.match(monitoring, /revoke all on function public\.scan_security_anomalies\(\)[\s\S]*public, anon, authenticated/)
  assert.match(monitoring, /'scan-security-anomalies'/)
  assert.match(monitoring, /'\*\/5 \* \* \* \*'/)
})

test('security alert history is admin AAL2 protected', () => {
  assert.match(monitoring, /create or replace function public\.get_admin_security_alerts/)
  assert.match(monitoring, /perform public\.require_verification_admin_aal2\(\)/)
  assert.match(monitoring, /grant execute on function public\.get_admin_security_alerts\(integer\)[\s\S]*to authenticated/)
})
