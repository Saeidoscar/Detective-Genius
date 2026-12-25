package com.detectivegenius.backend

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * Who may say where a request came from — the rules, without a socket or a database.
 *
 * The interesting cases are all adversarial. A header a client can write is not evidence, and the
 * only thing standing between "forwarded address" and "the caller picks their own rate-limit
 * bucket" is the order the chain is read in. So this file is mostly about the order:
 *
 *   * an untrusted peer's header is ignored entirely;
 *   * a trusted peer's chain is read from the **right**, because that is the end the proxy wrote;
 *   * whatever the client prepended is never used, because it is a string the attacker chose.
 *
 * The end-to-end proof (a real TCP peer, a real rate-limit bucket) is in `LocalServerTest`; this
 * file is the part that can be exhaustive cheaply.
 */
class ProxyTrustTest {

    private fun trust(text: String): ProxyTrust =
        ProxyTrust.parse(text).getOrElse { failure -> throw AssertionError("'$text' did not parse: ${failure.message}") }

    // --- parsing -------------------------------------------------------------

    @Test
    fun `an empty value trusts nothing`() {
        assertFalse(ProxyTrust.parse("").getOrThrow().isConfigured)
        assertFalse(ProxyTrust.parse(" , ,").getOrThrow().isConfigured)
        assertFalse(ProxyTrust.NONE.isConfigured)
    }

    @Test
    fun `bare addresses, CIDR blocks and v6 all parse`() {
        listOf(
            "203.0.113.7",
            "203.0.113.0/24",
            "10.0.0.0/8",
            "0.0.0.0/0",
            "2001:db8::1",
            "2001:db8::/32",
            "::1",
            "::/0",
        ).forEach { text ->
            assertTrue(trust(text).isConfigured, text)
        }
    }

    @Test
    fun `a bad entry fails the whole value, so a typo cannot widen what is trusted`() {
        listOf(
            "10.0.0.0/33",
            "10.0.0.0/",
            "10.0.0.0/abc",
            "not-an-address",
            "10.0.0.1, nonsense",
            // A hostname is not an address: resolving one per request would be a DNS lookup the
            // caller controls, which is why only literals are accepted.
            "proxy.internal",
            "2001:db8::/129",
        ).forEach { text ->
            val result = ProxyTrust.parse(text)
            assertTrue(result.isFailure, "$text should not parse")
            assertNull(result.getOrNull(), text)
        }
    }

    // --- resolution ----------------------------------------------------------

    @Test
    fun `an untrusted peer cannot name itself`() {
        val proxies = trust("10.0.0.0/8")

        assertEquals(
            "203.0.113.9",
            proxies.clientAddress(peer = "203.0.113.9", forwarded = listOf("1.2.3.4")),
            "the header is ignored unless the peer is a proxy we configured",
        )
        assertEquals("203.0.113.9", proxies.clientAddress("203.0.113.9", emptyList()))
        // The test engine's peer name is not an address, so nothing it says is trusted either.
        assertEquals("localhost", proxies.clientAddress("localhost", listOf("1.2.3.4")))
    }

    @Test
    fun `a trusted peer's chain is read from the right, and the client's own prefix is ignored`() {
        val proxies = trust("10.0.0.0/8")

        // `203.0.113.9` was appended by the proxy; `1.2.3.4` is what the client wrote first.
        assertEquals(
            "203.0.113.9",
            proxies.clientAddress(peer = "10.1.2.3", forwarded = listOf("1.2.3.4, 203.0.113.9")),
            "the rightmost hop that is not a proxy is the only one the proxy vouched for",
        )
        // Several proxies in a row are all skipped, right to left.
        assertEquals(
            "198.51.100.7",
            proxies.clientAddress("10.9.9.9", listOf("198.51.100.7, 10.0.0.5, 10.0.0.6")),
        )
        // Repeated headers (a proxy that appends its own header rather than its own entry).
        assertEquals(
            "198.51.100.44",
            proxies.clientAddress("10.0.0.2", listOf("198.51.100.44", "10.0.0.3, 10.0.0.4")),
            "each header is a hop list, and the last one is the closest to us",
        )
    }

    @Test
    fun `when every hop is a proxy the leftmost is the best answer available`() {
        val proxies = trust("0.0.0.0/0")

        assertEquals("10.0.0.1", proxies.clientAddress("10.0.0.9", listOf("10.0.0.1, 10.0.0.2")))
        // And with no header at all, the peer is still the peer.
        assertEquals("10.0.0.9", proxies.clientAddress("10.0.0.9", emptyList()))
    }

