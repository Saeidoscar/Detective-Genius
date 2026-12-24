package com.detectivegenius.backend.auth

import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64

/**
 * Token minting and hashing.
 *
 * The tokens are opaque and random, not signed: the plan prefers "opaque random
 * session tokens or a well-reviewed signed-token implementation" and forbids
 * inventing a JWT scheme (§5.3). Opaque tokens mean revocation is a database
 * update rather than a blocklist, which is the property this backend actually
 * needs.
 *
 * 32 bytes from `SecureRandom` — 256 bits, far beyond guessing. That is also why
 * the at-rest hash is a single SHA-256 and not a password hash: a password hash
 * exists to make *low-entropy* secrets expensive to guess, and there is nothing to
 * guess here. Adding a slow hash would buy nothing and cost a millisecond on every
 * request.
 *
 * The prefix is part of the hashed string and part of what the server accepts, so a
 * refresh token cannot be replayed as an access token: the two are looked up in
 * different columns, and a token with the wrong prefix is refused before a query.
 */
object Tokens {

    const val ACCESS_PREFIX = "dga_"
    const val REFRESH_PREFIX = "dgr_"

    /** 32 bytes, base64url without padding: 43 characters. */
    private const val ENTROPY_BYTES = 32

    /** Long enough for any token this class mints, short enough to reject junk early. */
    private const val MAX_TOKEN_LENGTH = 128

    private val random = SecureRandom()
    private val encoder: Base64.Encoder = Base64.getUrlEncoder().withoutPadding()
    private val hex = "0123456789abcdef".toCharArray()

    fun newAccessToken(): String = mint(ACCESS_PREFIX)

    fun newRefreshToken(): String = mint(REFRESH_PREFIX)

    private fun mint(prefix: String): String {
        val bytes = ByteArray(ENTROPY_BYTES)
        random.nextBytes(bytes)
        return prefix + encoder.encodeToString(bytes)
    }

    /** SHA-256 of the token string, lowercase hex. The only form that reaches storage. */
    fun hash(token: String): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(token.toByteArray(Charsets.UTF_8))
        val out = StringBuilder(digest.size * 2)
        for (byte in digest) {
            val value = byte.toInt() and 0xFF
            out.append(hex[value ushr 4]).append(hex[value and 0x0F])
        }
        return out.toString()
    }

    /**
     * Cheap shape check before any query: a token that cannot be one of ours is not
     * worth a database round trip, and refusing it early keeps obviously bogus bearer
     * headers out of the rate-limit accounting for real sessions.
     */
    fun looksLike(text: String, prefix: String): Boolean =
        text.length in (prefix.length + 16)..MAX_TOKEN_LENGTH && text.startsWith(prefix)
}
