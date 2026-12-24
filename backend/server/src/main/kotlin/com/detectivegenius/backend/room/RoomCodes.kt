package com.detectivegenius.backend.room

import java.security.SecureRandom
import java.util.Locale

/**
 * Room codes: six characters a person can read out loud.
 *
 * The alphabet drops `I`, `L`, `O`, `U`, `0` and `1` — the pairs a player mistypes when
 * reading a code off one screen and typing it into another. Thirty symbols to the sixth
 * power is 729 million codes; with the join rate limit (30/minute per account) an
 * exhaustive guess is not a threat, which is the point: the plan wants codes that are
 * locators plus limits, not secrets (§10.2).
 *
 * `SecureRandom`, not `Random`: a predictable sequence would let someone enumerate rooms
 * by watching their own creates.
 */
object RoomCodes {

    const val ALPHABET = "ABCDEFGHJKMNPQRSTVWXYZ23456789"
    const val LENGTH = 6

    private val random = SecureRandom()

    fun generate(): String {
        val builder = StringBuilder(LENGTH)
        repeat(LENGTH) { builder.append(ALPHABET[random.nextInt(ALPHABET.length)]) }
        return builder.toString()
    }

    /**
     * What the player typed, or `null` if it cannot be a code at all.
     *
     * Case and separators are forgiven — `abc-def` is a code somebody wrote down. Look-alike
     * characters are not silently corrected: rewriting `O` to `0` would make two different
     * inputs mean the same room, and that is a support problem disguised as kindness.
     */
    fun normalize(raw: String): String? {
        val cleaned = raw.trim().uppercase(Locale.ROOT).filterNot { it == '-' || it == ' ' || it == '\t' }
        if (cleaned.length != LENGTH) return null
        if (cleaned.any { symbol -> symbol !in ALPHABET }) return null
        return cleaned
    }
}
