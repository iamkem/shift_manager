const CANONICAL_ORIGIN = 'https://shifthue.vn'
const DEFAULT_SHARE_IMAGE = 'https://images.unsplash.com/photo-1762390111542-fbd098059ee2?auto=format&fit=crop&w=1200&h=630&q=82'

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function formatVnd(value) {
  return `${new Intl.NumberFormat('vi-VN').format(Number(value) || 0)}đ`
}

function formatTime(value) {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(value))
}

function formatDate(value) {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
  }).format(new Date(value))
}

function getPublicMediaUrl(supabaseUrl, storagePath) {
  if (!storagePath) return null
  const encodedPath = String(storagePath)
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/')
  return `${supabaseUrl.replace(/\/$/, '')}/storage/v1/object/public/marketplace-media/${encodedPath}`
}

async function fetchOpenShift(shiftId, supabaseUrl, anonKey) {
  const response = await fetch(`${supabaseUrl.replace(/\/$/, '')}/rest/v1/rpc/get_open_shifts`, {
    method: 'POST',
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      'Content-Type': 'application/json',
    },
    body: '{}',
  })

  if (!response.ok) {
    throw new Error(`OPEN_SHIFT_FETCH_FAILED_${response.status}`)
  }

  const rows = await response.json()
  return Array.isArray(rows) ? rows.find((row) => row?.shift_id === shiftId) ?? null : null
}

function renderPreviewHtml({
  shiftId,
  origin,
  row,
  supabaseUrl,
}) {
  const directUrl = `${origin}/shifts/${encodeURIComponent(shiftId)}`
  const shareUrl = `${origin}/share/shifts/${encodeURIComponent(shiftId)}?v=2`

  const title = row
    ? `Ca part-time: ${row.title} | ShiftHuế`
    : 'ShiftHuế — Việc part-time theo ca ở Huế'

  const description = row
    ? [
        row.business_name,
        `${formatDate(row.starts_at)} · ${formatTime(row.starts_at)}–${formatTime(row.ends_at)}`,
        `${formatVnd(row.pay_amount_vnd)}/ca`,
        Number(row.remaining_slots) > 0 ? `Còn ${row.remaining_slots} chỗ` : 'Đã đủ người',
        row.shift_address,
      ].filter(Boolean).join(' · ')
    : 'Rảnh ca nào, làm ca đó. Xem các ca part-time đang cần người ở Huế.'

  const imagePath = row?.shift_image_path || row?.business_cover_path || row?.business_avatar_path
  const imageUrl = getPublicMediaUrl(supabaseUrl, imagePath) || DEFAULT_SHARE_IMAGE

  const safeTitle = escapeHtml(title)
  const safeDescription = escapeHtml(description)
  const safeImage = escapeHtml(imageUrl)
  const safeShareUrl = escapeHtml(shareUrl)
  const safeDirectUrl = escapeHtml(directUrl)

  return `<!doctype html>
<html lang="vi">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeTitle}</title>
    <meta name="description" content="${safeDescription}" />
    <meta property="og:title" content="${safeTitle}" />
    <meta property="og:description" content="${safeDescription}" />
    <meta property="og:image" content="${safeImage}" />
    <meta property="og:image:secure_url" content="${safeImage}" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${safeTitle}" />
    <meta property="og:url" content="${safeShareUrl}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="ShiftHuế" />
    <meta property="og:locale" content="vi_VN" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${safeTitle}" />
    <meta name="twitter:description" content="${safeDescription}" />
    <meta name="twitter:image" content="${safeImage}" />
    <script>window.location.replace(${JSON.stringify(directUrl)})</script>
  </head>
  <body>
    <p>Đang mở ca trên ShiftHuế…</p>
    <p><a href="${safeDirectUrl}">Xem ca này trên ShiftHuế</a></p>
  </body>
</html>`
}

function resolvePublicOrigin(request) {
  const host = request.headers['x-forwarded-host'] || request.headers.host || ''
  const hostname = String(host).split(':')[0].toLowerCase()

  if (
    !hostname
    || hostname === 'shifthue.vn'
    || hostname === 'www.shifthue.vn'
    || hostname === 'shifthue.vercel.app'
  ) {
    return CANONICAL_ORIGIN
  }

  const proto = request.headers['x-forwarded-proto'] || 'https'
  return `${proto}://${host}`
}

export default async function handler(request, response) {
  const shiftId = typeof request.query?.id === 'string' ? request.query.id : ''
  const origin = resolvePublicOrigin(request)

  if (!shiftId) {
    response.statusCode = 302
    response.setHeader('Location', origin)
    response.end()
    return
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || ''
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || ''

  let row = null
  if (supabaseUrl && anonKey) {
    try {
      row = await fetchOpenShift(shiftId, supabaseUrl, anonKey)
    } catch {
      row = null
    }
  }

  response.statusCode = 200
  response.setHeader('Content-Type', 'text/html; charset=utf-8')
  response.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300')
  response.end(renderPreviewHtml({
    shiftId,
    origin,
    row,
    supabaseUrl,
  }))
}
