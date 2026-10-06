import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const migration = readFileSync(
  new URL('../supabase/migrations/20261006085246_fix_private_rpc_storage_policies.sql', import.meta.url),
  'utf8',
)

test('marketplace Storage policies delegate private table checks to narrow definer helpers', () => {
  assert.match(migration, /create or replace function public\.can_operator_access_workplace_media_object/)
  assert.match(migration, /create or replace function public\.can_operator_access_shift_media_object/)
  assert.match(migration, /security definer/i)
  assert.match(migration, /marketplace media operator insert[\s\S]*can_operator_access_workplace_media_object\(name, true\)/)
  assert.match(migration, /marketplace shift media operator insert[\s\S]*can_operator_access_shift_media_object\(name, true\)/)
  assert.doesNotMatch(
    migration,
    /create policy "marketplace shift media operator insert"[\s\S]*from public\.shifts/i,
  )
})

test('shift image helper preserves one-time upload intent enforcement', () => {
  assert.match(migration, /p_require_upload_intent/)
  assert.match(migration, /public\.media_upload_intents i/)
  assert.match(migration, /i\.user_id = auth\.uid\(\)/)
  assert.match(migration, /i\.kind = 'shift_image'/)
  assert.match(migration, /i\.consumed_at is null/)
  assert.match(migration, /i\.expires_at > now\(\)/)
})

test('workplace helper keeps pending ownership requirement for inserts', () => {
  assert.match(migration, /p_require_pending/)
  assert.match(migration, /wm\.status = 'pending'/)
  assert.match(migration, /wm\.created_by = auth\.uid\(\)/)
})

test('account summary is a self-only definer RPC over private tables', () => {
  assert.match(migration, /create or replace function public\.get_my_account_summary\(\)/)
  assert.match(migration, /security definer/i)
  assert.match(migration, /u\.id = auth\.uid\(\)/)
  assert.match(migration, /grant execute on function public\.get_my_account_summary\(\)[\s\S]*to authenticated/i)
  assert.doesNotMatch(migration, /grant select on (public\.)?(worker_profiles|users)/i)
})
