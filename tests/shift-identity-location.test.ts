import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const migration = readFileSync(
  new URL('../supabase/migrations/20260916110000_shift_identity_location.sql', import.meta.url),
  'utf8',
)

function section(start: string, end?: string) {
  const from = migration.indexOf(start)
  assert.notEqual(from, -1, `missing section: ${start}`)
  const to = end ? migration.indexOf(end, from + start.length) : migration.length
  return migration.slice(from, to === -1 ? migration.length : to)
}

test('shift identity migration adds nullable snapshot fields and coordinate integrity', () => {
  assert.match(migration, /add column if not exists latitude double precision/)
  assert.match(migration, /add column if not exists longitude double precision/)
  assert.match(migration, /add column if not exists location_note text/)
  assert.match(migration, /add column if not exists image_path text/)
  assert.match(migration, /latitude between -90 and 90/)
  assert.match(migration, /longitude between -180 and 180/)
  assert.match(migration, /\(latitude is null\) = \(longitude is null\)/)
})

test('v2 save keeps verified-only publish policy before the policy flip', () => {
  const save = section(
    'create or replace function public.save_business_shift_v2',
    'create or replace function public.prepare_shift_image_upload',
  )

  assert.match(save, /BUSINESS_NOT_VERIFIED/)
  assert.match(save, /require_verified_phone/)
  assert.match(save, /v_existing\.latitude is distinct from v_updated\.latitude/)
  assert.match(save, /v_existing\.longitude is distinct from v_updated\.longitude/)
  assert.match(save, /v_existing\.location_note is distinct from v_updated\.location_note/)
  assert.doesNotMatch(save, /v_existing\.image_path is distinct from v_updated\.image_path/)
  assert.match(save, /create_user_notification/)
})

test('shift image upload uses server-generated canonical paths and operator authorization', () => {
  const prepare = section(
    'create or replace function public.prepare_shift_image_upload',
    'create or replace function public.finalize_shift_image_upload',
  )
  const finalize = section(
    'create or replace function public.finalize_shift_image_upload',
    'create or replace function public.clear_shift_image',
  )
  const clear = section(
    'create or replace function public.clear_shift_image',
    'create policy "marketplace shift media operator insert"',
  )

  assert.match(prepare, /BUSINESS_ACCESS_DENIED/)
  assert.match(prepare, /SHIFT_EDIT_LOCKED/)
  assert.match(prepare, /shifts\/%s\/%s\.webp/)
  assert.doesNotMatch(prepare, /update public\.shifts[\s\S]*image_path/)

  assert.match(finalize, /storage\.objects/)
  assert.match(finalize, /p_storage_path like 'shifts\/'/)
  assert.match(finalize, /image_path = p_storage_path/)
  assert.match(clear, /image_path = null/)

  assert.match(migration, /create policy "marketplace shift media operator insert"/)
  assert.match(migration, /create policy "marketplace shift media operator delete"/)
  assert.match(migration, /bm\.member_role in \('owner','manager'\)/)
})

test('v2 read contracts expose shift identity while public discovery remains verified-only', () => {
  const feed = section(
    'create or replace function public.get_open_shifts',
    'create or replace function public.get_my_bookings',
  )
  const mine = section(
    'create or replace function public.get_my_bookings',
    'create or replace function public.get_business_shifts',
  )
  const business = section('create or replace function public.get_business_shifts')

  for (const source of [feed, mine, business]) {
    assert.match(source, /shift_latitude double precision/)
    assert.match(source, /shift_longitude double precision/)
    assert.match(source, /shift_location_note text/)
    assert.match(source, /shift_image_path text/)
  }

  assert.match(feed, /and b\.is_verified/)
  assert.match(feed, /business_avatar_path text/)
  assert.match(feed, /business_cover_path text/)
  assert.match(feed, /business_category text/)
  assert.match(feed, /business_verification_status text/)
  assert.match(feed, /business_marketplace_status text/)
})
