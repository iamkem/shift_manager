// Replay the marketplace-hold scenarios on a disposable LOCAL Supabase database.
// Refuses any URL that is not loopback. The SQL file rolls back its own rows.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'

const rawEnv = execFileSync('supabase', ['status', '-o', 'env'], {
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'pipe'],
})
const env = Object.fromEntries(
  rawEnv.split('\n').filter((line) => line.includes('=')).map((line) => {
    const pos = line.indexOf('=')
    return [line.slice(0, pos), line.slice(pos + 1).replace(/^["']|["']$/g, '')]
  }),
)

const dbUrl = env.DB_URL || ''
let host = ''
try {
  host = new URL(dbUrl).hostname
} catch {
  host = ''
}
assert.ok(
  host === '127.0.0.1' || host === 'localhost',
  'Refusing to run marketplace scenarios: database host is not loopback',
)

const file = resolve('tests/sql/low_trust_marketplace_scenarios.sql')
execFileSync('psql', [dbUrl, '-v', 'ON_ERROR_STOP=1', '-f', file], {
  stdio: 'inherit',
})
console.log('LOCAL TRUST SCENARIOS PASSED')
