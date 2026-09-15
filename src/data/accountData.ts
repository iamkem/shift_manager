import type { AccountSummary } from '../domain/account.ts'
import { getSupabaseClient } from '../lib/supabase.ts'

export interface AccountSummaryRow {
  display_name: string
  school: string | null
  completed_shifts: number
  punctuality_rate: number | string | null
}

export function mapAccountSummaryRow(row: AccountSummaryRow): AccountSummary {
  const punctuality = row.punctuality_rate == null ? undefined : Number(row.punctuality_rate)
  const summary: AccountSummary = {
    displayName: row.display_name,
    completedShifts: Math.max(row.completed_shifts, 0),
  }

  if (row.school != null) summary.school = row.school
  if (Number.isFinite(punctuality)) summary.punctualityRate = punctuality

  return summary
}

export async function fetchMyAccountSummary(): Promise<AccountSummary | null> {
  const { data, error } = await getSupabaseClient().rpc('get_my_account_summary')
  if (error) throw new Error(error.message)

  const row = Array.isArray(data) ? data[0] as AccountSummaryRow | undefined : undefined
  return row ? mapAccountSummaryRow(row) : null
}
