package com.detectivegenius.backend.room

import java.time.Duration
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * The room rules that need no database: what a code is, what a typed code becomes, and
 * which lifecycle moves exist. These run everywhere, including on a laptop.
 */
class RoomCodesTest {

    @Test
    fun `a code is six characters from an alphabet with no look-alikes`() {
        repeat(200) {
            val code = RoomCodes.generate()

            assertEquals(RoomCodes.LENGTH, code.length)
            assertTrue(code.all { symbol -> symbol in RoomCodes.ALPHABET }, code)
        }

        // The pairs a player confuses when reading one screen and typing into another.
        listOf('I', 'L', 'O', 'U', '0', '1').forEach { symbol ->
            assertFalse(symbol in RoomCodes.ALPHABET, "$symbol should not be in the alphabet")
        }
    }

    @Test
    fun `codes do not repeat in any realistic run`() {
        val codes = buildSet { repeat(2_000) { add(RoomCodes.generate()) } }

        // 729 million combinations; a duplicate in 2 000 draws would mean the generator is
        // broken, not unlucky.
        assertEquals(2_000, codes.size)
    }

    @Test
    fun `what a player typed is forgiven in case and separators, never in look-alikes`() {
        assertEquals("ABCDEF", RoomCodes.normalize("abcdef"))
        assertEquals("ABCDEF", RoomCodes.normalize("  abc-def  "))
        assertEquals("ABCDEF", RoomCodes.normalize("ABC DEF"))
        assertEquals("ABCDEF", RoomCodes.normalize("a b c d e f"))

        // Not silently "corrected": O is not 0, and pretending otherwise would make two
        // different inputs mean the same room.
        assertNull(RoomCodes.normalize("ABCDEO"))
        assertNull(RoomCodes.normalize("ABC0EF"))
        assertNull(RoomCodes.normalize("ABCDE"))
        assertNull(RoomCodes.normalize("ABCDEFG"))
        assertNull(RoomCodes.normalize(""))
        assertNull(RoomCodes.normalize("ABCDE!"))
        assertNull(RoomCodes.normalize("абвгде"))
    }

    @Test
    fun `generated codes always normalise to themselves`() {
        repeat(100) {
            val code = RoomCodes.generate()
            assertEquals(code, RoomCodes.normalize(code))
            // Which is what the schema's CHECK constraint also requires.
            assertTrue(Regex("^[A-Z2-9]{6}$").matches(code), code)
        }
    }

    // --- lifecycle -----------------------------------------------------------

    @Test
    fun `the lifecycle allows exactly the moves the plan draws`() {
        assertTrue(RoomStatus.WAITING.canMoveTo(RoomStatus.IN_PROGRESS))
        assertTrue(RoomStatus.WAITING.canMoveTo(RoomStatus.CANCELLED))
        assertTrue(RoomStatus.WAITING.canMoveTo(RoomStatus.EXPIRED))
        assertTrue(RoomStatus.IN_PROGRESS.canMoveTo(RoomStatus.FINISHED))
        assertTrue(RoomStatus.IN_PROGRESS.canMoveTo(RoomStatus.RECOVERY_REQUIRED))
        assertTrue(RoomStatus.RECOVERY_REQUIRED.canMoveTo(RoomStatus.IN_PROGRESS))
        assertTrue(RoomStatus.RECOVERY_REQUIRED.canMoveTo(RoomStatus.FINISHED))

        // And nothing else: no resurrection, no skipping the match.
        assertFalse(RoomStatus.FINISHED.canMoveTo(RoomStatus.WAITING))
        assertFalse(RoomStatus.CANCELLED.canMoveTo(RoomStatus.WAITING))
        assertFalse(RoomStatus.EXPIRED.canMoveTo(RoomStatus.WAITING))
        assertFalse(RoomStatus.WAITING.canMoveTo(RoomStatus.FINISHED))
        assertFalse(RoomStatus.IN_PROGRESS.canMoveTo(RoomStatus.EXPIRED))
    }

    @Test
    fun `only waiting, in progress and recovery count as active`() {
        assertTrue(RoomStatus.WAITING.active)
        assertTrue(RoomStatus.IN_PROGRESS.active)
        assertTrue(RoomStatus.RECOVERY_REQUIRED.active)
        assertFalse(RoomStatus.FINISHED.active)
        assertFalse(RoomStatus.EXPIRED.active)
        assertFalse(RoomStatus.CANCELLED.active)
    }

    @Test
    fun `status and visibility parse from their stored names and nothing else`() {
        assertEquals(RoomStatus.WAITING, RoomStatus.of("WAITING"))
        assertNull(RoomStatus.of("waiting"))
        assertNull(RoomStatus.of("CREATED"))
        assertEquals(RoomVisibility.CODE, RoomVisibility.of("CODE"))
        assertNull(RoomVisibility.of("SECRET"))
        // ONL-3: the schema and the enum agree that a room is not publishable. A lobby would add the
        // value back to both at once, not to one of them.
        assertNull(RoomVisibility.of("PUBLIC"))
    }

    // --- policy --------------------------------------------------------------

    @Test
    fun `capacity is bounded by the engine's own player limits`() {
        val policy = RoomPolicy()

        assertEquals(4, policy.minCapacity)
        assertEquals(20, policy.maxCapacity)
        assertEquals(6, policy.defaultCapacity)
        assertNull(policy.capacityProblem(4))
        assertNull(policy.capacityProblem(20))
        assertNotNull(policy.capacityProblem(3))
        assertNotNull(policy.capacityProblem(21))
    }

    @Test
    fun `a policy that contradicts itself cannot be constructed`() {
        assertFailsWith<IllegalArgumentException> { RoomPolicy(defaultCapacity = 3) }
        assertFailsWith<IllegalArgumentException> { RoomPolicy(ttl = Duration.ZERO) }
        assertFailsWith<IllegalArgumentException> { RoomPolicy(minCapacity = 10, maxCapacity = 5) }
        assertFailsWith<IllegalArgumentException> { RoomPolicy(joinPerMinute = 0) }
    }

    @Test
    fun `refusals carry the status a client needs`() {
        assertEquals(404, RoomFailure.notFound().status.value)
        assertEquals(400, RoomFailure.invalidCode().status.value)
        assertEquals(409, RoomFailure.full().status.value)
        assertEquals(409, RoomFailure.notActive().status.value)
        assertEquals(403, RoomFailure.forbidden("no").status.value)
        assertEquals(429, RoomFailure.rateLimited(30).status.value)
        assertEquals(30L, RoomFailure.rateLimited(30).retryAfterSeconds)
        // A refusal never repeats what the caller sent.
        assertFalse(RoomFailure.invalidCode().message.contains("ABC"))
    }
}
