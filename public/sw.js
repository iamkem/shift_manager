function isSafeActionUrl(value) {
  return typeof value === 'string' && /^\/[^/]/.test(value)
}

self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let payload = null
    try {
      payload = event.data ? event.data.json() : null
    } catch {
      return
    }

    if (!payload || typeof payload !== 'object') return

    const notificationId = typeof payload.notificationId === 'string' ? payload.notificationId : null
    const title = typeof payload.title === 'string' ? payload.title : 'ShiftHuế'
    const body = typeof payload.body === 'string' ? payload.body : ''
    const actionUrl = isSafeActionUrl(payload.actionUrl) ? payload.actionUrl : '/'

    if (!notificationId) return

    await self.registration.showNotification(title, {
      body,
      icon: '/icons/shifthue-192.svg',
      badge: '/icons/shifthue-badge.svg',
      tag: `notification:${notificationId}`,
      data: { notificationId, actionUrl },
    })

    const openClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const client of openClients) {
      client.postMessage({ type: 'shifthue:notification-received' })
    }
  })())
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()

  event.waitUntil((async () => {
    const candidate = event.notification.data?.actionUrl
    const actionUrl = isSafeActionUrl(candidate) ? candidate : '/'
    const openClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })

    for (const client of openClients) {
      let sameOrigin = false
      try {
        sameOrigin = new URL(client.url).origin === self.location.origin
      } catch {
        sameOrigin = false
      }

      if (!sameOrigin) continue
      if ('navigate' in client) await client.navigate(actionUrl)
      if ('focus' in client) await client.focus()
      return
    }

    await self.clients.openWindow(actionUrl)
  })())
})
