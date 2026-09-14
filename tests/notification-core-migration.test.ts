import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const migration = await readFile(
  new URL('../supabase/migrations/20260914181000_notification_core.sql', import.meta.url),
  'utf8',
)

test('notification core is recipient-owned and RPC-only', () => {
  assert.match(migration, /create table public\.notifications/i)
  assert.match(migration, /unique\s*\(user_id,\s*dedupe_key\)/i)
  assert.match(migration, /alter table public\.notifications enable row level security/i)
  assert.match(migration, /revoke all on table public\.notifications from anon, authenticated/i)
  assert.match(migration, /create or replace function public\.get_my_notifications/i)
  assert.match(migration, /auth\.uid\(\)/i)
  assert.doesNotMatch(migration, /get_my_notifications\s*\(\s*p_user_id/i)
})

test('normal clients cannot invoke the internal create helper', () => {
  assert.match(migration, /create or replace function public\.create_user_notification/i)
  assert.match(
    migration,
    /revoke all on function public\.create_user_notification[\s\S]*from public, anon, authenticated/i,
  )
  assert.match(migration, /action_url[\s\S]*(left\(|like|substring|~)/i)
})

test('notification reads and updates stay scoped to auth uid', () => {
  assert.match(migration, /create or replace function public\.get_my_unread_notification_count/i)
  assert.match(migration, /create or replace function public\.mark_notification_read/i)
  assert.match(migration, /create or replace function public\.mark_all_notifications_read/i)
  assert.match(migration, /where\s+user_id\s*=\s*auth\.uid\(\)/i)
  assert.match(migration, /id\s*=\s*p_notification_id[\s\S]*user_id\s*=\s*auth\.uid\(\)/i)
  assert.match(migration, /grant execute on function public\.get_my_notifications[\s\S]*to authenticated/i)
  assert.match(migration, /grant execute on function public\.mark_notification_read[\s\S]*to authenticated/i)
})

test('notification history uses bounded keyset pagination', () => {
  assert.match(migration, /least\(greatest\(coalesce\(p_limit,\s*50\),\s*1\),\s*100\)/i)
  assert.match(migration, /p_before is null or n\.created_at < p_before/i)
  assert.match(migration, /order by n\.created_at desc, n\.id desc/i)
})
