package com.detectivegenius.backend

import io.ktor.server.application.ApplicationCall
import io.ktor.util.AttributeKey
import java.net.InetAddress

/**
 * Who is allowed to tell this server where a request came from.
 *
 * `X-Forwarded-For` is a **client-writable header**, so honouring it unconditionally is a gift to
 * whoever wants an unlimited rate-limit budget: send a different value every request and every
 * request is a new bucket. Phase 3 refused to look at it for exactly that reason
 * ("deliberately the remote address only ... a Phase 9 concern with a proxy to configure").
 *
 * So the rule is the one every reverse proxy in front of a public service uses, stated once:
 *
 *   1. If the immediate peer is **not** in [ranges], the header is ignored completely and the peer
 *      address is the client. A direct caller cannot name itself.
 *   2. If the peer **is** trusted, the header is a chain (`client, proxy1, proxy2`, each hop
 *      appending). It is read from the **right**, hopping over trusted proxies, and the first
 *      address that is not a trusted proxy is the client. Everything to the left of that address is
 *      whatever the client sent, which is why it is never used: an attacker may write any prefix.
 *   3. A malformed or missing chain falls back to the peer — the safe answer, not the interesting
 *      one.
 *
 * That asymmetry matters. With `X-Forwarded-For: 1.2.3.4, 203.0.113.9` arriving from a trusted
 * proxy, the real client is `203.0.113.9` (the rightmost untrusted hop); `1.2.3.4` is a string the
 * attacker typed. Reading the header left-to-right — which is the common shortcut — would let that
 * attacker pick their own bucket, which is exactly the hole this class exists to close (`ONL-6`).
 *
 * IPv4 and IPv6 are both supported, with any prefix length; a bare address is a `/32` or `/128`.
 */
class ProxyTrust private constructor(private val ranges: List<Range>) {

    val isConfigured: Boolean get() = ranges.isNotEmpty()

    /** The ranges, as written (for a log line, never for a decision). */
    fun describe(): String = ranges.joinToString(",") { it.text }

    /**
     * The client's address: the peer itself, or the rightmost forwarded hop that is not a proxy.
     *
     * [peer] and every entry of [forwarded] are strings because that is what HTTP and Ktor give us;
     * anything that does not parse is treated as "not a trusted proxy", and the peer wins.
     */
    fun clientAddress(peer: String, forwarded: List<String>): String {
        val hops = forwarded
            .flatMap { header -> header.split(',') }
            .map { it.trim() }
            .filter { it.isNotEmpty() }
        if (hops.isEmpty()) return peer
        if (!isTrusted(peer)) return peer

        // Right to left: every trusted proxy appended one address, so the first address that is
        // not a proxy is the closest thing to the client this server can prove.
        for (hop in hops.asReversed()) {
            if (!isTrusted(hop)) return canonical(hop)
        }
        // Every hop is a proxy. The leftmost is the furthest upstream this chain claims, and it is
        // the best available answer even though the chain is all we have to go on.
        return canonical(hops.first())
    }

    private fun isTrusted(address: String): Boolean {
        val host = bareHost(address)
        val parsed = decode(host) ?: return false
        return ranges.any { it.contains(parsed) }
    }

    /** One address or CIDR block. Immutable, small, and compared bit-wise. */
    private class Range(val text: String, private val network: ByteArray, private val prefixBits: Int) {
        fun contains(address: ByteArray): Boolean {
            if (address.size != network.size) return false
            var bits = prefixBits
            var index = 0
            while (bits >= 8) {
                if (address[index] != network[index]) return false
                index++
                bits -= 8
            }
            if (bits == 0) return true
            val mask = (0xFF shl (8 - bits)) and 0xFF
            return (address[index].toInt() and mask) == (network[index].toInt() and mask)
        }
    }

