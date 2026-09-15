import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'

const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
const browseUrl = new URL('../src/components/ShiftBrowseSection.tsx', import.meta.url)
const publicHomeUrl = new URL('../src/components/PublicHome.tsx', import.meta.url)
const browseSource = existsSync(browseUrl) ? readFileSync(browseUrl, 'utf8') : ''
const publicHomeSource = existsSync(publicHomeUrl) ? readFileSync(publicHomeUrl, 'utf8') : ''

test('worker feed delegates reusable shift browsing to one shared component', () => {
  assert.match(appSource, /<ShiftBrowseSection/)
  assert.match(browseSource, /items\.filter/)
  assert.match(browseSource, /WORKER_FEED_PAGE_SIZE\s*=\s*8/)
  assert.match(browseSource, /<ShiftCard/)
  assert.match(browseSource, /aria-pressed=\{filter === item\.value\}/)
  assert.match(browseSource, /setShowAll\(false\)/)

  const shiftFeed = appSource.slice(
    appSource.indexOf('function ShiftFeed'),
    appSource.indexOf('interface ShiftDetailProps'),
  )
  assert.doesNotMatch(shiftFeed, /visibleItems\.map/)
  assert.doesNotMatch(shiftFeed, /<ShiftCard/)
})
