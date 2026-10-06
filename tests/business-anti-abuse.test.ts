import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const migration = readFileSync(
  new URL('../supabase/migrations/20261006134500_business_anti_abuse.sql', import.meta.url),
  'utf8',
)
const onboardingData = readFileSync(new URL('../src/data/businessOnboardingData.ts', import.meta.url), 'utf8')
const businessData = readFileSync(new URL('../src/data/businessData.ts', import.meta.url), 'utf8')
const editor = readFileSync(new URL('../src/components/BusinessShiftEditor.tsx', import.meta.url), 'utf8')
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')

function section(start: string, end?: string) {
  const startIndex = migration.indexOf(start)
  assert.notEqual(startIndex, -1, `missing ${start}`)
  const endIndex = end ? migration.indexOf(end, startIndex + start.length) : -1
  return migration.slice(startIndex, endIndex === -1 ? undefined : endIndex)
}

test('Business creation stays frictionless for the first workplace but gates additional unverified workplaces', () => {
  const create = section(
    'create or replace function public.create_business(',
    'create or replace function public.save_business_shift_v2(',
  )

  assert.match(create, /pg_advisory_xact_lock/)
  assert.match(create, /phone_confirmed_at is not null/)
  assert.match(create, /not v_phone_verified and v_owned_business_count >= 1/)
  assert.match(create, /ADDITIONAL_BUSINESS_PHONE_REQUIRED/)
  assert.doesNotMatch(create, /perform public\.require_verified_phone\(\)/)
  assert.match(onboardingData, /ADDITIONAL_BUSINESS_PHONE_REQUIRED/)
  assert.match(onboardingData, /ADDITIONAL_BUSINESS_PHONE_REQUIRED/)
  assert.match(onboardingData, /Tài khoản trước khi tạo thêm/)
})

test('Business creation has account burst and daily limits', () => {
  const create = section(
    'create or replace function public.create_business(',
    'create or replace function public.save_business_shift_v2(',
  )

  assert.match(create, /created_at >= now\(\) - interval '1 hour'/)
  assert.match(create, /created_at >= now\(\) - interval '24 hours'/)
  assert.match(create, /v_recent_business_count >= 3/)
  assert.match(create, /v_daily_business_count >= 10/)
  assert.match(create, /BUSINESS_CREATION_RATE_LIMIT/)
  assert.match(create, /v_owned_business_count >= 20/)
})

test('unverified phone account has a cross-workplace open shift limit', () => {
  const save = section('create or replace function public.save_business_shift_v2(')

  assert.match(save, /pg_advisory_xact_lock/)
  assert.match(save, /not v_phone_verified/)
  assert.match(save, /v_account_open_future_count/)
  assert.match(save, /public\.business_members bm[\s\S]*bm\.user_id = v_user_id/)
  assert.match(save, /UNVERIFIED_ACCOUNT_OPEN_SHIFT_LIMIT/)
  assert.match(save, /v_account_open_future_count >= 3/)
  assert.match(save, /UNVERIFIED_OPEN_SHIFT_LIMIT/)
})

test('shift creation is rate-limited independently of publish state', () => {
  const save = section('create or replace function public.save_business_shift_v2(')

  assert.match(save, /if p_shift_id is null then[\s\S]*v_recent_shift_count/)
  assert.match(save, /interval '10 minutes'/)
  assert.match(save, /interval '24 hours'/)
  assert.match(save, /v_recent_shift_count >= 10/)
  assert.match(save, /v_daily_shift_count >= 30/)
  assert.match(save, /SHIFT_CREATION_RATE_LIMIT/)
})

test('Worker-facing Business editor explains the account trust limit and offers phone verification', () => {
  assert.match(businessData, /UNVERIFIED_ACCOUNT_OPEN_SHIFT_LIMIT/)
  assert.match(businessData, /account_unverified_limit/)
  assert.match(editor, /Tài khoản đang có 3 ca đang mở/)
  assert.match(editor, /Xác thực số điện thoại/)
  assert.match(app, /requestPhoneGatedAction\(\{ kind: 'verify_phone' \}\)/)
})
