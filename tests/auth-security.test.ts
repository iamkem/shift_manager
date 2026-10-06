import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { buildOAuthRedirectUrl } from '../src/domain/auth.ts'

const indexSource = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
const packageJson = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const supabaseSource = readFileSync(new URL('../src/lib/supabase.ts', import.meta.url), 'utf8')
const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))

test('OAuth return URL stays first-party and removes auth callback parameters', () => {
  assert.equal(
    buildOAuthRedirectUrl('https://shifthue.vn/business?tab=shifts&code=secret-code#error=ignored'),
    'https://shifthue.vn/business?tab=shifts',
  )
  assert.equal(
    buildOAuthRedirectUrl('https://shifthue.vn/?error=access_denied&error_description=nope'),
    'https://shifthue.vn/',
  )
  assert.equal(
    buildOAuthRedirectUrl('http://localhost:5173/shifts/abc?job=event'),
    'http://localhost:5173/shifts/abc?job=event',
  )
})

test('Supabase browser SDK is bundled at an exact version instead of loaded from a moving CDN tag', () => {
  assert.doesNotMatch(indexSource, /cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js/)
  assert.equal(packageJson.dependencies['@supabase/supabase-js'], '2.116.0')
  assert.match(supabaseSource, /from '@supabase\/supabase-js'/)
  assert.doesNotMatch(supabaseSource, /globalThis[\s\S]*supabase\?/)
})

test('production responses include baseline browser security headers', () => {
  const headers = (vercel.headers ?? [])
    .flatMap((rule: { headers?: Array<{ key: string; value: string }> }) => rule.headers ?? [])
  const byName = new Map(headers.map((item: { key: string; value: string }) => [item.key.toLowerCase(), item.value]))

  assert.equal(byName.get('strict-transport-security'), 'max-age=31536000; includeSubDomains')
  assert.equal(byName.get('x-content-type-options'), 'nosniff')
  assert.equal(byName.get('x-frame-options'), 'DENY')
  assert.equal(byName.get('referrer-policy'), 'strict-origin-when-cross-origin')
  assert.equal(byName.get('permissions-policy'), 'camera=(), microphone=()')

  const cspReportOnly = byName.get('content-security-policy-report-only') ?? ''
  assert.match(cspReportOnly, /default-src 'self'/)
  assert.match(cspReportOnly, /object-src 'none'/)
  assert.match(cspReportOnly, /frame-ancestors 'none'/)
  assert.match(cspReportOnly, /https:\/\/challenges\.cloudflare\.com/)
  assert.match(cspReportOnly, /https:\/\/maps\.googleapis\.com/)
  assert.match(cspReportOnly, /https:\/\/svzywsimibnedhamyhaq\.supabase\.co/)
})
