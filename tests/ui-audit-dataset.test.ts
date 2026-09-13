import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'

const root = new URL('../', import.meta.url)
const packageJson = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
  scripts?: Record<string, string>
}

function readIfExists(path: string) {
  const url = new URL(`../${path}`, import.meta.url)
  return fs.existsSync(url) ? fs.readFileSync(url, 'utf8') : ''
}

test('UI audit commands exist and are isolated from remote Supabase', () => {
  assert.equal(packageJson.scripts?.['qa:seed'], 'node scripts/seed-ui-audit.mjs')
  assert.equal(packageJson.scripts?.['qa:dev'], 'node scripts/dev-ui-audit.mjs')

  const seedRunner = readIfExists('scripts/seed-ui-audit.mjs')
  const devRunner = readIfExists('scripts/dev-ui-audit.mjs')

  assert.ok(seedRunner.length > 0, 'seed runner must exist')
  assert.ok(devRunner.length > 0, 'dev runner must exist')

  for (const source of [seedRunner, devRunner]) {
    assert.match(source, /supabase[\s\S]*status[\s\S]*-o[\s\S]*json/i)
    assert.match(source, /QA_LOCAL_ONLY/)
    assert.match(source, /127\.0\.0\.1|localhost|::1/)
    assert.doesNotMatch(source, /https:\/\/[^'"\s]+\.supabase\.co/i)
  }

  assert.doesNotMatch(seedRunner, /--linked/)
})

test('fixture defines local QA personas and phone-gate coverage', () => {
  const fixture = readIfExists('supabase/fixtures/ui-audit.sql')
  assert.ok(fixture.length > 0, 'UI audit SQL fixture must exist')

  for (const email of [
    'qa.worker@shifthue.local',
    'qa.worker-unverified@shifthue.local',
    'qa.owner@shifthue.local',
    'qa.manager@shifthue.local',
    'qa.admin@shifthue.local',
  ]) {
    assert.match(fixture, new RegExp(email.replaceAll('.', '\\.'), 'i'))
  }

  assert.match(fixture, /auth\.users/i)
  assert.match(fixture, /auth\.identities/i)
  assert.doesNotMatch(fixture, /insert\s+into\s+auth\.identities\s*\([^)]*\bemail\b/is)
  assert.match(fixture, /ShiftHue-QA-2026!/)
  assert.match(fixture, /extensions\.crypt/i)
  assert.match(fixture, /phone_confirmed_at/i)
  assert.match(fixture, /qa\.worker-unverified@shifthue\.local[\s\S]*?null/i)
})

test('fixture normalizes nullable auth token fields for local QA personas', () => {
  const fixture = readIfExists('supabase/fixtures/ui-audit.sql')

  for (const field of [
    'confirmation_token',
    'recovery_token',
    'email_change_token_new',
    'email_change',
  ]) {
    assert.match(fixture, new RegExp(`${field}\\s*=\\s*coalesce\\(${field},\\s*''\\)`, 'i'))
  }
})

test('fixture includes a multi-worker roster case with natural Vietnamese sample copy', () => {
  const fixture = readIfExists('supabase/fixtures/ui-audit.sql')

  assert.match(fixture, /Ca test danh sách nhiều người/)
  assert.match(fixture, /qa\.roster-two@shifthue\.local/)
  assert.match(fixture, /qa\.roster-three@shifthue\.local/)
  assert.doesNotMatch(fixture, /Hỗ trợ check-in sự kiện ngày mai|cửa sổ check-in|Ca đã check-in|Ca có worker hủy sát giờ/i)
})

test('fixture keeps Worker feed populated even while QA Owner stays signed in', () => {
  const fixture = readIfExists('supabase/fixtures/ui-audit.sql')

  assert.match(fixture, /Quán Mộc Phú Hội/)
  assert.doesNotMatch(fixture, /QA · Quán Mộc Phú Hội/)
  assert.match(fixture, /b1000000-0000-4000-8000-000000000006/)
  assert.match(fixture, /'e1000000-0000-4000-8000-000000000006'::uuid, 'owner'/)

  for (const jobType of ['service', 'kitchen_support', 'event_setup', 'event_staff']) {
    assert.match(
      fixture,
      new RegExp(`b1000000-0000-4000-8000-000000000006[\\s\\S]*?'${jobType}'[\\s\\S]*?'open'`, 'i'),
    )
  }
})

test('fixture covers the UI audit marketplace and trust lifecycle states', () => {
  const fixture = readIfExists('supabase/fixtures/ui-audit.sql')

  for (const state of ['verified', 'pending', 'needs_info', 'under_review', 'revoked']) {
    assert.match(fixture, new RegExp(`'${state}'`, 'i'))
  }
  for (const state of ['draft', 'open', 'filled', 'in_progress', 'completed', 'cancelled']) {
    assert.match(fixture, new RegExp(`'${state}'`, 'i'))
  }
  for (const state of ['booked', 'confirmed', 'checked_in', 'completed', 'cancelled', 'no_show']) {
    assert.match(fixture, new RegExp(`'${state}'`, 'i'))
  }

  assert.match(fixture, /is_late_cancellation[\s\S]*true/i)
  assert.match(fixture, /deposit_request/i)
  assert.match(fixture, /'good'/i)
  assert.match(fixture, /'okay'/i)
  assert.match(fixture, /'problem'/i)
  assert.match(fixture, /'expired'/i)
  assert.match(fixture, /'owner'/i)
  assert.match(fixture, /'manager'/i)
  assert.match(fixture, /business_exists/i)
  assert.match(fixture, /contact_identity/i)
  assert.match(fixture, /representation_right/i)
  assert.match(fixture, /location_exists/i)
  assert.match(fixture, /'open'/i)
  assert.match(fixture, /'resolved'/i)
  assert.doesNotMatch(fixture, /set\s+current_submission_id\s*=\s*case\s+id/i)
})

test('QA runners execute only the local fixture and local Vite environment', () => {
  const seedRunner = readIfExists('scripts/seed-ui-audit.mjs')
  const devRunner = readIfExists('scripts/dev-ui-audit.mjs')

  assert.match(seedRunner, /supabase\/fixtures\/ui-audit\.sql/)
  assert.match(seedRunner, /com\.supabase\.cli\.project/)
  assert.match(seedRunner, /spawnSync\([\s\S]*?['"]docker['"]/)
  assert.match(seedRunner, /['"]exec['"][\s\S]*?['"]psql['"]/)
  assert.match(seedRunner, /ON_ERROR_STOP=1/)
  assert.match(devRunner, /VITE_SUPABASE_URL/)
  assert.match(devRunner, /VITE_SUPABASE_ANON_KEY/)
  assert.match(devRunner, /PUBLISHABLE_KEY/)
  assert.match(devRunner, /spawn\(['"]vite['"]/)
  assert.doesNotMatch(devRunner, /writeFile|appendFile/)
  assert.doesNotMatch(devRunner, /['"`]\.env(?:['"`/]|$)/)
})
