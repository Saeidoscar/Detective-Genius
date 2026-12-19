/**
 * Build-time capability flags.
 *
 * `LAN_JOIN_ENABLED` is false for the web build and true only in the native
 * shell. It is not a preference toggle: ADR-0009 established that an
 * HTTPS-hosted page cannot reach a plain-HTTP LAN host (the browser blocks it
 * as mixed content), so the web build must not offer the affordance at all.
 *
 * The Capacitor build sets `VITE_LAN_JOIN=true`.
 */
export const LAN_JOIN_ENABLED: boolean = import.meta.env.VITE_LAN_JOIN === 'true'
