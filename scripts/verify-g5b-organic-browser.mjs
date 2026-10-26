// SH-FB-001 browser QA: local Vite, in-memory mock API, restricted browser network.
// No Supabase database, production endpoint, credentials, or real auth operations.
// Run: node scripts/verify-g5b-organic-browser.mjs
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { createConnection } from 'node:net'
import { spawn, execFileSync } from 'node:child_process'
import { randomBytes, createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
const events = []
const blockedExternal = []
const forbiddenApi = []
const checks = []
const heldFeed = []
const check = message => { checks.push(message); console.log('PASS', message) }
const timeoutMs = 17000
const campaign = 'utm_source=facebook&utm_medium=organic_social&utm_campaign=g5b_facebook_pilot&utm_content=staff_absent_post01'
const head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
const candidateFingerprint = createHash('sha256')
  .update(execFileSync('git', ['diff', 'HEAD', '--', 'src/App.tsx', 'src/domain/analytics.ts', 'tests/analytics-data.test.ts', 'tests/analytics.test.ts', 'tests/public-home-ui.test.ts']))
  .update(readFileSync(new URL(import.meta.url)))
  .digest('hex')
let api = null, vite = null, edge = null, cdp = null, profile = null
let apiPort, vitePort, edgePort, feedHeld = true
let failure = null
let cleanupVerified = false

function bind(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolve(server.address().port))
  })
}
async function freePort() {
  const server = createServer()
  const port = await bind(server)
  await new Promise(resolve => server.close(resolve))
  return port
}
async function awaitCondition(fn, label, timeout = timeoutMs) {
  let lastError
  const until = Date.now() + timeout
  while (Date.now() < until) {
    try { if (await fn()) return } catch (error) { lastError = error }
    await sleep(130)
  }
  throw new Error('Timeout ' + label + (lastError ? ': ' + lastError.message : ''))
}
function isPortOpen(port) {
  return new Promise(resolve => {
    const sock = createConnection({ host: '127.0.0.1', port })
    sock.once('connect', () => { sock.destroy(); resolve(true) })
    sock.once('error', () => resolve(false))
    sock.setTimeout(900, () => { sock.destroy(); resolve(false) })
  })
}
async function terminate(child, label) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return
  child.kill('SIGTERM')
  await Promise.race([
    new Promise(resolve => child.once('exit', resolve)),
    sleep(3200),
  ])
  if (child.exitCode === null && child.signalCode === null) {
    child.kill('SIGKILL')
    await Promise.race([
      new Promise(resolve => child.once('exit', resolve)),
      sleep(3200),
    ])
  }
  assert.ok(child.exitCode !== null || child.signalCode !== null, label + ' did not exit')
}

class Browser {
  constructor(url, allowedOrigins) {
    this.socket = new WebSocket(url)
    this.pending = new Map()
    this.nextId = 0
    this.allowedOrigins = new Set(allowedOrigins)
    this.errors = []
    this.socket.addEventListener('message', event => {
      const message = JSON.parse(event.data)
      if (message.method === 'Fetch.requestPaused') {
        const { requestId, request } = message.params
        let allowed = false
        try { allowed = this.allowedOrigins.has(new URL(request.url).origin) } catch { /* deny */ }
        if (allowed) {
          void this.call('Fetch.continueRequest', { requestId }).catch(e => this.errors.push('fetch continue: ' + e.message))
        } else {
          blockedExternal.push(new URL(request.url).origin)
          void this.call('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' }).catch(e => this.errors.push('fetch deny: ' + e.message))
        }
      }
      if (message.method === 'Runtime.exceptionThrown') {
        this.errors.push('JavaScript exception: ' + message.params.exceptionDetails?.text)
      }
      if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
        this.errors.push('Browser console error')
      }
      if (!message.id) return
      const pending = this.pending.get(message.id)
      if (!pending) return
      this.pending.delete(message.id)
      message.error ? pending.reject(new Error(message.error.message)) : pending.resolve(message.result)
    })
  }
  async start() {
    await new Promise((resolve, reject) => {
      this.socket.addEventListener('open', resolve, { once: true })
      this.socket.addEventListener('error', reject, { once: true })
    })
    await Promise.all([this.call('Page.enable'), this.call('Runtime.enable'), this.call('Network.enable')])
    await this.call('Fetch.enable', { patterns: [{ urlPattern: '*' }] })
  }
  call(method, params = {}) {
    const id = ++this.nextId
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.socket.send(JSON.stringify({ id, method, params }))
      setTimeout(() => {
        if (!this.pending.has(id)) return
        this.pending.delete(id)
        reject(new Error('CDP timeout: ' + method))
      }, timeoutMs).unref()
    })
  }
  async eval(expression) {
    const response = await this.call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (response.exceptionDetails) throw new Error('Browser evaluate failed')
    return response.result.value
  }
  async open(url, expectedHeading) {
    await this.call('Page.navigate', { url })
    await awaitCondition(() => this.eval('document.querySelector("h1")?.textContent?.trim() === ' + JSON.stringify(expectedHeading)), 'heading ' + expectedHeading)
  }
  close() { this.socket.close() }
}

