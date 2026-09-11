import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'

const migrationPath = new URL(
  '../supabase/migrations/20260909104000_business_verification_core.sql',
  import.meta.url,
)

function readMigration() {
  return fs.readFileSync(migrationPath, 'utf8')
}

test('business verification migration creates all persistence tables', () => {
  const sql = readMigration()
  for (const table of [
    'business_verification_cases',
    'business_verification_submissions',
    'business_verification_evidence',
    'business_verification_submission_evidence',
    'business_verification_checks',
    'business_verification_flags',
    'business_verification_events',
  ]) {
    assert.match(sql, new RegExp(`create table public\\.${table}\\b`, 'i'))
    assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security`, 'i'))
  }
})

test('verification evidence bucket is private and limited to approved file types', () => {
  const sql = readMigration()
  assert.match(sql, /'business-verification'[\s\S]*false[\s\S]*10485760/i)
  assert.match(sql, /application\/pdf/i)
  assert.match(sql, /image\/jpeg/i)
  assert.match(sql, /image\/png/i)
})

test('storage access is owner scoped through exact prepared evidence paths', () => {
  const sql = readMigration()
  assert.match(sql, /create or replace function public\.can_owner_access_verification_storage_object/i)
  assert.match(sql, /e\.storage_path\s*=\s*p_storage_path/i)
  assert.match(sql, /bm\.member_role\s*=\s*'owner'/i)
  assert.match(sql, /e\.uploaded_by\s*=\s*auth\.uid\(\)/i)
  assert.match(sql, /not exists[\s\S]*business_verification_submission_evidence/i)
})

test('verification tables are not directly granted to normal clients', () => {
  const sql = readMigration()
  assert.match(sql, /revoke all on table public\.business_verification_cases from public, anon, authenticated/i)
  assert.match(sql, /revoke all on table public\.business_verification_submissions from public, anon, authenticated/i)
  assert.match(sql, /revoke all on table public\.business_verification_evidence from public, anon, authenticated/i)
})
