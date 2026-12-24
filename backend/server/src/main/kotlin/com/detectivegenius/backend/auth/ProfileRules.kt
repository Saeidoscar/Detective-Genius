package com.detectivegenius.backend.auth

import java.util.Locale
import java.util.UUID

/**
 * What a nickname and a cosmetic id are allowed to be.
 *
 * The rules are here, not in the route, because they are the contract: a nickname is
 * 2–24 characters of letters, digits, space, `-`, `_` or `.`, with runs of
 * whitespace collapsed, and it is stored as text — never interpolated into
 * anything, never rendered as HTML by this service, and never used as an identity
 * (the account id is). Cosmetic ids are validated for *shape* only; whether an id
 * exists in the catalogue is a client-side catalogue question until the catalogue is
 * shared, and the plan is explicit that an unknown id must fall back to a default
 * rather than fail a login (§8.2). Phase 2 therefore refuses malformed ids and
 * accepts unknown-but-well-formed ones, which is the honest half of that rule.
 */
object ProfileRules {

    const val DEFAULT_AVATAR = "detective"
    const val DEFAULT_LOCALE = "en"
    const val MIN_NICKNAME = 2
    const val MAX_NICKNAME = 24
    const val MAX_DEVICE_LABEL = 64

    private const val ALLOWED_PUNCTUATION = " -_."
    private val COSMETIC = Regex("^[a-z][a-z0-9_-]{0,39}$")
    private val LOCALE = Regex("^[a-z]{2}(-[A-Za-z0-9]{2,8})?$")

    /** `Detective-3F2A`: stable, unique enough to read in a room, and not an identity. */
    fun defaultNickname(accountId: UUID): String =
        "Detective-" + accountId.toString().take(4).uppercase(Locale.ROOT)

    fun normalizeNickname(raw: String): String = raw.trim().replace(Regex("\\s+"), " ")

    /** `null` when the nickname is acceptable, otherwise a sentence for the player. */
    fun nicknameProblem(raw: String): String? {
        val normalized = normalizeNickname(raw)
        if (normalized.length !in MIN_NICKNAME..MAX_NICKNAME) {
            return "Nickname must be $MIN_NICKNAME–$MAX_NICKNAME characters."
        }
        var index = 0
        while (index < normalized.length) {
            val codePoint = normalized.codePointAt(index)
            val isLetterOrDigit = Character.isLetterOrDigit(codePoint)
            val isAllowedPunctuation = codePoint < 128 && ALLOWED_PUNCTUATION.indexOf(codePoint.toChar()) >= 0
            if (!isLetterOrDigit && !isAllowedPunctuation) {
                return "Nickname contains a character that is not allowed."
            }
            index += Character.charCount(codePoint)
        }
        return null
    }

    fun cosmeticProblem(raw: String, label: String): String? =
        if (COSMETIC.matches(raw)) {
            null
        } else {
            "$label must be a lowercase id (letters, digits, '-' or '_', up to 40 characters)."
        }

    fun localeProblem(raw: String): String? =
        if (LOCALE.matches(raw)) null else "Locale must look like 'en' or 'pt-BR'."

    fun normalizeLocale(raw: String?): String {
        val value = raw?.trim()?.takeUnless { it.isEmpty() } ?: return DEFAULT_LOCALE
        return if (localeProblem(value) == null) value else DEFAULT_LOCALE
    }

    /**
     * A device label is free text from the client for the owner's own session list.
     * Control characters are dropped rather than rejected — a label is a convenience,
     * and a client that pads it should not be able to break a login.
     */
    fun normalizeDeviceLabel(raw: String?): String? {
        val cleaned = raw?.filter { !it.isISOControl() }?.trim()?.take(MAX_DEVICE_LABEL)
        return cleaned?.takeUnless { it.isEmpty() }
    }
}
