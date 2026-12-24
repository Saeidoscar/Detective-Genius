package com.detectivegenius.backend.auth

import java.sql.Connection
import java.sql.ResultSet
import java.time.Instant
import java.time.OffsetDateTime
import java.time.ZoneOffset
import java.util.UUID

/**
 * Every SQL statement the auth stack uses.
 *
 * Parameterised, always: no string concatenation reaches a statement, so a nickname
 * that looks like SQL is stored as a nickname (plan §10.1, and the test that proves
 * it). Statements live here rather than in the service so the rules can be read
 * without JDBC noise, and so there is exactly one place to audit for `SELECT *` or
 * an unqualified write.
 *
 * All timestamps are `TIMESTAMPTZ` and travel as [Instant]; the conversion happens
 * in the two helpers at the bottom, not at each call site.
 */
class AuthRepository {

    fun insertAccount(connection: Connection, id: UUID, isGuest: Boolean, now: Instant) {
        connection.prepareStatement(
            """
            INSERT INTO accounts (id, created_at, updated_at, is_guest, status)
            VALUES (?, ?, ?, ?, 'active')
            """.trimIndent(),
        ).use { statement ->
            statement.setObject(1, id)
            statement.setObject(2, timestamp(now))
            statement.setObject(3, timestamp(now))
            statement.setBoolean(4, isGuest)
            statement.executeUpdate()
        }
    }

    fun findAccount(connection: Connection, id: UUID): AccountRecord? =
        connection.prepareStatement(
            "SELECT id, created_at, is_guest, status FROM accounts WHERE id = ?",
        ).use { statement ->
            statement.setObject(1, id)
            statement.executeQuery().use { rows -> if (rows.next()) rows.toAccount() else null }
        }

    fun insertProfile(
        connection: Connection,
        accountId: UUID,
        nickname: String,
        avatarId: String,
        locale: String,
        now: Instant,
    ) {
        connection.prepareStatement(
            """
            INSERT INTO player_profiles (account_id, nickname, avatar_id, frame_id, backdrop_id, locale, created_at, updated_at)
            VALUES (?, ?, ?, NULL, NULL, ?, ?, ?)
            """.trimIndent(),
        ).use { statement ->
            statement.setObject(1, accountId)
            statement.setString(2, nickname)
            statement.setString(3, avatarId)
            statement.setString(4, locale)
            statement.setObject(5, timestamp(now))
            statement.setObject(6, timestamp(now))
            statement.executeUpdate()
        }
    }

    fun findProfile(connection: Connection, accountId: UUID): ProfileRecord? =
        connection.prepareStatement(
            """
            SELECT account_id, nickname, avatar_id, frame_id, backdrop_id, locale, updated_at
            FROM player_profiles WHERE account_id = ?
            """.trimIndent(),
        ).use { statement ->
            statement.setObject(1, accountId)
            statement.executeQuery().use { rows -> if (rows.next()) rows.toProfile() else null }
        }

    /**
     * A nullable patch means "leave this column alone"; clearing is a separate flag
     * because `COALESCE` cannot tell "no value" from "set it to NULL", and modelling
     * that difference in one statement is what keeps a cleared frame cleared.
     */
    fun updateProfile(connection: Connection, accountId: UUID, patch: ProfileUpdate, now: Instant) {
        connection.prepareStatement(
            """
            UPDATE player_profiles SET
                nickname    = COALESCE(?, nickname),
                avatar_id   = COALESCE(?, avatar_id),
                locale      = COALESCE(?, locale),
                frame_id    = CASE WHEN ? THEN NULL ELSE COALESCE(?, frame_id) END,
                backdrop_id = CASE WHEN ? THEN NULL ELSE COALESCE(?, backdrop_id) END,
                updated_at  = ?
            WHERE account_id = ?
            """.trimIndent(),
        ).use { statement ->
            statement.setString(1, patch.nickname)
            statement.setString(2, patch.avatarId)
            statement.setString(3, patch.locale)
            statement.setBoolean(4, patch.clearFrame)
            statement.setString(5, patch.frameId)
            statement.setBoolean(6, patch.clearBackdrop)
            statement.setString(7, patch.backdropId)
            statement.setObject(8, timestamp(now))
            statement.setObject(9, accountId)
            statement.executeUpdate()
        }
    }

