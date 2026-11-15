import assert from 'node:assert/strict'
import test from 'node:test'
import { isMissingPostgrestFunction } from '../src/data/postgrestErrors.ts'

test('treats PostgREST missing-function code as the deploy-order fallback', () => {
  assert.equal(isMissingPostgrestFunction({ code: 'PGRST202', message: 'Could not find the function' }), true)
  assert.equal(isMissingPostgrestFunction({ message: 'PGRST202' }), true)
  assert.equal(isMissingPostgrestFunction({ code: 'PGRST116', message: 'JSON object requested' }), false)
  assert.equal(isMissingPostgrestFunction(null), false)
})
