package com.detectivegenius.backend

import org.junit.jupiter.api.Assumptions.assumeTrue
import java.sql.DriverManager
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

/**
 * The migration path against a real PostgreSQL, because a migration test against a
 * mock proves only that the mock was written twice.
 *
 * The test opts in: without `DATABASE_URL`, `DATABASE_USER` and `DATABASE_PASSWORD`
 * it is skipped, and it says so in the report. CI sets all three from a service
 * container (`.github/workflows/ci.yml`, job `backend`), so the skip is the local
 * case, not the gated one.
 */
class DatabaseMigrationTest {

    private fun value(name: String): String? =
        System.getenv(name)?.trim()?.takeUnless { it.isEmpty() }

    private fun configOrNull(): DatabaseConfig? {
        val url = value("DATABASE_URL") ?: return null
        val user = value("DATABASE_USER") ?: return null
        val password = value("DATABASE_PASSWORD") ?: return null
        return DatabaseConfig(url, user, password, poolMin = 1, poolMax = 4)
    }

    @Test
    fun `migrations bring an empty database to the baseline and settle afterwards`() {
        val config = configOrNull()
        assumeTrue(config != null, "no PostgreSQL configured; set DATABASE_URL/USER/PASSWORD to run this")

        Database(assertNotNull(config)).use { database ->
            val first = database.migrate()
            assertEquals(
                "10",
                first.currentVersion,
                "7 indexes the audit trail by age, 8 drops PUBLIC, 9 throttles guessing, 10 adds the profile title and signature style",
            )

            // Readiness is derived from the schema, not from a flag set at boot.
            val probe = database.probe()
            assertTrue(probe.ready, "readiness after migrate: ${probe.detail}")
            assertEquals("ok", probe.detail)

            // Running again is a no-op: migrations are versioned, not re-applied.
            val second = database.migrate()
            assertEquals(0, second.applied)
            assertEquals("10", second.currentVersion)

            val tables = tablesIn(config)
            assertTrue(
                tables.containsAll(
                    setOf(
                        "accounts", "player_profiles", "auth_sessions", "audit_events",
                        "rooms", "room_members", "room_bans", "matches", "match_snapshots",
                        "flyway_schema_history",
                    ),
                ),
                "expected the Phase 1–8 tables, found: $tables",
            )
        }
    }

    @Test
    fun `the baseline schema constrains what it says it constrains`() {
        val config = configOrNull()
        assumeTrue(config != null, "no PostgreSQL configured; set DATABASE_URL/USER/PASSWORD to run this")

        Database(assertNotNull(config)).use { it.migrate() }

        DriverManager.getConnection(config!!.url, config.user, config.password).use { connection ->
            // A guest is not a provider identity: two guests, both with NULL provider
            // columns, must coexist (the partial unique index is on the pair, not on NULL).
            connection.createStatement().use { statement ->
                statement.execute(
                    """
                    INSERT INTO accounts (id, is_guest, status) VALUES
                        ('00000000-0000-0000-0000-00000000000a', true, 'active'),
                        ('00000000-0000-0000-0000-00000000000b', true, 'active')
                    ON CONFLICT (id) DO NOTHING
                    """.trimIndent(),
                )
            }

            // An unknown status is refused by the check constraint.
            val rejected = runCatching {
                connection.createStatement().use { statement ->
                    statement.execute(
                        "INSERT INTO accounts (id, is_guest, status) VALUES ('00000000-0000-0000-0000-00000000000c', true, 'retired')",
                    )
                }
            }
            assertTrue(rejected.isFailure, "a status outside the enumerated set must be refused")
        }
    }

