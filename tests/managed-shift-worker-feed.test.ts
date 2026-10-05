import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const migration = readFileSync(
  new URL('../supabase/migrations/20261005162000_show_managed_shifts_in_worker_feed.sql', import.meta.url),
  'utf8',
)
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
const card = readFileSync(new URL('../src/components/ShiftCard.tsx', import.meta.url), 'utf8')
const browse = readFileSync(new URL('../src/components/ShiftBrowseSection.tsx', import.meta.url), 'utf8')

test('Worker feed keeps managed workplace shifts and marks them for the current user', () => {
  assert.match(migration, /is_managed_by_current_user boolean/)
  assert.match(migration, /exists \([\s\S]*public\.business_members own_business[\s\S]*own_business\.user_id = auth\.uid\(\)/)
  assert.doesNotMatch(
    migration,
    /where s\.status = 'open'[\s\S]*and not exists \([\s\S]*public\.business_members own_business/,
  )
  assert.match(browse, /isManagedByCurrentUser=\{item\.isManagedByCurrentUser\}/)
  assert.match(card, /Ca của nơi làm việc bạn/)
})

test('own workplace shift detail disables booking before the server self-booking guard', () => {
  assert.match(app, /isManagedByCurrentUser: Boolean\(item\.isManagedByCurrentUser\)/)
  assert.match(app, /bookingGuard\.reason === 'self_business'/)
  assert.match(app, /Bạn đang quản lý nơi làm việc đăng ca này nên không thể tự đặt ca\./)
  assert.match(migration, /grant execute on function public\.get_open_shifts\(\) to anon, authenticated/)
})
