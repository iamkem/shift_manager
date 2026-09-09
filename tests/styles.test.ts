import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const styles = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8')

test('business onboarding styles only use defined theme tokens', () => {
  for (const undefinedToken of [
    '--surface-color',
    '--background-color',
    '--border-color',
    '--muted-text-color',
  ]) {
    assert.equal(styles.includes(`var(${undefinedToken})`), false, `${undefinedToken} must not be referenced`)
  }
})