try {
  api = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1')
    const body = await new Promise(resolve => {
      const chunks = []
      req.on('data', chunk => chunks.push(chunk))
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    })
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Headers', req.headers['access-control-request-headers'] || 'authorization,apikey,x-client-info,content-type,prefer')
    res.setHeader('Access-Control-Allow-Private-Network', 'true')
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
    res.setHeader('Content-Type', 'application/json')
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return }
    if (req.method !== 'POST' || !['/rest/v1/rpc/get_open_shifts', '/rest/v1/rpc/track_analytics_event'].includes(url.pathname)) {
      forbiddenApi.push(req.method + ' ' + url.pathname)
      res.writeHead(403); res.end('{"message":"Mock rejected unexpected API"}'); return
    }
    const rpc = url.pathname.split('/').at(-1)
    if (rpc === 'get_open_shifts') {
      if (feedHeld) { heldFeed.push(res); return }
      res.writeHead(200); res.end('[]'); return
    }
    let payload = null
    try { payload = JSON.parse(body) } catch { /* logged as invalid payload */ }
    if (payload === null || typeof payload.p_event_name !== 'string') {
      forbiddenApi.push('Malformed track_analytics_event')
      res.writeHead(400); res.end('{"message":"Invalid analytics body"}'); return
    }
    events.push(payload)
    res.writeHead(200); res.end('null')
  })
  apiPort = await bind(api)
  vitePort = await freePort()
  edgePort = await freePort()
  const appOrigin = 'http://127.0.0.1:' + vitePort
  const apiOrigin = 'http://127.0.0.1:' + apiPort
  vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(vitePort), '--strictPort'], {
    cwd: process.cwd(), stdio: 'ignore',
    env: {
      ...process.env,
      VITE_SUPABASE_URL: apiOrigin,
      VITE_SUPABASE_ANON_KEY: 'g5b-mock-public-no-real-key',
      VITE_TURNSTILE_SITE_KEY: '',
      VITE_GOOGLE_MAPS_API_KEY: '',
    },
  })
  await awaitCondition(async () => {
    const r = await fetch(appOrigin, { signal: AbortSignal.timeout(850) })
    return r.ok
  }, 'local Vite started')
  profile = mkdtempSync(join(tmpdir(), 'shifthue-g5b-edge-'))
  edge = spawn('/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', [
    '--headless=new', '--disable-gpu', '--disable-extensions', '--no-first-run',
    '--no-default-browser-check', '--disable-background-networking',
    '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=' + edgePort,
    '--user-data-dir=' + profile, 'about:blank',
  ], { stdio: 'ignore' })
  let tab
  await awaitCondition(async () => {
    const r = await fetch('http://127.0.0.1:' + edgePort + '/json/list', { signal: AbortSignal.timeout(800) })
    tab = (await r.json()).find(t => t.type === 'page' && t.webSocketDebuggerUrl)
    return Boolean(tab)
  }, 'headless Edge')
  cdp = new Browser(tab.webSocketDebuggerUrl, [appOrigin, apiOrigin])
  await cdp.start()
  await cdp.open(appOrigin + '/?' + campaign, 'Thiếu người cho một ca?')
  assert.deepEqual(await cdp.eval('({businessOnly:document.querySelector("main")?.classList.contains("public-home--business-only"),businessFirst:document.querySelector("main")?.classList.contains("public-home--business-first")})'), { businessOnly: true, businessFirst: true })
  check('Facebook Organic renders Business-only hero in real Edge')
  await awaitCondition(() => heldFeed.length > 0, 'held worker inventory request')
  await awaitCondition(() => events.some(e => e.p_event_name === 'public_home_viewed'), 'organic pageview before feed resolves')
  const view = events.find(e => e.p_event_name === 'public_home_viewed')
  for (const [key, value] of [['p_utm_source','facebook'],['p_utm_medium','organic_social'],['p_utm_campaign','g5b_facebook_pilot'],['p_utm_content','staff_absent_post01']]) {
    assert.equal(view[key], value)
  }
  check('Anonymous organic view logged before Worker feed finishes, with exact UTM')
  feedHeld = false
  for (const response of heldFeed.splice(0)) { response.writeHead(200); response.end('[]') }
  assert.equal(await cdp.eval('(()=>{const button=[...document.querySelectorAll("main button")].find(b=>b.textContent.trim()==="Đăng ca tìm người");if(!button)return false;button.click();return true})()'), true)
  await awaitCondition(() => cdp.eval('location.pathname === "/business" && new URLSearchParams(location.search).get("intent")==="create_shift"'), 'Business create-shift route')
  await awaitCondition(() => events.some(e => e.p_event_name === 'public_home_business_cta_clicked'), 'Business CTA event')
  const cta = events.find(e => e.p_event_name === 'public_home_business_cta_clicked')
  for (const key of ['p_utm_source','p_utm_medium','p_utm_campaign','p_utm_content']) {
    assert.equal(cta[key], view[key], 'CTA UTM retained: ' + key)
  }
  check('CTA routes to create_shift and retains four UTM values')
  await cdp.open(appOrigin + '/', 'Rảnh ca nào, làm ca đó.')
  check('Unattributed homepage remains Worker-first')
  await cdp.open(appOrigin + '/?utm_source=meta&utm_campaign=business_validation_v3&utm_content=staff_absent', 'Thiếu người cho một ca?')
  check('Meta V3 remains Business-first')
  assert.equal(forbiddenApi.length, 0, 'Unexpected API requests: ' + forbiddenApi.join(','))
  assert.deepEqual(cdp.errors, [], 'Unexpected browser errors')
  check('Mock API rejects unexpected RPCs; browser network restricted to loopback')
} catch (error) {
  failure = error
} finally {
  try {
    if (cdp) cdp.close()
    await terminate(edge, 'Edge')
    await terminate(vite, 'Vite')
    if (api) {
      for (const res of heldFeed.splice(0)) { try { res.end('[]') } catch {} }
      api.closeAllConnections()
      await new Promise((resolve, reject) => api.close(err => err ? reject(err) : resolve()))
    }
    if (profile) {
      rmSync(profile, { recursive: true, force: true, maxRetries: 12, retryDelay: 200 })
      assert.equal(existsSync(profile), false, 'Browser profile remained on disk')
    }
    if (vitePort) assert.equal(await isPortOpen(vitePort), false, 'Vite port still open')
    if (apiPort) assert.equal(await isPortOpen(apiPort), false, 'API port still open')
    if (edgePort) assert.equal(await isPortOpen(edgePort), false, 'Edge CDP port still open')
    cleanupVerified = true
  } catch (error) {
    failure ??= new Error('Cleanup failure: ' + error.message)
  }
}
if (!failure && cleanupVerified) check('Edge, Vite, mock API and temporary profile cleanup verified')
const report = {
  recordedAt: new Date().toISOString(),
  command: 'node scripts/verify-g5b-organic-browser.mjs',
  baseCommit: head,
  candidateFingerprint,
  status: failure ? 'FAIL' : 'MOCK_BROWSER_PASS',
  testCount: checks.length,
  checks,
  networkPolicy: 'only loopback Vite + in-memory mock API allowed',
  externalRequestsBlocked: blockedExternal.length,
  unexpectedApiCount: forbiddenApi.length,
  browserErrors: cdp?.errors ?? [],
  cleanup: cleanupVerified ? 'VERIFIED' : 'NOT_VERIFIED',
  databaseWrites: 0,
  limitation: 'Real Edge browser, in-memory mocked RPC; not authenticated Supabase, real DB or Phase 5 evidence',
}
mkdirSync('.verification-results', { recursive: true })
writeFileSync('.verification-results/g5b-organic-browser-smoke.json', JSON.stringify(report, null, 2) + '\n')
if (failure) {
  console.error('G5-B MOCK BROWSER QA FAIL', failure.stack || failure)
  console.error('DIAGNOSTICS', { api: forbiddenApi, blocked: blockedExternal.length, errors: cdp?.errors?.slice(0, 8), cleanupVerified })
  process.exitCode = 1
} else {
  console.log('G5-B MOCK BROWSER QA PASS', checks.length + '/' + checks.length, 'candidate=' + candidateFingerprint.slice(0, 16))
}