    @Test
    fun `ports, brackets and quoting are not part of an address`() {
        val proxies = trust("10.0.0.0/8, ::1")

        assertEquals(
            "203.0.113.9",
            proxies.clientAddress("10.0.0.2", listOf("203.0.113.9:51423")),
            "a forwarded entry may carry a port",
        )
        assertEquals("2001:db8::7", proxies.clientAddress("::1", listOf("[2001:db8::7]")))
        assertEquals("2001:db8::7", proxies.clientAddress("::1", listOf("[2001:db8::7]:443")))
        assertEquals("2001:db8::7", proxies.clientAddress("::1", listOf("\"[2001:db8::7]\"")))
    }

    @Test
    fun `a malformed hop falls back to a safe answer rather than a guess`() {
        val proxies = trust("10.0.0.0/8")

        // An unparseable entry cannot be a trusted proxy, so it is treated as the client. That is
        // the conservative reading: a garbage string gets its own bucket, not the proxy's.
        assertEquals("garbage", proxies.clientAddress("10.0.0.2", listOf("garbage")))
        // Nothing at all to read means the peer.
        assertEquals("10.0.0.2", proxies.clientAddress("10.0.0.2", listOf("", "  ")))
    }

    @Test
    fun `an IPv4-mapped IPv6 address is the IPv4 address it maps`() {
        val proxies = trust("127.0.0.1")

        // A dual-stack listener reports an IPv4 client as `::ffff:127.0.0.1`. If that did not match
        // the `127.0.0.1` an operator wrote, the proxy would be configured and ignored: ONL-6 with a
        // correct-looking setting. CI found exactly this, one pooled connection apart.
        assertEquals(
            "203.0.113.5",
            proxies.clientAddress("::ffff:127.0.0.1", listOf("203.0.113.5")),
            "the mapped form of the proxy is the proxy",
        )
        // The same address, spelled out rather than compressed.
        assertEquals(
            "203.0.113.5",
            proxies.clientAddress("0:0:0:0:0:ffff:7f00:1", listOf("203.0.113.5")),
            "the expanded spelling of the mapped form is the same address",
        )
        // A mapped *client* is reported in its IPv4 form, so two spellings of one client are one
        // bucket rather than two.
        assertEquals("203.0.113.9", proxies.clientAddress("127.0.0.1", listOf("::ffff:203.0.113.9")))
    }

    // --- the peer itself -----------------------------------------------------

    @Test
    fun `the peer is an address, worked out from whatever the engine reported`() {
        // A literal wins, whatever the other field says.
        assertEquals("127.0.0.1", peerAddress("127.0.0.1", "localhost") { null })
        assertEquals("2001:db8::9", peerAddress("2001:db8::9", "some.reverse.name") { null })

        // The CI case, exactly: the engine reported "localhost" in *both* fields, and a listener that
        // refuses names treated its own proxy as a stranger on that connection — one shared bucket.
        assertEquals("127.0.0.1", peerAddress("localhost", "localhost") { "127.0.0.1" })
        assertEquals("127.0.0.1", peerAddress("unknown", "localhost") { "127.0.0.1" })

        // Mapped and expanded spellings both come out as addresses.
        assertEquals("127.0.0.1", peerAddress("::ffff:127.0.0.1", "localhost") { null })
        assertEquals("127.0.0.1", peerAddress("0:0:0:0:0:ffff:7f00:1", "localhost") { null })
    }

    @Test
    fun `an unresolvable name is kept, and is then untrusted rather than shared`() {
        // Nothing resolved: the reported string is still that client's own bucket, and it can never
        // match the allowlist because it does not parse.
        assertEquals("localhost", peerAddress("localhost", "localhost") { null })
        assertEquals("some-name", peerAddress("some-name", "") { null })
        // Neither field carries anything usable.
        assertEquals("unknown", peerAddress("", "  ") { null })
        assertEquals("unknown", peerAddress("unknown", "unknown") { null })
    }

    @Test
    fun `a dotted name is never resolved, because its owner writes the answer`() {
        // The default resolver refuses dotted names, so an FQDN cannot decide which address its
        // connection claims to come from. This is environment-independent: nothing is looked up.
        assertEquals("proxy.internal", peerAddress("proxy.internal", ""))
        assertEquals("127.0.0.1", peerAddress("127.0.0.1", "proxy.internal"))
    }

    @Test
    fun `a peer reported as a name is treated as untrusted, and cannot widen the allowlist`() {
        val proxies = trust("127.0.0.1")

        // "localhost" is not "127.0.0.1": a name that never parses is never trusted, so the header
        // is ignored. Someone who can influence a reverse record must not be able to become the
        // proxy.
        assertEquals("localhost", proxies.clientAddress("localhost", listOf("203.0.113.5")))
    }

    @Test
    fun `the description is what the operator wrote, for a log line`() {
        assertEquals("10.0.0.0/8,203.0.113.7", trust("10.0.0.0/8, 203.0.113.7").describe())
    }
}
