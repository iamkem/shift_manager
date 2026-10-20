// LOCAL-ONLY browser smoke with Edge CDP. No external automation dependency.
// Run: npm run verify:business:ui
// Never run against production. Creates and cleans only unique QA records on local Supabase.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import net from 'node:net'
import { createClient } from '@supabase/supabase-js'

const base = 'http://127.0.0.1:5173'
const supabase = 'http://127.0.0.1:54321'
const mailpit = 'http://127.0.0.1:54324'
const browserPath = '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'
const testId = randomUUID()
const email = 'shifthue-qa-' + testId.slice(0, 12) + '@example.com'
const password = 'Local-QA-' + testId + '!'
const businessName = 'Local E2E ' + testId.slice(0, 12)
const shiftTitle = 'Local E2E Shift ' + testId.slice(0, 12)
const workerEmail = 'shifthue-worker-qa-' + testId.slice(0, 12) + '@example.com'
const phase5 = process.argv.includes('--phase5')
const phase4 = phase5 || process.argv.includes('--phase4')
const phase3 = phase4 || process.argv.includes('--phase3')
const raceEmails = [1,2].map((n)=>'shifthue-race-'+n+'-'+testId.slice(0,12)+'@example.com')
let vite = null, edge = null, profile = null, cdp = null, cleanupNeeded = false
const checks = []
const network = []
const evidenceDir = join(process.cwd(), '.verification-results')
const snooze = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
function log(step) { checks.push(step); console.log('PASS UI ' + step) }
async function captureEvidence(name) {
  if (!cdp) return
  mkdirSync(evidenceDir, {recursive:true})
  const result = await cdp.call('Page.captureScreenshot', {format:'png', captureBeyondViewport:false})
  writeFileSync(join(evidenceDir,name), Buffer.from(result.data,'base64'))
}

