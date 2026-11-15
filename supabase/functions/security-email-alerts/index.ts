// Private dispatcher for critical security alerts. Needs RESEND_API_KEY and
// SECURITY_ALERT_DISPATCH_SECRET in Supabase Edge secrets. Never ships a key to Vite.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { noteDispatchAuthFailure, secretsMatch } from '../_shared/secrets.ts'

type Delivery = {
  delivery_id: string
  recipient: string
  alert_kind: string
  observed_count: number
  occurred_at: string
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  const expected = Deno.env.get('SECURITY_ALERT_DISPATCH_SECRET')
  if (!secretsMatch(expected, request.headers.get('x-security-dispatch-secret'))) {
    await noteDispatchAuthFailure('security-email-alerts')
    return new Response('Unauthorized', { status: 401 })
  }
  const resendKey = Deno.env.get('RESEND_API_KEY')
  const from = Deno.env.get('SECURITY_ALERT_FROM') || 'ShiftHuế Security <hello@shifthue.vn>'
  const url = Deno.env.get('SUPABASE_URL')
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!resendKey || !url || !key) {
    return Response.json({ ok: false, reason: 'email_not_configured' }, { status: 503 })
  }
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await db.rpc('claim_security_email_deliveries', { p_limit: 5 })
  if (error) return Response.json({ ok: false, reason: 'claim_failed' }, { status: 500 })

  let sent = 0
  let failed = 0
  for (const row of (data || []) as Delivery[]) {
    let success = false
    let errorText: string | null = null
    try {
      // Email is intentionally free of subject PII, IP addresses or user data.
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [row.recipient],
          subject: `[ShiftHuế] Cảnh báo bảo mật: ${row.alert_kind}`,
          html: `<div style="font-family:system-ui,sans-serif;max-width:560px">
            <h2>ShiftHuế — Cảnh báo bảo mật quan trọng</h2>
            <p>Hệ thống vừa ghi nhận sự kiện <strong>${escapeHtml(row.alert_kind)}</strong>.</p>
            <p>Số lượng quan sát: <strong>${Number(row.observed_count) || 0}</strong></p>
            <p>Đăng nhập trang quản trị để xem chi tiết và kiểm tra nguồn truy cập.</p>
            <p><a href="https://shifthue.vn/admin/businesses">Mở ShiftHuế Admin</a></p>
            </div>`,
        }),
        signal: AbortSignal.timeout(7500),
      })
      success = response.ok
      if (!response.ok) errorText = `resend_http_${response.status}`
    } catch (e) {
      errorText = e instanceof Error ? e.name : 'delivery_failed'
    }
    const result = await db.rpc('finish_security_email_delivery', {
      p_delivery_id: row.delivery_id, p_success: success, p_error: errorText,
    })
    if (result.error) return Response.json({ ok: false, reason: 'ack_failed' }, { status: 500 })
    if (success) sent++
    else failed++
  }
  return Response.json({ ok: true, sent, failed, processed: (data || []).length })
})

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch] || ch))
}
