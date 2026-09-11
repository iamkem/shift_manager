import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'

const sql = fs.readFileSync(
  new URL('../supabase/migrations/20260909112000_verification_cleanup_scheduler.sql', import.meta.url),
  'utf8',
)

test('cleanup scheduler enables cron and pg_net without embedding credentials', () => {
  assert.match(sql, /create extension if not exists pg_cron/i)
  assert.match(sql, /create extension if not exists pg_net/i)
  assert.match(sql, /cleanup-business-verification-evidence/i)
  assert.match(sql, /vault\.decrypted_secrets/i)
  assert.match(sql, /cleanup_cron_secret/i)
  assert.match(sql, /cleanup_scheduler_authorization/i)
  assert.doesNotMatch(sql, /eyJ[a-zA-Z0-9_-]{20,}/)
})

test('cleanup scheduler runs daily and uses POST with both required headers', () => {
  assert.match(sql, /cron\.schedule/i)
  assert.match(sql, /0 19 \* \* \*/)
  assert.match(sql, /net\.http_post/i)
  assert.match(sql, /authorization/i)
  assert.match(sql, /x-cleanup-secret/i)
})

test('cleanup scheduler is disabled by the follow-up guard until Vault is configured', () => {
  const guardSql = fs.readFileSync(
    new URL('../supabase/migrations/20260909113000_verification_cleanup_scheduler_guard.sql', import.meta.url),
    'utf8',
  )

  assert.match(guardSql, /cron\.alter_job/i)
  assert.match(guardSql, /active\s*=>\s*false/i)
})

test('cleanup scheduler allows enough time for storage deletion on a cold invocation', () => {
  const timeoutSql = fs.readFileSync(
    new URL('../supabase/migrations/20260909114000_verification_cleanup_scheduler_timeout.sql', import.meta.url),
    'utf8',
  )

  assert.match(timeoutSql, /cron\.alter_job/i)
  assert.match(timeoutSql, /timeout_milliseconds\s*:=\s*20000/i)
  assert.match(timeoutSql, /cleanup-business-verification-evidence/i)
})
