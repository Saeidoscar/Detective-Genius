package com.detectivegenius.backend.room

import java.sql.Connection
import java.sql.ResultSet
import java.time.Instant
import java.time.OffsetDateTime
import java.time.ZoneOffset
import java.util.UUID

/**
 * Every statement the room service uses. Parameterised, and with the one lock that makes
 * capacity a fact: [lockRoomByCode] takes a row lock, so two simultaneous joins cannot both
 * read "5 of 6 seats taken" and both insert.
 */
class RoomRepository {

    fun insertRoom(connection: Connection, room: RoomRecord) {
        connection.prepareStatement(
            """
            INSERT INTO rooms (
                id, code, owner_account_id, status, visibility, capacity, protocol_version,
                settings, created_at, updated_at, expires_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, CAST(? AS jsonb), ?, ?, ?)
            """.trimIndent(),
        ).use { statement ->
            statement.setObject(1, room.id)
            statement.setString(2, room.code)
            statement.setObject(3, room.ownerAccountId)
            statement.setString(4, room.status.name)
            statement.setString(5, room.visibility.name)
            statement.setInt(6, room.capacity)
            statement.setInt(7, room.protocolVersion)
            statement.setString(8, room.settingsJson)
            statement.setObject(9, timestamp(room.createdAt))
            statement.setObject(10, timestamp(room.updatedAt))
            statement.setObject(11, timestamp(room.expiresAt))
            statement.executeUpdate()
        }
    }

    fun findRoomByCode(connection: Connection, code: String): RoomRecord? =
        connection.prepareStatement("$ROOM_COLUMNS WHERE code = ?").use { statement ->
            statement.setString(1, code)
            statement.executeQuery().use { rows -> if (rows.next()) rows.toRoom() else null }
        }

    /** The row lock that makes capacity and lifecycle checks serialisable. */
    fun lockRoomByCode(connection: Connection, code: String): RoomRecord? =
        connection.prepareStatement("$ROOM_COLUMNS WHERE code = ? FOR UPDATE").use { statement ->
            statement.setString(1, code)
            statement.executeQuery().use { rows -> if (rows.next()) rows.toRoom() else null }
        }

    fun findRoomById(connection: Connection, id: UUID): RoomRecord? =
        connection.prepareStatement("$ROOM_COLUMNS WHERE id = ?").use { statement ->
            statement.setObject(1, id)
            statement.executeQuery().use { rows -> if (rows.next()) rows.toRoom() else null }
        }

    fun updateStatus(
        connection: Connection,
        roomId: UUID,
        from: RoomStatus,
        to: RoomStatus,
        now: Instant,
    ): Boolean = connection.prepareStatement(
        "UPDATE rooms SET status = ?, updated_at = ? WHERE id = ? AND status = ?",
    ).use { statement ->
        statement.setString(1, to.name)
        statement.setObject(2, timestamp(now))
        statement.setObject(3, roomId)
        statement.setString(4, from.name)
        statement.executeUpdate() > 0
    }

    fun touchRoom(connection: Connection, roomId: UUID, now: Instant) {
        connection.prepareStatement("UPDATE rooms SET updated_at = ? WHERE id = ?").use { statement ->
            statement.setObject(1, timestamp(now))
            statement.setObject(2, roomId)
            statement.executeUpdate()
        }
    }

    /** Points a room at the match that is now running in it (Phase 4). */
    fun setCurrentMatch(connection: Connection, roomId: UUID, matchId: UUID, now: Instant) {
        connection.prepareStatement(
            "UPDATE rooms SET current_match_id = ?, updated_at = ? WHERE id = ?",
        ).use { statement ->
            statement.setObject(1, matchId)
            statement.setObject(2, timestamp(now))
            statement.setObject(3, roomId)
            statement.executeUpdate()
        }
    }

    /** WAITING rooms past their expiry become EXPIRED. Returns how many. */
    fun expireWaitingRooms(connection: Connection, now: Instant): Int =
        connection.prepareStatement(
            "UPDATE rooms SET status = 'EXPIRED', updated_at = ? WHERE status = 'WAITING' AND expires_at <= ?",
        ).use { statement ->
            statement.setObject(1, timestamp(now))
            statement.setObject(2, timestamp(now))
            statement.executeUpdate()
        }