    companion object {
        /** Nothing is trusted: every request is its peer, exactly as before Phase 9. */
        val NONE = ProxyTrust(emptyList())

        /**
         * Whether [text] names an address rather than a host: the same rule the allowlist applies,
         * used to pick the peer out of what the engine reports.
         */
        internal fun isAddress(text: String): Boolean = decode(bareHost(text)) != null

        /**
         * Parse `TRUSTED_PROXIES`: comma-separated addresses or CIDR blocks.
         *
         * Returns `null` for the whole value if **any** entry is unusable. A partially parsed trust
         * list is worse than a missing one — an operator who typo'd the proxy's address would get a
         * server that silently trusts a different set than they wrote, so the caller turns this into
         * a startup refusal naming the bad entry.
         */
        fun parse(raw: String): Result<ProxyTrust> {
            val entries = raw.split(',').map { it.trim() }.filter { it.isNotEmpty() }
            if (entries.isEmpty()) return Result.success(NONE)
            val ranges = mutableListOf<Range>()
            for (entry in entries) {
                val range = parseRange(entry) ?: return Result.failure(
                    IllegalArgumentException("'$entry' is not an address or a CIDR block (e.g. 10.0.0.0/8 or 203.0.113.7)"),
                )
                ranges += range
            }
            return Result.success(ProxyTrust(ranges))
        }

        private fun parseRange(text: String): Range? {
            val parts = text.split('/', limit = 2)
            val host = bareHost(parts[0])
            val address = decode(host) ?: return null
            val maxBits = address.size * 8
            val prefixBits = if (parts.size == 1) maxBits else parts[1].toIntOrNull() ?: return null
            if (prefixBits !in 0..maxBits) return null
            val network = ByteArray(address.size)
            for (index in address.indices) {
                val bitsSoFar = index * 8
                val mask = when {
                    prefixBits >= bitsSoFar + 8 -> 0xFF
                    prefixBits <= bitsSoFar -> 0
                    else -> (0xFF shl (8 - (prefixBits - bitsSoFar))) and 0xFF
                }
                network[index] = (address[index].toInt() and mask).toByte()
            }
            return Range(text, network, prefixBits)
        }

        /**
         * `[2001:db8::1]:443` and `203.0.113.9:51423` are both legal in a forwarded list, and
         * `for="[2001:db8::1]"` is legal in `Forwarded`. None of the port or quoting is part of the
         * address, and leaving it in would make every hop untrusted.
         */
        internal fun bareHost(raw: String): String {
            var value = raw.trim().trim('"')
            if (value.startsWith("[")) {
                val end = value.indexOf(']')
                return if (end > 0) value.substring(1, end) else value.removePrefix("[").removeSuffix("]")
            }
            // One colon is a v4-with-port; two or more is a v6 address, which needs no peeling.
            val colons = value.count { it == ':' }
            if (colons == 1) {
                val host = value.substringBefore(':')
                val port = value.substringAfter(':')
                if (port.isNotEmpty() && port.all { it.isDigit() }) value = host
            }
            return value
        }

        /**
         * The address, as bytes, with IPv4-mapped IPv6 folded onto its IPv4 form.
         *
         * A dual-stack listener reports an IPv4 client as `::ffff:127.0.0.1`, and `TRUSTED_PROXIES`
         * would then never match the `127.0.0.1` an operator wrote: the proxy is configured, the
         * setting looks right, and every client shares one bucket (`ONL-6` again). CI found it —
         * one connection in the pool reported the mapped form and one did not. So both spellings are
         * the same address here, which is the only reading that matches what the network means.
         */
        private fun decode(host: String): ByteArray? {
            if (host.isEmpty()) return null
            // `InetAddress.getByName` would resolve a *name*, which would make this a DNS lookup per
            // request and a new way to make the server talk to the network. Only literals here.
            if (host.any { it.isLetter() && it !in "abcdefABCDEF" }) return null
            if (!host.contains(':') && !host.all { it.isDigit() || it == '.' }) return null
            val bytes = runCatching { InetAddress.getByName(host).address }.getOrNull() ?: return null
            return unmap(bytes)
        }

        /** `::ffff:a.b.c.d` → `a.b.c.d`, byte for byte; everything else is left alone. */
        private fun unmap(bytes: ByteArray): ByteArray {
            val mapped = bytes.size == 16 &&
                (0 until 10).all { bytes[it] == 0.toByte() } &&
                bytes[10] == 0xFF.toByte() &&
                bytes[11] == 0xFF.toByte()
            return if (mapped) bytes.copyOfRange(12, 16) else bytes
        }

        /**
         * What a hop is called in a rate-limit bucket.
         *
         * A mapped IPv6 spelling and its IPv4 spelling must key the same bucket, so a mapped address
         * is reported in its IPv4 form. Anything unparsable is passed through unchanged (it becomes
         * its own bucket, which is the conservative reading).
         */
        internal fun canonical(host: String): String {
            val bare = bareHost(host)
            val bytes = decode(bare) ?: return bare
            return if (bytes.size == 4 && bare.contains(':')) {
                runCatching { InetAddress.getByAddress(bytes).hostAddress }.getOrDefault(bare)
            } else {
                bare
            }
        }
    }
}

/**
 * Where [clientKey] finds the trust list: `detectiveGeniusModule` puts it on every call as it enters
 * the pipeline.
 *
 * A per-call attribute rather than a parameter because [clientKey] is called from routes and from
 * the socket, both of which have a call and nothing else. The call's own attribute map is the one
 * contract the whole request path shares; the application-level map is a different (and deprecated)
 * corner of Ktor 2.x, and getting that wrong is a deployment that configures its proxy and silently
 * ignores it. A call with no attribute — a test that mounted only a slice of the module — trusts
 * nobody, which is the safe default.
 */
val TrustedProxiesKey: AttributeKey<ProxyTrust> = AttributeKey("dgTrustedProxies")

/**
 * The rate-limit key for an unauthenticated request.
 *
 * The peer address, unless the peer is a configured proxy and forwarded an address that is not one
 * either — see [ProxyTrust]. Both headers a proxy might use are read: `X-Forwarded-For` first
 * because it is what every reverse proxy emits, then RFC 7239 `Forwarded` for the ones that prefer
 * it. Neither is read for a peer that is not trusted.
 */