    @Test
    fun `the session schema refuses a revoked row that does not say why, and a reason without revocation`() {
        val config = configOrNull()
        assumeTrue(config != null, "no PostgreSQL configured; set DATABASE_URL/USER/PASSWORD to run this")

        Database(assertNotNull(config)).use { it.migrate() }

        DriverManager.getConnection(config!!.url, config.user, config.password).use { connection ->
            connection.createStatement().use { statement ->
                statement.execute(
                    """
                    INSERT INTO accounts (id, is_guest, status)
                    VALUES ('00000000-0000-0000-0000-0000000000f1', true, 'active')
                    ON CONFLICT (id) DO NOTHING
                    """.trimIndent(),
                )
            }

            fun insertSession(reason: String?, revokedAt: String?) = runCatching {
                connection.prepareStatement(
                    """
                    INSERT INTO auth_sessions (
                        id, account_id, token_family_id, refresh_token_hash, access_token_hash,
                        created_at, access_expires_at, expires_at, revoked_at, revoked_reason
                    ) VALUES (
                        gen_random_uuid(), '00000000-0000-0000-0000-0000000000f1', gen_random_uuid(),
                        md5(random()::text), md5(random()::text),
                        now(), now() + interval '15 minutes', now() + interval '30 days',
                        -- Bound as text, so the cast is explicit: otherwise PG infers
                        -- varchar from the parameter and refuses the assignment.
                        CAST(? AS timestamptz), ?
                    )
                    """.trimIndent(),
                ).use { statement ->
                    statement.setString(1, revokedAt)
                    statement.setString(2, reason)
                    statement.executeUpdate()
                }
            }

            // ISO-8601 rather than `now()`: the parameter is bound as text and the
            // column parses it, which is what a wrong literal would expose here.
            val stamp = "2026-01-01T00:00:00Z"

            // Each assertion carries its SQL error, so a failure says *why* rather than
            // that a boolean was false.
            fun expect(label: String, expectedSuccess: Boolean, reason: String?, revokedAt: String?) {
                val attempt = insertSession(reason, revokedAt)
                assertEquals(
                    expectedSuccess,
                    attempt.isSuccess,
                    "$label: ${attempt.exceptionOrNull()?.message ?: "accepted"}",
                )
            }

            // Valid: neither, or both.
            expect("a live session", true, null, null)
            expect("a logout with a timestamp", true, "logout", stamp)
            // Invalid: a revocation with no reason, and a reason with no revocation.
            expect("a timestamp with no reason", false, null, stamp)
            expect("a reason with no timestamp", false, "logout", null)

            connection.createStatement().use { statement ->
                statement.execute("DELETE FROM auth_sessions WHERE account_id = '00000000-0000-0000-0000-0000000000f1'")
                statement.execute("DELETE FROM accounts WHERE id = '00000000-0000-0000-0000-0000000000f1'")
            }
        }
    }

