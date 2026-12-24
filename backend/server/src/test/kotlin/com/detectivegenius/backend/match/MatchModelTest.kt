package com.detectivegenius.backend.match

import com.detectivegenius.backend.room.RoomMemberView
import com.detectivegenius.backend.room.RoomPolicy
import com.detectivegenius.backend.room.RoomRole
import com.detectivegenius.gameengine.rules.ValidationRules
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.time.Instant
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * The match layer's pure half: the converter that turns the engine's allowlist into JSON, the
 * refusals a client branches on, and — most valuable — the engine *itself* deciding whether a
 * table may start, with no database and no HTTP in the way.
 */
class MatchModelTest {

    // --- the converter -------------------------------------------------------

    @Test
    fun `the projection converter handles exactly what the engine emits`() {
        val encoded = JsonMapWriter.write(
            linkedMapOf(
                "playerId" to "p1",
                "phase" to "QUESTION_CREATION",
                "isJoker" to false,
                "mistakes" to 2,
                "role" to null,
                "players" to listOf(linkedMapOf("id" to "p1", "isReady" to true)),
                "solvedChallenges" to listOf("ALIBI"),
            ),
        ).jsonObject

        assertEquals("p1", encoded["playerId"]!!.jsonPrimitive.content)
        assertEquals(false, encoded["isJoker"]!!.jsonPrimitive.boolean)
        assertEquals(2, encoded["mistakes"]!!.jsonPrimitive.int)
        assertEquals(JsonNull, encoded["role"])
        assertEquals(true, (encoded["players"]!! as JsonArray)[0].jsonObject["isReady"]!!.jsonPrimitive.boolean)
        assertEquals(1, (encoded["solvedChallenges"]!! as JsonArray).size)
    }

    @Test
    fun `an unknown type is refused, not stringified`() {
        // A future engine field of a new type must fail loudly here rather than reach a client
        // as "Player(id=p1, nickname=Reem)".
        val thrown = assertFailsWith<IllegalArgumentException> {
            JsonMapWriter.write(mapOf("player" to Any()))
        }
        assertTrue(thrown.message!!.contains("cannot encode"), thrown.message)
    }

    @Test
    fun `a non-string key is refused`() {
        assertFailsWith<IllegalArgumentException> { JsonMapWriter.write(mapOf(1 to "one")) }
    }

    // --- seats and refusals --------------------------------------------------

    @Test
    fun `seats map an account to the engine's player id`() {
        val account = UUID.randomUUID()
        val player = UUID.randomUUID()
        val seats = seatsJson(listOf(seat(account, player, ready = true)))

        assertEquals(player.toString(), seats[account.toString()]!!.jsonPrimitive.content)
    }

    @Test
    fun `refusals carry the status a client branches on`() {
        assertEquals(404, MatchFailure.notFound().status.value)
        assertEquals(409, MatchFailure.alreadyStarted().status.value)
        assertEquals(409, MatchFailure.notStartable("At least 4 players required.").status.value)
        assertEquals(409, MatchFailure.notActive().status.value)
        assertEquals(409, MatchFailure.unavailable().status.value)
        assertEquals(403, MatchFailure.forbidden("no").status.value)
        assertEquals(null, MatchFailure.unavailable().retryAfterSeconds)
        // The engine's sentence is passed through, not paraphrased.
        assertEquals("At least 4 players required.", MatchFailure.notStartable("At least 4 players required.").message)
    }

    @Test
    fun `room capacity bounds are the engine's own numbers, not a copy`() {
        val policy = RoomPolicy()

        assertEquals(ValidationRules.MIN_PLAYERS, policy.minCapacity)
        assertEquals(ValidationRules.MAX_PLAYERS, policy.maxCapacity)
        // The migration states 4 and 20 because SQL cannot import a Kotlin constant; this is
        // the assertion that keeps the two honest if the engine ever moves them.
        assertEquals(4, ValidationRules.MIN_PLAYERS)
        assertEquals(20, ValidationRules.MAX_PLAYERS)
    }

    // --- the engine decides who may start ------------------------------------

    private fun seat(
        accountId: UUID = UUID.randomUUID(),
        playerId: UUID = accountId,
        ready: Boolean,
        nickname: String = "Detective",
    ) = RoomMemberView(
        accountId = accountId,
        playerId = playerId,
        nickname = nickname,
        avatarId = "detective",
        role = RoomRole.PLAYER,
        ready = ready,
        joinedAt = Instant.parse("2026-12-24T20:00:00Z"),
    )

    private fun table(count: Int, ready: Int = count): List<RoomMemberView> =
        List(count) { index -> seat(ready = index < ready, nickname = "Player $index") }

    @Test
    fun `the engine refuses a table that is too small, odd, or not ready`() {
        val tooSmall = EngineMatch.seat("ABC234", UUID.randomUUID().toString(), table(3))
        assertTrue(tooSmall.start().isFailure)
        assertTrue(tooSmall.start().exceptionOrNull()!!.message!!.contains("At least 4"), "minimum players")

        val odd = EngineMatch.seat("ABC234", UUID.randomUUID().toString(), table(5))
        assertTrue(odd.start().isFailure)
        assertTrue(odd.start().exceptionOrNull()!!.message!!.contains("even"), "even seats")

        val notReady = EngineMatch.seat("ABC234", UUID.randomUUID().toString(), table(4, ready = 3))
        assertTrue(notReady.start().isFailure)
        assertTrue(notReady.start().exceptionOrNull()!!.message!!.contains("ready"), "all ready")
    }

    @Test
    fun `four ready seats start, and only the joker can see joker material`() {
        val seats = table(4)
        val host = seats.first().accountId.toString()
        val match = EngineMatch.seat("ABC234", host, seats)

        assertTrue(match.start().isSuccess)

        val projections = seats.map { it.accountId.toString() to match.projection(it.accountId.toString()) }
        val jokers = projections.filter { (_, body) -> body["isJoker"] == true }
        assertEquals(1, jokers.size, "exactly one seat is the Joker")

        val (jokerId, jokerBody) = jokers.first()
        assertNotNull(jokerBody["jokerLetter"], "the Joker receives the commission")
        projections.filter { (id, _) -> id != jokerId }.forEach { (_, body) ->
            assertFalse(body.containsKey("jokerLetter"), "a detective's payload must not even name the field")
            assertFalse(body.containsKey("jokerCompleteDatabase"), "nor the answer key")
            assertEquals(false, body["isJoker"])
        }

        // Nobody but the Joker learns who the Joker is: the seats are all detectives on the wire.
        val roles = projections.flatMap { (_, body) ->
            val players = body["players"] as List<*>
            players.map { player -> (player as Map<*, *>)["role"] }
        }
        assertTrue(roles.all { it == "DETECTIVE" }, "roles stay hidden until the case ends: $roles")

        // And every projection is that player's own: a player id is never handed in.
        projections.forEach { (id, body) -> assertEquals(id, body["playerId"]) }
        assertNull(projections.first().second["winnerPlayerId"])
    }
}
