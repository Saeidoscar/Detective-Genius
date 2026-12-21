/*
 * Service worker for the Detective Genius web build.
 *
 * The rule this file exists to enforce:  THE APP SHELL IS CACHED. GAME STATE IS NOT.
 *
 * A stale lobby is worse than an offline error — a player who sees yesterday's
 * room believes they are in a match that no longer exists. So every multiplayer
 * request bypasses the cache entirely and fails honestly when there is no
 * network. `src/test/pwa.test.ts` asserts that, and an end-to-end browser test
 * proves it.
 *
 * There is no workbox here on purpose: the whole behaviour is ~40 lines and a
 * dependency would hide the two rules that matter.
 */

const SHELL_CACHE = 'dg-shell-v1'
const PRECACHE_URL = '/precache-manifest.json'

// Anything that is multiplayer state, or that answers differently per request,
// must never be served from a cache. Kept as a list so a test can read it.
const BYPASS_PREFIXES = ['/api/', '/socket']

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE)
      // The precache list is generated at build time, so it names the hashed
      // asset files rather than guessing at them.
      const urls = [PRECACHE_URL]
      try {
        const response = await fetch(PRECACHE_URL, { cache: 'no-store' })
        if (response.ok) urls.push(...(await response.json()))
      } catch {
        // Offline during install: cache what we can. The shell still works once
        // the network returns, and nothing pretends otherwise.
      }
      await cache.addAll([...new Set(urls)])
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(keys.filter((key) => key !== SHELL_CACHE).map((key) => caches.delete(key)))
      await self.clients.claim()
    })(),
  )
})

function isBypassed(url) {
  return BYPASS_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  // Multiplayer traffic never touches the cache, in either direction.
  if (isBypassed(url)) return

  // Navigations: serve the cached shell so the app opens offline, but prefer the
  // network when it is there so a deploy is not delayed by a stale index.
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(request)
          const cache = await caches.open(SHELL_CACHE)
          await cache.put('/index.html', fresh.clone())
          return fresh
        } catch {
          const cache = await caches.open(SHELL_CACHE)
          return (await cache.match('/index.html')) || (await cache.match('/')) || Response.error()
        }
      })(),
    )
    return
  }

  // Static assets: cache-first. Their names contain content hashes, so a stale
  // entry cannot serve the wrong code.
  event.respondWith(
    (async () => {
      const cache = await caches.open(SHELL_CACHE)
      const hit = await cache.match(request)
      if (hit) return hit
      const response = await fetch(request)
      if (response.ok) await cache.put(request, response.clone())
      return response
    })(),
  )
})