    @Test
    fun `the room schema refuses codes, capacities and owners it cannot honour`() {
        val config = configOrNull()
        assumeTrue(config != null, "no PostgreSQL configured; set DATABASE_URL/USER/PASSWORD to run this")

        Database(assertNotNull(config)).use { it.migrate() }

        DriverManager.getConnection(config!!.url, config.user, config.password).use { connection ->
            connection.createStatement().use { statement ->
                statement.execute(
                    """
                    INSERT INTO accounts (id, is_guest, status) VALUES
                        ('00000000-0000-0000-0000-0000000000a1', true, 'active'),
                        ('00000000-0000-0000-0000-0000000000a2', true, 'active')
                    ON CONFLICT (id) DO NOTHING
                    """.trimIndent(),
                )
                statement.execute("DELETE FROM rooms WHERE code LIKE 'ZQ7XK%'")
            }

            fun insertRoom(code: String, capacity: Int = 6, owner: String = "00000000-0000-0000-0000-0000000000a1") =
                runCatching {
                    connection.prepareStatement(
                        """
                        INSERT INTO rooms (
                            id, code, owner_account_id, status, visibility, capacity,
                            protocol_version, created_at, updated_at, expires_at
                        ) VALUES (
                            gen_random_uuid(), ?, CAST(? AS uuid), 'WAITING', 'CODE', ?, 1,
                            now(), now(), now() + interval '2 hours'
                        )
                        """.trimIndent(),
                    ).use { statement ->
                        statement.setString(1, code)
                        statement.setString(2, owner)
                        statement.setInt(3, capacity)
                        statement.executeUpdate()
                    }
                }

            fun expect(label: String, expectedSuccess: Boolean, attempt: Result<Int>) {
                assertEquals(
                    expectedSuccess,
                    attempt.isSuccess,
                    "$label: ${attempt.exceptionOrNull()?.message ?: "accepted"}",
                )
            }

            // The alphabet has no look-alikes, so a lower-case or short code is a client bug.
            expect("a well-formed code", true, insertRoom("ZQ7XK2"))
            expect("a lower-case code", false, insertRoom("zq7xk3"))
            expect("a five-character code", false, insertRoom("ZQ7XK"))
            // 3 < MIN_PLAYERS and 21 > MAX_PLAYERS: the engine's bounds, in the schema.
            expect("a room of three", false, insertRoom("ZQ7XK4", capacity = 3))
            expect("a room of twenty-one", false, insertRoom("ZQ7XK5", capacity = 21))
            // Codes are unique: two rooms may not share a door.
            expect("the same code twice", false, insertRoom("ZQ7XK2"))

            connection.createStatement().use { statement ->
                statement.execute(
                    """
                    INSERT INTO room_members (room_id, account_id, player_id, role, is_ready, joined_at)
                    SELECT id, '00000000-0000-0000-0000-0000000000a1',
                           '00000000-0000-0000-0000-0000000000a1', 'OWNER', false, now()
                    FROM rooms WHERE code = 'ZQ7XK2'
                    """.trimIndent(),
                )
            }

            // One live owner per room, by partial unique index.
            val secondOwner = runCatching {
                connection.createStatement().use { statement ->
                    statement.execute(
                        """
                        INSERT INTO room_members (room_id, account_id, player_id, role, is_ready, joined_at)
                        SELECT id, '00000000-0000-0000-0000-0000000000a2',
                               '00000000-0000-0000-0000-0000000000a2', 'OWNER', false, now()
                        FROM rooms WHERE code = 'ZQ7XK2'
                        """.trimIndent(),
                    )
                }
            }
            assertTrue(
                secondOwner.isFailure,
                "a room with two owners must be refused: ${secondOwner.exceptionOrNull()?.message ?: "accepted"}",
            )

            connection.createStatement().use { statement ->
                statement.execute("DELETE FROM room_members WHERE room_id IN (SELECT id FROM rooms WHERE code LIKE 'ZQ7XK%')")
                statement.execute("DELETE FROM rooms WHERE code LIKE 'ZQ7XK%'")
                statement.execute(
                    "DELETE FROM accounts WHERE id IN ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2')",
                )
            }
        }
    }

