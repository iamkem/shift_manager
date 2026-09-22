import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const authSource = readFileSync(new URL('../src/components/AuthModal.tsx', import.meta.url), 'utf8')
const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
const supabaseSource = readFileSync(new URL('../src/lib/supabase.ts', import.meta.url), 'utf8')
const socialProfileMigration = readFileSync(
  new URL('../supabase/migrations/20260921235000_social_auth_profile_name.sql', import.meta.url),
  'utf8',
)

test('auth modal offers Google OAuth and returns to the current ShiftHue route', () => {
  assert.match(authSource, /Tiếp tục với Google/)
  assert.match(authSource, /signInWithOAuth/)
  assert.match(authSource, /provider: 'google'/)
  assert.match(authSource, /redirectTo: buildOAuthRedirectUrl\(window\.location\.href\)/)
  assert.match(supabaseSource, /signInWithOAuth/)
})

test('browser auth uses PKCE so the OAuth callback is exchanged into a persisted session', () => {
  assert.match(supabaseSource, /flowType:\s*'pkce'/)
  assert.match(supabaseSource, /detectSessionInUrl:\s*true/)
  assert.match(supabaseSource, /persistSession:\s*true/)
})

test('new accounts do not trigger paid phone OTP immediately after signup', () => {
  assert.doesNotMatch(authSource, /PHONE_ONBOARDING_STORAGE_KEY/)
  assert.doesNotMatch(appSource, /complete_signup_phone/)
  assert.doesNotMatch(appSource, /shouldResumePhoneOnboarding/)
  assert.doesNotMatch(appSource, /PHONE_ONBOARDING_STORAGE_KEY/)
})

test('social signup profile prefers provider display names before the email prefix', () => {
  assert.match(socialProfileMigration, /raw_user_meta_data ->> 'display_name'/)
  assert.match(socialProfileMigration, /raw_user_meta_data ->> 'full_name'/)
  assert.match(socialProfileMigration, /raw_user_meta_data ->> 'name'/)
})