    fun insertMember(connection: Connection, member: RoomMemberRecord) {
        connection.prepareStatement(
            """
            INSERT INTO room_members (room_id, account_id, player_id, role, is_ready, joined_at, left_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """.trimIndent(),
        ).use { statement ->
            statement.setObject(1, member.roomId)
            statement.setObject(2, member.accountId)
            statement.setObject(3, member.playerId)
            statement.setString(4, member.role.name)
            statement.setBoolean(5, member.ready)
            statement.setObject(6, timestamp(member.joinedAt))
            statement.setObject(7, member.leftAt?.let { timestamp(it) })
            statement.executeUpdate()
        }
    }

    fun findMember(connection: Connection, roomId: UUID, accountId: UUID): RoomMemberRecord? =
        connection.prepareStatement("$MEMBER_COLUMNS WHERE room_id = ? AND account_id = ?").use { statement ->
            statement.setObject(1, roomId)
            statement.setObject(2, accountId)
            statement.executeQuery().use { rows -> if (rows.next()) rows.toMember() else null }
        }

    /** Rejoining reactivates the row: one membership per account per room, ever. */
    fun reactivateMember(connection: Connection, roomId: UUID, accountId: UUID, role: RoomRole, now: Instant) {
        connection.prepareStatement(
            """
            UPDATE room_members
            SET left_at = NULL, is_ready = FALSE, role = ?, joined_at = ?, last_seen_at = ?
            WHERE room_id = ? AND account_id = ?
            """.trimIndent(),
        ).use { statement ->
            statement.setString(1, role.name)
            statement.setObject(2, timestamp(now))
            statement.setObject(3, timestamp(now))
            statement.setObject(4, roomId)
            statement.setObject(5, accountId)
            statement.executeUpdate()
        }
    }

    fun markMemberLeft(connection: Connection, roomId: UUID, accountId: UUID, now: Instant): Boolean =
        connection.prepareStatement(
            "UPDATE room_members SET left_at = ?, is_ready = FALSE WHERE room_id = ? AND account_id = ? AND left_at IS NULL",
        ).use { statement ->
            statement.setObject(1, timestamp(now))
            statement.setObject(2, roomId)
            statement.setObject(3, accountId)
            statement.executeUpdate() > 0
        }

    /** Closing a room empties it: nobody is "still in" a room that no longer accepts play. */
    fun markAllMembersLeft(connection: Connection, roomId: UUID, now: Instant): Int =
        connection.prepareStatement(
            "UPDATE room_members SET left_at = ?, is_ready = FALSE WHERE room_id = ? AND left_at IS NULL",
        ).use { statement ->
            statement.setObject(1, timestamp(now))
            statement.setObject(2, roomId)
            statement.executeUpdate()
        }

    fun setReady(connection: Connection, roomId: UUID, accountId: UUID, ready: Boolean, now: Instant): Boolean =
        connection.prepareStatement(
            """
            UPDATE room_members SET is_ready = ?, last_seen_at = ?
            WHERE room_id = ? AND account_id = ? AND left_at IS NULL
            """.trimIndent(),
        ).use { statement ->
            statement.setBoolean(1, ready)
            statement.setObject(2, timestamp(now))
            statement.setObject(3, roomId)
            statement.setObject(4, accountId)
            statement.executeUpdate() > 0
        }

    fun transferOwnership(connection: Connection, roomId: UUID, accountId: UUID) {
        connection.prepareStatement(
            "UPDATE room_members SET role = 'OWNER' WHERE room_id = ? AND account_id = ? AND left_at IS NULL",
        ).use { statement ->
            statement.setObject(1, roomId)
            statement.setObject(2, accountId)
            statement.executeUpdate()
        }
    }

    fun activeMemberCount(connection: Connection, roomId: UUID): Int =
        connection.prepareStatement(
            "SELECT count(*) FROM room_members WHERE room_id = ? AND left_at IS NULL",
        ).use { statement ->
            statement.setObject(1, roomId)
            statement.executeQuery().use { rows -> if (rows.next()) rows.getInt(1) else 0 }
        }