    @Test
    fun `the ban table refuses a self-ban and a long reason, and dies with its room`() {
        val config = configOrNull()
        assumeTrue(config != null, "no PostgreSQL configured; set DATABASE_URL/USER/PASSWORD to run this")

        Database(assertNotNull(config)).use { it.migrate() }

        DriverManager.getConnection(config!!.url, config.user, config.password).use { connection ->
            val host = "00000000-0000-0000-0000-0000000000d1"
            val guest = "00000000-0000-0000-0000-0000000000d2"
            connection.createStatement().use { statement ->
                statement.execute(
                    """
                    INSERT INTO accounts (id, is_guest, status) VALUES
                        ('$host', true, 'active'), ('$guest', true, 'active')
                    ON CONFLICT (id) DO NOTHING
                    """.trimIndent(),
                )
                statement.execute("DELETE FROM room_bans WHERE room_id IN (SELECT id FROM rooms WHERE code = 'ZQ7XB2')")
                statement.execute("DELETE FROM rooms WHERE code = 'ZQ7XB2'")
                statement.execute(
                    """
                    INSERT INTO rooms (
                        id, code, owner_account_id, status, visibility, capacity,
                        protocol_version, created_at, updated_at, expires_at
                    ) VALUES (
                        '00000000-0000-0000-0000-0000000000d3', 'ZQ7XB2',
                        '$host', 'WAITING', 'CODE', 6, 1, now(), now(), now() + interval '2 hours'
                    )
                    """.trimIndent(),
                )
            }

            fun ban(account: String = guest, by: String = host, reason: String? = null) = runCatching {
                connection.prepareStatement(
                    """
                    INSERT INTO room_bans (room_id, account_id, banned_by_account_id, reason, created_at)
                    VALUES ('00000000-0000-0000-0000-0000000000d3', CAST(? AS uuid), CAST(? AS uuid), ?, now())
                    """.trimIndent(),
                ).use { statement ->
                    statement.setString(1, account)
                    statement.setString(2, by)
                    statement.setString(3, reason)
                    statement.executeUpdate()
                }
            }

            fun expect(label: String, expectedSuccess: Boolean, attempt: Result<Int>) {
                assertEquals(expectedSuccess, attempt.isSuccess, "$label: ${attempt.exceptionOrNull()?.message ?: "accepted"}")
            }

            expect("a ban with a reason", true, ban(reason = "posting spoilers"))
            // One row per account per room: a second ban would be a second truth to keep in sync.
            expect("the same account twice", false, ban(reason = "again"))
            // A host cannot ban themselves; that is closing the room, which has its own route.
            expect("banning yourself", false, ban(account = host, by = host))
            // The reason is a sentence for a person, not a free-text store.
            expect("a 201-character reason", false, ban(reason = "x".repeat(201)))

            val rowsBefore = connection.createStatement().use { statement ->
                statement.executeQuery("SELECT count(*) FROM room_bans WHERE room_id = '00000000-0000-0000-0000-0000000000d3'")
                    .use { rows -> if (rows.next()) rows.getInt(1) else 0 }
            }
            assertEquals(1, rowsBefore, "only the accepted ban is a row")

            // A ban dies with its room: there is no expiry to lift it, the room's life is its life.
            connection.createStatement().use { statement ->
                statement.execute("DELETE FROM rooms WHERE code = 'ZQ7XB2'")
            }
            val rowsAfter = connection.createStatement().use { statement ->
                statement.executeQuery("SELECT count(*) FROM room_bans WHERE room_id = '00000000-0000-0000-0000-0000000000d3'")
                    .use { rows -> if (rows.next()) rows.getInt(1) else 0 }
            }
            assertEquals(0, rowsAfter, "ON DELETE CASCADE takes the bans with the room")

            connection.createStatement().use { statement ->
                statement.execute("DELETE FROM accounts WHERE id IN ('$host', '$guest')")
            }
        }
    }

