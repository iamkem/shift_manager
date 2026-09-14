import fs from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const fixturePath = fileURLToPath(new URL('../supabase/fixtures/notification-smoke.sql', import.meta.url))
const configPath = fileURLToPath(new URL('../supabase/config.toml', import.meta.url))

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

  return status
}

function loadProjectId() {
  const config = fs.readFileSync(configPath, 'utf8')
  const match = config.match(/^project_id\s*=\s*"([^"]+)"/m)
  if (!match?.[1]) throw new Error('QA_LOCAL_PROJECT_ID_MISSING')
  if (match[1] !== 'shifthue') throw new Error('QA_LOCAL_ONLY')
  return match[1]
}

function resolveLocalDbContainer(projectId) {
  const result = spawnSync(
    'docker',
    [
      'ps',
      '--filter',
      `label=com.supabase.cli.project=${projectId}`,
      '--filter',
      'name=supabase_db_',
      '--format',
      '{{.Names}}',
    ],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  )

  if (result.status !== 0) {
    throw new Error(result.stderr?.trim() || 'QA_LOCAL_DOCKER_UNAVAILABLE')
  }

  const containers = result.stdout.split('\n').map((name) => name.trim()).filter(Boolean)
  if (containers.length !== 1) throw new Error('QA_LOCAL_DB_CONTAINER_NOT_FOUND')
  return containers[0]
}

function runFixture(containerName) {
  const sql = fs.readFileSync(fixturePath, 'utf8')
  const result = spawnSync(
    'docker',
    [
      'exec',
      '-i',
      containerName,
      'psql',
      '-U',
      'postgres',
      '-d',
      'postgres',
      '-v',
      'ON_ERROR_STOP=1',
    ],
    {
      input: sql,
      encoding: 'utf8',
      stdio: ['pipe', 'inherit', 'inherit'],
    },
  )

  if (result.status !== 0) throw new Error('QA_FIXTURE_FAILED')
}

try {
  loadLocalStatus()
  const projectId = loadProjectId()
  const containerName = resolveLocalDbContainer(projectId)
  runFixture(containerName)
  console.log('ShiftHuế notification smoke passed on local Supabase.')
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}
