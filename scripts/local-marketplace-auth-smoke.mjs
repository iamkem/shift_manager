// Run only against a healthy LOCAL Supabase stack:
//   node scripts/local-marketplace-auth-smoke.mjs
// Uses real local Auth JWTs and PostgREST RPCs, then cleans its own records.
// Never connects to production or stores credentials in source code.

import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const rawEnv = execFileSync('supabase', ['status', '-o', 'env'], {
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'ignore'],
})
const env = Object.fromEntries(
  rawEnv.split('\n').filter((line) => line.includes('=')).map((line) => {
    const pos = line.indexOf('=')
    return [line.slice(0, pos), line.slice(pos + 1).replace(/^["']|["']$/g, '')]
  }),
)

assert.equal(env.API_URL, 'http://127.0.0.1:54321', 'This smoke test is LOCAL ONLY')
assert.ok(env.ANON_KEY && env.SERVICE_ROLE_KEY, 'Missing local Supabase keys')

const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const root = createClient(env.API_URL, env.SERVICE_ROLE_KEY, options)
const makeClient = () => createClient(env.API_URL, env.ANON_KEY, options)
const password = `Qa-${randomUUID()}!A9`
const createdUserIds = []
const createdBusinessIds = []

async function createSignedInUser(domain) {
  const email = `local-security-${randomUUID()}@${domain}`
  const signupClient = makeClient()
  const signup = await signupClient.auth.signUp({
    email, password, options: { data: { display_name: 'Local Security QA' } },
  })
  assert.ifError(signup.error)
  assert.ok(signup.data.user?.id, 'Auth did not create a local user')
  const userId = signup.data.user.id
  createdUserIds.push(userId)

  if (!signup.data.session) {
    // Local fixture only: email confirmation itself is NOT under test here.
    const confirmed = await root.auth.admin.updateUserById(userId, { email_confirm: true })
    assert.ifError(confirmed.error)
  }

  const client = makeClient()
  const signIn = await client.auth.signInWithPassword({ email, password })
  assert.ifError(signIn.error)
  assert.ok(signIn.data.session?.access_token, 'Expected an actual Auth JWT')
  return client
}

async function createBusiness(client, name, phone) {
  const { data, error } = await client.rpc('create_business', {
    p_name: name, p_address: '25 Local QA Street, Hue',
    p_contact_name: 'Local QA Owner', p_contact_phone: phone,
  })
  assert.ifError(error)
  assert.ok(data, 'Business RPC did not return an ID')
  createdBusinessIds.push(data)
  return data
}

async function saveShift(client, businessId, publish) {
  const { data, error } = await client.rpc('save_business_shift_v2', {
    p_business_id: businessId,
    p_shift_id: null,
    p_job_type: 'service',
    p_title: 'Local Shift QA Only',
    p_description: 'Not a real shift. Local Supabase automated test.',
    p_starts_at: new Date(Date.now() + 2 * 86400_000).toISOString(),
    p_ends_at: new Date(Date.now() + 2 * 86400_000 + 4 * 3600_000).toISOString(),
    p_slots_total: 1,
    p_pay_amount_vnd: 150000,
    p_address: '25 Local QA Street, Hue',
    p_latitude: null,
    p_longitude: null,
    p_location_note: null,
    p_requirements: [],
    p_benefits: [],
    p_publish: publish,
  })
  return { data, error }
}

function assertUuid(id) {
  assert.match(id, /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i)
  return id
}

function localSql(sql) {
  return execFileSync('docker', [
    'exec', 'supabase_db_shifthue', 'psql', '-X', '-U', 'postgres', '-d', 'postgres',
    '-v', 'ON_ERROR_STOP=1', '-Atqc', sql,
  ], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

async function businessStatus(id) {
  return localSql(`select marketplace_status from public.businesses where id='${assertUuid(id)}'::uuid`)
}

try {
  const legit = await createSignedInUser('example.com')
  const legitBusiness = await createBusiness(legit, 'Local Authorized Business', '0900111222')
  assert.equal(await businessStatus(legitBusiness), 'active')
  const normalPublish = await saveShift(legit, legitBusiness, true)
  assert.ifError(normalPublish.error)
  assert.ok(normalPublish.data)
  console.log('PASS local Auth JWT + legitimate Business + public shift RPC')

  const flagged = await createSignedInUser('bbjbinin.mn')
  const flaggedBusiness = await createBusiness(flagged, 'Local Flagged Business', '0900111223')
  assert.equal(await businessStatus(flaggedBusiness), 'restricted')
  const draft = await saveShift(flagged, flaggedBusiness, false)
  assert.ifError(draft.error)
  assert.ok(draft.data)
  const blocked = await saveShift(flagged, flaggedBusiness, true)
  assert.ok(blocked.error?.message?.includes('WORKPLACE_RESTRICTED'), 'Restricted Business unexpectedly published')
  console.log('PASS local Auth JWT + blocked known-domain publication + draft')

  const { data: visible, error: feedError } = await legit.rpc('get_open_shifts')
  assert.ifError(feedError)
  assert.ok(Array.isArray(visible) && visible.some((x) => x.shift_id === normalPublish.data), 'Legitimate shift absent from discovery')
  assert.ok(!visible.some((x) => x.business_id === flaggedBusiness), 'Flagged Business visible in discovery')
  console.log('PASS worker discovery shows legitimate shift, excludes restricted Business')
} finally {
  // Local-only superuser cleanup: direct REST table access is intentionally revoked.
  // Never modify production; the API URL assertion at startup prevents that.
  for (const id of createdBusinessIds) {
    localSql(`delete from public.businesses where id='${assertUuid(id)}'::uuid`)
  }
  for (const id of createdUserIds) {
    localSql(`delete from auth.users where id='${assertUuid(id)}'::uuid`)
  }
  console.log('LOCAL CLEANUP DONE')
}