fun ApplicationCall.clientKey(): String {
    val peer = peerAddress(request.local.remoteAddress, request.local.remoteHost)
    val trust = attributes.getOrNull(TrustedProxiesKey) ?: return peer
    // `X-Forwarded-For` wins when both are present: it is what every reverse proxy emits, and mixing
    // two chains would invent an order neither sender claimed. `Forwarded` is the RFC 7239 fallback
    // for the proxies that prefer it (Caddy writes both).
    val forwarded = request.headers.getAll(X_FORWARDED_FOR).orEmpty().ifEmpty {
        request.headers.getAll(FORWARDED_HEADER).orEmpty().map(::forwardedForOf)
    }
    return trust.clientAddress(peer = peer, forwarded = forwarded)
}

/**
 * The peer's **address**, worked out from what the engine reports.
 *
 * Two things were learned about that report the hard way, both in CI:
 *
 *  1. `remoteHost` is `InetSocketAddress.hostName` on Netty — a **reverse DNS lookup** — so it is a
 *     name for loopback (`localhost`) and a PTR record for anything else. A name cannot be compared
 *     against a CIDR block.
 *  2. `remoteAddress` is not always a literal either: the same listener reported `127.0.0.1` on one
 *     connection and `localhost` on the next, which is why the first version of this trusted the
 *     proxy on some requests and treated it as a stranger on others (`ONL-6`, intermittently).
 *
 * So the peer is resolved to an address, and **only single-label names are resolved** — `localhost`,
 * a container name, a hostname in `/etc/hosts`. A dotted name is refused: a reverse record is
 * published by the owner of the connecting address, and resolving one forward would let that owner
 * decide what address their connection claims to have. Resolution is cached per name (with a negative
 * entry for a failure), so it happens once per distinct peer name rather than once per request; a
 * numeric peer never resolves anything at all.
 *
 * [resolve] is injectable so the tests are deterministic — an assertion about the loopback name
 * should not depend on the machine's name service.
 */
internal fun peerAddress(
    remoteAddress: String,
    remoteHost: String,
    resolve: (String) -> String? = ::resolvePeerName,
): String {
    val candidates = listOf(remoteAddress, remoteHost)
    candidates.firstOrNull { ProxyTrust.isAddress(it) }?.let { return ProxyTrust.canonical(it) }
    for (candidate in candidates) {
        val name = candidate.trim()
        if (name.isEmpty() || name.lowercase() in PLACEHOLDER_HOSTS) continue
        resolve(name)?.let { return ProxyTrust.canonical(it) }
    }
    // Nothing resolved. The reported string is still a stable bucket per client, and it is untrusted
    // by construction because it will not parse as an address.
    return candidates.firstOrNull { it.isNotBlank() && it.lowercase() !in PLACEHOLDER_HOSTS } ?: "unknown"
}

/**
 * Single-label names, resolved once each.
 *
 * The cache is what keeps this off the request path: the alternative — hundreds of loopback
 * connections each doing a name lookup — is a denial-of-service vector of our own making. A failure is
 * cached too (as `null`), so an unresolvable name costs one lookup, not one per request.
 */
private val peerNames = java.util.concurrent.ConcurrentHashMap<String, String>()
private const val MAX_PEER_NAMES = 1_024

private fun resolvePeerName(name: String): String? {
    // A dotted name is an FQDN (or an address that failed to parse); neither is something this
    // server should resolve on a connection's behalf. Same for anything with a colon in it.
    if (name.contains('.') || name.contains(':')) return null
    if (peerNames.size > MAX_PEER_NAMES) peerNames.clear()
    val cached = peerNames.computeIfAbsent(name.lowercase()) { key ->
        runCatching { java.net.InetAddress.getByName(key).hostAddress }.getOrDefault("")
    }
    return cached.ifEmpty { null }
}

/** What an engine writes when it has no address to report. Never a client identity. */
private val PLACEHOLDER_HOSTS = setOf("unknown", "-", "")

/**
 * `for=203.0.113.9;proto=https` → `203.0.113.9`.
 *
 * RFC 7239 allows parameters and quoting; only the `for=` element is an address, and a header
 * without one is dropped rather than guessed at.
 */
private fun forwardedForOf(header: String): String =
    header.split(';')
        .map { it.trim() }
        .firstOrNull { it.startsWith("for=", ignoreCase = true) }
        ?.substringAfter('=')
        ?.trim()
        .orEmpty()

/**
 * Both header names are spelled out rather than imported.
 *
 * Ktor 2.x has no stable constant for either (`HttpHeaders` covers the standard set), and a name that
 * does not compile is a phase that does not build; a literal cannot drift.
 */
private const val X_FORWARDED_FOR = "X-Forwarded-For"
private const val FORWARDED_HEADER = "Forwarded"
