import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const styles = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8')
const shiftImageControl = readFileSync(
  new URL('../src/components/ShiftImageControl.tsx', import.meta.url),
  'utf8',
)
const workplaceEditor = readFileSync(
  new URL('../src/components/WorkplaceEditor.tsx', import.meta.url),
  'utf8',
)
const workerProfileEditor = readFileSync(
  new URL('../src/components/WorkerProfileEditor.tsx', import.meta.url),
  'utf8',
)
const supportPage = readFileSync(
  new URL('../src/components/SupportPage.tsx', import.meta.url),
  'utf8',
)

test('shared action buttons vertically center their content regardless of element type', () => {
  assert.match(
    styles,
    /\.primary-button\s*\{[^}]*display:\s*inline-flex[^}]*align-items:\s*center[^}]*justify-content:\s*center[^}]*line-height:\s*1\.2/s,
  )
  assert.match(
    styles,
    /\.topbar-link,[\s\S]*?\.secondary-button\s*\{[^}]*display:\s*inline-flex[^}]*align-items:\s*center[^}]*justify-content:\s*center[^}]*line-height:\s*1\.2/s,
  )
  assert.match(
    styles,
    /\.danger-button,[\s\S]*?\.danger-outline-button\s*\{[^}]*display:\s*inline-flex[^}]*align-items:\s*center[^}]*justify-content:\s*center[^}]*line-height:\s*1\.2/s,
  )
})

test('file-picker labels and action links reuse centered shared button primitives', () => {
  assert.match(shiftImageControl, /<label className="secondary-button shift-image-control__pick">/)
  assert.match(workplaceEditor, /<label className="secondary-button workplace-editor-upload">/)
  assert.match(workerProfileEditor, /<label className="secondary-button worker-profile-editor__upload">/)
  assert.match(supportPage, /<a className="secondary-button support-page__contact-action"/)
})

test('centered load-more buttons keep intrinsic width after shared inline-flex alignment', () => {
  assert.match(styles, /\.worker-feed-more\s*\{[^}]*width:\s*max-content[^}]*margin:\s*16px auto 0/s)
  assert.match(styles, /\.business-shifts-more\s*\{[^}]*width:\s*max-content[^}]*margin:\s*12px auto 0/s)
})
