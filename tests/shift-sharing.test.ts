import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { buildShiftShareCopyText, buildShiftShareData } from '../src/domain/shiftShare.ts'

const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
const rosterSource = readFileSync(new URL('../src/components/BusinessRoster.tsx', import.meta.url), 'utf8')
const shareButtonSource = readFileSync(new URL('../src/components/ShiftShareButton.tsx', import.meta.url), 'utf8')
const indexSource = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
const vercelSource = readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')
const previewPath = new URL('../api/share-shift.js', import.meta.url)

const shift = {
  id: 'shift-123',
  businessId: 'business-123',
  jobType: 'service' as const,
  title: 'Phục vụ quán cà phê',
  description: 'Phụ quán',
  startsAt: '2026-09-20T11:00:00.000Z',
  endsAt: '2026-09-20T15:00:00.000Z',
  slotsTotal: 2,
  payAmountVnd: 120000,
  address: 'Vỹ Dạ, Huế',
  requirements: [],
  benefits: [],
  status: 'open' as const,
}

test('shift share data points to the server-rendered share route and reads like a part-time post', () => {
  const data = buildShiftShareData({
    shift,
    businessName: 'Kem Coffee',
    remainingSlots: 2,
    origin: 'https://shifthue.vercel.app',
  })

  assert.equal(data.url, 'https://shifthue.vn/share/shifts/shift-123?v=2')
  assert.match(data.title, /Ca part-time tại Kem Coffee/)
  assert.match(data.text, /Phục vụ quán cà phê/)
  assert.match(data.text, /120\.000đ\/ca/)
  assert.match(data.text, /2 chỗ còn lại/)
  assert.match(data.text, /Vỹ Dạ, Huế/)
})

test('share copy text is ready to paste into Facebook Zalo or Messenger', () => {
  const copy = buildShiftShareCopyText({
    shift,
    businessName: 'Kem Coffee',
    remainingSlots: 2,
    origin: 'https://shifthue.vercel.app',
  })

  assert.match(copy, /Cần 2 bạn làm part-time/)
  assert.match(copy, /Phục vụ quán cà phê/)
  assert.match(copy, /Kem Coffee/)
  assert.match(copy, /120\.000đ\/ca/)
  assert.match(copy, /Vỹ Dạ, Huế/)
  assert.match(copy, /Xem và nhận ca:/)
  assert.match(copy, /https:\/\/shifthue\.vn\/share\/shifts\/shift-123\?v=2/)
})

test('share button sends only the preview URL and also offers copy-ready post content', () => {
  assert.match(shareButtonSource, /navigator\.share\(\{ url: data\.url \}\)/)
  assert.doesNotMatch(shareButtonSource, /navigator\.share\(data\)/)
  assert.match(shareButtonSource, /navigator\.clipboard/)
  assert.match(shareButtonSource, /Chia sẻ ca/)
  assert.match(shareButtonSource, /Sao chép liên kết/)
  assert.match(shareButtonSource, /Sao chép nội dung/)
  assert.match(shareButtonSource, /Đã sao chép nội dung/)
  assert.match(shareButtonSource, /buildShiftShareCopyText/)
})

test('public shift detail and business roster both expose shift sharing', () => {
  const detail = appSource.slice(appSource.indexOf('function ShiftDetail'), appSource.indexOf('interface MyShiftsPageProps'))
  assert.match(detail, /<ShiftShareButton/)
  assert.match(rosterSource, /<ShiftShareButton/)
  assert.match(rosterSource, /remainingSlots=/)
})

test('site metadata explains the part-time by shift positioning for shared links', () => {
  assert.match(indexSource, /Việc part-time theo ca ở Huế/)
  assert.match(indexSource, /property="og:title"/)
  assert.match(indexSource, /property="og:description"/)
  assert.match(indexSource, /rel="canonical" href="https:\/\/shifthue\.vn\/"/)
  assert.match(indexSource, /property="og:url" content="https:\/\/shifthue\.vn\/"/)
  assert.match(indexSource, /name="twitter:card"/)
})

test('Vercel redirects the old production host and routes social share URLs before the SPA fallback', () => {
  const config = JSON.parse(vercelSource) as {
    redirects?: Array<{ source: string; destination: string; permanent?: boolean; has?: Array<{ type: string; value: string }> }>
    rewrites?: Array<{ source: string; destination: string }>
  }
  assert.deepEqual(config.redirects?.[0], {
    source: '/(.*)',
    destination: 'https://shifthue.vn/$1',
    permanent: true,
    has: [{ type: 'host', value: 'shifthue.vercel.app' }],
  })
  assert.deepEqual(config.rewrites?.[0], {
    source: '/share/shifts/:id',
    destination: '/api/share-shift?id=:id',
  })
  assert.equal(existsSync(previewPath), true)
})

test('share preview endpoint fetches public shift data and renders crawler metadata', () => {
  assert.equal(existsSync(previewPath), true)
  const source = readFileSync(previewPath, 'utf8')
  assert.match(source, /const CANONICAL_ORIGIN = 'https:\/\/shifthue\.vn'/)
  assert.doesNotMatch(source, /\|\| 'shifthue\.vercel\.app'/)
  assert.match(source, /return CANONICAL_ORIGIN/)
  assert.doesNotMatch(source, /return \`\$\{proto\}:\/\/\$\{host\}\`[\s\S]*hostname !== 'localhost'/)
  assert.match(source, /rpc\/get_public_shift_share_preview/)
  assert.match(source, /AbortSignal\.timeout\(3500\)/)
  assert.match(source, /property="og:title"/)
  assert.match(source, /property="og:description"/)
  assert.match(source, /property="og:image"/)
  assert.match(source, /property="og:image:secure_url"/)
  assert.match(source, /property="og:image:type"/)
  assert.match(source, /property="og:image:width"/)
  assert.match(source, /property="og:image:height"/)
  assert.match(source, /property="og:site_name"/)
  assert.match(source, /property="og:url"/)
  assert.match(source, /twitter:card/)
  assert.doesNotMatch(source, /http-equiv="refresh"/)
  assert.doesNotMatch(source, /rel="canonical"/)
  assert.doesNotMatch(source, /<script>[^<]*window\.location\.replace/)
  assert.match(source, /<script src="\/share-redirect\.js" defer><\/script>/)
  assert.match(source, /data-shifthue-redirect="\$\{safeDirectUrl\}"/)
  assert.match(source, /\/shifts\/\$\{encodeURIComponent\(shiftId\)\}/)

  const redirectSource = readFileSync(new URL('../public/share-redirect.js', import.meta.url), 'utf8')
  assert.match(redirectSource, /url\.origin !== window\.location\.origin/)
  assert.match(redirectSource, /window\.location\.replace\(url\.toString\(\)\)/)
})
