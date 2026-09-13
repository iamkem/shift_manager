import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')

test('app uses the first-party URL navigation layer', () => {
  assert.match(appSource, /useAppNavigation/)
  assert.doesNotMatch(appSource, /function usePathname\(/)
})

test('unsupported routes render a global not-found state', () => {
  assert.match(appSource, /route\.kind === 'not_found'/)
  assert.match(appSource, /Không tìm thấy trang/)
  assert.match(appSource, /Về trang chính/)
})
