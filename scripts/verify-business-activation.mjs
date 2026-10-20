import { existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const targetedTests = [
  'tests/business-activation-flow.test.ts',
  'tests/business-draft-publish-ui.test.ts',
  'tests/business-shift-form.test.ts',
  'tests/business-anti-abuse.test.ts',
  'tests/security-phase2-hardening.test.ts',
]

function execute(label, command, args, options = {}) {
  console.log('\n=== ' + label + ' ===')
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: 'inherit',
    timeout: 180_000,
    shell: process.platform === 'win32' && command === 'npm',
    ...options,
  })
  if (result.error) {
    console.error('BLOCKED ' + label + ': ' + result.error.message)
    return false
  }
  if (result.status !== 0) {
    console.error('FAIL ' + label + ': exit=' + result.status)
    return false
  }
  console.log('PASS ' + label)
  return true
}

function localStatus() {
  const result = spawnSync('supabase', ['status', '-o', 'json'], {
    cwd: root,
    encoding: 'utf8',
    timeout: 15_000,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  if (result.error || result.status !== 0) return false
  try {
    const status = JSON.parse(result.stdout)
    return status.API_URL === 'http://127.0.0.1:54321'
  } catch {
    return false
  }
}

function doctor() {
  console.log('ShiftHue verification doctor')
  const required = ['package.json', 'scripts/local-marketplace-auth-smoke.mjs', ...targetedTests]
  const missing = required.filter((file) => !existsSync(join(root, file)))
  const [major, minor] = process.versions.node.split('.').map(Number)
  const nodeOk = major > 20 || (major === 20 && minor >= 19)
  console.log(nodeOk ? 'PASS Node version' : 'BLOCKED Node >=20.19 required')
  console.log(missing.length === 0 ? 'PASS required files' : 'BLOCKED missing files: ' + missing.join(', '))
  console.log(localStatus()
    ? 'READY local Supabase at http://127.0.0.1:54321'
    : 'BLOCKED local RPC verification: start isolated local Supabase/Docker first')
  console.log('NOTE offline quality gate does not exercise the browser; run npm run verify:business:ui on macOS for local Edge E2E')
  return nodeOk && missing.length === 0
}

const flags = process.argv.slice(2)
if (flags.some((flag) => !['--doctor', '--local-rpc'].includes(flag)) ||
    (flags.includes('--doctor') && flags.includes('--local-rpc'))) {
  console.error('Usage: node scripts/verify-business-activation.mjs [--doctor | --local-rpc]')
  process.exitCode = 2
} else if (flags.includes('--doctor')) {
  if (!doctor()) process.exitCode = 2
} else if (flags.includes('--local-rpc')) {
  if (!doctor() || !localStatus()) {
    console.error('BLOCKED: refusing local RPC smoke without confirmed loopback Supabase')
    process.exitCode = 2
  } else if (!execute('local authenticated RPC smoke', process.execPath, [
    'scripts/local-marketplace-auth-smoke.mjs',
  ])) {
    process.exitCode = 1
  }
} else {
  if (!doctor()) {
    process.exitCode = 2
  } else {
    const checks = [
      ['business activation and security regression tests', process.execPath, ['--test', ...targetedTests]],
      ['TypeScript check', 'npm', ['run', 'typecheck']],
      ['production build (local only)', 'npm', ['run', 'build']],
    ]
    let passed = 0
    for (const [label, command, args] of checks) {
      if (!execute(label, command, args)) {
        process.exitCode = 1
        break
      }
      passed += 1
    }
    console.log('\nVerification checks passed: ' + passed + '/' + checks.length)
    console.log('LIMIT: this command did not run local browser E2E or verify production; use npm run verify:business:ui separately')
  }
}
