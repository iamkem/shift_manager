import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const config = JSON.parse(
  await readFile(new URL('../vercel.json', import.meta.url), 'utf8'),
) as { rewrites?: Array<{ source?: string; destination?: string }> }

test('Vercel serves the Vite app shell for first-party deep links', () => {
  assert.deepEqual(config.rewrites, [
    { source: '/(.*)', destination: '/index.html' },
  ])
})
