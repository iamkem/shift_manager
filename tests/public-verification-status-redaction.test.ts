import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const migration = readFileSync(
  new URL('../supabase/migrations/20261006110327_public_verification_status_redaction.sql', import.meta.url),
  'utf8',
)

test('public shift feed redacts internal verification workflow states', () => {
  assert.match(migration, /create or replace function public\.get_open_shifts\(\)/)
  assert.match(migration, /when vc\.status = 'verified' then 'verified'/)
  assert.match(migration, /when vc\.status in \('pending','under_review','needs_info'\) then 'pending'/)
  assert.match(migration, /else null/)
})

test('public workplace and workplace shifts expose only normalized trust status', () => {
  assert.match(migration, /create or replace function public\.get_public_workplace\(p_business_id uuid\)/)
  assert.match(migration, /create or replace function public\.get_public_workplace_open_shifts\(p_business_id uuid\)/)
  const rawStatusSelects = migration.match(/\n\s*vc\.status,\n/g) ?? []
  assert.equal(rawStatusSelects.length, 0)
})

test('public RPC execute grants remain limited to anon and authenticated', () => {
  assert.match(migration, /grant execute on function public\.get_open_shifts\(\)[\s\S]*to anon, authenticated/)
  assert.match(migration, /grant execute on function public\.get_public_workplace\(uuid\)[\s\S]*to anon, authenticated/)
  assert.match(migration, /grant execute on function public\.get_public_workplace_open_shifts\(uuid\)[\s\S]*to anon, authenticated/)
})
