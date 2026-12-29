package com.detectivegenius.backend.auth

import com.detectivegenius.backend.ApiFailure
import io.ktor.http.HttpStatusCode
import java.time.Instant
import java.util.UUID

/**
 * What the session lifecycle actually stores, in the shapes the service reasons
 * about. These are deliberately not the wire DTOs: the database record carries
 * hashes and revocation state that must never be serialised, and the wire DTOs
 * carry one-time tokens that must never be stored.
 */
data class AccountRecord(
    val id: UUID,
    val createdAt: Instant,
    val isGuest: Boolean,
    val status: String,
) {
    val usable: Boolean get() = status == "active"
}

data class ProfileRecord(
    val accountId: UUID,
    val nickname: String,
    val avatarId: String,
    val frameId: String?,
    val backdropId: String?,
    val titleId: String? = null,
    val signatureStyleId: String? = null,
    val locale: String,
    val updatedAt: Instant,
)

/**
 * One refresh token's row. `revokedAt` is set by rotation, logout, explicit
 * revocation, reuse detection or expiry, and `revokedReason` says which — that is
 * what makes "expired refresh token cannot be used" and "reuse revokes the family"
 * testable rather than asserted in prose.
 */
data class SessionRecord(
    val id: UUID,
    val accountId: UUID,
    val familyId: UUID,
    val refreshTokenHash: String,
    val accessTokenHash: String,
    val createdAt: Instant,
    val accessExpiresAt: Instant,
    val expiresAt: Instant,
    val lastUsedAt: Instant?,
    val revokedAt: Instant?,
    val revokedReason: String?,
    val deviceLabel: String?,
) {
    val live: Boolean get() = revokedAt == null

    fun accessExpiredAt(now: Instant): Boolean = !now.isBefore(accessExpiresAt)

    fun refreshExpiredAt(now: Instant): Boolean = !now.isBefore(expiresAt)
}

/** The authenticated caller, derived from the session — never from the request body. */
data class AuthenticatedSession(
    val account: AccountRecord,
    val session: SessionRecord,
)

/** Revocation reasons, matching the CHECK constraint in `V2__sessions_and_audit.sql`. */
object RevokeReason {
    const val ROTATED = "rotated"
    const val LOGOUT = "logout"
    const val REVOKED = "revoked"
    const val REUSE = "reuse"
    const val EXPIRED = "expired"
}

/** Audit event names. Kept in one place so the trail is greppable and consistent. */
object AuditEvents {
    const val ACCOUNT_GUEST_CREATED = "account.guest_created"
    const val SESSION_REFRESHED = "session.refreshed"
    const val SESSION_LOGOUT = "session.logout"
    const val SESSION_REVOKED = "session.revoked"
    const val SESSION_REUSE_DETECTED = "session.reuse_detected"
    const val PROFILE_UPDATED = "profile.updated"
}

/**
 * A refusal the API can express. The service throws these instead of Ktor types so
 * the rules stay testable without an HTTP server, and the code is what a client
 * branches on; the message is written for a player and never echoes the input.
 */
class AuthFailure(
    override val code: String,
    override val message: String,
    override val retryAfterSeconds: Long? = null,
) : RuntimeException(message), ApiFailure {
    override val status: HttpStatusCode
        get() = when (code) {
            AuthFailureCode.RATE_LIMITED -> HttpStatusCode.TooManyRequests
            AuthFailureCode.PROFILE_INVALID -> HttpStatusCode.BadRequest
            else -> HttpStatusCode.Unauthorized
        }
}

object AuthFailureCode {
    const val AUTH_REQUIRED = "AUTH_REQUIRED"
    const val SESSION_INVALID = "SESSION_INVALID"
    const val SESSION_EXPIRED = "SESSION_EXPIRED"
    const val RATE_LIMITED = "RATE_LIMITED"
    const val PROFILE_INVALID = "PROFILE_INVALID"
}
