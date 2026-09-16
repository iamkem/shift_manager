import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const migrationUrl = new URL('../supabase/migrations/20260916120000_worker_profile_v2.sql', import.meta.url)

function migrationSource() {
  return readFileSync(migrationUrl, 'utf8')
}

function section(source: string, marker: string, nextMarker?: string) {
  const start = source.indexOf(marker)
  assert.notEqual(start, -1, `missing section: ${marker}`)
  const end = nextMarker ? source.indexOf(nextMarker, start + marker.length) : -1
  return source.slice(start, end === -1 ? undefined : end)
}

test('worker profile V2 is additive and defaults school visibility off', () => {
  const migration = migrationSource()
  assert.match(migration, /add column if not exists avatar_path text/)
  assert.match(migration, /add column if not exists bio text/)
  assert.match(migration, /add column if not exists show_school boolean not null default false/)
})

test('worker media bucket is private and raster-only', () => {
  const migration = migrationSource()
  assert.match(migration, /'worker-media'/)
  assert.match(migration, /false,/)
  assert.match(migration, /array\['image\/jpeg','image\/png','image\/webp'\]/)
  assert.match(migration, /file_size_limit = excluded\.file_size_limit/)
})

test('worker avatar storage path and policies stay scoped to the authenticated worker', () => {
  const migration = migrationSource()
  const prepare = section(
    migration,
    'create or replace function public.prepare_worker_avatar_upload',
    'create or replace function public.finalize_worker_avatar_upload',
  )
  const finalize = section(
    migration,
    'create or replace function public.finalize_worker_avatar_upload',
    'create or replace function public.clear_worker_avatar',
  )

  assert.match(prepare, /workers\/.*avatar\//)
  assert.match(prepare, /auth\.uid\(\)/)
  assert.match(finalize, /storage\.objects/)
  assert.match(finalize, /bucket_id = 'worker-media'/)
  assert.match(finalize, /avatar_path = p_storage_path/)
  assert.match(migration, /bucket_id = 'worker-media'/)
  assert.match(migration, /split_part\(name, '\/', 2\) = auth\.uid\(\)::text/)
})

test('self profile RPCs expose presentation fields but cannot mutate server-owned reliability', () => {
  const migration = migrationSource()
  const read = section(
    migration,
    'create or replace function public.get_my_worker_profile',
    'create or replace function public.save_my_worker_profile',
  )
  const save = section(
    migration,
    'create or replace function public.save_my_worker_profile',
    'create or replace function public.prepare_worker_avatar_upload',
  )

  assert.match(read, /u\.display_name/)
  assert.match(read, /wp\.completed_shifts/)
  assert.match(read, /wp\.punctuality_rate/)
  assert.match(save, /p_bio text/)
  assert.match(save, /p_school text/)
  assert.match(save, /p_show_school boolean/)
  assert.match(save, /p_skills public\.job_type\[\]/)
  assert.doesNotMatch(save, /p_display_name|p_completed_shifts|p_punctuality_rate|p_avatar_path/)
})

test('normal clients never receive raw worker profile table grants after V2', () => {
  const migration = migrationSource()
  assert.match(migration, /revoke all on table public\.worker_profiles from public, anon, authenticated/)
  assert.doesNotMatch(migration, /grant select on table public\.worker_profiles to authenticated/)
  assert.doesNotMatch(migration, /grant update .*worker_profiles to authenticated/)
  assert.match(migration, /grant execute on function public\.get_my_worker_profile\(\) to authenticated/)
})
