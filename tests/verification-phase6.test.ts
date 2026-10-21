import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const release=readFileSync(new URL('../scripts/verify-release-readiness.mjs',import.meta.url),'utf8')
const publicSmoke=readFileSync(new URL('../scripts/verify-production-public.mjs',import.meta.url),'utf8')
const workflow=readFileSync(new URL('../.github/workflows/quality-gates.yml',import.meta.url),'utf8')
const docs=readFileSync(new URL('../docs/runbooks/release-readiness-phase6.md',import.meta.url),'utf8')
const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'))

test('release gate runs local tests/typecheck/build and requires Phase 5 cleanup evidence',()=>{
  assert.equal(pkg.scripts['verify:release'],'node scripts/verify-release-readiness.mjs')
  assert.equal(pkg.scripts['verify:production:public'],'node scripts/verify-production-public.mjs')
  for(const value of [
    "'Automated tests'","'TypeScript'","'Production build'",
    "'Phase 5 local UI and cleanup evidence'","assert.equal(qa.cleanup,'VERIFIED')",
    "assert.equal(qa.status,'UI_PASS')","assert.equal(qa.phase,'PHASE_5')",
    "candidateSha256","productionReleaseStatus:'HOLD'"
  ])assert.ok(release.includes(value),'Missing release preflight check '+value)
  assert.match(release,/command\('git',\['diff','--check'\]/)
  assert.match(release,/git\('status','--porcelain=v1'/)
})

test('release manifest preserves the first changed file from git porcelain output',()=>{
  // Porcelain starts with two status columns; a leading space is meaningful.
  const status=' M src/App.tsx\n M tests/analytics.test.ts\n'
  const names=status.trimEnd().split('\n').filter(Boolean).map(line=>line.slice(3))
  assert.deepEqual(names,['src/App.tsx','tests/analytics.test.ts'])
  assert.match(release,/return result\.stdout\.trimEnd\(\)/)
  assert.doesNotMatch(release,/return result\.stdout\.trim\(\)/)
})

test('CI workflow cannot deploy or access production secrets',()=>{
  assert.match(workflow,/permissions:\s*\n\s*contents: read/)
  assert.match(workflow,/uses: actions\/checkout@[0-9a-f]{40}/)
  assert.match(workflow,/uses: actions\/setup-node@[0-9a-f]{40}/)
  assert.match(workflow,/persist-credentials: false/)
  assert.match(workflow,/node-version: '24'/)
  assert.match(workflow,/yarn install --frozen-lockfile/)
  for(const task of ['yarn test','yarn typecheck','yarn build','yarn verify:release --ci'])
    assert.ok(workflow.includes('run: '+task),'Missing CI step '+task)
  assert.doesNotMatch(workflow,/\$\{\{\s*secrets\./)
  assert.doesNotMatch(workflow,/^\s*run:.*(?:vercel|supabase\s+db|verify:phase[345])/m)
  assert.ok(release.includes("if(ci){"),'Missing CI-safe static-only mode')
})

test('public production smoke uses bounded anonymous GETs, same origin redirects and no write operations',()=>{
  for(const path of ["const paths=['/','/account','/manifest.webmanifest']","redirect:'manual'","next.origin,origin","PUBLIC_HTTP_PASS","production-public-latest.json"])
    assert.ok(publicSmoke.includes(path),'Missing public smoke restriction: '+path)
  assert.match(publicSmoke,/maxBytes=1024\*1024/)
  assert.match(publicSmoke,/AbortSignal\.timeout\(10000\)/)
  assert.doesNotMatch(publicSmoke,/\bPOST\b|\bDELETE\b|\bPATCH\b|authorization:/i)
  assert.match(docs,/Vercel.*403/)
  assert.match(docs,/HOLD/)
})
