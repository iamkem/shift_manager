import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { mapAccountSummaryRow } from '../src/data/accountData.ts'

test('maps the authenticated account summary without inventing values', () => {
  assert.deepEqual(mapAccountSummaryRow({
    display_name: 'Kem',
    school: null,
    completed_shifts: 4,
    punctuality_rate: '97.50',
  }), {
    displayName: 'Kem',
    completedShifts: 4,
    punctualityRate: 97.5,
  })
})

test('account summary RPC stays authenticated self-only and uses existing profile tables', () => {
  const migrationUrl = new URL('../supabase/migrations/20260915233000_account_summary.sql', import.meta.url)
  const sql = fs.existsSync(migrationUrl) ? fs.readFileSync(migrationUrl, 'utf8') : ''

  assert.match(sql, /create or replace function public\.get_my_account_summary\(\)/i)
  assert.match(sql, /security invoker/i)
  assert.match(sql, /where u\.id = auth\.uid\(\)/i)
  assert.match(sql, /join public\.worker_profiles wp on wp\.id = u\.id/i)
  assert.match(sql, /revoke all on function public\.get_my_account_summary\(\) from public, anon/i)
  assert.match(sql, /grant execute on function public\.get_my_account_summary\(\) to authenticated/i)
})
