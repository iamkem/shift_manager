import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const migration = readFileSync(
  new URL('../supabase/migrations/20261006075110_security_rpc_push_hardening.sql', import.meta.url),
  'utf8',
)

test('legacy and internal RPCs are removed from normal client execution surface', () => {
  assert.match(
    migration,
    /revoke all on function public\.is_business_operator\(uuid\)[\s\S]*from public, anon, authenticated/i,
  )
  assert.match(
    migration,
    /revoke all on function public\.save_business_shift\([\s\S]*from public, anon, authenticated/i,
  )
})

test('push subscription registration has bounded per-account fan-out', () => {
  assert.match(migration, /hashtextextended\('shifthue-push-subscription:'/i)
  assert.match(migration, /count\(\*\)::integer[\s\S]*from public\.push_subscriptions/i)
  assert.match(migration, /v_active_count >= 10/i)
  assert.match(migration, /PUSH_SUBSCRIPTION_LIMIT/)
})

test('push subscription payloads are bounded before storage', () => {
  assert.match(migration, /char_length\(trim\(p_endpoint\)\) > 4096/i)
  assert.match(migration, /char_length\(trim\(p_p256dh\)\) > 512/i)
  assert.match(migration, /char_length\(trim\(p_auth\)\) > 256/i)
  assert.match(migration, /p_expiration_time is not null and p_expiration_time <= now\(\)/i)
})

test('push registration remains authenticated-only after hardening', () => {
  assert.match(
    migration,
    /revoke all on function public\.register_push_subscription\(text, text, text, timestamptz\)[\s\S]*from public, anon, authenticated/i,
  )
  assert.match(
    migration,
    /grant execute on function public\.register_push_subscription\(text, text, text, timestamptz\)[\s\S]*to authenticated/i,
  )
})
