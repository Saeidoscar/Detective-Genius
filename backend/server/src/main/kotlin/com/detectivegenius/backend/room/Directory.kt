package com.detectivegenius.backend.room

import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.*

@Serializable
data class DeskRequest(
    val name: String = "",
    val language: String = "en",
    val listed: Boolean = false,
    val capacity: Int? = null,
    val password: String = "",
    val code: String = "",
)

@Serializable
data class Listing(
    val code: String, val name: String, val language: String,
    val capacity: Int, val count: Int, val locked: Boolean,
)

private fun derive(password: String, salt: ByteArray): ByteArray {
    val spec = PBEKeySpec(password.toCharArray(), salt, 600000, 256)
    return try { SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded }
    finally { spec.clearPassword() }
}

// Only the public allowlist in Listing may cross the directory boundary.
internal fun DeskRequest.settings(): String {
    if (language !in setOf("fa", "en") || name.trim().length !in 1..36 ||
        name.any { it.isISOControl() || it in '\u202a'..'\u202e' } ||
        (password.isNotEmpty() && password.length !in 8..96)) {
        throw RoomFailure.invalid("Check the room name, language or password length.")
    }
    return buildJsonObject {
        put("listed", listed)
        put("language", language)
        put("name", name.trim())
        if (password.isNotEmpty()) {
            val salt = ByteArray(16).also { SecureRandom().nextBytes(it) }
            put("salt", Base64.getEncoder().encodeToString(salt))
            put("verifier", Base64.getEncoder().encodeToString(derive(password, salt)))
        }
    }.toString()
}

internal fun RoomRecord.verifyEntry(password: String) {
    val data = Json.parseToJsonElement(settingsJson).jsonObject
    val verifier = data["verifier"]?.jsonPrimitive?.content ?: return
    if (password.length !in 8..96 || !MessageDigest.isEqual(Base64.getDecoder().decode(verifier),
            derive(password, Base64.getDecoder().decode(data.getValue("salt").jsonPrimitive.content)))) {
        throw RoomFailure.notFound()
    }
}