    @Test
    fun `the match schema allows one running match per room and refuses a self-contradicting row`() {
        val config = configOrNull()
        assumeTrue(config != null, "no PostgreSQL configured; set DATABASE_URL/USER/PASSWORD to run this")

        Database(assertNotNull(config)).use { it.migrate() }

        DriverManager.getConnection(config!!.url, config.user, config.password).use { connection ->
            connection.createStatement().use { statement ->
                statement.execute(
                    """
                    INSERT INTO accounts (id, is_guest, status) VALUES
                        ('00000000-0000-0000-0000-0000000000b1', true, 'active')
                    ON CONFLICT (id) DO NOTHING
                    """.trimIndent(),
                )
                statement.execute("DELETE FROM matches WHERE room_id IN (SELECT id FROM rooms WHERE code = 'ZQ7XM2')")
                statement.execute("DELETE FROM rooms WHERE code = 'ZQ7XM2'")
                statement.execute(
                    """
                    INSERT INTO rooms (
                        id, code, owner_account_id, status, visibility, capacity,
                        protocol_version, created_at, updated_at, expires_at
                    ) VALUES (
                        '00000000-0000-0000-0000-0000000000c1', 'ZQ7XM2',
                        '00000000-0000-0000-0000-0000000000b1', 'WAITING', 'CODE', 6, 1,
                        now(), now(), now() + interval '2 hours'
                    )
                    """.trimIndent(),
                )
            }

            fun insertMatch(
                id: String,
                status: String = "IN_PROGRESS",
                endedAt: String? = null,
                reason: String? = null,
            ) = runCatching {
                connection.prepareStatement(
                    """
                    INSERT INTO matches (
                        id, room_id, status, protocol_version, engine_version, seats,
                        started_at, updated_at, ended_at, end_reason
                    ) VALUES (
                        CAST(? AS uuid), '00000000-0000-0000-0000-0000000000c1', ?, 2, 'test',
                        '{}'::jsonb, now(), now(), CAST(? AS timestamptz), ?
                    )
                    """.trimIndent(),
                ).use { statement ->
                    statement.setString(1, id)
                    statement.setString(2, status)
                    statement.setString(3, endedAt)
                    statement.setString(4, reason)
                    statement.executeUpdate()
                }
            }

            fun expect(label: String, expectedSuccess: Boolean, attempt: Result<Int>) {
                assertEquals(
                    expectedSuccess,
                    attempt.isSuccess,
                    "$label: ${attempt.exceptionOrNull()?.message ?: "accepted"}",
                )
            }

            expect("a running match", true, insertMatch("00000000-0000-0000-0000-0000000000d1"))
            // One running match per room, enforced by the partial unique index.
            expect("a second running match in the same room", false, insertMatch("00000000-0000-0000-0000-0000000000d2"))
            // A match that is over must say when, and a running one must not.
            expect(
                "a running match with an end time",
                false,
                insertMatch("00000000-0000-0000-0000-0000000000d3", endedAt = "2026-01-01T00:00:00Z", reason = "done"),
            )
            expect(
                "an abandoned match with no end time",
                false,
                insertMatch("00000000-0000-0000-0000-0000000000d4", status = "ABANDONED"),
            )

            // The room may name a match; it may not name a match that does not exist.
            val danglingPointer = runCatching {
                connection.createStatement().use { statement ->
                    statement.execute(
                        "UPDATE rooms SET current_match_id = '00000000-0000-0000-0000-0000000000ff' WHERE code = 'ZQ7XM2'",
                    )
                }
            }
            assertTrue(
                danglingPointer.isFailure,
                "rooms.current_match_id must be a real match or null",
            )

            connection.createStatement().use { statement ->
                statement.execute("DELETE FROM matches WHERE room_id = '00000000-0000-0000-0000-0000000000c1'")
                statement.execute("DELETE FROM rooms WHERE code = 'ZQ7XM2'")
                statement.execute("DELETE FROM accounts WHERE id = '00000000-0000-0000-0000-0000000000b1'")
            }
        }
    }

