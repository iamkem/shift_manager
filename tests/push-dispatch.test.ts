import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const migration = await readFile(
  new URL('../supabase/migrations/20260914184000_push_dispatch.sql', import.meta.url),
  'utf8',
)
const edge = await readFile(
  new URL('../supabase/functions/dispatch-web-push/index.ts', import.meta.url),
  'utf8',
)
const config = await readFile(new URL('../supabase/config.toml', import.meta.url), 'utf8')
const pushLib = await readFile(new URL('../src/lib/pushNotifications.ts', import.meta.url), 'utf8')
const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8')

test('push outbox is private, per device, and only important new notifications fan out', () => {
  assert.match(migration, /create table public\.push_jobs/i)
  assert.match(migration, /unique\s*\(notification_id,\s*subscription_id\)/i)
  assert.match(migration, /status\s+text\s+not null default 'pending'/i)
  assert.match(migration, /alter table public\.push_jobs enable row level security/i)
  assert.match(migration, /revoke all on table public\.push_jobs from anon, authenticated/i)
  assert.match(migration, /create or replace function public\.create_user_notification/i)
  assert.match(migration, /p_push_expires_at timestamptz default null/i)
  assert.match(migration, /v_created/i)
  assert.match(migration, /p_importance\s*=\s*'important'/i)
  assert.match(migration, /ps\.disabled_at is null/i)
  assert.match(migration, /ps\.expiration_time is null or ps\.expiration_time > now\(\)/i)
  assert.match(migration, /on conflict \(notification_id, subscription_id\) do nothing/i)
})

test('subscription rebind and disable cancel queued delivery for the old endpoint owner', () => {
  assert.match(migration, /create or replace function public\.register_push_subscription/i)
  assert.match(migration, /for update/i)
  assert.match(migration, /v_existing_user_id[\s\S]*is distinct from auth\.uid\(\)/i)
  assert.match(migration, /subscription_id\s*=\s*v_subscription_id[\s\S]*status in \('pending', 'retry'\)/i)
  assert.match(migration, /create or replace function public\.disable_push_subscription/i)
  assert.match(migration, /disabled_at\s*=\s*coalesce\(disabled_at, now\(\)\)/i)
})

test('dispatcher claim uses retry-safe locking, leases rows, and excludes dead subscriptions', () => {
  assert.match(migration, /create or replace function public\.claim_due_push_jobs/i)
  assert.match(migration, /for update of pj skip locked/i)
  assert.match(migration, /next_attempt_at\s*=\s*now\(\) \+ interval '2 minutes'/i)
  assert.match(migration, /attempt_count\s*=\s*pj\.attempt_count \+ 1/i)
  assert.match(migration, /expires_at\s*<=\s*now\(\)[\s\S]*status\s*=\s*'cancelled'/i)
  assert.match(migration, /ps\.disabled_at is null/i)
  assert.match(migration, /ps\.user_id\s*=\s*n\.user_id/i)
  assert.match(migration, /grant execute on function public\.claim_due_push_jobs\(integer\) to service_role/i)
  assert.doesNotMatch(migration, /grant execute on function public\.claim_due_push_jobs\(integer\) to authenticated/i)
})

test('push result recording applies bounded backoff and retires gone endpoints', () => {
  assert.match(migration, /create or replace function public\.record_push_job_result/i)
  assert.match(migration, /p_outcome not in \('sent', 'gone', 'transient', 'permanent'\)/i)
  assert.match(migration, /least\(500/i)
  assert.match(migration, /interval '1 minute'/i)
  assert.match(migration, /interval '5 minutes'/i)
  assert.match(migration, /interval '15 minutes'/i)
  assert.match(migration, /interval '60 minutes'/i)
  assert.match(migration, /p_outcome = 'gone'[\s\S]*disabled_at/i)
  assert.match(migration, /p_outcome = 'permanent'[\s\S]*status\s*=\s*'failed'/i)
  assert.match(migration, /grant execute on function public\.record_push_job_result\(uuid, text, text\) to service_role/i)
})

test('pg_net fast path and cron recovery are SQL managed and secret guarded', () => {
  assert.match(migration, /create extension if not exists pg_net/i)
  assert.match(migration, /create extension if not exists pg_cron/i)
  assert.match(migration, /push_dispatch_secret/i)
  assert.match(migration, /vault\.decrypted_secrets/i)
  assert.match(migration, /net\.http_post/i)
  assert.match(migration, /https:\/\/svzywsimibnedhamyhaq\.supabase\.co\/functions\/v1\/dispatch-web-push/i)
  assert.match(migration, /x-push-dispatch-secret/i)
  assert.match(migration, /create trigger enqueue_push_dispatch/i)
  assert.match(migration, /dispatch-pending-web-push/i)
  assert.match(migration, /'\* \* \* \* \*'/i)
})

test('edge dispatcher uses pinned web-push and only privacy-safe notification payload fields', () => {
  assert.match(edge, /npm:@supabase\/supabase-js@2/)
  assert.match(edge, /npm:web-push@3\.6\.7/)
  assert.match(edge, /Deno\.env\.get\(['"]VAPID_PUBLIC_KEY['"]\)/)
  assert.match(edge, /Deno\.env\.get\(['"]VAPID_PRIVATE_KEY['"]\)/)
  assert.match(edge, /Deno\.env\.get\(['"]VAPID_SUBJECT['"]\)/)
  assert.match(edge, /Deno\.env\.get\(['"]PUSH_DISPATCH_SECRET['"]\)/)
  assert.match(edge, /x-push-dispatch-secret/i)
  assert.match(edge, /claim_due_push_jobs/)
  assert.match(edge, /record_push_job_result/)
  assert.match(edge, /notificationId:\s*row\.notification_id/)
  assert.match(edge, /title:\s*row\.title/)
  assert.match(edge, /body:\s*row\.body/)
  assert.match(edge, /actionUrl:\s*row\.action_url/)
  assert.match(edge, /statusCode === 404 \|\| statusCode === 410/)
  assert.match(edge, /statusCode === 429 \|\| statusCode >= 500/)
  assert.doesNotMatch(`${pushLib}\n${app}`, /VAPID_PRIVATE_KEY|PUSH_DISPATCH_SECRET|SUPABASE_SERVICE_ROLE_KEY/)
})

test('dispatcher endpoint disables JWT verification but still requires its custom secret', () => {
  assert.match(config, /\[functions\.dispatch-web-push\][\s\S]*verify_jwt\s*=\s*false/i)
  assert.match(edge, /suppliedSecret[\s\S]*expectedSecret[\s\S]*401/i)
})
