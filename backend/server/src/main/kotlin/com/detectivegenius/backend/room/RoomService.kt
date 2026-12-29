package com.detectivegenius.backend.room

import com.detectivegenius.backend.Database
import com.detectivegenius.backend.audit.AuditLog
import com.detectivegenius.backend.auth.AuthenticatedSession
import com.detectivegenius.backend.auth.RateLimiter
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.sql.Connection
import java.sql.SQLException
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.util.UUID

/** Room actions worth a record (plan §10.1). Ready toggles are not: they are state, not events. */
object RoomAuditEvents {
    const val ROOM_CREATED = "room.created"
    const val ROOM_JOINED = "room.joined"
    const val ROOM_LEFT = "room.left"
    const val ROOM_CANCELLED = "room.cancelled"
    const val ROOM_MEMBER_REMOVED = "room.member_removed"
    const val ROOM_MEMBER_BANNED = "room.member_banned"
    const val ROOM_MEMBER_UNBANNED = "room.member_unbanned"
}

/**
 * The room service: creation, joining, readiness, leaving, kicking, cancelling, and expiry.
 *
 * The four properties this class is built around:
 *
 *  1. **A code is a locator.** Joining needs an authenticated session and passes capacity and
 *     lifecycle checks; `GET` and `join` answer the same 404 for "no such room" and "not
 *     yours", so a code cannot be confirmed by probing (§10.2).
 *  2. **Capacity is serialisable.** [RoomRepository.lockRoomByCode] takes the row lock, so two
 *     joins cannot both see the last seat as free.
 *  3. **Transitions are explicit.** Only moves the lifecycle draws are allowed, and the service
 *     refuses the rest with 409 rather than writing a status the plan does not have.
 *  4. **Expiry is lazy.** Every operation first marks waiting rooms whose time is up as
 *     `EXPIRED`. No background thread means no timer to leak, and the sweep is one indexed
 *     `UPDATE`; Phase 9 can call [sweepExpired] from a scheduler when there is one.
 *
 * All JDBC runs on [Dispatchers.IO]; the event loop does not block on the pool.
 */
