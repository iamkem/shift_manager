import { spawn, spawnSync } from 'node:child_process'

function isLoopbackHost(hostname) {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1'
}

function loadLocalStatus() {
  const result = spawnSync('supabase', ['status', '-o', 'json'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })

  if (result.status !== 0) {
    throw new Error(result.stderr?.trim() || 'SUPABASE_LOCAL_UNAVAILABLE')
  }

  const status = JSON.parse(result.stdout)
  const apiUrl = new URL(status.API_URL)
  const dbUrl = new URL(status.DB_URL)

  if (!isLoopbackHost(apiUrl.hostname) || !isLoopbackHost(dbUrl.hostname)) {
    throw new Error('QA_LOCAL_ONLY')
  }

  const anonKey = status.PUBLISHABLE_KEY || status.ANON_KEY
  if (!anonKey) throw new Error('QA_LOCAL_ANON_KEY_MISSING')

  return { apiUrl: status.API_URL, anonKey }
}

try {
  const local = loadLocalStatus()
  const child = spawn('vite', [], {
    stdio: 'inherit',
    env: {
      ...process.env,
      VITE_SUPABASE_URL: local.apiUrl,
      VITE_SUPABASE_ANON_KEY: local.anonKey,
    },
  })

  child.on('exit', (code, signal) => {
    if (signal) process.kill(process.pid, signal)
    else process.exitCode = code ?? 1
  })
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}
