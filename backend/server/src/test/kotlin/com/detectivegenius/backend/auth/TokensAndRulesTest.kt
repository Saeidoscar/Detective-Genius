package com.detectivegenius.backend.auth

import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import java.time.ZoneOffset
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * The parts of Phase 2 that need no database: how tokens are minted and hashed, how a
 * rate limit behaves at a window edge, and what a nickname may contain. These run
 * everywhere, including on a laptop with no PostgreSQL — which matters, because
 * otherwise every statement about auth would be gated behind a service container.
 */
class TokensAndRulesTest {

    // --- tokens --------------------------------------------------------------

    @Test
    fun `tokens carry their kind in the prefix and enough entropy to be unguessable`() {
        val access = Tokens.newAccessToken()
        val refresh = Tokens.newRefreshToken()

        assertTrue(access.startsWith(Tokens.ACCESS_PREFIX), access)
        assertTrue(refresh.startsWith(Tokens.REFRESH_PREFIX), refresh)
        // 32 bytes, base64url without padding: 43 characters after the prefix.
        assertEquals(43, access.length - Tokens.ACCESS_PREFIX.length)
        assertEquals(43, refresh.length - Tokens.REFRESH_PREFIX.length)
        assertTrue(Tokens.looksLike(access, Tokens.ACCESS_PREFIX))
        assertTrue(Tokens.looksLike(refresh, Tokens.REFRESH_PREFIX))
    }

    @Test
    fun `a thousand tokens do not repeat`() {
        val minted = buildSet { repeat(1_000) { add(Tokens.newAccessToken()) } }

        assertEquals(1_000, minted.size)
    }

    @Test
    fun `the hash is stable, hex and does not contain the token`() {
        val token = Tokens.newRefreshToken()

        val hash = Tokens.hash(token)

        assertEquals(64, hash.length)
        assertTrue(hash.all { it in "0123456789abcdef" }, hash)
        assertEquals(hash, Tokens.hash(token))
        assertFalse(hash.contains(token))
        assertTrue(Tokens.hash(Tokens.newRefreshToken()) != hash)
    }

    @Test
    fun `a token of the wrong kind is refused before any lookup`() {
        val access = Tokens.newAccessToken()

        assertFalse(Tokens.looksLike(access, Tokens.REFRESH_PREFIX))
        assertFalse(Tokens.looksLike("dga_short", Tokens.ACCESS_PREFIX))
        assertFalse(Tokens.looksLike("x".repeat(200), Tokens.ACCESS_PREFIX))
        assertFalse(Tokens.looksLike("", Tokens.ACCESS_PREFIX))
    }

    // --- rate limiting -------------------------------------------------------

    private class MutableClock(private var current: Instant) : Clock() {
        override fun getZone(): ZoneId = ZoneOffset.UTC
        override fun withZone(zone: ZoneId): Clock = this
        override fun instant(): Instant = current
        fun advance(by: Duration) {
            current = current.plus(by)
        }
    }

    @Test
    fun `the limit allows exactly as many calls as it says, then refuses with a wait`() {
        val clock = MutableClock(Instant.parse("2026-01-01T00:00:00Z"))
        val limiter = RateLimiter(clock)

        repeat(3) { attempt ->
            assertTrue(limiter.check("guest", "10.0.0.1", 3, Duration.ofHours(1)).allowed, "attempt $attempt")
        }

        val refused = limiter.check("guest", "10.0.0.1", 3, Duration.ofHours(1))

        assertFalse(refused.allowed)
        assertTrue(refused.retryAfterSeconds in 3_599..3_600, "retryAfter=${refused.retryAfterSeconds}")
    }

    @Test
    fun `a refused caller is served again once the window has passed`() {
        val clock = MutableClock(Instant.parse("2026-01-01T00:00:00Z"))
        val limiter = RateLimiter(clock)
        assertTrue(limiter.check("refresh", "10.0.0.2", 1, Duration.ofMinutes(1)).allowed)
        assertFalse(limiter.check("refresh", "10.0.0.2", 1, Duration.ofMinutes(1)).allowed)

        clock.advance(Duration.ofSeconds(61))

        assertTrue(limiter.check("refresh", "10.0.0.2", 1, Duration.ofMinutes(1)).allowed)
    }

    @Test
    fun `buckets and keys are independent`() {
        val clock = MutableClock(Instant.parse("2026-01-01T00:00:00Z"))
        val limiter = RateLimiter(clock)

        assertTrue(limiter.check("guest", "a", 1, Duration.ofHours(1)).allowed)
        assertFalse(limiter.check("guest", "a", 1, Duration.ofHours(1)).allowed)
        // Another key, and another bucket for the same key, are untouched.
        assertTrue(limiter.check("guest", "b", 1, Duration.ofHours(1)).allowed)
        assertTrue(limiter.check("refresh", "a", 1, Duration.ofHours(1)).allowed)
    }

