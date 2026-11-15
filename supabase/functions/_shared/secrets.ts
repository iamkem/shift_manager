import { createClient } from 'npm:@supabase/supabase-js@2'

// Compare secrets without returning early on the first mismatched byte.
export function secretsMatch(expected: string | undefined, supplied: string | null): boolean {
  const encoder = new TextEncoder()
  const left = encoder.encode(expected ?? '')
  const right = encoder.encode(supplied ?? '')
  const length = Math.max(left.length, right.length, 1)
  let diff = left.length ^ right.length
  if (!expected || !supplied) diff |= 1
  for (let index = 0; index < length; index += 1) {
    diff |= (left[index] ?? 0) ^ (right[index] ?? 0)
  }
  return diff === 0
}

export async function noteDispatchAuthFailure(endpoint: string): Promise<void> {
  const url = Deno.env.get('SUPABASE_URL')
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !key) return
  try {
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
    await db.rpc('record_security_dispatch_auth_failure', { p_endpoint: endpoint })
  } catch {
    // A failed counter write must not change the unauthorized response.
  }
}
