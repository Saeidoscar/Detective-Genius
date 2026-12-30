/**
 * Build-time configuration for the online server.
 */

/**
 * The version a file export records. It is the Android `versionName`
 * (`apps/client/android/app/build.gradle`), not the npm package version: the
 * package is private and never published, so its `0.0.0` would be a lie in an
 * export a player keeps.
 */
export const APP_VERSION = '2.0.0'

/**
 * Where the online server is by default.
 *
 * `VITE_ONLINE_API` is *public build data*: it may name an origin and nothing else — never a token,
 * never a database URL (plan §17 rules 9 and 10). Unset, the online door points at the loopback
 * server a developer starts with `scripts/run-local-server.sh`, which is the only address that
 * works without a domain.
 *
 * A page served over `https` may still call `http://localhost`: browsers treat loopback as a
 * potentially-trustworthy origin, so this is not mixed content.
 */
export function onlineApiDefault(): string {
  try {
    const saved = localStorage.getItem('dg:v2:server')
    if(saved && serverOrigin(saved)) return saved
  } catch { /* use the build default */ }
  const configured = import.meta.env.VITE_ONLINE_API
  return typeof configured === 'string' && configured.trim() !== ''
    ? configured.trim().replace(/\/+$/, '')
    : typeof location !== 'undefined' && (location.protocol === 'https:' || (location.hostname === '127.0.0.1' && location.port === '8080') || (location.port === '8181' && serverOrigin(location.origin))) && location.hostname !== 'localhost'
      ? location.origin : 'http://localhost:8080'
}

export function serverOrigin(value: string) {
  try {
    const url = new URL(value)
    const local = /^(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(url.hostname)
    if(url.pathname!=='/' || url.search || url.hash || url.username || url.password) return null
    if(url.protocol==='https:' || (url.protocol==='http:' && local))return url.origin
  } catch { /* invalid origin */ }
  return null
}
