package com.detectivegenius.backend

import com.detectivegenius.gameengine.state.ExchangeLedger
import kotlin.test.*

class ExchangeTest {
    private val peers = mapOf("a" to "1", "b" to "2", "c" to "3")
    private fun ExchangeLedger.act(action: String, me: String, other: String,
        id: String = "case:1", time: Long = 1, round: String = "R1",
        seats: Map<String, String> = peers) =
        change(action, me, other, id, round, time, 100000L, seats, 4)

    @Test fun cumulativeCapsAndCompetingAccepts() {
        for (n in 4..20 step 2) for (r in 1..3) {
            assertEquals(minOf(n-1, (n*(40+r*10)+99)/100), ExchangeLedger().remaining("a",n,"ROUND_$r"))
        }
        val all = peers + ("d" to "4")
        val book = ExchangeLedger(listOf("b" to "a"))
            .act("offer","c","a","c",seats=all)!!
            .act("offer","d","a","d",seats=all)!!
            .act("accept","a","c","c",seats=all)!!
        assertNull(book.act("accept","a","d","d",seats=all))
        assertNull(book.act("offer","d","a","more",seats=all))
        assertEquals(0,book.remaining("a",4,"ROUND_1"))
        assertEquals(1,book.remaining("c",4,"ROUND_1"))
        assertEquals(1,book.remaining("a",4,"ROUND_2"))
    }

    @Test fun onlyRecipientCanCommit() {
        val empty = ExchangeLedger()
        assertNull(empty.act("offer", "a", "a"))
        assertNull(empty.act("offer", "a", "x"))
        val offer = empty.act("offer", "a", "b")!!
        assertTrue(offer.grants.isEmpty())
        assertNull(offer.act("accept", "a", "b"))
        assertNull(offer.act("accept", "c", "a"))
        assertNull(offer.act("accept", "b", "a", "fake"))
        assertNull(offer.act("offer", "b", "a"))
        val done = offer.act("accept", "b", "a")!!
        assertEquals(listOf("b"), done.sources("a"))
        assertEquals(listOf("a"), done.sources("b"))
        assertTrue(done.sources("c").isEmpty())
        assertNull(done.act("accept", "b", "a"))
        assertNull(done.act("withdraw", "a", "b"))
        assertNull(done.act("offer", "a", "b", "case:2"))
        val next = done.act("offer", "b", "c", "case:3")!!.act("accept", "c", "b", "case:3")!!
        assertEquals(listOf("b"), next.sources("c"))
    }

    @Test fun staleOrCancelledConsentCannotBeUsed() {
        val offer = ExchangeLedger().act("offer", "a", "b")!!
        assertNull(offer.act("accept", "b", "a", time = 60001))
        assertNull(offer.act("accept", "b", "a", round = "R2"))
        assertNull(offer.act("accept", "b", "a", seats = peers - "a"))
        assertNull(offer.act("accept", "b", "a", seats = peers + ("b" to "new")))
        assertNull(offer.act("withdraw", "b", "a"))
        assertNull(offer.act("decline", "a", "b"))
        for (closed in listOf(offer.act("withdraw", "a", "b"), offer.act("decline", "b", "a"))) {
            assertNull(closed!!.act("accept", "b", "a"))
            assertTrue(closed.grants.isEmpty())
        }
    }
}
