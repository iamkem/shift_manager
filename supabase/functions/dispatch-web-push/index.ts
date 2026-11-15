import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'
import { noteDispatchAuthFailure, secretsMatch } from '../_shared/secrets.ts'

interface ClaimedPushJob {
  job_id: string
  notification_id: string
  subscription_id: string
  attempt_count: number
  expires_at: string
  title: string
  body: string
  action_url: string
  endpoint: string
  p256dh: string
  auth: string
}

type PushOutcome = 'sent' | 'gone' | 'transient' | 'permanent'

function classifyPushError(error: unknown): { outcome: PushOutcome; message: string } {
  const statusCode = typeof error === 'object' && error !== null && 'statusCode' in error
    ? Number((error as { statusCode?: unknown }).statusCode)
    : 0
  const message = error instanceof Error ? error.message : String(error)

  if (statusCode === 404 || statusCode === 410) return { outcome: 'gone', message }
  if (statusCode === 429 || statusCode >= 500) return { outcome: 'transient', message }
  return { outcome: 'permanent', message }
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 })
  }

  const expectedSecret = Deno.env.get('PUSH_DISPATCH_SECRET')
  const suppliedSecret = request.headers.get('x-push-dispatch-secret')

  if (!secretsMatch(expectedSecret, suppliedSecret)) {
    await noteDispatchAuthFailure('dispatch-web-push')
    return new Response('Unauthorized', { status: 401 })
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const vapidPublicKey = Deno.env.get('VAPID_PUBLIC_KEY')
  const vapidPrivateKey = Deno.env.get('VAPID_PRIVATE_KEY')
  const vapidSubject = Deno.env.get('VAPID_SUBJECT')

  if (!supabaseUrl || !serviceRoleKey || !vapidPublicKey || !vapidPrivateKey || !vapidSubject) {
    return new Response('Server configuration unavailable', { status: 500 })
  }

  webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey)

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  })

  const { data, error } = await supabase.rpc('claim_due_push_jobs', { p_limit: 50 })
  if (error) {
    return Response.json({ ok: false, processed: 0 }, { status: 500 })
  }

  const jobs = (data ?? []) as ClaimedPushJob[]
  let sent = 0
  let retired = 0
  let retried = 0
  let failed = 0

  for (const row of jobs) {
    const payload = JSON.stringify({
      notificationId: row.notification_id,
      title: row.title,
      body: row.body,
      actionUrl: row.action_url,
    })

    let outcome: PushOutcome = 'sent'
    let errorMessage: string | null = null

    try {
      await webpush.sendNotification(
        {
          endpoint: row.endpoint,
          keys: {
            p256dh: row.p256dh,
            auth: row.auth,
          },
        },
        payload,
      )
      sent += 1
    } catch (pushError) {
      const classified = classifyPushError(pushError)
      outcome = classified.outcome
      errorMessage = classified.message
      if (outcome === 'gone') retired += 1
      else if (outcome === 'transient') retried += 1
      else failed += 1
    }

    const recorded = await supabase.rpc('record_push_job_result', {
      p_job_id: row.job_id,
      p_outcome: outcome,
      p_error: errorMessage,
    })

    if (recorded.error) {
      return Response.json({ ok: false, processed: jobs.length }, { status: 500 })
    }
  }

  return Response.json({
    ok: true,
    processed: jobs.length,
    sent,
    retired,
    retried,
    failed,
  })
})
