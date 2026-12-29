/**
 * Build-time capability flags.
 *
 * `isLanJoinEnabled()` is false for the web build and true only in the native
 * shell (`VITE_LAN_JOIN=true`, set by `npm run build:shell`). It is not a
 * preference toggle: ADR-0009 established that an HTTPS-hosted page cannot
 * reach a plain-HTTP LAN host — the browser blocks it as mixed content — so the
 * web build must not offer the affordance at all.
 *
 * Read at render time rather than captured at import time so tests can prove
 * both states without a separate build.
 */
export function isLanJoinEnabled(): boolean {
  return import.meta.env.VITE_LAN_JOIN === 'true'
}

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
 * potentially-trustworthy origin, so this is not mixed content. An arbitrary `http://` LAN address
 * *is*, which is why LAN join stays in the native shell (ADR-0009) while this door works in the web
 * build.
 */
export function onlineApiDefault(): string {
  const configured = import.meta.env.VITE_ONLINE_API
  return typeof configured === 'string' && configured.trim() !== ''
    ? configured.trim().replace(/\/+$/, '')
    : typeof location !== 'undefined' && (location.protocol === 'https:' || (location.hostname === '127.0.0.1' && location.port === '8080')) && location.hostname !== 'localhost'
      ? location.origin : 'http://localhost:8080'
}
