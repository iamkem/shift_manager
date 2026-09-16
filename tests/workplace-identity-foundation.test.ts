import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const migration = readFileSync(
  new URL('../supabase/migrations/20260916100000_workplace_identity_foundation.sql', import.meta.url),
  'utf8',
)

test('workplace identity schema is additive and separates marketplace restriction from verification', () => {
  assert.match(migration, /add column if not exists marketplace_status text not null default 'active'/)
  assert.match(migration, /check \(marketplace_status in \('active','restricted'\)\)/)
  assert.match(migration, /add column if not exists latitude double precision/)
  assert.match(migration, /add column if not exists longitude double precision/)
})

test('marketplace media is public-read by intent but write ownership is membership checked', () => {
  assert.match(migration, /'marketplace-media'/)
  assert.match(migration, /public, file_size_limit, allowed_mime_types/)
  assert.match(migration, /array\['image\/jpeg','image\/png','image\/webp'\]/)
  assert.match(migration, /is_business_operator/)
  assert.match(migration, /business_id = wm\.business_id/)
})

test('workplace media activation enforces one avatar one cover and six gallery images', () => {
  assert.match(migration, /WORKPLACE_MEDIA_GALLERY_LIMIT/)
  assert.match(migration, /kind = 'gallery'/)
  assert.match(migration, />= 6/)
  assert.match(migration, /kind in \('avatar','cover'\)/)
})

test('workplace media mutations require operator access and do not expose raw table grants', () => {
  assert.match(migration, /revoke all on table public\.workplace_media from public, anon, authenticated/)
  assert.match(migration, /prepare_workplace_media_upload/)
  assert.match(migration, /finalize_workplace_media_upload/)
  assert.match(migration, /abort_workplace_media_upload/)
  assert.match(migration, /remove_workplace_media/)
})

test('public workplace RPC whitelists profile fields and omits operator contacts', () => {
  const start = migration.indexOf('create or replace function public.get_public_workplace')
  const end = migration.indexOf('create or replace function public.get_public_workplace_open_shifts')
  assert.ok(start >= 0)
  assert.ok(end > start)
  const section = migration.slice(start, end)

  assert.match(section, /business_name text/)
  assert.match(section, /marketplace_status text/)
  assert.match(section, /avatar_path text/)
  assert.doesNotMatch(section, /contact_name|contact_phone|member_role|decision_note|evidence/)
})

test('public workplace inventory remains verified-only during Plan A', () => {
  const start = migration.indexOf('create or replace function public.get_public_workplace_open_shifts')
  const end = migration.indexOf('create or replace function public.get_business_workplace_profile')
  assert.ok(start >= 0)
  assert.ok(end > start)
  const section = migration.slice(start, end)

  assert.match(section, /b\.marketplace_status = 'active'/)
  assert.match(section, /b\.is_verified/)
  assert.match(section, /s\.status = 'open'/)
})

test('operator workplace profile mutation cannot write verification or marketplace enforcement state', () => {
  const start = migration.indexOf('create or replace function public.save_business_workplace_profile')
  assert.ok(start >= 0)
  const section = migration.slice(start)

  assert.match(section, /WORKPLACE_URL_INVALID/)
  assert.match(section, /update public\.businesses/)
  assert.doesNotMatch(section, /set\s+is_verified\s*=|set\s+marketplace_status\s*=/)
})
