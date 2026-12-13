// 푸시 알림 서비스 워커(#65 04). 새 메시지 알림을 띄우고, 누르면 그 대화방을 연다.
// 이 사이트 창을 보고 있는 중이면 알림을 띄우지 않는다(화면에서 이미 실시간으로 보임).
self.addEventListener('push', (event) => {
  let data = {}
  try { data = event.data ? event.data.json() : {} } catch { data = {} }
  const link = typeof data.link === 'string' && data.link.startsWith('/') ? data.link : '/'
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    if (wins.some((w) => w.visibilityState === 'visible' && w.focused)) return
    await self.registration.showNotification(String(data.title || 'Global Hub'), { body: String(data.body || ''), tag: String(data.tag || link), data: { link }, renotify: true })
  })())
})
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const link = event.notification.data?.link || '/'
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const w of wins) { if ('focus' in w) { await w.focus(); if ('navigate' in w) await w.navigate(link); return } }
    await self.clients.openWindow(link)
  })())
})
