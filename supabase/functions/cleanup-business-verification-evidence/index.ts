import { createClient } from 'npm:@supabase/supabase-js@2'
import { noteDispatchAuthFailure, secretsMatch } from '../_shared/secrets.ts'

interface DueEvidenceRow {
  id: string
  storage_path: string
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 })
  }

  const expectedSecret = Deno.env.get('CLEANUP_CRON_SECRET')
  const suppliedSecret = request.headers.get('x-cleanup-secret')

  if (!secretsMatch(expectedSecret, suppliedSecret)) {
    await noteDispatchAuthFailure('cleanup-business-verification-evidence')
    return new Response('Unauthorized', { status: 401 })
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

  if (!supabaseUrl || !serviceRoleKey) {
    return new Response('Server configuration unavailable', { status: 500 })
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  })

  const { data, error } = await supabase.rpc('claim_due_business_verification_evidence', {
    p_limit: 100,
  })

  if (error) {
    return Response.json({ ok: false, processed: 0 }, { status: 500 })
  }

  let deleted = 0
  const due = (data ?? []) as DueEvidenceRow[]

  for (const item of due) {
    const removed = await supabase.storage.from('business-verification').remove([item.storage_path])
    if (removed.error) continue

    const marked = await supabase.rpc('mark_business_verification_evidence_storage_deleted', {
      p_evidence_id: item.id,
    })
    if (marked.error) continue

    deleted += 1
  }

  return Response.json({ ok: true, processed: due.length, deleted })
})