    fun insertSession(connection: Connection, session: SessionRecord) {
        connection.prepareStatement(
            """
            INSERT INTO auth_sessions (
                id, account_id, token_family_id, refresh_token_hash, access_token_hash,
                created_at, access_expires_at, expires_at, last_used_at, device_label
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """.trimIndent(),
        ).use { statement ->
            statement.setObject(1, session.id)
            statement.setObject(2, session.accountId)
            statement.setObject(3, session.familyId)
            statement.setString(4, session.refreshTokenHash)
            statement.setString(5, session.accessTokenHash)
            statement.setObject(6, timestamp(session.createdAt))
            statement.setObject(7, timestamp(session.accessExpiresAt))
            statement.setObject(8, timestamp(session.expiresAt))
            statement.setObject(9, session.lastUsedAt?.let { timestamp(it) })
            statement.setString(10, session.deviceLabel)
            statement.executeUpdate()
        }
    }

    /**
     * `FOR UPDATE` because rotation is a read-then-write on a row two requests can
     * reach at once: without the lock, a double-submitted refresh can look like reuse
     * and revoke a healthy family.
     */
    fun lockSessionByRefreshHash(connection: Connection, hash: String): SessionRecord? =
        connection.prepareStatement(SESSION_COLUMNS + " WHERE refresh_token_hash = ? FOR UPDATE").use { statement ->
            statement.setString(1, hash)
            statement.executeQuery().use { rows -> if (rows.next()) rows.toSession() else null }
        }

    fun findSessionByAccessHash(connection: Connection, hash: String): SessionRecord? =
        connection.prepareStatement(SESSION_COLUMNS + " WHERE access_token_hash = ?").use { statement ->
            statement.setString(1, hash)
            statement.executeQuery().use { rows -> if (rows.next()) rows.toSession() else null }
        }

    fun findSessionById(connection: Connection, id: UUID): SessionRecord? =
        connection.prepareStatement(SESSION_COLUMNS + " WHERE id = ?").use { statement ->
            statement.setObject(1, id)
            statement.executeQuery().use { rows -> if (rows.next()) rows.toSession() else null }
        }

    fun revokeSession(connection: Connection, id: UUID, reason: String, now: Instant) {
        connection.prepareStatement(
            "UPDATE auth_sessions SET revoked_at = ?, revoked_reason = ? WHERE id = ? AND revoked_at IS NULL",
        ).use { statement ->
            statement.setObject(1, timestamp(now))
            statement.setString(2, reason)
            statement.setObject(3, id)
            statement.executeUpdate()
        }
    }

    /** Revokes every live row in a family and returns how many were affected. */
    fun revokeFamily(connection: Connection, familyId: UUID, reason: String, now: Instant): Int =
        connection.prepareStatement(
            "UPDATE auth_sessions SET revoked_at = ?, revoked_reason = ? WHERE token_family_id = ? AND revoked_at IS NULL",
        ).use { statement ->
            statement.setObject(1, timestamp(now))
            statement.setString(2, reason)
            statement.setObject(3, familyId)
            statement.executeUpdate()
        }

    fun revokeSessionOfAccount(connection: Connection, id: UUID, accountId: UUID, reason: String, now: Instant): Boolean =
        connection.prepareStatement(
            """
            UPDATE auth_sessions SET revoked_at = ?, revoked_reason = ?
            WHERE id = ? AND account_id = ? AND revoked_at IS NULL
            """.trimIndent(),
        ).use { statement ->
            statement.setObject(1, timestamp(now))
            statement.setString(2, reason)
            statement.setObject(3, id)
            statement.setObject(4, accountId)
            statement.executeUpdate() > 0
        }

    fun sessionsOfAccount(connection: Connection, accountId: UUID, now: Instant): List<SessionRecord> =
        connection.prepareStatement(
            SESSION_COLUMNS + " WHERE account_id = ? AND revoked_at IS NULL AND expires_at > ? ORDER BY created_at DESC",
        ).use { statement ->
            statement.setObject(1, accountId)
            statement.setObject(2, timestamp(now))
            statement.executeQuery().use { rows ->
                val sessions = mutableListOf<SessionRecord>()
                while (rows.next()) sessions += rows.toSession()
                sessions
            }
        }

