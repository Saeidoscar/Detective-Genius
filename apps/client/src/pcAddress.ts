/** Only shorten RFC1918 addresses. Explicit HTTPS origins remain supported. */
export function pcAddress(raw: string): string | null {
  const value = raw.trim().replace(/[۰-۹٠-٩]/g, c => String(c.charCodeAt(0) & 15))
  const match = /^(?:http:\/\/)?(\d{1,3}(?:\.\d{1,3}){3})(?::(\d{1,5}))?\/?$/.exec(value)
  if (match?.[1]) {
    const octets = match[1].split('.').map(Number)
    const [a, b = 0] = octets
    const port = Number(match[2] ?? 8080)
    if (octets.some(x => x > 255) || port < 1 || port > 65535) return null
    if (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a === 127) {
      return 'http://' + octets.join('.') + ':' + port
    }
    return null
  }
  try {
    const url = new URL(value)
    if (url.username || url.password || url.search || url.hash || url.pathname !== '/') return null
    return url.protocol === 'https:' || (url.protocol === 'http:' && url.hostname === 'localhost')
      ? url.origin : null
  } catch { return null }
}