    @Test
    fun `reset forgets everything, which is what a test needs`() {
        val clock = MutableClock(Instant.parse("2026-01-01T00:00:00Z"))
        val limiter = RateLimiter(clock)
        assertTrue(limiter.check("guest", "a", 1, Duration.ofHours(1)).allowed)
        assertFalse(limiter.check("guest", "a", 1, Duration.ofHours(1)).allowed)

        limiter.reset()

        assertTrue(limiter.check("guest", "a", 1, Duration.ofHours(1)).allowed)
    }

    // --- profile rules -------------------------------------------------------

    @Test
    fun `the default nickname is short, readable and derived from the account`() {
        val account = UUID.fromString("3f2a1111-2222-3333-4444-555566667777")

        val nickname = ProfileRules.defaultNickname(account)

        assertEquals("Detective-3F2A", nickname)
        assertNull(ProfileRules.nicknameProblem(nickname))
    }

    @Test
    fun `a nickname is trimmed and its whitespace collapsed`() {
        assertEquals("Mary Ann", ProfileRules.normalizeNickname("  Mary   Ann  "))
        assertEquals("Reem", ProfileRules.normalizeNickname("Reem"))
    }

    @Test
    fun `nicknames are letters, digits and a little punctuation`() {
        listOf("Reem", "Mary Ann", "detective-7", "a_b.c", "Ալեքս", "玩家").forEach { nickname ->
            assertNull(ProfileRules.nicknameProblem(nickname), nickname)
        }
        listOf("", "   ", "x", "x".repeat(25), "<script>", "a/b", "bell\u0007", "friend\u200B").forEach { nickname ->
            assertNotNull(ProfileRules.nicknameProblem(nickname), "should be refused: $nickname")
        }

        // Whitespace is not refused, it is *normalised*: a tab or a newline becomes the
        // single space the rule allows, so the stored nickname is the clean one.
        assertEquals("ops dog", ProfileRules.normalizeNickname("ops\tdog"))
        assertEquals("a b", ProfileRules.normalizeNickname("a\nb"))
        assertNull(ProfileRules.nicknameProblem("ops\tdog"))
    }

    @Test
    fun `cosmetic ids are lowercase slugs`() {
        listOf("detective", "owl", "frame_gold", "backdrop-2").forEach {
            assertNull(ProfileRules.cosmeticProblem(it, "avatarId"), it)
        }
        listOf("", "OWL", "owl!", "../etc/passwd", "9lives", "a".repeat(41)).forEach {
            assertNotNull(ProfileRules.cosmeticProblem(it, "avatarId"), it)
        }
    }

    @Test
    fun `locales are a language or a language-region`() {
        assertNull(ProfileRules.localeProblem("en"))
        assertNull(ProfileRules.localeProblem("pt-BR"))
        assertNotNull(ProfileRules.localeProblem("english"))
        assertNotNull(ProfileRules.localeProblem("e"))
        assertEquals("en", ProfileRules.normalizeLocale(null))
        assertEquals("en", ProfileRules.normalizeLocale("  "))
        assertEquals("fa", ProfileRules.normalizeLocale("fa"))
        assertEquals("en", ProfileRules.normalizeLocale("not a locale"))
    }

    @Test
    fun `a device label loses control characters and is bounded`() {
        assertNull(ProfileRules.normalizeDeviceLabel(null))
        assertNull(ProfileRules.normalizeDeviceLabel("   "))
        assertEquals("Pixel 7", ProfileRules.normalizeDeviceLabel("  Pixel\u0000 7  "))
        assertEquals(ProfileRules.MAX_DEVICE_LABEL, ProfileRules.normalizeDeviceLabel("x".repeat(200))?.length)
    }

    // --- settings ------------------------------------------------------------

    @Test
    fun `settings refuse an access token that outlives its session`() {
        assertFailsWith<IllegalArgumentException> {
            AuthSettings(accessTtl = Duration.ofDays(2), refreshTtl = Duration.ofDays(1))
        }
    }

    @Test
    fun `the shipped defaults are the ones the documentation claims`() {
        val settings = AuthSettings()

        assertEquals(Duration.ofMinutes(15), settings.accessTtl)
        assertEquals(Duration.ofDays(30), settings.refreshTtl)
        assertEquals(10, settings.guestPerHour)
        assertEquals(60, settings.refreshPerHour)
        assertEquals(20, settings.profileWritesPerMinute)
    }
}
