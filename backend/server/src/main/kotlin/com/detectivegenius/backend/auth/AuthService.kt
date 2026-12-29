package com.detectivegenius.backend.auth

import com.detectivegenius.backend.Database
import com.detectivegenius.backend.audit.AuditEventRow
import com.detectivegenius.backend.audit.AuditLog
import com.detectivegenius.backend.audit.AuditTrail
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.util.UUID

/** What one refresh attempt did, so a refusal can be committed before it is thrown. */
private sealed interface RefreshAttempt {
    data class Rotated(val outcome: AuthOutcome) : RefreshAttempt
    data class Refused(val failure: AuthFailure) : RefreshAttempt
}

/** A patch to the caller's own profile. `null` means "unchanged"; `""` clears a cosmetic. */
data class ProfileUpdate(
    val nickname: String? = null,
    val avatarId: String? = null,
    val frameId: String? = null,
    val backdropId: String? = null,
    val titleId: String? = null,
    val signatureStyleId: String? = null,
    val locale: String? = null,
    val clearFrame: Boolean = false,
    val clearBackdrop: Boolean = false,
    val clearTitle: Boolean = false,
    val clearSignatureStyle: Boolean = false,
) {
    fun touchesNothing(): Boolean =
        nickname == null && avatarId == null && frameId == null &&
            backdropId == null && titleId == null && signatureStyleId == null &&
            locale == null && !clearFrame && !clearBackdrop && !clearTitle && !clearSignatureStyle

    fun fieldNames(): List<String> = buildList {
        if (nickname != null) add("nickname")
        if (avatarId != null) add("avatarId")
        if (locale != null) add("locale")
        if (clearFrame) add("frameId:cleared") else if (frameId != null) add("frameId")
        if (clearBackdrop) add("backdropId:cleared") else if (backdropId != null) add("backdropId")
        if (clearTitle) add("titleId:cleared") else if (titleId != null) add("titleId")
        if (clearSignatureStyle) add("signatureStyleId:cleared") else if (signatureStyleId != null) add("signatureStyleId")
    }
}

/** What a successful bootstrap or refresh hands back. Raw tokens exist only here. */
data class AuthOutcome(
    val account: AccountRecord,
    val profile: ProfileRecord,
    val session: SessionRecord,
    val accessToken: String,
    val refreshToken: String,
)

/**
 * The identity rules: guest bootstrap, rotation, reuse detection, revocation and the
 * caller's own profile.
 *
 * Two properties are load-bearing and worth stating plainly:
 *
 *  1. **Identity comes from the session, never from the request.** Every protected
 *     operation takes an `AuthenticatedSession` that only [authenticate] can produce,
 *     from a token hash that was found in the database. There is no route that
 *     accepts an account id and believes it (plan §5.3, §10.4).
 *  2. **Tokens never outlive the response.** They are minted, returned to the caller,
 *     and stored as SHA-256 hashes; no method here logs, audits or throws a token.
 *
 * Every database call runs on [Dispatchers.IO]: Netty's event loop must not block on
 * a JDBC round trip, and pretending otherwise is how a server stalls under load.
 */
