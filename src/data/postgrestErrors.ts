import type { SupabaseErrorLike } from '../lib/supabase.ts'

export function isMissingPostgrestFunction(error: SupabaseErrorLike | null | undefined) {
  if (!error) return false
  if (error.code === 'PGRST202') return true
  return /PGRST202/.test(error.message)
}