    @Test
    fun `the snapshot table refuses a duplicate version and a checksum that is not one`() {
        val config = configOrNull()
        assumeTrue(config != null, "no PostgreSQL configured; set DATABASE_URL/USER/PASSWORD to run this")

        Database(assertNotNull(config)).use { it.migrate() }

        DriverManager.getConnection(config!!.url, config.user, config.password).use { connection ->
            connection.createStatement().use { statement ->
                statement.execute(
                    """
                    INSERT INTO accounts (id, is_guest, status)
                    VALUES ('00000000-0000-0000-0000-0000000000e1', true, 'active')
                    ON CONFLICT (id) DO NOTHING
                    """.trimIndent(),
                )
                statement.execute("DELETE FROM rooms WHERE code = 'ZQ7XN2'")
                statement.execute(
                    """
                    INSERT INTO rooms (
                        id, code, owner_account_id, status, visibility, capacity,
                        protocol_version, created_at, updated_at, expires_at
                    ) VALUES (
                        '00000000-0000-0000-0000-0000000000e2', 'ZQ7XN2',
                        '00000000-0000-0000-0000-0000000000e1', 'WAITING', 'CODE', 6, 1,
                        now(), now(), now() + interval '2 hours'
                    )
                    """.trimIndent(),
                )
                statement.execute(
                    """
                    INSERT INTO matches (
                        id, room_id, status, protocol_version, engine_version, seats,
                        state_version, started_at, updated_at
                    ) VALUES (
                        '00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000000e2',
                        'IN_PROGRESS', 2, 'test', '{}'::jsonb, 1, now(), now()
                    )
                    """.trimIndent(),
                )
            }

            fun insertSnapshot(version: Long = 1L, checksum: String = "0".repeat(64), state: String = "{}") = runCatching {
                connection.prepareStatement(
                    """
                    INSERT INTO match_snapshots (
                        match_id, state_version, snapshot_schema, protocol_version, engine_version,
                        checksum, engine_state, created_at
                    ) VALUES (
                        '00000000-0000-0000-0000-0000000000e3', ?, 1, 2, 'test', ?, CAST(? AS jsonb), now()
                    )
                    """.trimIndent(),
                ).use { statement ->
                    statement.setLong(1, version)
                    statement.setString(2, checksum)
                    statement.setString(3, state)
                    statement.executeUpdate()
                }
            }

            fun expect(label: String, expectedSuccess: Boolean, attempt: Result<Int>) {
                assertEquals(
                    expectedSuccess,
                    attempt.isSuccess,
                    "$label: ${attempt.exceptionOrNull()?.message ?: "accepted"}",
                )
            }

            expect("a first snapshot", true, insertSnapshot())
            // Retrying a version is a bug, not a race: the primary key refuses it.
            expect("the same version twice", false, insertSnapshot())
            // A checksum that is not a SHA-256 hex is refused by shape.
            expect("a checksum that is not hex", false, insertSnapshot(version = 2L, checksum = "not-a-checksum"))
            expect("a checksum of the wrong length", false, insertSnapshot(version = 3L, checksum = "abc"))
            // Version zero is not a state anybody could have observed.
            expect("version zero", false, insertSnapshot(version = 0L))

            // `matches.state_version` starts at zero for a row that never stored a snapshot.
            connection.createStatement().use { statement ->
                statement.execute(
                    """
                    INSERT INTO matches (
                        id, room_id, status, protocol_version, engine_version, seats,
                        started_at, updated_at, ended_at, end_reason
                    ) VALUES (
                        '00000000-0000-0000-0000-0000000000e4', '00000000-0000-0000-0000-0000000000e2',
                        'ABANDONED', 2, 'test', '{}'::jsonb, now(), now(), now(), 'test'
                    )
                    """.trimIndent(),
                )
            }
            connection.createStatement().use { statement ->
                statement.executeQuery("SELECT state_version FROM matches WHERE id = '00000000-0000-0000-0000-0000000000e4'").use { rows ->
                    assertTrue(rows.next())
                    assertEquals(0L, rows.getLong(1), "state_version defaults to zero")
                }
            }

            connection.createStatement().use { statement ->
                statement.execute("DELETE FROM matches WHERE room_id = '00000000-0000-0000-0000-0000000000e2'")
                statement.execute("DELETE FROM rooms WHERE code = 'ZQ7XN2'")
                statement.execute("DELETE FROM accounts WHERE id = '00000000-0000-0000-0000-0000000000e1'")
            }
        }
    }

    private fun tablesIn(config: DatabaseConfig): Set<String> =
        DriverManager.getConnection(config.url, config.user, config.password).use { connection ->
            val names = mutableSetOf<String>()
            connection.createStatement().use { statement ->
                statement.executeQuery(
                    "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'",
                ).use { rows ->
                    while (rows.next()) names += rows.getString(1)
                }
            }
            names
        }
}