    /**
     * Best-effort recency, written at most once a minute per session: a write on every
     * authenticated request would turn one user into a write amplifier.
     */
    fun touchSession(connection: Connection, id: UUID, now: Instant) {
        connection.prepareStatement(
            """
            UPDATE auth_sessions SET last_used_at = ?
            WHERE id = ? AND (last_used_at IS NULL OR last_used_at < ?)
            """.trimIndent(),
        ).use { statement ->
            statement.setObject(1, timestamp(now))
            statement.setObject(2, id)
            statement.setObject(3, timestamp(now.minusSeconds(60)))
            statement.executeUpdate()
        }
    }

    fun insertAudit(
        connection: Connection,
        accountId: UUID?,
        eventType: String,
        requestId: String?,
        metadataJson: String,
        now: Instant,
    ) {
        connection.prepareStatement(
            """
            INSERT INTO audit_events (id, account_id, event_type, request_id, metadata, created_at)
            VALUES (?, ?, ?, ?, CAST(? AS jsonb), ?)
            """.trimIndent(),
        ).use { statement ->
            statement.setObject(1, UUID.randomUUID())
            statement.setObject(2, accountId)
            statement.setString(3, eventType)
            statement.setString(4, requestId)
            statement.setString(5, metadataJson)
            statement.setObject(6, timestamp(now))
            statement.executeUpdate()
        }
    }

    fun auditCount(connection: Connection, accountId: UUID, eventType: String): Int =
        connection.prepareStatement(
            "SELECT count(*) FROM audit_events WHERE account_id = ? AND event_type = ?",
        ).use { statement ->
            statement.setObject(1, accountId)
            statement.setString(2, eventType)
            statement.executeQuery().use { rows -> if (rows.next()) rows.getInt(1) else 0 }
        }

    private fun ResultSet.toAccount(): AccountRecord = AccountRecord(
        id = getObject("id", UUID::class.java),
        createdAt = instant(getObject("created_at", OffsetDateTime::class.java)),
        isGuest = getBoolean("is_guest"),
        status = getString("status"),
    )

    private fun ResultSet.toProfile(): ProfileRecord = ProfileRecord(
        accountId = getObject("account_id", UUID::class.java),
        nickname = getString("nickname"),
        avatarId = getString("avatar_id"),
        frameId = getString("frame_id"),
        backdropId = getString("backdrop_id"),
        locale = getString("locale"),
        updatedAt = instant(getObject("updated_at", OffsetDateTime::class.java)),
    )

    private fun ResultSet.toSession(): SessionRecord = SessionRecord(
        id = getObject("id", UUID::class.java),
        accountId = getObject("account_id", UUID::class.java),
        familyId = getObject("token_family_id", UUID::class.java),
        refreshTokenHash = getString("refresh_token_hash"),
        accessTokenHash = getString("access_token_hash"),
        createdAt = instant(getObject("created_at", OffsetDateTime::class.java)),
        accessExpiresAt = instant(getObject("access_expires_at", OffsetDateTime::class.java)),
        expiresAt = instant(getObject("expires_at", OffsetDateTime::class.java)),
        lastUsedAt = getObject("last_used_at", OffsetDateTime::class.java)?.let(::instant),
        revokedAt = getObject("revoked_at", OffsetDateTime::class.java)?.let(::instant),
        revokedReason = getString("revoked_reason"),
        deviceLabel = getString("device_label"),
    )

    companion object {
        private const val COLUMNS = """
            id, account_id, token_family_id, refresh_token_hash, access_token_hash,
            created_at, access_expires_at, expires_at, last_used_at, revoked_at,
            revoked_reason, device_label
        """

        private val SESSION_COLUMNS = "SELECT $COLUMNS FROM auth_sessions"

        private fun timestamp(instant: Instant): OffsetDateTime =
            OffsetDateTime.ofInstant(instant, ZoneOffset.UTC)

        private fun instant(value: OffsetDateTime): Instant = value.toInstant()
    }
}
