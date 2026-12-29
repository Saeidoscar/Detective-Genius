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
  const configured = import.meta.env.VITE_ONLINE_API
  return typeof configured === 'string' && configured.trim() !== ''
    ? configured.trim().replace(/\/+$/, '')
    : typeof location !== 'undefined' && (location.protocol === 'https:' || (location.hostname === '127.0.0.1' && location.port === '8080')) && location.hostname !== 'localhost'
      ? location.origin : 'http://localhost:8080'
}