function localSetup() {
  assert.equal(process.platform, 'darwin', 'This pilot uses local Edge on macOS only')
  assert.ok(process.cwd().endsWith('/shifthue'), 'Must run from ShiftHue checkout')
  const status = spawnSync('supabase', ['status', '-o', 'json'], {encoding:'utf8',stdio:['ignore','pipe','pipe']})
  assert.equal(status.status, 0, 'Local Supabase must be running')
  const s = JSON.parse(status.stdout)
  assert.equal(s.API_URL, supabase, 'Supabase API must be loopback')
  assert.equal(new URL(s.DB_URL).hostname, '127.0.0.1', 'Supabase DB must be loopback')
  assert.ok(s.ANON_KEY || s.PUBLISHABLE_KEY, 'Missing local-only anon key')
  return s.ANON_KEY || s.PUBLISHABLE_KEY
}
async function availablePort() {
  const server = net.createServer()
  await new Promise((resolve,reject) => server.once('error',reject).listen(0,'127.0.0.1',resolve))
  const port = server.address().port
  await new Promise(resolve=>server.close(resolve))
  return port
}
async function waitHttp(url,timeout=14000) {
  const until=Date.now()+timeout
  while(Date.now()<until) {
    try {const x=await fetch(url,{signal:AbortSignal.timeout(800)}); if(x.ok)return x }catch{}
    await snooze(250)
  }
  throw new Error('Local service did not become ready: '+new URL(url).origin)
}
async function startServers(anonKey) {
  // Do not attach to an already running Vite owned by the user or another agent.
  const probe=net.createServer()
  try{
    await new Promise((resolve,reject)=>probe.once('error',reject).listen(5173,'127.0.0.1',resolve))
  }catch{
    throw new Error('Port 5173 is occupied: refusing to drive an existing server')
  }finally{
    if(probe.listening)await new Promise(resolve=>probe.close(resolve))
  }
  // Vite reads .env, but explicit process env overrides its local API targets.
  // Do not let a local QA browser use production Turnstile or Maps keys.
  vite=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5173','--strictPort'],{
    cwd:process.cwd(),detached:true,stdio:'ignore',
    env:{...process.env,VITE_SUPABASE_URL:supabase,VITE_SUPABASE_ANON_KEY:anonKey,
      VITE_TURNSTILE_SITE_KEY:'',VITE_GOOGLE_MAPS_API_KEY:''}
  })
  await waitHttp(base,20000)
  const port=await availablePort()
  profile=mkdtempSync(join(tmpdir(),'shifthue-edge-cdp-'))
  edge=spawn(browserPath,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check',
    '--disable-extensions','--disable-background-networking',
    '--remote-debugging-address=127.0.0.1','--remote-debugging-port='+port,
    '--user-data-dir='+profile,'about:blank'],{stdio:'ignore',detached:true})
  let tabs
  const until=Date.now()+20000
  while(Date.now()<until) {
    try {
      const response=await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(800)})
      tabs=await response.json()
      if(tabs.some(x=>x.type==='page'&&x.webSocketDebuggerUrl))break
    } catch{}
    await snooze(250)
  }
  const tab=tabs?.find(x=>x.type==='page'&&x.webSocketDebuggerUrl)
  assert.ok(tab,'Headless Edge CDP unavailable')
  return tab.webSocketDebuggerUrl
}
class CDP {
  constructor(url){this.ws=new WebSocket(url);this.pending=new Map();this.serial=0}
  async start(){
    await new Promise((resolve,reject)=>{
      this.ws.addEventListener('open',resolve,{once:true})
      this.ws.addEventListener('error',reject,{once:true})
    })
    this.ws.addEventListener('message',(event)=>{
      const msg=JSON.parse(event.data)
      if(msg.id){
        const p=this.pending.get(msg.id);if(!p)return
        this.pending.delete(msg.id)
        msg.error?p.reject(new Error(msg.error.message)):p.resolve(msg.result)
      }else if(msg.method==='Network.responseReceived'){
        const url=msg.params.response.url
        if(url.startsWith(supabase+'/rest/v1/rpc/')||url.startsWith(supabase+'/auth/v1/')){
          network.push({method:msg.params.type,route:new URL(url).pathname,status:msg.params.response.status})
        }
      }
    })
    await Promise.all([this.call('Page.enable'),this.call('Runtime.enable'),this.call('Network.enable')])
  }
  call(method,params={}){
    const id=++this.serial
    return new Promise((resolve,reject)=>{
      this.pending.set(id,{resolve,reject})
      this.ws.send(JSON.stringify({id,method,params}))
      setTimeout(()=>{if(this.pending.has(id)){this.pending.delete(id);reject(new Error('CDP timeout '+method))}},15000).unref()
    })
  }
  async eval(expression){
    const x=await this.call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})
    if(x.exceptionDetails)throw new Error('Browser script evaluation failed')
    return x.result.value
  }
  async wait(expr,desc,timeout=16000){
    const until=Date.now()+timeout
    while(Date.now()<until){
      try{if(await this.eval(expr))return}catch{}
      await snooze(210)
    }
    const state=await this.eval('({url:location.pathname,body:document.body.innerText.slice(0,600)})')
    throw new Error(desc+' timeout; page='+JSON.stringify(state))
  }
  async click(selector, text){
    const result=await this.eval(`(()=>{const els=[...document.querySelectorAll(${JSON.stringify(selector)})];const el=els.find(e=>e.textContent.trim()===${JSON.stringify(text)});if(!el||el.disabled)return false;el.click();return true})()`)
    assert.ok(result,'Could not click '+text)
  }
  async fill(label,value){
    const done=await this.eval(`(()=>{const el=[...document.querySelectorAll('label')].find(l=>l.querySelector('span')?.textContent.trim()===${JSON.stringify(label)})?.querySelector('input,textarea');if(!el)return false;const setter=Object.getOwnPropertyDescriptor(el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set;setter.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));return true})()`)
    assert.ok(done,'Could not fill '+label)
  }
  async select(name,value){
    const done=await this.eval(`(()=>{const el=document.querySelector('select[name="${name}"]');if(!el)return false;el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('change',{bubbles:true}));return el.value===${JSON.stringify(value)}})()`)
    assert.ok(done,'Could not select '+name)
  }
}
async function confirmViaLocalMail(targetEmail = email) {
  const until=Date.now()+16000
  while(Date.now()<until){
    try{
      const response=await fetch(mailpit+'/api/v1/messages')
      const data=await response.json()
      const msg=(data.messages||[]).find(m=>JSON.stringify(m.To||[]).includes(targetEmail))
      if(msg){
        const detail=await (await fetch(mailpit+'/api/v1/message/'+encodeURIComponent(msg.ID))).json()
        const content=[detail.HTML,detail.Text].filter(Boolean).join(' ')
        const link=content.match(/https?:\/\/(?:127\.0\.0\.1|localhost):54321\/auth\/v1\/verify[^\s"'<>]*/)?.[0]?.replaceAll('&amp;','&')
        if(link){
          const verified=await fetch(link,{redirect:'manual'})
          assert.ok([200,302,303].includes(verified.status),'Local email verification rejected')
          return true
        }
      }
    }catch{}
    await snooze(500)
  }
  return false
}
function dbExec(sql){
  const r=spawnSync('docker',['exec','supabase_db_shifthue','psql','-X','-q','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres','-Atc',sql],{encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:16000})
  if(r.status!==0)throw new Error('Local DB query failed')
  return r.stdout.trim()
}
function safeSql(x){assert.match(x,/^[a-zA-Z0-9@. -]+$/);return x.replaceAll("'","''")}
function findOwnedRecords(){
  const mail=safeSql(email), worker=safeSql(workerEmail), business=safeSql(businessName)
  const accounts=[mail,worker,...raceEmails.map(safeSql)].map(e=>`'${e}'`).join(',')
  return dbExec(`select coalesce((select count(*) from auth.users where email in (${accounts})),0)::text||','||coalesce((select count(*) from public.businesses where name='${business}'),0)::text`)
}
function cleanup(){
  if(!cleanupNeeded)return
  const mail=safeSql(email), worker=safeSql(workerEmail), business=safeSql(businessName)
  const accounts=[mail,worker,...raceEmails.map(safeSql)].map(e=>`'${e}'`).join(',')
  // Only own random test identifiers; NEVER broad delete/reset; local container only.
  const count=dbExec(`select count(*) from public.businesses where name='${business}'`)
  assert.ok(Number(count)<=1,'Duplicate test business; cleanup halted')
  const qaShiftId=dbExec(`select id from public.shifts where title='${safeSql(shiftTitle)}'`)
  if(qaShiftId)assert.match(qaShiftId,/^[0-9a-f-]{36}$/i,'Unexpected QA shift ID')
  dbExec(`delete from public.businesses where name='${business}'`)
  dbExec(`delete from auth.users where email in (${accounts})`)
  assert.equal(findOwnedRecords(),'0,0','Local cleanup incomplete')
  assert.equal(dbExec(`select count(*) from public.shifts where title='${safeSql(shiftTitle)}'`),'0','Local QA shift remains after cleanup')
  if(qaShiftId)assert.equal(dbExec(`select count(*) from public.shift_bookings where shift_id='${qaShiftId}'`),'0','Local QA booking remains after cleanup')
  assert.equal(dbExec(`select count(*) from public.shifts where title like 'Local E2E%${testId.slice(0,12)}%'`),'0','Extra QA lifecycle shift remains')
  console.log('LOCAL CLEANUP VERIFIED (accounts, Business, shift and booking)')
}
async function phase3Scenario(anonKey) {
  // All accounts and business rows are unique to this one local test invocation.
  const shiftId = dbExec(`select id from public.shifts where title='${safeSql(shiftTitle)}'`)
  assert.match(shiftId, /^[a-f0-9-]{36}$/i)
  const businessId = dbExec(`select id from public.businesses where name='${safeSql(businessName)}'`)
  assert.match(businessId, /^[a-f0-9-]{36}$/i)
  await cdp.call('Page.navigate',{url:base+'/shifts/'+shiftId})
  await cdp.wait("Boolean(document.querySelector('.booking-panel button.primary-button'))",'anonymous Worker shift detail')
  assert.ok(await cdp.eval("document.querySelector('.booking-panel button.primary-button')?.textContent.includes('Đặt ca này')"))
  log('anonymous Worker can view shift but booking requires authentication')
  await cdp.click('.booking-panel button.primary-button','Đặt ca này')
  await cdp.wait("Boolean(document.querySelector('#auth-modal-title'))",'anonymous booking login gate')
  log('anonymous booking opens sign-in gate')
  await cdp.click('.auth-tabs button','Đăng ký')
  await cdp.fill('Tên của bạn','QA Worker')
  await cdp.fill('Email',workerEmail)
  await cdp.fill('Mật khẩu',password)
  await cdp.click('.auth-form button[type=submit]','Đăng ký')
  await cdp.wait("Boolean(document.querySelector('.form-message--success') || !document.querySelector('#auth-modal-title') || document.querySelector('.form-message--error'))",'Worker signup')
  const signupError=await cdp.eval("document.querySelector('.form-message--error')?.textContent||''")
  assert.equal(signupError,'','Worker signup failed')
  if(await cdp.eval("Boolean(document.querySelector('.form-message--success'))")){
    assert.ok(await confirmViaLocalMail(workerEmail),'Worker local email confirmation failed')
    await cdp.click('.auth-tabs button','Đăng nhập')
    await cdp.fill('Email',workerEmail)
    await cdp.fill('Mật khẩu',password)
    await cdp.click('.auth-form button[type=submit]','Đăng nhập')
  }
  await cdp.wait("Boolean(document.querySelector('#phone-verification-title'))",'phone gate after signup',22000)
  assert.equal(dbExec(`select count(*) from public.shift_bookings where shift_id='${shiftId}'`),'0','Unverified Worker created a booking')
  log('unverified Worker blocked at phone verification; no DB booking')
  await captureEvidence('phase3-phone-verification.png')

  // Local Auth fixture: explicitly confirm ONLY the new disposable test user.
  // This does not send SMS or alter the phone requirement in app/RPC code.
  const worker=safeSql(workerEmail)
  const qaPhone='+849'+(parseInt(testId.slice(0,8),16)%100000000).toString().padStart(8,'0')
  dbExec(`update auth.users set phone='${qaPhone}', phone_confirmed_at=now()
    where email='${worker}' and phone_confirmed_at is null`)
  assert.equal(dbExec(`select count(*) from auth.users where email='${worker}' and phone_confirmed_at is not null`),'1','Local phone fixture failed')
  // Reload to receive fresh server-side Auth user state, not a stale React session.
  await cdp.call('Page.navigate',{url:base+'/shifts/'+shiftId})
  await cdp.wait("Boolean(document.querySelector('.booking-panel button.primary-button'))",'Worker detail after fixture')
  await cdp.click('.booking-panel button.primary-button','Đặt ca này')
  await cdp.wait("Boolean(document.querySelector('#booking-modal-title'))",'booking confirmation',17000)
  assert.ok(await cdp.eval("Boolean(document.querySelector('.booking-modal button.primary-button')?.disabled)"),'Booking confirmation must require acknowledgement')
  await cdp.eval("document.querySelector('.booking-modal input[type=checkbox]').click()")
  assert.equal(await cdp.eval("document.querySelector('.booking-modal button.primary-button')?.disabled"),false,'Acknowledgement did not unlock booking')
  log('booking confirmation requires explicit attendance acknowledgement')
  await cdp.click('.booking-modal button.primary-button','Xác nhận đặt ca')
  await cdp.wait("Boolean(document.querySelector('#unverified-booking-title'))",'unverified workplace warning',20000)
  assert.equal(dbExec(`select count(*) from public.shift_bookings where shift_id='${shiftId}'`),'0','Acknowledgement guard unexpectedly bypassed')
  log('unverified workplace requires explicit trust acknowledgement; booking still absent')
  await captureEvidence('phase3-unverified-workplace.png')
  await cdp.click('.unverified-booking-modal button.primary-button','Vẫn nhận ca')
  await cdp.wait("!document.querySelector('#unverified-booking-title')",'book unverified workplace',20000)
  assert.equal(dbExec(`select count(*) from public.shift_bookings where shift_id='${shiftId}' and status='booked'`),'1','Booking not persisted')
  log('local Worker booking persisted only after phone and workplace acknowledgements')
  await cdp.call('Page.navigate',{url:base+'/my-shifts'})
  await cdp.wait(`document.body.innerText.includes(${JSON.stringify(shiftTitle)})`,'my shifts displays booking',20000)
  log('Worker My Shifts displays booked shift')
  await captureEvidence('phase3-worker-my-shifts.png')

  // Re-login as owner via user-level Supabase Auth and test server-side restrictions.
  const supabaseClient=(name)=>createClient(supabase,anonKey,{
    auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
    global:{headers:{'X-QA-Scenario':name}},
  })
  const owner=supabaseClient('business-restriction')
  const login=await owner.auth.signInWithPassword({email,password})
  assert.ifError(login.error)
  const ownBooking=await owner.rpc('book_shift',{p_shift_id:shiftId})
  assert.ok(ownBooking.error,'Business owner was unexpectedly allowed to book own shift')
  // Note: phone verification precedes self-book check; do not incorrectly
  // classify PHONE_VERIFICATION_REQUIRED as proof of self-book denial.
  log('server rejected direct owner booking; self-book specificity checked below')

  const ownerPhone='+848'+(parseInt(testId.slice(8,16),16)%100000000).toString().padStart(8,'0')
  dbExec(`update auth.users set phone='${ownerPhone}', phone_confirmed_at=now()
    where email='${safeSql(email)}' and phone_confirmed_at is null`)
  const retry=await owner.rpc('book_shift',{p_shift_id:shiftId})
  assert.ok(retry.error?.message?.includes('SELF_BUSINESS_BOOKING_NOT_ALLOWED'),
    'Expected server SELF_BUSINESS_BOOKING_NOT_ALLOWED, got '+(retry.error?.code??'no error'))
  log('server rejects self-booking even after phone trust fixture')

  // Restrict only the unique QA Business. No production/remote updates.
  dbExec(`update public.businesses set marketplace_status='restricted' where id='${businessId}' and name='${safeSql(businessName)}'`)
  const anon=supabaseClient('anonymous-marketplace')
  const discovery=await anon.rpc('get_open_shifts')
  assert.ifError(discovery.error)
  assert.ok(!discovery.data.some(x=>x.shift_id===shiftId),'Restricted Business shift still exposed publicly')
  log('restricted Business shifts excluded from unauthenticated discovery')
  const deniedPublish=await owner.rpc('save_business_shift_v2',{
    p_business_id:businessId,p_shift_id:shiftId,p_job_type:'service',
    p_title:shiftTitle,p_description:'Restricted local-only QA shift',
    p_starts_at:new Date(Date.now()+172800000).toISOString(),
    p_ends_at:new Date(Date.now()+187200000).toISOString(),
    p_slots_total:2,p_pay_amount_vnd:150000,p_address:'25 Local QA Street Hue',
    p_latitude:null,p_longitude:null,p_location_note:null,
    p_requirements:[],p_benefits:[],p_publish:true,
  })
  assert.ok(deniedPublish.error?.message?.includes('WORKPLACE_RESTRICTED'),
    'Restricted workplace publish unexpectedly permitted or failed for unrelated reason')
  log('restricted Business publish is blocked by authenticated server RPC')
  await cdp.call('Page.navigate',{url:base+'/'})
  await cdp.wait("!document.body.innerText.includes('Đang tải các ca')",'restricted Worker feed',20000)
  assert.ok(!await cdp.eval(`document.body.innerText.includes(${JSON.stringify(shiftTitle)})`),
    'Restricted Business shift remains in Worker browser feed')
  log('restricted Business shift disappears from Worker browser feed')
  await captureEvidence('phase3-restricted-worker-feed.png')
}


async function phase4Scenario(anonKey) {
  const businessId=dbExec(`select id from public.businesses where name='${safeSql(businessName)}'`)
  const shiftId=dbExec(`select id from public.shifts where title='${safeSql(shiftTitle)}'`)
  const bookingId=dbExec(`select id from public.shift_bookings where shift_id='${shiftId}' and status='booked'`)
  for(const id of [businessId,shiftId,bookingId])assert.match(id,/^[0-9a-f-]{36}$/i)
  // Phase 3 restricted this unique test Business. Re-enable for lifecycle tests only.
  dbExec(`update public.businesses set marketplace_status='active' where id='${businessId}' and name='${safeSql(businessName)}'`)
  assert.equal(dbExec(`select marketplace_status from public.businesses where id='${businessId}'`),'active')
  const makeClient=()=>createClient(supabase,anonKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
  const owner=makeClient(), worker=makeClient()
  assert.ifError((await owner.auth.signInWithPassword({email,password})).error)
  assert.ifError((await worker.auth.signInWithPassword({email:workerEmail,password})).error)
  const qaSuffix=testId.slice(0,12)
  const makeShift=async(kind,startsHours=48)=>{
    const title='Local E2E '+kind+' '+qaSuffix
    const start=new Date(Date.now()+startsHours*3600_000)
    const end=new Date(start.getTime()+4*3600_000)
    const {data,error}=await owner.rpc('save_business_shift_v2',{
      p_business_id:businessId,p_shift_id:null,p_job_type:'service',
      p_title:title,p_description:'Local lifecycle verification only',
      p_starts_at:start.toISOString(),p_ends_at:end.toISOString(),
      p_slots_total:2,p_pay_amount_vnd:150000,p_address:'25 Local QA Street Hue',
      p_latitude:null,p_longitude:null,p_location_note:null,
      p_requirements:[],p_benefits:[],p_publish:true,
    })
    assert.ifError(error)
    assert.match(data,/^[0-9a-f-]{36}$/i)
    return {id:data,title}
  }
  const assertBooking=async (bookingId,status)=>{
    assert.equal(dbExec(`select status from public.shift_bookings where id='${bookingId}'`),status,
      'Unexpected local booking state')
  }
  const clickCard=async(title,buttonText)=>{
    const done=await cdp.eval(`(()=>{const card=[...document.querySelectorAll('.my-shift-card')].find(c=>c.querySelector('h2')?.textContent.trim()===${JSON.stringify(title)});const b=[...card?.querySelectorAll('button')||[]].find(x=>x.textContent.trim()===${JSON.stringify(buttonText)});if(!b||b.disabled)return false;b.click();return true})()`)
    assert.ok(done,'Missing Worker card action '+buttonText)
  }
  const setTime=(startsMinutes,endsMinutes)=>{
    const start=new Date(Date.now()+startsMinutes*60_000).toISOString()
    const end=new Date(Date.now()+endsMinutes*60_000).toISOString()
    dbExec(`update public.shifts set starts_at='${start}',ends_at='${end}',updated_at=now()
      where id='${shiftId}' and business_id='${businessId}'`)
    assert.equal(dbExec(`select count(*) from public.shifts where id='${shiftId}'
      and business_id='${businessId}' and starts_at='${start}'`),'1')
  }
  // Separate disposable bookings avoid corrupting the main attendance chain.
  const regular=await makeShift('WorkerCancel',55)
  assert.ifError((await worker.rpc('book_shift',{p_shift_id:regular.id})).error)
  await cdp.call('Page.navigate',{url:base+'/my-shifts'})
  await cdp.wait(`document.body.innerText.includes(${JSON.stringify(regular.title)})`,'Worker cancellation card')
  await clickCard(regular.title,'Huỷ ca đã đặt')
  await cdp.wait("Boolean(document.querySelector('#cancellation-modal-title'))",'Worker cancellation confirmation')
  await captureEvidence('phase4-worker-cancellation.png')
  await cdp.click('.cancellation-modal .danger-button','Xác nhận huỷ')
  const regularBooking=dbExec(`select id from public.shift_bookings where shift_id='${regular.id}'`)
  await cdp.wait("!document.querySelector('#cancellation-modal-title')",'worker cancellation result')
  await assertBooking(regularBooking,'cancelled')
  assert.equal(dbExec(`select cancellation_source from public.shift_bookings where id='${regularBooking}'`),'worker')
  assert.equal(dbExec(`select is_late_cancellation::text from public.shift_bookings where id='${regularBooking}'`),'false')
  log('Worker cancels upcoming shift via UI; booking cancelled without late penalty')
  const late=await makeShift('WorkerLateCancel',3)
  assert.ifError((await worker.rpc('book_shift',{p_shift_id:late.id})).error)
  await cdp.call('Page.navigate',{url:base+'/my-shifts'})
  await cdp.wait(`document.body.innerText.includes(${JSON.stringify(late.title)})`,'late cancellation card')
  await clickCard(late.title,'Huỷ ca đã đặt')
  await cdp.wait("Boolean(document.querySelector('#cancellation-modal-title'))",'late cancellation warning')
  assert.ok(await cdp.eval("document.querySelector('.cancellation-modal__intro')?.textContent.includes('huỷ sát giờ')"),'Late cancellation warning missing')
  await cdp.click('.cancellation-modal .danger-button','Xác nhận huỷ')
  const lateBooking=dbExec(`select id from public.shift_bookings where shift_id='${late.id}'`)
  await cdp.wait("!document.querySelector('#cancellation-modal-title')",'late cancellation result')
  await assertBooking(lateBooking,'cancelled')
  assert.equal(dbExec(`select is_late_cancellation::text from public.shift_bookings where id='${lateBooking}'`),'true')
  log('Worker late cancellation displays warning and persists late-cancellation flag')
  // Test server denial outside the 24-hour reconfirm window, then advance QA-only clock via shift dates.
  setTime(3000,3300)
  const tooEarly=await worker.rpc('confirm_booking',{p_booking_id:bookingId})
  assert.ok(tooEarly.error?.message?.includes('CONFIRM_TOO_EARLY'),'Early confirmation unexpectedly accepted')
  await assertBooking(bookingId,'booked')
  log('server refuses Worker reconfirmation outside 24-hour window')
  setTime(120,360)
  await cdp.call('Page.navigate',{url:base+'/my-shifts'})
  await cdp.wait(`document.body.innerText.includes(${JSON.stringify(shiftTitle)})`,'Worker reconfirm card')
  await clickCard(shiftTitle,'Xác nhận sẽ đi')
  await cdp.wait("Boolean(document.querySelector('#attendance-modal-title'))",'reconfirmation dialog')
  await cdp.click('.attendance-modal button.primary-button','Xác nhận sẽ đi')
  await cdp.wait("!document.querySelector('#attendance-modal-title')",'reconfirmation result')
  await assertBooking(bookingId,'confirmed')
  log('Worker reconfirms attendance via UI and DB becomes confirmed')
  const earlyArrival=await worker.rpc('check_in_booking',{p_booking_id:bookingId})
  assert.ok(earlyArrival.error?.message?.includes('CHECK_IN_TOO_EARLY'),'Early check-in unexpectedly accepted')
  log('server refuses check-in before the 30-minute window')
  setTime(10,240)
  await cdp.call('Page.navigate',{url:base+'/my-shifts'})
  await cdp.wait(`document.body.innerText.includes(${JSON.stringify(shiftTitle)})`,'check-in card')
  await clickCard(shiftTitle,'Xác nhận đã đến')
  await cdp.wait("Boolean(document.querySelector('#attendance-modal-title'))",'check-in dialog')
  await cdp.click('.attendance-modal button.primary-button','Xác nhận đã đến')
  await cdp.wait("!document.querySelector('#attendance-modal-title')",'check-in result')
  await assertBooking(bookingId,'checked_in')
  log('Worker checks in via UI inside 30-minute window')
  const prematureCompletion=await owner.rpc('complete_business_booking',{p_booking_id:bookingId})
  assert.ok(prematureCompletion.error?.message?.includes('CHECK_OUT_REQUIRED'),
    'Business completed shift before Worker check-out')
  await assertBooking(bookingId,'checked_in')
  log('server blocks Business completion until Worker has checked out')
  const earlyCheckout=await worker.rpc('check_out_booking',{p_booking_id:bookingId})
  assert.ok(earlyCheckout.error?.message?.includes('CHECK_OUT_TOO_EARLY'),'Early check-out unexpectedly accepted')
  log('server refuses check-out before shift start')
  setTime(-10,180)
  const forbiddenWorkerCancel=await worker.rpc('cancel_worker_booking',{p_booking_id:bookingId})
  assert.ok(forbiddenWorkerCancel.error?.message?.includes('CANCELLATION_LOCKED'),
    'Worker cancelled already checked-in booking')
  log('server blocks Worker cancellation after check-in')
  const forbiddenBusinessCancel=await owner.rpc('cancel_business_shift',{p_shift_id:shiftId})
  assert.ok(forbiddenBusinessCancel.error?.message?.includes('SHIFT_CANCEL_LOCKED'),
    'Business cancelled shift after it started')
  log('server blocks Business cancellation after shift start')
  await cdp.call('Page.navigate',{url:base+'/my-shifts?tab=active'})
  await cdp.wait(`document.body.innerText.includes(${JSON.stringify(shiftTitle)})`,'check-out card')
  await clickCard(shiftTitle,'Xác nhận kết thúc ca')
  await cdp.wait("Boolean(document.querySelector('#attendance-modal-title'))",'check-out dialog')
  await cdp.click('.attendance-modal button.primary-button','Xác nhận kết thúc ca')
  await cdp.wait("!document.querySelector('#attendance-modal-title')",'check-out result')
  assert.equal(dbExec(`select (checked_out_at is not null)::text from public.shift_bookings where id='${bookingId}'`),'true')
  log('Worker checks out via UI after shift begins')
  const foreignComplete=await worker.rpc('complete_business_booking',{p_booking_id:bookingId})
  assert.ok(foreignComplete.error?.message?.includes('BUSINESS_ACCESS_DENIED'),'Worker completed own booking as Business')
  log('server refuses Worker impersonation of Business completion')
  // Switch isolated browser profile from Worker to QA Business owner.
  await cdp.eval('localStorage.clear();sessionStorage.clear()')
  await cdp.call('Page.navigate',{url:base+'/business/'+businessId+'/shifts/'+shiftId})
  await cdp.wait("Boolean(document.querySelector('.primary-button'))",'owner authentication page')
  await cdp.click('button','Đăng nhập')
  await cdp.wait("Boolean(document.querySelector('#auth-modal-title'))",'owner login modal')
  await cdp.fill('Email',email)
  await cdp.fill('Mật khẩu',password)
  await cdp.click('.auth-form button[type=submit]','Đăng nhập')
  await cdp.wait("Boolean(document.querySelector('.business-worker-card'))",'owner roster',22000)
  await cdp.click('.business-worker-card button.primary-button','Xác nhận hoàn thành')
  await cdp.wait("Boolean(document.querySelector('#business-completion-title'))",'completion confirmation dialog')
  await captureEvidence('phase4-business-completion.png')
  await cdp.click('.business-completion-modal button.primary-button','Xác nhận đã hoàn thành')
  await cdp.wait("!document.querySelector('#business-completion-title')",'completion result')
  await assertBooking(bookingId,'completed')
  assert.equal(dbExec(`select completed_shifts from public.worker_profiles where id=(select worker_id from public.shift_bookings where id='${bookingId}')`),'1')
  log('Business completes checked-out Worker via UI; DB and reliability count updated')
  const duplicate=await owner.rpc('complete_business_booking',{p_booking_id:bookingId})
  assert.ifError(duplicate.error)
  assert.equal(dbExec(`select completed_shifts from public.worker_profiles where id=(select worker_id from public.shift_bookings where id='${bookingId}')`),'1')
  log('repeated completion RPC is idempotent; reliability count remains unchanged')
  // Separate upcoming shift: Business cancellation must cancel a Worker booking.
  const businessCancelled=await makeShift('BusinessCancel',60)
  assert.ifError((await worker.rpc('book_shift',{p_shift_id:businessCancelled.id})).error)
  const affectedBooking=dbExec(`select id from public.shift_bookings where shift_id='${businessCancelled.id}'`)
  await cdp.call('Page.navigate',{url:base+'/business/'+businessId+'/shifts/'+businessCancelled.id})
  await cdp.wait("Boolean(document.querySelector('.business-roster-action--cancel'))",'Business cancellation roster')
  await cdp.click('.business-roster-action--cancel','Huỷ ca')
  await cdp.wait("Boolean(document.querySelector('#cancellation-modal-title'))",'Business cancellation warning')
  await captureEvidence('phase4-business-cancellation.png')
  await cdp.click('.cancellation-modal .danger-button','Xác nhận huỷ')
  await cdp.wait("!document.querySelector('#cancellation-modal-title')",'Business cancellation result')
  assert.equal(dbExec(`select status from public.shifts where id='${businessCancelled.id}'`),'cancelled')
  await assertBooking(affectedBooking,'cancelled')
  assert.equal(dbExec(`select cancellation_source from public.shift_bookings where id='${affectedBooking}'`),'business')
  log('Business cancellation closes shift and cancels affected Worker booking')
  await captureEvidence('phase4-business-cancelled-dashboard.png')
}


async function phase5Scenario(anonKey) {
  // This scenario uses only the disposable QA workplace created in Phase 2.
  const businessId=dbExec(`select id from public.businesses where name='${safeSql(businessName)}'`)
  const qaSuffix=testId.slice(0,12)
  assert.match(businessId,/^[0-9a-f-]{36}$/i)
  const makeClient=()=>createClient(supabase,anonKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
  const owner=makeClient(),worker=makeClient()
  assert.ifError((await owner.auth.signInWithPassword({email,password})).error)
  assert.ifError((await worker.auth.signInWithPassword({email:workerEmail,password})).error)
  async function makeShift(name,slots=2){
    const title='Local E2E '+name+' '+qaSuffix
    const start=new Date(Date.now()+48*3600_000)
    const end=new Date(start.getTime()+4*3600_000)
    const result=await owner.rpc('save_business_shift_v2',{
      p_business_id:businessId,p_shift_id:null,p_job_type:'service',
      p_title:title,p_description:'Local Phase 5 QA only',
      p_starts_at:start.toISOString(),p_ends_at:end.toISOString(),
      p_slots_total:slots,p_pay_amount_vnd:150000,p_address:'25 Local QA Street Hue',
      p_latitude:null,p_longitude:null,p_location_note:null,
      p_requirements:[],p_benefits:[],p_publish:true
    })
    assert.ifError(result.error)
    assert.match(result.data,/^[0-9a-f-]{36}$/i)
    return {id:result.data,title}
  }

  // Two distinct authenticated Workers compete for a single slot.
  const racers=[]
  for(let i=0;i<raceEmails.length;i++){
    const account=makeClient()
    const signup=await account.auth.signUp({
      email:raceEmails[i],password,
      options:{data:{display_name:'QA Racer '+(i+1)}}
    })
    assert.ifError(signup.error)
    if(!signup.data.session)assert.ok(await confirmViaLocalMail(raceEmails[i]),'Local racer email not confirmed')
    assert.ifError((await account.auth.signInWithPassword({email:raceEmails[i],password})).error)
    const phone='+846'+(parseInt(testId.slice(i*8,i*8+8),16)%100000000).toString().padStart(8,'0')
    dbExec(`update auth.users set phone='${phone}',phone_confirmed_at=now()
      where email='${safeSql(raceEmails[i])}' and phone_confirmed_at is null`)
    assert.equal(dbExec(`select count(*) from auth.users where email='${safeSql(raceEmails[i])}'
      and phone_confirmed_at is not null`),'1','Local race worker phone fixture missing')
    assert.ifError((await account.rpc('acknowledge_unverified_workplace',{p_business_id:businessId})).error)
    racers.push(account)
  }
  log('created two distinct locally authenticated, phone-fixtured race Workers')
  const race=await makeShift('RaceLastSlot',1)
  const attempts=await Promise.all(racers.map(x=>x.rpc('book_shift',{p_shift_id:race.id})))
  const successes=attempts.filter(x=>!x.error)
  const rejected=attempts.filter(x=>x.error)
  assert.equal(successes.length,1,'Exactly one Worker must win the last slot')
  assert.equal(rejected.length,1,'Second Worker should receive capacity rejection')
  assert.ok(/SHIFT_FULL|SHIFT_UNAVAILABLE/.test(rejected[0].error.message),'Unexpected last-slot rejection')
  assert.equal(dbExec(`select count(*) from public.shift_bookings where shift_id='${race.id}' and status='booked'`),'1')
  assert.equal(dbExec(`select status from public.shifts where id='${race.id}'`),'filled')
  log('two concurrent Worker RPC bookings result in one winner and one capacity rejection')
  const loserRetry=await racers[attempts.findIndex(x=>x.error)].rpc('book_shift',{p_shift_id:race.id})
  assert.ok(loserRetry.error,'Second Worker unexpectedly booked filled shift on retry')
  assert.equal(dbExec(`select count(*) from public.shift_bookings where shift_id='${race.id}' and status='booked'`),'1')
  log('last-slot rejection persists on retry without duplicate booking')

  // The Business may mark a no-show only after 30 minutes without check-in.
  const absent=await makeShift('NoShow',2)
  assert.ifError((await worker.rpc('book_shift',{p_shift_id:absent.id})).error)
  const absentBooking=dbExec(`select id from public.shift_bookings where shift_id='${absent.id}'`)
  const early=await owner.rpc('mark_business_no_show',{p_booking_id:absentBooking})
  assert.ok(early.error?.message?.includes('NO_SHOW_TOO_EARLY'),'No-show before 30m grace unexpectedly accepted')
  assert.equal(dbExec(`select status from public.shift_bookings where id='${absentBooking}'`),'booked')
  log('no-show rejected before 30-minute grace period')
  const began=new Date(Date.now()-45*60_000).toISOString()
  const ends=new Date(Date.now()+180*60_000).toISOString()
  dbExec(`update public.shifts set starts_at='${began}',ends_at='${ends}',updated_at=now()
    where id='${absent.id}' and business_id='${businessId}'`)
  await cdp.call('Page.navigate',{url:base+'/business/'+businessId+'/shifts/'+absent.id})
  await cdp.wait("Boolean(document.querySelector('.business-worker-card'))",'QA Business no-show roster',22000)
  await cdp.click('.business-worker-card .danger-button','Ghi nhận vắng mặt')
  await cdp.wait("Boolean(document.querySelector('#no-show-modal-title'))",'No-show UI confirmation')
  await captureEvidence('phase5-no-show-confirmation.png')
  await cdp.click('.no-show-modal .danger-button','Xác nhận vắng mặt')
  await cdp.wait("!document.querySelector('#no-show-modal-title')",'No-show UI submit')
  assert.equal(dbExec(`select status from public.shift_bookings where id='${absentBooking}'`),'no_show')
  assert.equal(dbExec(`select (no_show_at is not null)::text from public.shift_bookings where id='${absentBooking}'`),'true')
  log('Business records no-show through browser and persisted DB evidence')
  assert.ifError((await owner.rpc('mark_business_no_show',{p_booking_id:absentBooking})).error)
  assert.equal(dbExec(`select count(*) from public.shift_bookings where id='${absentBooking}' and status='no_show'`),'1')
  log('repeated no-show RPC is idempotent')

  // Worker can report a problem after being marked no-show.
  await cdp.eval('localStorage.clear();sessionStorage.clear()')
  await cdp.call('Page.navigate',{url:base+'/my-shifts?tab=past'})
  await cdp.wait("Boolean(document.querySelector('main.empty-state'))",'Worker session logout')
  await cdp.click('button','Đăng nhập')
  await cdp.wait("Boolean(document.querySelector('#auth-modal-title'))",'Worker login')
  await cdp.fill('Email',workerEmail)
  await cdp.fill('Mật khẩu',password)
  await cdp.click('.auth-form button[type=submit]','Đăng nhập')
  await cdp.wait(`document.body.innerText.includes(${JSON.stringify(absent.title)})`,'Worker no-show in history',22000)
  const openReport=await cdp.eval(`(()=>{const c=[...document.querySelectorAll('.my-shift-card')].find(x=>x.querySelector('h2')?.textContent.trim()===${JSON.stringify(absent.title)});const b=[...c?.querySelectorAll('button')||[]].find(x=>x.textContent.trim()==='Báo vấn đề');if(!b)return false;b.click();return true})()`)
  assert.ok(openReport,'No report action on Worker no-show booking')
  await cdp.wait("Boolean(document.querySelector('#report-modal-title'))",'Worker report dialog')
  assert.ok(await cdp.eval("document.querySelector('.trust-modal__submit')?.disabled"),'Report unexpectedly enabled without category')
  await cdp.click('.trust-report-option','Khác')
  assert.ok(await cdp.eval("document.querySelector('.trust-modal__submit')?.disabled"),'Other category must require details')
  const inputDone=await cdp.eval(`(()=>{const el=document.querySelector('.trust-modal textarea');if(!el)return false;Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(el,'Phan hoi QA ve vang mat - local only');el.dispatchEvent(new Event('input',{bubbles:true}));return true})()`)
  assert.ok(inputDone,'Could not enter local-only report details')
  await captureEvidence('phase5-worker-report.png')
  await cdp.click('.trust-modal__submit','Gửi báo cáo')
  await cdp.wait("!document.querySelector('#report-modal-title')",'Worker report saved',18000)
  assert.equal(dbExec(`select count(*) from public.reports where booking_id='${absentBooking}'
    and target_type='business' and category='other'`),'1')
  log('Worker reports no-show disagreement via browser with required details')
  const duplicateReport=await worker.rpc('create_booking_report',{
    p_booking_id:absentBooking,p_actor_side:'worker',p_category:'other',p_details:'QA duplicate'
  })
  assert.ok(duplicateReport.error?.message?.includes('REPORT_ALREADY_SUBMITTED'),'Duplicate Worker report was accepted')
  log('server rejects duplicate report for same Worker booking')

  // Emulate mobile viewport and assert no horizontal layout overflow on core screens.
  const sizes=[{name:'mobile390',width:390,height:844},{name:'mobile375',width:375,height:812}]
  for(const size of sizes){
    await cdp.call('Emulation.setDeviceMetricsOverride',{
      width:size.width,height:size.height,deviceScaleFactor:1,mobile:true,screenWidth:size.width,screenHeight:size.height
    })
    await cdp.call('Page.navigate',{url:base+'/my-shifts?tab=past'})
    await cdp.wait(`document.body.innerText.includes(${JSON.stringify(absent.title)})`,'Mobile Worker history',22000)
    await snooze(250)
    const dimensions=await cdp.eval('({innerWidth:innerWidth,scrollWidth:document.documentElement.scrollWidth,viewportWidth:document.documentElement.clientWidth})')
    assert.ok(dimensions.scrollWidth<=dimensions.viewportWidth+2,
      size.name+' horizontal overflow: '+JSON.stringify(dimensions))
    await captureEvidence('phase5-'+size.name+'-worker-history.png')
    log(size.width+'px mobile Worker history has no horizontal overflow')
    await cdp.call('Page.navigate',{url:base+'/'})
    await cdp.wait("Boolean(document.querySelector('.site-shell') && document.querySelector('.topbar'))",'Mobile public homepage')
    const homeSize=await cdp.eval('({scrollWidth:document.documentElement.scrollWidth,viewportWidth:document.documentElement.clientWidth})')
    assert.ok(homeSize.scrollWidth<=homeSize.viewportWidth+2,size.name+' homepage overflow: '+JSON.stringify(homeSize))
    await captureEvidence('phase5-'+size.name+'-home.png')
    log(size.width+'px mobile homepage has no horizontal overflow')
  }
  await cdp.call('Emulation.clearDeviceMetricsOverride')
}

async function scenario(){
  const anon=localSetup()
  assert.ok(!process.env.CI,'Interactive local browser runner only')
  const target=await startServers(anon)
  cdp=new CDP(target);await cdp.start()
  await cdp.call('Page.navigate',{url:base+'/'})
  await cdp.wait("document.querySelector('.topbar-link') && document.body.innerText.includes('Đăng ca')",'public home')
  log('loaded local ShiftHue homepage')
  await cdp.click('button','Đăng ca tìm người')
  await cdp.wait("document.querySelector('#auth-modal-title')?.textContent.includes('Đăng nhập')",'Business authentication modal')
  log('Business CTA opens authentication')
  await cdp.click('.auth-tabs button','Đăng ký')
  await cdp.fill('Tên của bạn','QA Local')
  await cdp.fill('Email',email)
  await cdp.fill('Mật khẩu',password)
  cleanupNeeded=true
  await cdp.click('.auth-form button[type=submit]','Đăng ký')
  await cdp.wait("document.querySelector('.form-message--success') || !document.querySelector('#auth-modal-title') || document.querySelector('.form-message--error')",'signup')
  const signupError=await cdp.eval("document.querySelector('.form-message--error')?.textContent||''")
  assert.equal(signupError,'','Local signup failed')
  if(await cdp.eval("Boolean(document.querySelector('.form-message--success'))")){
    assert.ok(await confirmViaLocalMail(),'Could not confirm local signup via Mailpit')
    await cdp.click('.auth-tabs button','Đăng nhập')
    await cdp.fill('Email',email)
    await cdp.fill('Mật khẩu',password)
    await cdp.click('.auth-form button[type=submit]','Đăng nhập')
  }
  await cdp.wait("Boolean(document.querySelector('#business-create-title') || document.querySelector('.business-onboarding-page'))",'workplace creation continuation',12000)
  log('authenticated and continued to Business')
  // The onboarding page may paint briefly before its useEffect opens the intent modal.
  let intentRetained = false
  try{
    await cdp.wait("Boolean(document.querySelector('#business-create-title'))",'automatic create workplace modal',4500)
    intentRetained = true
  }catch{}
  if(!intentRetained){
    console.log('GAP UI Business intent: auto-create modal did not open; using explicit onboarding action')
    await cdp.click('.business-onboarding-page button','Tạo nơi làm việc')
    await cdp.wait("Boolean(document.querySelector('#business-create-title'))",'create workplace modal')
  }
  await cdp.fill('Tên nơi làm việc',businessName)
  await cdp.fill('Địa chỉ','25 Local QA Street Hue')
  await cdp.fill('Tên người liên hệ','Local QA')
  await cdp.fill('Số điện thoại','0900111234')
  await cdp.click('.business-form-modal button[type=submit]','Tạo nơi làm việc')
  await cdp.wait("Boolean(document.querySelector('.business-editor-form') || (location.pathname.startsWith('/business/') && !document.querySelector('#business-create-title')) || document.querySelector('.business-form-modal .form-message--error'))",'create business',18000)
  const createError=await cdp.eval("document.querySelector('.business-form-modal .form-message--error')?.textContent||''")
  assert.equal(createError,'','Create Business RPC failed')
  log('created workplace via local UI')
  let shiftEditorAuto = await cdp.eval("Boolean(document.querySelector('.business-editor-form'))")
  if(!shiftEditorAuto){
    try{await cdp.wait("Boolean(document.querySelector('.business-editor-form'))",'automatic shift editor',4000);shiftEditorAuto=true}catch{}
  }
  if(!shiftEditorAuto){
    console.log('GAP UI Business continuation: expected shift editor; observed dashboard')
    await cdp.wait("Boolean([...document.querySelectorAll('button')].find(e=>e.textContent.includes('Tạo ca mới')))",'Business dashboard')
    await cdp.click('button','+ Tạo ca mới')
    await cdp.wait("Boolean(document.querySelector('.business-editor-form'))",'manual open shift editor',12000)
  }
  log(shiftEditorAuto ? 'automatically continued into shift editor' : 'opened shift editor manually')
  assert.ok(intentRetained && shiftEditorAuto, 'Business CTA must preserve intent through account and workplace creation')
  await cdp.fill('Tên ca',shiftTitle)
  await cdp.fill('Mô tả công việc','Automated local-only QA shift')
  await cdp.click('.business-calendar-trigger','Chọn ngày làm')
  await cdp.click('.business-daypicker-shortcut','Ngày mai')
  await cdp.select('shift-start-time','17:00')
  await cdp.select('shift-end-time','21:00')
  await cdp.fill('Số người','2')
  await cdp.fill('Tiền công / người','150000')
  await cdp.click('.business-editor-actions button','Lưu nháp')
  await cdp.wait("location.pathname.includes('/shifts/') && Boolean(document.querySelector('.business-roster-action--publish'))",'save draft',16000)
  const draftURL=await cdp.eval('location.pathname')
  assert.equal(dbExec(`select status from public.shifts where title='${safeSql(shiftTitle)}'`),'draft','Saved shift is not a draft')
  log('saved draft through UI and verified draft row')
  await cdp.click('.business-roster-action--publish','Đăng ca')
  await cdp.wait("!document.querySelector('.business-roster-action--publish') && Boolean(document.querySelector('.business-roster-heading'))",'publish existing draft',16000)
  assert.equal(await cdp.eval('location.pathname'),draftURL,'Publish created a different shift route')
  log('published existing draft without changing its route')
  const found = dbExec(`select status from public.shifts where title='${safeSql(shiftTitle)}'`)
  assert.equal(found,'open','Shift database status not open')
  log('verified published shift persisted in local Postgres')
  await cdp.eval('localStorage.clear(); sessionStorage.clear();')
  await cdp.call('Page.navigate',{url:base+'/'})
  await cdp.wait(`document.body.innerText.includes(${JSON.stringify(shiftTitle)})`,'public worker feed',25000)
  log('published shift visible in logged-out Worker feed')
  const createCall = network.find(x=>x.route==='/rest/v1/rpc/create_business' && x.status>=200 && x.status<300)
  const shiftCalls = network.filter(x=>x.route==='/rest/v1/rpc/save_business_shift_v2' && x.status>=200 && x.status<300)
  assert.ok(createCall, 'No successful create_business network response observed in browser')
  assert.ok(shiftCalls.length>=2, 'Expected successful draft and publish RPC responses in browser')
  log('confirmed browser network responses for Business creation, draft and publish')
  await captureEvidence('business-worker-feed.png')
  if(phase3)await phase3Scenario(anon)
  if(phase4)await phase4Scenario(anon)
  if(phase5)await phase5Scenario(anon)
}
let ok=false
try{
  await scenario()
  ok=true
  console.log('SCENARIO PASS', checks.length+' checks; verifying cleanup before final acceptance')
}catch(error){
  console.error('UI FAIL/BLOCKED: '+error.message)
  console.log('Checks completed:',checks.length)
  process.exitCode=1
}finally{
  if(!ok)await captureEvidence(phase5?'phase5-e2e-failure.png':phase4?'phase4-e2e-failure.png':phase3?'phase3-e2e-failure.png':'business-e2e-failure.png').catch(()=>{})
  let cleanupOk=false
  try{cleanup();cleanupOk=true}catch(error){console.error('CLEANUP BLOCKED: '+error.message);process.exitCode=1}
  if(ok&&cleanupOk)console.log((phase5?'PHASE 5 ':phase4?'PHASE 4 ':phase3?'PHASE 3 ':'')+'UI PASS',checks.length+' checks; cleanup verified')
  try {
    mkdirSync(evidenceDir, {recursive:true})
    const sha=spawnSync('git',['rev-parse','--short','HEAD'],{encoding:'utf8'}).stdout.trim()
    writeFileSync(join(evidenceDir,phase5?'phase5-e2e-latest.json':phase4?'phase4-e2e-latest.json':phase3?'phase3-e2e-latest.json':'business-e2e-latest.json'), JSON.stringify({
      timestamp:new Date().toISOString(), commit:sha, environment:'LOCAL_ONLY', phase:phase5?'PHASE_5':phase4?'PHASE_4':phase3?'PHASE_3':'PHASE_2',
      status:ok&&cleanupOk?'UI_PASS':'FAILED_OR_BLOCKED', cleanup:cleanupOk?'VERIFIED':'FAILED',
      steps:checks,
      network:network.filter(x=>x.route.startsWith('/rest/v1/rpc/')).map(x=>({route:x.route,status:x.status})),
      notes:'Disposable local Auth fixtures. No production connection. Local DB cleanup is verified separately.',
    },null,2)+'\n')
  }catch(error){console.error('EVIDENCE WRITE FAILED: '+error.message);process.exitCode=1}
  try{cdp?.ws.close()}catch{}
  for(const proc of [edge,vite]){
    if(proc?.pid){try{process.kill(-proc.pid,'SIGTERM')}catch{}}
  }
  if(profile){await snooze(450);try{rmSync(profile,{recursive:true,force:true})}catch{}}
  console.log('LOCAL BROWSER TEST END; no production touched')
}
