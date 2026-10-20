import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const runner=readFileSync(new URL('../scripts/verify-browser-business-e2e.mjs',import.meta.url),'utf8')
const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'))
const ci=readFileSync(new URL('../.github/workflows/quality-gates.yml',import.meta.url),'utf8')

test('Phase 5 extends earlier local phases without changing their commands',()=>{
  assert.equal(pkg.scripts['verify:phase5'],'node scripts/verify-browser-business-e2e.mjs --phase5')
  assert.equal(pkg.scripts['verify:phase4'],'node scripts/verify-browser-business-e2e.mjs --phase4')
  assert.match(runner,/const phase5 = process\.argv\.includes\('--phase5'\)/)
  assert.match(runner,/const phase4 = phase5 \|\| process\.argv\.includes\('--phase4'\)/)
  assert.match(runner,/if\(phase5\)await phase5Scenario\(anon\)/)
  assert.match(runner,/phase5-e2e-latest\.json/)
})

test('Phase 5 race verifies real distinct Worker accounts and only a single booked slot',()=>{
  const start=runner.indexOf('async function phase5Scenario(')
  const end=runner.indexOf('async function scenario(){',start)
  assert.ok(start>=0&&end>start)
  const suite=runner.slice(start,end)
  assert.match(suite,/for\(let i=0;i<raceEmails\.length;i\+\+\)/)
  assert.match(suite,/Promise\.all\(racers\.map\(x=>x\.rpc\('book_shift'/)
  assert.match(suite,/assert\.equal\(successes\.length,1/)
  assert.match(suite,/assert\.equal\(rejected\.length,1/)
  assert.match(suite,/SHIFT_FULL\|SHIFT_UNAVAILABLE/)
  assert.match(suite,/No-show before 30m grace unexpectedly accepted/)
  assert.match(suite,/REPORT_ALREADY_SUBMITTED/)
  assert.match(suite,/Emulation\.setDeviceMetricsOverride/)
  assert.match(suite,/scrollWidth<=dimensions\.viewportWidth\+2/)
})

test('Phase 5 cleanup includes both race accounts and reports via constrained cascade',()=>{
  assert.match(runner,/raceEmails\.map\(safeSql\)/)
  assert.match(runner,/delete from auth\.users where email in \(\$\{accounts\}\)/)
  assert.match(runner,/delete from public\.businesses where name=/)
  assert.match(runner,/Extra QA lifecycle shift remains/)
  assert.match(runner,/cleanup:cleanupOk\?'VERIFIED':'FAILED'/)
  assert.doesNotMatch(runner,/supabase\s+db\s+reset|truncate\s+table/i)
})

test('CI is static-only without production secrets, database mutation or deployment',()=>{
  for(const line of ['pull_request:','branches: [master, main]','contents: read','node-version: \'24\'',
    'yarn install --frozen-lockfile','run: yarn test','run: yarn typecheck','run: yarn build']) {
    assert.ok(ci.includes(line),'Missing CI quality/safety setting: '+line)
  }
  assert.doesNotMatch(ci,/^\s*run:\s*(?:npm run verify:phase[345]|supabase|vercel)/m)
  assert.doesNotMatch(ci,/^\s*(?:secrets:|environment:|deploy:)/m)
})
