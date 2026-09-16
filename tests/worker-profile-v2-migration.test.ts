import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const migrationUrl = new URL('../supabase/migrations/20260916120000_worker_profile_v2.sql', import.meta.url)
const rosterHotfixUrl = new URL('../supabase/migrations/20260916122000_fix_worker_roster_media_grant.sql', import.meta.url)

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

test('business worker profile validates operator membership and never reads auth contacts', () => {
  const migration = migrationSource()
  const profile = section(
    migration,
    'create or replace function public.get_worker_profile_for_business',
    'create or replace function public.can_business_read_worker_media',
  )

  assert.match(profile, /bm\.member_role in \('owner', 'manager'\)/)
  assert.match(profile, /v_has_relationship/)
  assert.match(profile, /wp\.show_school/)
  assert.doesNotMatch(profile, /auth\.users|email|phone/)
})

test('relationship history and recent signals are scoped to the requested managed workplace', () => {
  const migration = migrationSource()
  const profile = section(
    migration,
    'create or replace function public.get_worker_profile_for_business',
    'create or replace function public.can_business_read_worker_media',
  )

  assert.match(profile, /s\.business_id = p_business_id/)
  assert.match(profile, /recent_late[\s\S]*s_late\.business_id = p_business_id/)
  assert.match(profile, /recent_no_show[\s\S]*s_no_show\.business_id = p_business_id/)
  assert.match(profile, /limit 10/)
  assert.doesNotMatch(profile, /jsonb_agg\([^)]*business_id/)
})

test('business roster exposes avatar path and grants media access only for workers on the authorized shift', () => {
  const migration = migrationSource()
  const roster = section(
    migration,
    'create function public.get_business_shift_roster',
    'create or replace function public.get_worker_profile_for_business',
  )

  assert.match(roster, /worker_avatar_path text/)
  assert.match(roster, /bm\.member_role in \('owner', 'manager'\)/)
  assert.match(roster, /insert into public\.worker_media_access_grants/)
  assert.match(roster, /where sb\.shift_id = p_shift_id/)
  assert.match(roster, /now\(\) \+ interval '15 minutes'/)
  assert.match(roster, /wp\.avatar_path/)
})

test('worker roster media grant hotfix avoids output-column ambiguity in PL/pgSQL', () => {
  const hotfix = readFileSync(rosterHotfixUrl, 'utf8')
  assert.match(hotfix, /create or replace function public\.get_business_shift_roster/)
  assert.match(hotfix, /on conflict on constraint worker_media_access_grants_pkey/)
  assert.doesNotMatch(hotfix, /on conflict \(viewer_id, worker_id\)/)
})

test('private worker avatar reads are path-specific and never become a business-wide worker directory', () => {
  const migration = migrationSource()
  const profile = section(
    migration,
    'create or replace function public.get_worker_profile_for_business',
    'create or replace function public.can_business_read_worker_media',
  )
  const helper = section(
    migration,
    'create or replace function public.can_business_read_worker_media',
    'drop policy if exists "worker_media_select_own"',
  )

  assert.match(migration, /create table public\.worker_media_access_grants/)
  assert.match(migration, /primary key \(viewer_id, worker_id\)/)
  assert.match(migration, /revoke all on table public\.worker_media_access_grants from public, anon, authenticated/)
  assert.match(profile, /insert into public\.worker_media_access_grants/)
  assert.match(profile, /interval '15 minutes'/)
  assert.match(helper, /g\.viewer_id = auth\.uid\(\)/)
  assert.match(helper, /g\.worker_id = p_worker_id/)
  assert.match(helper, /g\.expires_at > now\(\)/)
  assert.match(helper, /member_role in \('owner', 'manager'\)/)
  assert.match(migration, /can_business_read_worker_media\(split_part\(name, '\/', 2\)::uuid\)/)
  assert.doesNotMatch(migration, /worker_media_select_anon|to anon[\s\S]*worker-media/)
})
