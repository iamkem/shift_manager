import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { validateSupportValues } from '../src/domain/support.ts'

const sql = readFileSync(new URL('../supabase/migrations/20260924153000_support_requests.sql', import.meta.url), 'utf8')
const page = readFileSync(new URL('../src/components/SupportPage.tsx', import.meta.url), 'utf8')
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
const home = readFileSync(new URL('../src/components/PublicHome.tsx', import.meta.url), 'utf8')
const homeStyles = readFileSync(new URL('../src/public-home.css', import.meta.url), 'utf8')
const account = readFileSync(new URL('../src/components/AccountHub.tsx', import.meta.url), 'utf8')

test('support content is trimmed and validated consistently before submission', () => {
  assert.equal(validateSupportValues({ kind: 'feedback', subject: '  Ý tưởng  ', message: '  Một lời góp ý rõ ràng  ' }), null)
  assert.equal(validateSupportValues({ kind: 'contact', subject: 'Vấn đề', message: 'Cần liên hệ về ca làm' }), null)
  assert.match(validateSupportValues({ kind: 'feedback', subject: 'ok', message: 'Nội dung rõ ràng' }) ?? '', /Tiêu đề/)
  assert.match(validateSupportValues({ kind: 'feedback', subject: 'Góp ý', message: 'ngắn' }) ?? '', /Nội dung/)
  assert.match(validateSupportValues({ kind: 'other' as 'feedback', subject: 'Góp ý', message: 'Nội dung rõ ràng' }) ?? '', /loại nội dung/)
})

test('support page exposes the official email without showing an account email as the contact address', () => {
  assert.match(page, /mailto:hello@shifthue\.vn/)
  assert.match(page, /Email liên hệ chính thức/)
  assert.doesNotMatch(page, /<strong>\{email\}<\/strong>/)
  assert.match(page, /email đăng nhập của bạn/)
  assert.doesNotMatch(app, /email=\{session\?\.user\.email\}/)
})

test('public home keeps feedback visible while scrolling without duplicating the footer link', () => {
  assert.match(home, /className="public-home__support-float" onClick=\{onOpenSupport\}/)
  assert.match(homeStyles, /\.public-home__support-float\s*\{[^}]*position: fixed;/s)
  assert.match(homeStyles, /\.public-home__support-float\s*\{[^}]*bottom: calc\(24px \+ env\(safe-area-inset-bottom\)\)/s)
  assert.match(homeStyles, /@media \(max-width: 600px\) \{\s*\.public-home__support-float/s)
  assert.doesNotMatch(home, /public-home__footer-link/)
})

test('support entry points are reachable without leaking requests publicly', () => {
  assert.match(home, /onOpenSupport/)
  assert.match(account, /onOpenSupport/)
  assert.match(app, /route.kind === 'support'/)
  assert.match(page, /signedIn/)
  assert.match(sql, /alter table public\.support_requests enable row level security/)
  assert.match(sql, /revoke all on table public\.support_requests from public, anon, authenticated/)
  assert.match(sql, /grant execute on function public\.submit_support_request\(text, text, text\) to authenticated/)
  assert.match(sql, /SUPPORT_RATE_LIMIT/)
  assert.match(sql, /auth\.uid\(\)/)
})
