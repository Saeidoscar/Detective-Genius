package com.detectivegenius.backend.match

import com.detectivegenius.backend.room.RoomMemberView
import com.detectivegenius.backend.room.RoomRole
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import java.time.Instant
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

/**
 * The codec, against a real engine state rather than a hand-written one.
 *
 * The interesting snapshot is the one taken *after* play: by then it carries questions, answers,
 * packages, the Joker's identity and the Joker's answer key — the fields a careless codec would
 * lose, and the fields that must round-trip exactly or a restored match is a different match.
 */
class SnapshotCodecTest {

    private fun seat(index: Int): RoomMemberView = RoomMemberView(
        accountId = UUID.randomUUID(),
        playerId = UUID.randomUUID(),
        nickname = "Detective $index",
        avatarId = "detective",
        role = RoomRole.PLAYER,
        ready = true,
        joinedAt = Instant.parse("2026-12-24T20:00:00Z"),
    )

    /** A match played up to the investigation: the richest state this phase can reach. */
    private fun playedMatch(): Pair<EngineMatch, List<String>> {
        val seats = List(4) { seat(it) }
        val match = EngineMatch.seat(roomPin = "ABC234", hostPlayerId = seats.first().accountId.toString(), seats = seats)
        match.start().getOrThrow()
        val ids = seats.map { it.accountId.toString() }

        ids.forEachIndexed { index, id ->
            match.submitQuestions(
                id,
                listOf(
                    "Question ${index}a is long enough",
                    "Question ${index}b is long enough",
                    "Question ${index}c is long enough",
                ),
            ).getOrThrow()
        }
        ids.forEach { id ->
            val pending = match.engine.createClientView(id).assignedQuestionsToAnswer
            assertTrue(pending.isNotEmpty(), "every player answers somebody's questions")
            match.submitAnswers(id, pending.associate { it.id to "an answer to ${it.id}" }).getOrThrow()
        }
        return match to ids
    }

    @Test
    fun `a snapshot after play round-trips exactly, secrets included`() {
        val (match, _) = playedMatch()
        val snapshot = match.snapshot()

        // Guard the test itself: this snapshot must contain what makes the codec interesting.
        assertEquals("INVESTIGATION", snapshot.phase.name)
        assertNotNull(snapshot.jokerPlayerId)
        assertNotNull(snapshot.jokerCompleteDatabase)
        assertEquals(12, snapshot.questions.size)
        assertEquals(12, snapshot.answers.size)
        assertEquals(4, snapshot.packages.size)

        val envelope = SnapshotCodec.envelope(snapshot, engineVersion = "test-build")
        val decoded = SnapshotCodec.decode(envelope, expectedEngineVersion = "test-build", acceptOtherBuilds = false)

        assertEquals(snapshot, decoded, "the whole state must survive the codec")
    }

    @Test
    fun `the checksum does not depend on key order, because jsonb does not keep it`() {
        val (match, _) = playedMatch()
        val envelope = SnapshotCodec.envelope(match.snapshot(), "test-build")

        // Rebuild the same tree with reversed key order — what PostgreSQL's jsonb is entitled to
        // hand back — and the checksum must not move.
        val reversed = JsonObject(envelope.entries.reversed().associate { it.key to it.value })
        assertEquals(SnapshotCodec.checksumOf(envelope), SnapshotCodec.checksumOf(reversed))
        // And the reversed tree still decodes: verification is over content, not shape.
        assertEquals(match.snapshot(), SnapshotCodec.decode(reversed, "test-build", acceptOtherBuilds = false))
    }

    @Test
    fun `a tampered snapshot is refused, not restored`() {
        val (match, _) = playedMatch()
        val envelope = SnapshotCodec.envelope(match.snapshot(), "test-build")
        val state = envelope["state"]!!.jsonObject
        // Flip the Joker's identity: the exact lie a checksum exists to catch.
        val tampered = JsonObject(
            envelope.toMutableMap().apply {
                put("state", JsonObject(state.toMutableMap().apply { put("jokerTarget", JsonPrimitive(999)) }))
            },
        )

        val refusal = assertFailsWith<SnapshotRejected> { SnapshotCodec.decode(tampered, "test-build", acceptOtherBuilds = false) }
        assertTrue(refusal.message!!.contains("checksum"), refusal.message)
    }

    @Test
    fun `a snapshot from another schema, protocol or engine is refused by name`() {
        val (match, _) = playedMatch()
        val snapshot = match.snapshot()

        val otherSchema = SnapshotCodec.envelope(snapshot, "test-build", protocolVersion = 1)
        val protocolRefusal = assertFailsWith<SnapshotRejected> { SnapshotCodec.decode(otherSchema, "test-build", acceptOtherBuilds = false) }
        assertTrue(protocolRefusal.message!!.contains("protocol"), protocolRefusal.message)

        val engineRefusal = assertFailsWith<SnapshotRejected> {
            SnapshotCodec.decode(
                SnapshotCodec.envelope(snapshot, "other-build"),
                "test-build",
                acceptOtherBuilds = false,
            )
        }
        assertTrue(engineRefusal.message!!.contains("engine"), engineRefusal.message)

        // The same snapshot, on a build that accepts other builds: the schema and protocol still
        // have to match, but the build number no longer evicts a live table (ONL-11).
        val accepted = SnapshotCodec.decode(
            SnapshotCodec.envelope(snapshot, "other-build"),
            "test-build",
            acceptOtherBuilds = true,
        )
        assertEquals(snapshot, accepted, "another build's snapshot is the same match, if the shape matches")

        // A hand-written envelope claiming a schema this build does not know.
        val futureSchema = Json.parseToJsonElement(
            """{"snapshotSchema":2,"engineVersion":"test-build","protocolVersion":2,"state":{},"checksum":"${"0".repeat(64)}"}""",
        ).jsonObject
        val schemaRefusal = assertFailsWith<SnapshotRejected> { SnapshotCodec.decode(futureSchema, "test-build", acceptOtherBuilds = false) }
        assertTrue(schemaRefusal.message!!.contains("schema"), schemaRefusal.message)
    }

    @Test
    fun `a truncated snapshot fails on the missing field, not on a default`() {
        val (match, _) = playedMatch()
        val envelope = SnapshotCodec.envelope(match.snapshot(), "test-build")
        val state = envelope["state"]!!.jsonObject

        // Drop the questions and re-checksum, so the *only* thing wrong with the snapshot is the
        // missing field: a codec that defaulted to `emptyList()` would restore a match in which
        // nobody ever wrote anything, and no checksum could tell.
        val withoutQuestions = JsonObject(
            envelope.toMutableMap().apply {
                put("state", JsonObject(state.filterKeys { it != "questions" }))
                put("checksum", JsonPrimitive(SnapshotCodec.checksumOf(JsonObject(filterKeys { it != "checksum" }))))
            },
        )

        val refusal = assertFailsWith<SnapshotRejected> { SnapshotCodec.decode(withoutQuestions, "test-build", acceptOtherBuilds = false) }
        assertTrue(refusal.message!!.contains("questions"), refusal.message)
    }
}
