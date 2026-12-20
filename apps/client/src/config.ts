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
