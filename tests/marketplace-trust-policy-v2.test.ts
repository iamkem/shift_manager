import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const migrationUrl = new URL('../supabase/migrations/20260916111000_marketplace_trust_policy_v2.sql', import.meta.url)

function migrationSource() {
  return readFileSync(migrationUrl, 'utf8')
}

function section(source: string, marker: string, nextMarker?: string) {
  const start = source.indexOf(marker)
  assert.notEqual(start, -1, `missing section: ${marker}`)
  const end = nextMarker ? source.indexOf(nextMarker, start + marker.length) : -1
  return source.slice(start, end === -1 ? undefined : end)
}

test('trust migration creates RPC-only worker acknowledgement persistence', () => {
  const source = migrationSource()
  assert.match(source, /create table public\.worker_workplace_acknowledgements/)
  assert.match(source, /primary key \(worker_id, business_id\)/)
  assert.match(source, /alter table public\.worker_workplace_acknowledgements enable row level security/)
  assert.match(source, /revoke all on table public\.worker_workplace_acknowledgements from public, anon, authenticated/)

  const acknowledgement = section(
    source,
    'create or replace function public.acknowledge_unverified_workplace',
    'create or replace function public.save_business_shift_v2',
  )
  assert.match(acknowledgement, /auth\.uid\(\)/)
  assert.match(acknowledgement, /marketplace_status = 'active'/)
  assert.match(acknowledgement, /on conflict \(worker_id, business_id\)/)
})

test('unverified publish limit locks workplace row and only counts transitions into future open inventory', () => {
  const source = migrationSource()
  const save = section(
    source,
    'create or replace function public.save_business_shift_v2',
    'create or replace function public.save_business_shift(',
  )

  assert.match(save, /for update of b/)
  assert.match(save, /UNVERIFIED_OPEN_SHIFT_LIMIT/)
  assert.match(save, /v_next_status = 'open'/)
  assert.match(save, /not v_was_open/)
  assert.match(save, /s\.status = 'open'/)
  assert.match(save, /s\.starts_at > now\(\)/)
  assert.match(save, /s\.id <> coalesce\(p_shift_id, '00000000-0000-0000-0000-000000000000'::uuid\)/)
  assert.match(save, /v_open_future_count >= 3/)
  assert.doesNotMatch(save, /BUSINESS_NOT_VERIFIED/)
  assert.match(save, /WORKPLACE_RESTRICTED/)
  assert.match(save, /require_verified_phone\(\)/)
})

test('unverified marketplace participation creates an admin-visible draft case without requiring verification', () => {
  const source = migrationSource()
  const helper = section(
    source,
    'create or replace function public.ensure_business_marketplace_admin_case',
    'create or replace function public.save_business_shift_v2',
  )
  const save = section(
    source,
    'create or replace function public.save_business_shift_v2',
    'create or replace function public.save_business_shift(',
  )
  const restriction = section(
    source,
    'create or replace function public.restrict_business_marketplace',
    'create or replace function public.restore_business_marketplace',
  )

  assert.match(helper, /insert into public\.business_verification_cases/)
  assert.match(helper, /on conflict \(business_id\) do nothing/)
  assert.match(helper, /insert into public\.business_verification_checks/)
  assert.match(helper, /'business_exists'/)
  assert.match(helper, /'contact_identity'/)
  assert.match(helper, /'representation_right'/)
  assert.match(helper, /'location_exists'/)
  assert.match(helper, /'case_created'/)
  assert.match(save, /perform public\.ensure_business_marketplace_admin_case\(p_business_id, v_user_id\)/)
  assert.match(restriction, /public\.ensure_business_marketplace_admin_case\(p_business_id, v_user_id\)/)
  assert.doesNotMatch(restriction, /VERIFICATION_CASE_NOT_FOUND/)
})

test('legacy shift save delegates into v2 without deleting an existing location snapshot', () => {
  const source = migrationSource()
  const legacy = section(
    source,
    'create or replace function public.save_business_shift(',
    'drop function if exists public.get_open_shifts',
  )
  assert.match(legacy, /select s\.latitude, s\.longitude, s\.location_note/)
  assert.match(legacy, /public\.save_business_shift_v2\(/)
  assert.doesNotMatch(legacy, /BUSINESS_NOT_VERIFIED/)
})

test('public discovery and workplace inventory are active-state based rather than verified-only', () => {
  const source = migrationSource()
  const feed = section(
    source,
    'drop function if exists public.get_open_shifts',
    'drop function if exists public.get_public_workplace_open_shifts',
  )
  const workplaceInventory = section(
    source,
    'drop function if exists public.get_public_workplace_open_shifts',
    'create or replace function public.book_shift',
  )

  for (const sql of [feed, workplaceInventory]) {
    assert.match(sql, /b\.marketplace_status = 'active'/)
    assert.doesNotMatch(sql, /and b\.is_verified/)
  }
})

test('booking preserves current guards notifications and requires acknowledgement only for active unverified workplace', () => {
  const source = migrationSource()
  const booking = section(source, 'create or replace function public.book_shift')
  assert.match(booking, /require_verified_phone\(\)/)
  assert.match(booking, /SELF_BUSINESS_BOOKING_NOT_ALLOWED/)
  assert.match(booking, /SHIFT_FULL/)
  assert.match(booking, /WORKPLACE_RESTRICTED/)
  assert.match(booking, /UNVERIFIED_WORKPLACE_ACK_REQUIRED/)
  assert.match(booking, /worker_workplace_acknowledgements/)
  assert.match(booking, /create_user_notification/)
  assert.match(booking, /notify_business_operators/)
  assert.match(booking, /notify_booking_reconfirm_due/)
})