    fun membersOf(connection: Connection, roomId: UUID): List<RoomMemberView> =
        connection.prepareStatement(
            """
            SELECT m.account_id, m.player_id, m.role, m.is_ready, m.joined_at,
                   p.nickname, p.avatar_id, p.frame_id, p.backdrop_id, p.title_id, p.signature_style_id
            FROM room_members m
            JOIN player_profiles p ON p.account_id = m.account_id
            WHERE m.room_id = ? AND m.left_at IS NULL
            ORDER BY m.joined_at ASC
            """.trimIndent(),
        ).use { statement ->
            statement.setObject(1, roomId)
            statement.executeQuery().use { rows ->
                val members = mutableListOf<RoomMemberView>()
                while (rows.next()) {
                    members += RoomMemberView(
                        accountId = rows.getObject("account_id", UUID::class.java),
                        playerId = rows.getObject("player_id", UUID::class.java),
                        nickname = rows.getString("nickname"),
                        avatarId = rows.getString("avatar_id"),
                        role = RoomRole.valueOf(rows.getString("role")),
                        ready = rows.getBoolean("is_ready"),
                        joinedAt = instant(rows.getObject("joined_at", OffsetDateTime::class.java)),
                        frameId = rows.getString("frame_id"),
                        backdropId = rows.getString("backdrop_id"),
                        titleId = rows.getString("title_id"),
                        signatureStyleId = rows.getString("signature_style_id"),
                    )
                }
                members
            }
        }

    // ---- bans (Phase 8) ----------------------------------------------------------------
    //
    // A ban is a row, not a flag on the member: the seat is a seat, and it goes away when the
    // player is removed. The check that matters is `findBan` inside the same `FOR UPDATE`
    // transaction as the join, so "not banned" cannot be true a moment before the insert.

    fun findByAccount(connection: Connection, roomId: UUID, accountId: UUID): RoomBanView? =
        connection.prepareStatement(
            """
            SELECT b.account_id, b.banned_by_account_id, b.reason, b.created_at, p.nickname
            FROM room_bans b
            LEFT JOIN player_profiles p ON p.account_id = b.account_id
            WHERE b.room_id = ? AND b.account_id = ?
            """.trimIndent(),
        ).use { statement ->
            statement.setObject(1, roomId)
            statement.setObject(2, accountId)
            statement.executeQuery().use { rows -> if (rows.next()) rows.toBan() else null }
        }

    fun bansOf(connection: Connection, roomId: UUID): List<RoomBanView> =
        connection.prepareStatement(
            """
            SELECT b.account_id, b.banned_by_account_id, b.reason, b.created_at, p.nickname
            FROM room_bans b
            LEFT JOIN player_profiles p ON p.account_id = b.account_id
            WHERE b.room_id = ?
            ORDER BY b.created_at DESC
            """.trimIndent(),
        ).use { statement ->
            statement.setObject(1, roomId)
            statement.executeQuery().use { rows ->
                val bans = mutableListOf<RoomBanView>()
                while (rows.next()) bans += rows.toBan()
                bans
            }
        }

    /** `true` when the row was new; a repeat ban is refused before this is called. */
    fun insertBan(connection: Connection, ban: RoomBanRecord): Boolean =
        connection.prepareStatement(
            """
            INSERT INTO room_bans (room_id, account_id, banned_by_account_id, reason, created_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT (room_id, account_id) DO NOTHING
            """.trimIndent(),
        ).use { statement ->
            statement.setObject(1, ban.roomId)
            statement.setObject(2, ban.accountId)
            statement.setObject(3, ban.bannedByAccountId)
            statement.setString(4, ban.reason)
            statement.setObject(5, timestamp(ban.createdAt))
            statement.executeUpdate() > 0
        }

    fun deleteBan(connection: Connection, roomId: UUID, accountId: UUID): Boolean =
        connection.prepareStatement("DELETE FROM room_bans WHERE room_id = ? AND account_id = ?").use { statement ->
            statement.setObject(1, roomId)
            statement.setObject(2, accountId)
            statement.executeUpdate() > 0
        }

    private fun ResultSet.toBan(): RoomBanView = RoomBanView(
        accountId = getObject("account_id", UUID::class.java),
        nickname = getString("nickname"),
        bannedByAccountId = getObject("banned_by_account_id", UUID::class.java),
        reason = getString("reason"),
        createdAt = instant(getObject("created_at", OffsetDateTime::class.java)),
    )

