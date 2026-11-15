// Private dispatcher for warning and critical security alerts.
// Needs TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID and SECURITY_ALERT_DISPATCH_SECRET.
// Messages contain only the alert kind, a count, and the admin link.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { noteDispatchAuthFailure, secretsMatch } from '../_shared/secrets.ts'

type Delivery = {
  delivery_id: string
  alert_kind: string
  severity: string
  observed_count: number
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  const expected = Deno.env.get('SECURITY_ALERT_DISPATCH_SECRET')
  if (!secretsMatch(expected, request.headers.get('x-security-dispatch-secret'))) {
    await noteDispatchAuthFailure('security-telegram-alerts')
    return new Response('Unauthorized', { status: 401 })
  }

  const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN')
  const chatId = Deno.env.get('TELEGRAM_CHAT_ID')
  const url = Deno.env.get('SUPABASE_URL')
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!botToken || !chatId || !url || !key) {
    return Response.json({ ok: false, reason: 'telegram_not_configured' }, { status: 503 })
  }

  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await db.rpc('claim_security_telegram_deliveries', { p_limit: 5 })
  if (error) return Response.json({ ok: false, reason: 'claim_failed' }, { status: 500 })

  let sent = 0
  let failed = 0
  for (const row of (data || []) as Delivery[]) {
    let success = false
    let errorText: string | null = null
    const text = [
      `ShiftHue ${row.severity} ${row.alert_kind}`,
      `count: ${Number(row.observed_count) || 0}`,
      'https://shifthue.vn/admin/businesses',
    ].join('\n')
    try {
      const response = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
        signal: AbortSignal.timeout(7500),
      })
      success = response.ok
      if (!response.ok) errorText = `telegram_http_${response.status}`
    } catch (error) {
      errorText = error instanceof Error ? error.name : 'delivery_failed'
    }
    const result = await db.rpc('finish_security_telegram_delivery', {
      p_delivery_id: row.delivery_id,
      p_success: success,
      p_error: errorText,
    })
    if (result.error) return Response.json({ ok: false, reason: 'ack_failed' }, { status: 500 })
    if (success) sent += 1
    else failed += 1
  }

  return Response.json({ ok: true, sent, failed, processed: (data || []).length })
})
