import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const config = JSON.parse(
  await readFile(new URL('../vercel.json', import.meta.url), 'utf8'),
) as { rewrites?: Array<{ source?: string; destination?: string }> }

test('Vercel serves social share previews before the Vite app shell fallback', () => {
  assert.deepEqual(config.rewrites, [
    { source: '/share/shifts/:id', destination: '/api/share-shift?id=:id' },
    { source: '/(.*)', destination: '/index.html' },
  ])
})
