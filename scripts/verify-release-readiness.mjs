// Release readiness gate: read-only repository checks, optional local tests,
// and a report in ignored .verification-results/. No git writes/push/deploy.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root=resolve(import.meta.dirname,'..')
const ci=process.argv.includes('--ci')
if (process.argv.slice(2).some(a=>a!=='--ci')) {
  console.error('Usage: node scripts/verify-release-readiness.mjs [--ci]')
  process.exit(2)
}
const required=[
  'AGENTS.md',
  '.agents/skills/verify-shifthue/SKILL.md',
  '.agents/skills/verify-shifthue/features/verification-phase5.md',
  '.github/workflows/quality-gates.yml',
  'scripts/verify-business-activation.mjs',
  'scripts/verify-browser-business-e2e.mjs',
  'scripts/verify-production-public.mjs',
  'tests/verification-phase3.test.ts',
  'tests/verification-phase4.test.ts',
  'tests/verification-phase5.test.ts',
  'tests/business-activation-flow.test.ts',
  'yarn.lock',
  'vercel.json',
]
function command(executable,args,timeout=150000){
  return spawnSync(executable,args,{
    cwd:root,encoding:'utf8',maxBuffer:4*1024*1024,timeout,
    shell:process.platform==='win32'&&executable==='npm'
  })
}
function git(...args){
  const result=command('git',args,20000)
  if(result.error||result.status!==0)throw new Error('Git inspection failed: '+args[0])
  // Preserve leading spaces in porcelain status (e.g. ' M path').
  // trim() corrupts the first path and excludes it from the release fingerprint.
  return result.stdout.trimEnd()
}
const checks=[]
function check(name,fn){
  try {
    const detail=fn()
    checks.push({name,status:'PASS',detail:String(detail||'OK')})
    console.log('PASS',name)
    return true
  }catch(error){
    checks.push({name,status:'FAIL',detail:error.message})
    console.error('FAIL',name+':',error.message)
    return false
  }
}
function hashFile(path){return createHash('sha256').update(readFileSync(join(root,path))).digest('hex')}
let revision='UNKNOWN'
check('Git HEAD',()=>{
  revision=git('rev-parse','HEAD')
  assert.match(revision,/^[0-9a-f]{40}$/)
  return revision.slice(0,12)
})
check('Required release artifacts',()=>{
  const missing=required.filter(p=>!existsSync(join(root,p)))
  assert.equal(missing.length,0,'Missing: '+missing.join(', '))
  return required.length+' present'
})
check('Diff whitespace',()=>{
  const r=command('git',['diff','--check'],20000)
  assert.equal(r.status,0,'Unstaged diff whitespace errors')
  const staged=command('git',['diff','--cached','--check'],20000)
  assert.equal(staged.status,0,'Staged diff whitespace errors')
})
check('Environment and evidence ignored by Git',()=>{
  for (const path of ['.env','.verification-results/phase5-e2e-latest.json']) {
    const ignored=command('git',['check-ignore','-q',path],20000)
    assert.equal(ignored.status,0,'Unprotected path: '+path)
    const tracked=command('git',['ls-files','--error-unmatch','--',path],20000)
    assert.notEqual(tracked.status,0,'Sensitive path tracked in Git: '+path)
  }
})
check('No tracked local environment secrets or QA evidence',()=>{
  const tracked=git('ls-files').split('\n').filter(Boolean)
  const trackedSensitive=tracked.filter(p=>/^(?:\.env(?:\..+)?|\.verification-results\/|\.vercel\/)/.test(p) && !['.env.example','.env.sample'].includes(p))
  assert.equal(trackedSensitive.length,0,'Tracked sensitive file detected')
  const changed=git('status','--porcelain=v1','--untracked-files=all')
    .split('\n').filter(Boolean).map(line=>line.slice(3))
  const forbidden=changed.filter(p=>/(^|\/)(?:\.env(?:\..*)?|\.verification-results|node_modules|dist|\.vercel)(\/|$)/.test(p))
  assert.equal(forbidden.length,0,'Unsafe candidate path present')
  return changed.length+' working tree candidates; '+tracked.length+' tracked files checked'
})
check('Workflow is read-only static CI',()=>{
  const workflow=readFileSync(join(root,'.github/workflows/quality-gates.yml'),'utf8')
  for(const pattern of ['pull_request:','contents: read','yarn install --frozen-lockfile','run: yarn test','run: yarn typecheck','run: yarn build']){
    assert.ok(workflow.includes(pattern),'Missing CI policy: '+pattern)
  }
  assert.ok(!/\$\{\{\s*secrets\./.test(workflow),'Secrets must not be used by static CI')
  assert.match(workflow,/persist-credentials: false/,'Checkout credentials should not persist')
  assert.match(workflow,/uses: actions\/checkout@[0-9a-f]{40}/,'Checkout must be pinned')
  assert.match(workflow,/uses: actions\/setup-node@[0-9a-f]{40}/,'Setup Node must be pinned')
  assert.ok(!/^\s*run:\s*.*(?:deploy|supabase\s+db|verify:phase[345])/m.test(workflow),'Mutating CI step')
  return 'Static checks only; no secrets/deployment'
})
check('Yarn lockfile and Node supported',()=>{
  const pkg=JSON.parse(readFileSync(join(root,'package.json'),'utf8'))
  assert.ok(pkg.engines.node.includes('20.19'),'Node engine unexpectedly changed')
  for(const key of ['test','typecheck','build','verify:phase5'])assert.ok(pkg.scripts[key],'Missing '+key)
  return 'Node >=20.19 + frozen Yarn lockfile'
})
let snapshot=null
check('Release candidate SHA-256 manifest',()=>{
  const changed=git('status','--porcelain=v1','--untracked-files=all').split('\n')
    .filter(Boolean).map(l=>l.slice(3)).filter(p=>existsSync(join(root,p)))
  const files=[...new Set([...required,...changed])].sort()
  const entries=files.map(path=>({path,sha256:hashFile(path)}))
  snapshot=createHash('sha256').update(JSON.stringify(entries)).digest('hex')
  return entries.length+' files; snapshot='+snapshot.slice(0,16)
})
if(ci){
  console.log('CI STATIC POLICY:',checks.every(c=>c.status==='PASS')?'PASS':'FAIL')
  process.exitCode=checks.every(c=>c.status==='PASS')?0:1
}else{
  for(const [label,args] of [
    ['Automated tests',['test']],
    ['TypeScript',['run','typecheck']],
    ['Production build',['run','build']],
  ]){
    check(label,()=>{
      const r=command('npm',args)
      if(r.error||r.status!==0)throw new Error('Exit '+(r.status??'unknown')+': '+(r.stderr||r.stdout||'').slice(-1400))
      return 'Exit 0'
    })
  }
  let qa=null
  check('Phase 5 local UI and cleanup evidence',()=>{
    const path=join(root,'.verification-results/phase5-e2e-latest.json')
    assert.ok(existsSync(path),'Missing local E2E report')
    qa=JSON.parse(readFileSync(path,'utf8'))
    assert.equal(qa.status,'UI_PASS')
    assert.equal(qa.cleanup,'VERIFIED')
    assert.equal(qa.phase,'PHASE_5')
    assert.ok(qa.steps?.length>=49,'Insufficient E2E steps')
    assert.equal(qa.commit,revision.slice(0,7),'E2E evidence from a different HEAD')
    const age=Date.now()-new Date(qa.timestamp).getTime()
    assert.ok(Number.isFinite(age)&&age>=0&&age<24*3600_000,'E2E evidence stale (>24 hours)')
    return qa.steps.length+' local UI/RPC steps; cleanup verified; same HEAD'
  })
  const dirty=git('status','--porcelain=v1','--untracked-files=all').length>0
  const localPass=checks.every(c=>c.status==='PASS')
  const report={
    generatedAt:new Date().toISOString(),
    revision,
    dirtyWorkingTree:dirty,
    candidateSha256:snapshot,
    localStatus:localPass?'PASS':'FAIL',
    productionReleaseStatus:'HOLD',
    blockers:[
      ...(dirty?['Release candidate not committed; CI/deployment cannot verify this exact snapshot']:[]),
      'GitHub Actions not yet run/verified for this candidate',
      'Verify the current Vercel production SHA against live deployment metadata; this candidate has not been deployed and cannot yet be matched to production',
      'Public production smoke must be independently checked; local E2E is not production',
      'Required branch protection or Vercel Deployment Checks not yet verified'
    ],
    checks,
    localE2e:{status:qa?.status??'NOT_VERIFIED',steps:qa?.steps?.length??0,cleanup:qa?.cleanup??'NOT_VERIFIED'},
    note:'A passing local gate is not permission to push, deploy, migrate or use production data.'
  }
  const resultDir=join(root,'.verification-results')
  mkdirSync(resultDir,{recursive:true})
  writeFileSync(join(resultDir,'release-readiness-latest.json'),JSON.stringify(report,null,2)+'\n')
  console.log('\nLOCAL READINESS:',report.localStatus)
  console.log('PRODUCTION RELEASE:',report.productionReleaseStatus)
  console.log('Candidate fingerprint SHA-256:',report.candidateSha256?.slice(0,16))
  console.log('Report: .verification-results/release-readiness-latest.json')
  process.exitCode=localPass?0:1
}