    /** Active rooms the account is in, newest first, with their members. */
    fun roomsOf(connection: Connection, accountId: UUID): List<RoomRecord> =
        connection.prepareStatement(
            """
            SELECT r.id, r.code, r.owner_account_id, r.status, r.visibility, r.capacity,
                   r.protocol_version, r.settings::text AS settings, r.current_match_id,
                   r.created_at, r.updated_at, r.expires_at
            FROM rooms r
            JOIN room_members m ON m.room_id = r.id
            WHERE m.account_id = ? AND m.left_at IS NULL
              AND r.status IN ('WAITING', 'IN_PROGRESS', 'RECOVERY_REQUIRED')
            ORDER BY r.created_at DESC
            """.trimIndent(),
        ).use { statement ->
            statement.setObject(1, accountId)
            statement.executeQuery().use { rows ->
                val rooms = mutableListOf<RoomRecord>()
                while (rows.next()) rooms += rows.toRoom()
                rooms
            }
        }

    fun activeRoomsOwned(connection: Connection, accountId: UUID): Int =
        connection.prepareStatement(
            "SELECT count(*) FROM rooms WHERE owner_account_id = ? AND status = 'WAITING'",
        ).use { statement ->
            statement.setObject(1, accountId)
            statement.executeQuery().use { rows -> if (rows.next()) rows.getInt(1) else 0 }
        }

    fun activeMemberships(connection: Connection, accountId: UUID): Int =
        connection.prepareStatement(
            """
            SELECT count(*) FROM room_members m
            JOIN rooms r ON r.id = m.room_id
            WHERE m.account_id = ? AND m.left_at IS NULL
              AND r.status IN ('WAITING', 'IN_PROGRESS', 'RECOVERY_REQUIRED')
            """.trimIndent(),
        ).use { statement ->
            statement.setObject(1, accountId)
            statement.executeQuery().use { rows -> if (rows.next()) rows.getInt(1) else 0 }
        }

    private fun ResultSet.toRoom(): RoomRecord = RoomRecord(
        id = getObject("id", UUID::class.java),
        code = getString("code"),
        ownerAccountId = getObject("owner_account_id", UUID::class.java),
        // A row whose status is outside the enum cannot exist (the CHECK holds it), so a
        // `null` here would be a missing migration rather than bad data to tolerate.
        status = requireNotNull(RoomStatus.of(getString("status"))) { "unknown room status" },
        visibility = requireNotNull(RoomVisibility.of(getString("visibility"))) { "unknown visibility" },
        capacity = getInt("capacity"),
        protocolVersion = getInt("protocol_version"),
        settingsJson = getString("settings"),
        currentMatchId = getObject("current_match_id", UUID::class.java),
        createdAt = instant(getObject("created_at", OffsetDateTime::class.java)),
        updatedAt = instant(getObject("updated_at", OffsetDateTime::class.java)),
        expiresAt = instant(getObject("expires_at", OffsetDateTime::class.java)),
    )

    private fun ResultSet.toMember(): RoomMemberRecord = RoomMemberRecord(
        roomId = getObject("room_id", UUID::class.java),
        accountId = getObject("account_id", UUID::class.java),
        playerId = getObject("player_id", UUID::class.java),
        role = RoomRole.valueOf(getString("role")),
        ready = getBoolean("is_ready"),
        joinedAt = instant(getObject("joined_at", OffsetDateTime::class.java)),
        leftAt = getObject("left_at", OffsetDateTime::class.java)?.let(::instant),
    )

    companion object {
        private const val ROOM_COLUMNS = """
            SELECT id, code, owner_account_id, status, visibility, capacity, protocol_version,
                   settings::text AS settings, current_match_id, created_at, updated_at, expires_at
            FROM rooms
        """

        private const val MEMBER_COLUMNS = """
            SELECT room_id, account_id, player_id, role, is_ready, joined_at, left_at
            FROM room_members
        """

        private fun timestamp(instant: Instant): OffsetDateTime =
            OffsetDateTime.ofInstant(instant, ZoneOffset.UTC)

        private fun instant(value: OffsetDateTime): Instant = value.toInstant()
    }
}