class AuthService(
    private val database: Database,
    private val settings: AuthSettings,
    private val limiter: RateLimiter = RateLimiter(),
    private val clock: Clock = Clock.systemUTC(),
    private val repository: AuthRepository = AuthRepository(),
    private val audit: AuditLog = AuditLog(),
    private val trail: AuditTrail = AuditTrail(),
) {

    suspend fun bootstrapGuest(
        clientKey: String,
        requestId: String?,
        deviceLabel: String?,
        locale: String?,
    ): AuthOutcome = io {
        enforceLimit("auth.guest", clientKey, settings.guestPerHour, Duration.ofHours(1))

        val now = clock.instant()
        val accountId = UUID.randomUUID()
        val accessToken = Tokens.newAccessToken()
        val refreshToken = Tokens.newRefreshToken()
        val session = newSession(
            accountId = accountId,
            familyId = UUID.randomUUID(),
            accessToken = accessToken,
            refreshToken = refreshToken,
            deviceLabel = ProfileRules.normalizeDeviceLabel(deviceLabel),
            now = now,
        )

        database.inTransaction { connection ->
            repository.insertAccount(connection, accountId, isGuest = true, now = now)
            repository.insertProfile(
                connection = connection,
                accountId = accountId,
                nickname = ProfileRules.defaultNickname(accountId),
                avatarId = ProfileRules.DEFAULT_AVATAR,
                locale = ProfileRules.normalizeLocale(locale),
                now = now,
            )
            repository.insertSession(connection, session)
            audit.record(
                connection = connection,
                accountId = accountId,
                eventType = AuditEvents.ACCOUNT_GUEST_CREATED,
                requestId = requestId,
                metadata = mapOf("deviceLabel" to session.deviceLabel),
                now = now,
            )
            AuthOutcome(
                account = requireNotNull(repository.findAccount(connection, accountId)),
                profile = requireNotNull(repository.findProfile(connection, accountId)),
                session = session,
                accessToken = accessToken,
                refreshToken = refreshToken,
            )
        }
    }

    /**
     * Exchange a refresh token for a new pair.
     *
     * The three outcomes the plan names, in the order they are checked: an unknown
     * token is refused; a token that was already exchanged is **reuse**, and reuse
     * revokes the whole family (§5.3); a token past its expiry is refused and marked
     * so, rather than left to look live forever.
     */
    suspend fun refresh(clientKey: String, requestId: String?, refreshToken: String): AuthOutcome = io {
        if (!Tokens.looksLike(refreshToken, Tokens.REFRESH_PREFIX)) {
            throw invalidSession()
        }
        enforceLimit("auth.refresh", clientKey, settings.refreshPerHour, Duration.ofHours(1))

        val hash = Tokens.hash(refreshToken)
        val now = clock.instant()

        // The refusals are *returned*, not thrown, because this work happens inside a
        // transaction: throwing would roll back the family revocation that reuse
        // detection just performed, which is precisely the write that must survive.
        val attempt = database.inTransaction { connection ->
            val current = repository.lockSessionByRefreshHash(connection, hash)
            when {
                current == null -> RefreshAttempt.Refused(invalidSession())

                !current.live -> {
                    // A token that exists but is no longer usable was exchanged, logged
                    // out or revoked. Treating it as reuse is the conservative reading:
                    // the alternative lets an attacker who took a token keep trading it.
                    val revoked = repository.revokeFamily(connection, current.familyId, RevokeReason.REUSE, now)
                    audit.record(
                        connection = connection,
                        accountId = current.accountId,
                        eventType = AuditEvents.SESSION_REUSE_DETECTED,
                        requestId = requestId,
                        metadata = mapOf("reason" to current.revokedReason, "revokedSessions" to revoked),
                        now = now,
                    )
                    RefreshAttempt.Refused(invalidSession())
                }

                current.refreshExpiredAt(now) -> {
                    repository.revokeSession(connection, current.id, RevokeReason.EXPIRED, now)
                    RefreshAttempt.Refused(
                        AuthFailure(
                            AuthFailureCode.SESSION_EXPIRED,
                            "That session has expired. Start a new one.",
                        ),
                    )
                }

                else -> {
                    val account = repository.findAccount(connection, current.accountId)
                    if (account == null || !account.usable) {
                        repository.revokeFamily(connection, current.familyId, RevokeReason.REVOKED, now)
                        RefreshAttempt.Refused(invalidSession())
                    } else {
                        val accessToken = Tokens.newAccessToken()
                        val nextRefreshToken = Tokens.newRefreshToken()
                        repository.revokeSession(connection, current.id, RevokeReason.ROTATED, now)
                        val rotated = newSession(
                            accountId = account.id,
                            familyId = current.familyId,
                            accessToken = accessToken,
                            refreshToken = nextRefreshToken,
                            deviceLabel = current.deviceLabel,
                            now = now,
                        )
                        repository.insertSession(connection, rotated)
                        audit.record(
                            connection = connection,
                            accountId = account.id,
                            eventType = AuditEvents.SESSION_REFRESHED,
                            requestId = requestId,
                            metadata = mapOf("rotatedFrom" to current.id.toString()),
                            now = now,
                        )
                        RefreshAttempt.Rotated(
                            AuthOutcome(
                                account = account,
                                profile = repository.findProfile(connection, account.id)
                                    ?: defaultProfile(account.id, now),
                                session = rotated,
                                accessToken = accessToken,
                                refreshToken = nextRefreshToken,
                            ),
                        )
                    }
                }
            }
        }

        when (attempt) {
            is RefreshAttempt.Rotated -> attempt.outcome
            is RefreshAttempt.Refused -> throw attempt.failure
        }
    }

    /**
     * Resolve a bearer token to a session and an account.
     *
     * Expiry is checked on both clocks: the access token's own short life, and the
     * session's refresh life. The second matters because a session past its refresh
     * expiry can never be renewed, so honouring its access token would keep a dead
     * session alive for another quarter of an hour for no reason.
     */
    suspend fun authenticate(accessToken: String): AuthenticatedSession = io {
        if (!Tokens.looksLike(accessToken, Tokens.ACCESS_PREFIX)) {
            throw AuthFailure(AuthFailureCode.SESSION_INVALID, "That session is no longer valid. Start a new one.")
        }
        val now = clock.instant()
        val hash = Tokens.hash(accessToken)

        database.withConnection { connection ->
            val session = repository.findSessionByAccessHash(connection, hash)
                ?: throw AuthFailure(AuthFailureCode.SESSION_INVALID, "That session is no longer valid. Start a new one.")
            if (!session.live) {
                throw AuthFailure(AuthFailureCode.SESSION_INVALID, "That session is no longer valid. Start a new one.")
            }
            if (session.accessExpiredAt(now) || session.refreshExpiredAt(now)) {
                throw AuthFailure(AuthFailureCode.SESSION_EXPIRED, "That session has expired. Refresh it or start a new one.")
            }
            val account = repository.findAccount(connection, session.accountId)
            if (account == null || !account.usable) {
                throw AuthFailure(AuthFailureCode.SESSION_INVALID, "That session is no longer valid. Start a new one.")
            }
            repository.touchSession(connection, session.id, now)
            AuthenticatedSession(account = account, session = session)
        }
    }

    /** Ends the caller's session family. Idempotent: signing out twice is not an error. */
    suspend fun logout(caller: AuthenticatedSession, requestId: String?) = io {
        val now = clock.instant()
        database.inTransaction { connection ->
            val revoked = repository.revokeFamily(connection, caller.session.familyId, RevokeReason.LOGOUT, now)
            audit.record(
                connection = connection,
                accountId = caller.account.id,
                eventType = AuditEvents.SESSION_LOGOUT,
                requestId = requestId,
                metadata = mapOf("revokedSessions" to revoked),
                now = now,
            )
        }
    }

    suspend fun sessionsOf(caller: AuthenticatedSession): List<SessionRecord> = io {
        val now = clock.instant()
        database.withConnection { connection ->
            repository.sessionsOfAccount(connection, caller.account.id, now)
        }
    }

    /** Revokes one session the caller owns. Returns false when it is not theirs. */
    suspend fun revokeSession(caller: AuthenticatedSession, sessionId: UUID, requestId: String?): Boolean = io {
        val now = clock.instant()
        database.inTransaction { connection ->
            val revoked = repository.revokeSessionOfAccount(
                connection = connection,
                id = sessionId,
                accountId = caller.account.id,
                reason = RevokeReason.REVOKED,
                now = now,
            )
            if (revoked) {
                audit.record(
                    connection = connection,
                    accountId = caller.account.id,
                    eventType = AuditEvents.SESSION_REVOKED,
                    requestId = requestId,
                    metadata = mapOf("sessionId" to sessionId.toString()),
                    now = now,
                )
            }
            revoked
        }
    }

    suspend fun profileOf(caller: AuthenticatedSession): ProfileRecord = io {
        val now = clock.instant()
        database.withConnection { connection ->
            repository.findProfile(connection, caller.account.id) ?: defaultProfile(caller.account.id, now)
        }
    }

    /**
     * The caller's own audit trail, newest first (`ONL-7`).
     *
     * The account id comes from the session, never from the request: "may I read these events" is
     * answered by the query's `WHERE`, not by a check somebody could forget to write. A caller
     * therefore cannot ask for another account's trail, because there is no parameter to put one in.
     */
    suspend fun myAudit(
        caller: AuthenticatedSession,
        limit: Int,
        before: Instant?,
        beforeId: UUID?,
        eventType: String?,
    ): List<AuditEventRow> = io {
        database.withConnection { connection ->
            trail.pageForAccount(
                connection = connection,
                accountId = caller.account.id,
                eventType = eventType,
                before = before,
                beforeId = beforeId,
                limit = limit,
            )
        }
    }

    /**
     * Applies a validated patch. Rate-limited per account rather than per IP: the
     * caller is authenticated, so the account is the meaningful key, and an IP shared
     * by a household should not throttle a person who is signed in.
     */
    suspend fun updateProfile(
        caller: AuthenticatedSession,
        clientKey: String,
        requestId: String?,
        patch: ProfileUpdate,
    ): ProfileRecord = io {
        enforceLimit(
            bucket = "auth.profile",
            key = caller.account.id.toString(),
            limit = settings.profileWritesPerMinute,
            window = Duration.ofMinutes(1),
        )
        if (patch.touchesNothing()) {
            throw AuthFailure(AuthFailureCode.PROFILE_INVALID, "Nothing to update.")
        }

        val now = clock.instant()
        database.inTransaction { connection ->
            repository.updateProfile(connection, caller.account.id, patch, now)
            audit.record(
                connection = connection,
                accountId = caller.account.id,
                eventType = AuditEvents.PROFILE_UPDATED,
                requestId = requestId,
                // Field names only: an audit trail is not a copy of the profile, and
                // a nickname is personal data the trail does not need.
                metadata = mapOf("fields" to patch.fieldNames().joinToString(",")),
                now = now,
            )
            repository.findProfile(connection, caller.account.id)
                ?: throw AuthFailure(AuthFailureCode.SESSION_INVALID, "That session is no longer valid. Start a new one.")
        }
    }

    // --- internals -----------------------------------------------------------

    private fun newSession(
        accountId: UUID,
        familyId: UUID,
        accessToken: String,
        refreshToken: String,
        deviceLabel: String?,
        now: Instant,
    ): SessionRecord = SessionRecord(
        id = UUID.randomUUID(),
        accountId = accountId,
        familyId = familyId,
        refreshTokenHash = Tokens.hash(refreshToken),
        accessTokenHash = Tokens.hash(accessToken),
        createdAt = now,
        accessExpiresAt = now.plus(settings.accessTtl),
        expiresAt = now.plus(settings.refreshTtl),
        lastUsedAt = now,
        revokedAt = null,
        revokedReason = null,
        deviceLabel = deviceLabel,
    )

    private fun defaultProfile(accountId: UUID, now: Instant): ProfileRecord = ProfileRecord(
        accountId = accountId,
        nickname = ProfileRules.defaultNickname(accountId),
        avatarId = ProfileRules.DEFAULT_AVATAR,
        frameId = null,
        backdropId = null,
        locale = ProfileRules.DEFAULT_LOCALE,
        updatedAt = now,
    )

    private fun invalidSession() = AuthFailure(
        AuthFailureCode.SESSION_INVALID,
        "That session is no longer valid. Start a new one.",
    )

    private fun enforceLimit(bucket: String, key: String, limit: Int, window: Duration) {
        val decision = limiter.check(bucket, key, limit, window)
        if (!decision.allowed) {
            throw AuthFailure(
                code = AuthFailureCode.RATE_LIMITED,
                message = "Too many attempts. Try again in ${decision.retryAfterSeconds} seconds.",
                retryAfterSeconds = decision.retryAfterSeconds,
            )
        }
    }

    private suspend fun <T> io(block: () -> T): T = withContext(Dispatchers.IO) { block() }
}