class RoomService(
    private val database: Database,
    private val policy: RoomPolicy = RoomPolicy(),
    private val limiter: RateLimiter = RateLimiter(),
    private val clock: Clock = Clock.systemUTC(),
    private val repository: RoomRepository = RoomRepository(),
    private val audit: AuditLog = AuditLog(),
    private val protocolVersion: Int = 1,
    /**
     * Where a live socket is, if this process has one. `null` in tests that never open a socket,
     * and in that case nobody is reported connected and a removal has no socket to close — both
     * honest answers rather than a lie about presence.
     */
    private val presence: RoomPresence? = null,
    /**
     * The durable half of the guess guard (`ONL-4`): the in-process windows below forget a restart,
     * and a table does not.
     */
    private val throttle: JoinThrottle = JoinThrottle(),
    private val trackLobby: Boolean = false,
) {
    // The waiting room uses authenticated reads. After start only the socket counts.
    private val lastPoll = LinkedHashMap<Pair<UUID, UUID>, Instant>()

    private fun markPresent(room: UUID, player: UUID, now: Instant) = synchronized(lastPoll) {
        val key = room to player
        lastPoll.remove(key)
        lastPoll[key] = now
        while (lastPoll.size > 4096) lastPoll.remove(lastPoll.keys.first())
    }

    private fun recentlySeen(room: UUID, player: UUID): Boolean = synchronized(lastPoll) {
        lastPoll[room to player]?.isAfter(clock.instant().minusSeconds(8)) == true
    }


    private fun isCandidate(db: Connection, id: UUID, language: String) =
        db.prepareStatement("SELECT 1 FROM rooms WHERE id=? AND settings->>'listed'='true' AND settings->>'language'=? AND settings->>'verifier' IS NULL AND protocol_version=?").use {
            it.setObject(1, id)
            it.setString(2, language)
            it.setInt(3, protocolVersion)
            it.executeQuery().use { rows -> rows.next() }
        }

    suspend fun directory(key: String, language: String? = null): List<Listing> = io {
        requireQuota("directory", key, 180, Duration.ofMinutes(1))
        database.withConnection { db ->
            db.prepareStatement("""
                SELECT r.code, r.settings->>'name', r.settings->>'language', r.capacity,
                       count(m.account_id), r.settings->>'verifier' IS NOT NULL
                FROM rooms r LEFT JOIN room_members m ON m.room_id=r.id AND m.left_at IS NULL
                WHERE r.status='WAITING' AND r.expires_at>now() AND r.protocol_version=?
                  AND r.settings->>'listed'='true'
                  AND (?='' OR (r.settings->>'language'=? AND r.settings->>'verifier' IS NULL))
                GROUP BY r.id
                HAVING (?='' OR count(m.account_id)<r.capacity)
                ORDER BY count(m.account_id) DESC, r.created_at LIMIT 100
            """.trimIndent()).use { q ->
                q.setInt(1, protocolVersion)
                for (i in 2..4) q.setString(i, language.orEmpty())
                q.executeQuery().use { rows ->
                    buildList {
                        while (rows.next()) add(Listing(rows.getString(1), rows.getString(2), rows.getString(3),
                            rows.getInt(4), rows.getInt(5), rows.getBoolean(6)))
                    }
                }
            }
        }
    }

    suspend fun quick(caller: AuthenticatedSession, key: String, requestId: String?, language: String): RoomView? {
        if (language !in setOf("fa", "en")) throw RoomFailure.invalid("Unsupported language.")
        for (entry in directory(key, language).take(4)) {
            try {
                return join(caller, entry.code, key, requestId, quickLanguage = language)
            } catch (failure: RoomFailure) {
                if (failure.status.value !in setOf(403, 404, 409)) throw failure
            }
        }
        return null
    }

    suspend fun create(
        caller: AuthenticatedSession,
        clientKey: String,
        requestId: String?,
        capacity: Int?,
        visibility: String?,
        desk: DeskRequest? = null,
    ): RoomView = io {
        requireQuota("room.create", caller.account.id.toString(), policy.createPerHour, Duration.ofHours(1))

        val seats = capacity ?: policy.defaultCapacity
        policy.capacityProblem(seats)?.let { throw RoomFailure.invalid(it) }
        val settings = desk?.settings() ?: "{}"
        val allowedVisibility = when (visibility?.trim()?.uppercase()) {
            null, "", "CODE" -> RoomVisibility.CODE
            // Not a value any more (`ONL-3`, migration 8): a room is reachable by its code and
            // nothing lists it. The refusal names the rule rather than pretending it is a typo.
            "PUBLIC" -> throw RoomFailure.unsupported(
                "Rooms are not listed publicly; share the code with the people you invited.",
            )
            else -> throw RoomFailure.invalid("Visibility must be CODE.")
        }

        val now = clock.instant()
        sweepExpired(now)

        database.inTransaction { connection ->
            if (repository.activeRoomsOwned(connection, caller.account.id) >= policy.maxActiveRoomsPerAccount) {
                throw RoomFailure.tooMany(
                    "You already have ${policy.maxActiveRoomsPerAccount} open rooms. Close one first.",
                )
            }
            val room = insertWithUniqueCode(connection, caller.account.id, seats, allowedVisibility, now, settings)
            repository.insertMember(
                connection,
                RoomMemberRecord(
                    roomId = room.id,
                    accountId = caller.account.id,
                    // The engine's seat id: the account, distinct from the nickname, so a
                    // rename never moves a player (Phase 4 maps it to a seat).
                    playerId = caller.account.id,
                    role = RoomRole.OWNER,
                    ready = false,
                    joinedAt = now,
                    leftAt = null,
                ),
            )
            audit.record(
                connection = connection,
                accountId = caller.account.id,
                eventType = RoomAuditEvents.ROOM_CREATED,
                requestId = requestId,
                metadata = mapOf("code" to room.code, "capacity" to seats),
                now = now,
            )
            viewOf(connection, room)
        }
    }

    suspend fun join(
        caller: AuthenticatedSession,
        rawCode: String,
        clientKey: String,
        requestId: String?,
        password: String = "",
        quickLanguage: String? = null,
    ): RoomView = io {
        // Two buckets: an account cannot hammer, and neither can one address with many
        // accounts — which is what guessing a code actually looks like (§10.2). They are in memory,
        // so they are the cheap first refusal, not the durable one.
        requireQuota("room.join", caller.account.id.toString(), policy.joinPerMinute, Duration.ofMinutes(1))
        requireQuota("room.join.ip", clientKey, policy.joinPerMinute * 2, Duration.ofMinutes(1))

        val code = RoomCodes.normalize(rawCode) ?: throw RoomFailure.invalidCode()
        val now = clock.instant()

        // The durable half (`ONL-4`): an address that has been guessing is refused before this
        // request touches the rooms table at all, and the record it is refused by survives a restart.
        val blockedFor = database.withConnection { connection -> throttle.blockedFor(connection, clientKey, now) }
        if (blockedFor > 0) throw RoomFailure.throttled(blockedFor)

        sweepExpired(now)

        try {
                val view = database.inTransaction { connection ->
                if (quickLanguage != null) {
                    connection.prepareStatement("SELECT pg_advisory_xact_lock(?)").use {
                        it.setLong(1, caller.account.id.leastSignificantBits)
                        it.execute()
                    }
                    val prior = repository.roomsOf(connection, caller.account.id).firstOrNull { it.active }
                    if (prior != null) return@inTransaction viewOf(connection, prior)
                }
                val room = repository.lockRoomByCode(connection, code) ?: throw RoomFailure.notFound()

                // A ban is checked before the seat, and inside the lock: a room owner banning somebody
                // and that somebody joining are two transactions on one row, so they cannot cross.
                repository.findByAccount(connection, room.id, caller.account.id)?.let { ban ->
                    throw RoomFailure.banned(ban.reason)
                }

                val existing = repository.findMember(connection, room.id, caller.account.id)

                // Re-joining is not an error: a player who dropped out of the tab, or tapped
                // twice, gets the same seat rather than a second one.
                if (existing != null && existing.present) {
                    return@inTransaction viewOf(connection, room)
                }
                if (room.status != RoomStatus.WAITING) throw RoomFailure.notActive()

                if (quickLanguage != null) {
                    if (!isCandidate(connection, room.id, quickLanguage)) throw RoomFailure.notActive()
                }
                room.verifyEntry(password)
                val seated = repository.activeMemberCount(connection, room.id)
                if (seated >= room.capacity) throw RoomFailure.full()
                if (repository.activeMemberships(connection, caller.account.id) >= policy.maxActiveMembershipsPerAccount) {
                    throw RoomFailure.tooMany(
                        "You are in ${policy.maxActiveMembershipsPerAccount} rooms already. Leave one first.",
                    )
                }

                if (existing == null) {
                    repository.insertMember(
                        connection,
                        RoomMemberRecord(
                            roomId = room.id,
                            accountId = caller.account.id,
                            playerId = caller.account.id,
                            role = RoomRole.PLAYER,
                            ready = false,
                            joinedAt = now,
                            leftAt = null,
                        ),
                    )
                } else {
                    repository.reactivateMember(connection, room.id, caller.account.id, RoomRole.PLAYER, now)
                }
                repository.touchRoom(connection, room.id, now)
                audit.record(
                    connection = connection,
                    accountId = caller.account.id,
                    eventType = RoomAuditEvents.ROOM_JOINED,
                    requestId = requestId,
                    metadata = mapOf("code" to room.code),
                    now = now,
                )
                viewOf(connection, repository.findRoomById(connection, room.id) ?: room)
            }
            // A success erases the record: the guess guard is a punishment, not a mark.
            database.withConnection { connection -> throttle.clear(connection, clientKey) }
            view
        } catch (failure: RoomFailure) {
            if (failure.code == RoomFailureCode.NOT_FOUND) recordMiss(clientKey, now)
            throw failure
        }
    }

    /**
     * Records a wrong code, in its own transaction.
     *
     * Its own transaction because the join it came from is rolling back: a refusal written inside
     * that transaction would vanish with it, and the counter would never count. A failure to record
     * is swallowed rather than turned into a 500 — the caller still gets the 404 it earned, and the
     * in-process windows above are still in front of this.
     */
    private suspend fun recordMiss(clientKey: String, now: Instant) {
        runCatching {
            database.inTransaction { connection -> throttle.recordMiss(connection, clientKey, now) }
        }
    }

    /** A member's view of a room. Non-members get the same 404 an unknown code gets. */
    suspend fun view(caller: AuthenticatedSession, rawCode: String): RoomView = io {
        val code = RoomCodes.normalize(rawCode) ?: throw RoomFailure.invalidCode()
        val now = clock.instant()
        sweepExpired(now)
        database.withConnection { connection ->
            val room = repository.findRoomByCode(connection, code) ?: throw RoomFailure.notFound()
            val member = repository.findMember(connection, room.id, caller.account.id)
            if (member == null || !member.present) throw RoomFailure.notFound()
            if (trackLobby && room.status == RoomStatus.WAITING) markPresent(room.id, member.accountId, now)
            viewOf(connection, room)
        }
    }

    /** Rooms the caller is still in, newest first. */
    suspend fun list(caller: AuthenticatedSession): List<RoomView> = io {
        val now = clock.instant()
        sweepExpired(now)
        database.withConnection { connection ->
            repository.roomsOf(connection, caller.account.id).map { room -> viewOf(connection, room) }
        }
    }

    /**
     * Leaving. For the owner, leaving *is* closing: a room whose host walked out has nobody
     * who can start it, so it is cancelled and emptied rather than left waiting for an owner
     * who will not come back.
     */
    suspend fun leave(caller: AuthenticatedSession, rawCode: String, requestId: String?): Unit = io {
        val code = RoomCodes.normalize(rawCode) ?: throw RoomFailure.invalidCode()
        val now = clock.instant()
        sweepExpired(now)

        val ended = database.inTransaction { connection ->
            val room = repository.lockRoomByCode(connection, code) ?: throw RoomFailure.notFound()
            val member = repository.findMember(connection, room.id, caller.account.id)
            if (member == null || !member.present) throw RoomFailure.notFound()

            if (member.role == RoomRole.OWNER) {
                closeRoom(connection, room, RoomStatus.CANCELLED, RoomAuditEvents.ROOM_CANCELLED, requestId, now)
                // Closing empties the room; every seat's socket ends through the room's death
                // (the next projection is a 404), not through one player's removal.
                null
            } else {
                repository.markMemberLeft(connection, room.id, caller.account.id, now)
                repository.touchRoom(connection, room.id, now)
                audit.record(
                    connection = connection,
                    accountId = caller.account.id,
                    eventType = RoomAuditEvents.ROOM_LEFT,
                    requestId = requestId,
                    metadata = mapOf("code" to room.code),
                    now = now,
                )
                room.currentMatchId
            }
        }
        // Outside the transaction: a socket is ended only for a change that actually committed.
        ended?.let { matchId -> presence?.endFor(matchId, caller.account.id, PresenceEndReason.LEFT) }
        Unit
    }

    suspend fun cancel(caller: AuthenticatedSession, rawCode: String, requestId: String?): Unit = io {
        val code = RoomCodes.normalize(rawCode) ?: throw RoomFailure.invalidCode()
        val now = clock.instant()
        sweepExpired(now)

        database.inTransaction { connection ->
            val room = repository.lockRoomByCode(connection, code) ?: throw RoomFailure.notFound()

            // The owner is asked before membership is: closing a room empties it, so after
            // the first close the host's own seat is gone. A membership-first check would
            // answer 404 "no such room" to the one person who owns it — and "already
            // closed" is the answer they need.
            if (room.ownerAccountId != caller.account.id) {
                val member = repository.findMember(connection, room.id, caller.account.id)
                if (member == null || !member.present) throw RoomFailure.notFound()
                throw RoomFailure.forbidden("Only the host can close this room.")
            }
            if (room.status != RoomStatus.WAITING) throw RoomFailure.notActive()

            closeRoom(connection, room, RoomStatus.CANCELLED, RoomAuditEvents.ROOM_CANCELLED, requestId, now)
        }
    }

    suspend fun setReady(caller: AuthenticatedSession, rawCode: String, ready: Boolean): RoomView = io {
        val code = RoomCodes.normalize(rawCode) ?: throw RoomFailure.invalidCode()
        val now = clock.instant()
        sweepExpired(now)

        database.inTransaction { connection ->
            val room = repository.lockRoomByCode(connection, code) ?: throw RoomFailure.notFound()
            val member = repository.findMember(connection, room.id, caller.account.id)
            if (member == null || !member.present) throw RoomFailure.notFound()
            if (room.status != RoomStatus.WAITING) throw RoomFailure.notActive()

            repository.setReady(connection, room.id, caller.account.id, ready, now)
            repository.touchRoom(connection, room.id, now)
            viewOf(connection, repository.findRoomById(connection, room.id) ?: room)
        }
    }

    /**
     * The host removes somebody. The removed player may rejoin: this is not a ban.
     *
     * What it *does* do is end their socket. Before Phase 8 a kicked player's connection stayed
     * open and went stale — the hub had no reason to push, so the screen kept showing a room the
     * player was no longer in until they reloaded. The socket is the seat here, so it closes with
     * it, with a `CLOSED` frame that says why.
     */
    suspend fun removeMember(
        caller: AuthenticatedSession,
        rawCode: String,
        targetAccountId: UUID,
        requestId: String?,
    ): RoomView = io {
        val code = RoomCodes.normalize(rawCode) ?: throw RoomFailure.invalidCode()
        val now = clock.instant()
        sweepExpired(now)

        val (view, matchId) = database.inTransaction { connection ->
            val room = repository.lockRoomByCode(connection, code) ?: throw RoomFailure.notFound()
            val callerMember = repository.findMember(connection, room.id, caller.account.id)
            if (callerMember == null || !callerMember.present) throw RoomFailure.notFound()
            if (callerMember.role != RoomRole.OWNER) throw RoomFailure.forbidden("Only the host can remove a player.")
            if (targetAccountId == caller.account.id) throw RoomFailure.invalid("Use leave or close to remove yourself.")

            val target = repository.findMember(connection, room.id, targetAccountId)
            if (target == null || !target.present) throw RoomFailure.notFound()

            repository.markMemberLeft(connection, room.id, targetAccountId, now)
            repository.touchRoom(connection, room.id, now)
            audit.record(
                connection = connection,
                accountId = caller.account.id,
                eventType = RoomAuditEvents.ROOM_MEMBER_REMOVED,
                requestId = requestId,
                metadata = mapOf("code" to room.code, "target" to targetAccountId.toString()),
                now = now,
            )
            val refreshed = repository.findRoomById(connection, room.id) ?: room
            viewOf(connection, refreshed) to refreshed.currentMatchId
        }
        matchId?.let { presence?.endFor(it, targetAccountId, PresenceEndReason.REMOVED) }
        view
    }

    /**
     * The host bans somebody: they lose the seat, lose the socket, and are refused the next join.
     *
     * Why a ban needs a member row: a host can only act on somebody who was in the room. Refusing
     * a stranger's id with the same 404 the room gives for "not yours" means the endpoint cannot
     * be used to ask whether an account exists, or to pre-ban a guessed id into a room.
     */
    suspend fun banMember(
        caller: AuthenticatedSession,
        rawCode: String,
        targetAccountId: UUID,
        reason: String?,
        requestId: String?,
    ): RoomView = io {
        val code = RoomCodes.normalize(rawCode) ?: throw RoomFailure.invalidCode()
        val now = clock.instant()
        sweepExpired(now)
        requireQuota("room.ban", caller.account.id.toString(), policy.bansPerHour, Duration.ofHours(1))

        val banReason = reason?.trim()?.takeIf { it.isNotEmpty() }
        if (banReason != null && banReason.length > MAX_BAN_REASON) {
            throw RoomFailure.invalid("A ban reason is at most $MAX_BAN_REASON characters.")
        }

        val (view, matchId) = database.inTransaction { connection ->
            val room = repository.lockRoomByCode(connection, code) ?: throw RoomFailure.notFound()
            val callerMember = repository.findMember(connection, room.id, caller.account.id)
            if (callerMember == null || !callerMember.present) throw RoomFailure.notFound()
            if (callerMember.role != RoomRole.OWNER) throw RoomFailure.forbidden("Only the host can ban a player.")
            if (targetAccountId == caller.account.id) throw RoomFailure.invalid("Use leave or close to remove yourself.")

            val target = repository.findMember(connection, room.id, targetAccountId)
            if (target == null) throw RoomFailure.notFound()
            if (repository.findByAccount(connection, room.id, targetAccountId) != null) {
                throw RoomFailure.invalid("That player is already banned from this room.")
            }

            // The seat goes first, so the ban and the membership never disagree: a banned player
            // is never also a seated player.
            if (target.present) repository.markMemberLeft(connection, room.id, targetAccountId, now)
            repository.insertBan(
                connection,
                RoomBanRecord(
                    roomId = room.id,
                    accountId = targetAccountId,
                    bannedByAccountId = caller.account.id,
                    reason = banReason,
                    createdAt = now,
                ),
            )
            repository.touchRoom(connection, room.id, now)
            audit.record(
                connection = connection,
                accountId = caller.account.id,
                eventType = RoomAuditEvents.ROOM_MEMBER_BANNED,
                requestId = requestId,
                metadata = mapOf(
                    "code" to room.code,
                    "target" to targetAccountId.toString(),
                    // The reason is the host's sentence about a player, not about a data subject:
                    // it is short, and the audit row is the only place it survives a room's death.
                    "reason" to banReason,
                ),
                now = now,
            )
            val refreshed = repository.findRoomById(connection, room.id) ?: room
            viewOf(connection, refreshed) to refreshed.currentMatchId
        }
        matchId?.let { presence?.endFor(it, targetAccountId, PresenceEndReason.BANNED) }
        view
    }

    /** Undoing a ban. Idempotence would hide a typo, so a ban that is not there is a 409. */
    suspend fun unbanMember(
        caller: AuthenticatedSession,
        rawCode: String,
        targetAccountId: UUID,
        requestId: String?,
    ): RoomView = io {
        val code = RoomCodes.normalize(rawCode) ?: throw RoomFailure.invalidCode()
        val now = clock.instant()
        sweepExpired(now)

        database.inTransaction { connection ->
            val room = repository.lockRoomByCode(connection, code) ?: throw RoomFailure.notFound()
            val callerMember = repository.findMember(connection, room.id, caller.account.id)
            if (callerMember == null || !callerMember.present) throw RoomFailure.notFound()
            if (callerMember.role != RoomRole.OWNER) throw RoomFailure.forbidden("Only the host can lift a ban.")

            if (!repository.deleteBan(connection, room.id, targetAccountId)) throw RoomFailure.notBanned()
            repository.touchRoom(connection, room.id, now)
            audit.record(
                connection = connection,
                accountId = caller.account.id,
                eventType = RoomAuditEvents.ROOM_MEMBER_UNBANNED,
                requestId = requestId,
                metadata = mapOf("code" to room.code, "target" to targetAccountId.toString()),
                now = now,
            )
            viewOf(connection, repository.findRoomById(connection, room.id) ?: room)
        }
    }

    /** The host reads the ban list. Not a member-facing view: bans are the host's business. */
    suspend fun bans(caller: AuthenticatedSession, rawCode: String): List<RoomBanView> = io {
        val code = RoomCodes.normalize(rawCode) ?: throw RoomFailure.invalidCode()
        database.withConnection { connection ->
            val room = repository.findRoomByCode(connection, code) ?: throw RoomFailure.notFound()
            val callerMember = repository.findMember(connection, room.id, caller.account.id)
            if (callerMember == null || !callerMember.present) throw RoomFailure.notFound()
            if (callerMember.role != RoomRole.OWNER) throw RoomFailure.forbidden("Only the host can read the ban list.")
            repository.bansOf(connection, room.id)
        }
    }

    /** Marks every waiting room past its expiry as `EXPIRED`. Returns how many. */
    suspend fun sweepExpired(now: Instant = clock.instant()): Int = io {
        database.inTransaction { connection -> repository.expireWaitingRooms(connection, now) }
    }

    // --- internals -----------------------------------------------------------

    private fun closeRoom(
        connection: Connection,
        room: RoomRecord,
        to: RoomStatus,
        eventType: String,
        requestId: String?,
        now: Instant,
    ) {
        if (!room.status.canMoveTo(to)) throw RoomFailure.notActive()
        repository.updateStatus(connection, room.id, room.status, to, now)
        repository.markAllMembersLeft(connection, room.id, now)
        audit.record(
            connection = connection,
            accountId = room.ownerAccountId,
            eventType = eventType,
            requestId = requestId,
            metadata = mapOf("code" to room.code, "from" to room.status.name, "to" to to.name),
            now = now,
        )
    }

    /**
     * The room as members see it, with presence filled in from the socket registry.
     *
     * Presence is asked per member and only for a room that has a match: before `start` there is
     * no socket to hold, so a waiting room reports every seat as not connected instead of making
     * polling look like presence.
     */
    private fun viewOf(connection: Connection, room: RoomRecord): RoomView {
        val matchId = room.currentMatchId
        val members = repository.membersOf(connection, room.id).map { member ->
            if (matchId == null) {
                if (trackLobby) member.copy(isConnected = recentlySeen(room.id, member.accountId)) else member
            } else {
                member.copy(isConnected = presence?.isConnected(matchId, member.accountId) == true)
            }
        }
        return RoomView(room = room, members = members)
    }

    /**
     * Six characters from 729 million is already unlikely to collide, but "unlikely" is not
     * "cannot": the unique index is the real guarantee, and a savepoint makes a collision a
     * retried insert instead of a transaction PostgreSQL has already aborted.
     */
    private fun insertWithUniqueCode(
        connection: Connection,
        owner: UUID,
        capacity: Int,
        visibility: RoomVisibility,
        now: Instant,
        settings: String,
    ): RoomRecord {
        repeat(MAX_CODE_ATTEMPTS) {
            val room = RoomRecord(
                id = UUID.randomUUID(),
                code = RoomCodes.generate(),
                ownerAccountId = owner,
                status = RoomStatus.WAITING,
                visibility = visibility,
                capacity = capacity,
                protocolVersion = protocolVersion,
                settingsJson = settings,
                currentMatchId = null,
                createdAt = now,
                updatedAt = now,
                expiresAt = now.plus(policy.ttl),
            )
            val savepoint = connection.setSavepoint("room_code")
            try {
                repository.insertRoom(connection, room)
                connection.releaseSavepoint(savepoint)
                return room
            } catch (collision: SQLException) {
                if (collision.sqlState != UNIQUE_VIOLATION) throw collision
                connection.rollback(savepoint)
            }
        }
        throw IllegalStateException("could not allocate a unique room code after $MAX_CODE_ATTEMPTS attempts")
    }

    private fun requireQuota(bucket: String, key: String, limit: Int, window: Duration) {
        val decision = limiter.check(bucket, key, limit, window)
        if (!decision.allowed) throw RoomFailure.rateLimited(decision.retryAfterSeconds)
    }

    private suspend fun <T> io(block: suspend () -> T): T = withContext(Dispatchers.IO) { block() }

    private companion object {
        const val MAX_CODE_ATTEMPTS = 8
        const val MAX_BAN_REASON = 200
        const val UNIQUE_VIOLATION = "23505"
    }
}
