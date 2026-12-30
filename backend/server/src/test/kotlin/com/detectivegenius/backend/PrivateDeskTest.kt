package com.detectivegenius.backend

import com.detectivegenius.backend.realtime.ChatMessage
import com.detectivegenius.backend.realtime.MatchHub
import com.detectivegenius.backend.realtime.RealtimeFrames
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class PrivateDeskTest {
    @Test
    fun privateChannelsAreScopedToActiveSeats() {
        val hub = MatchHub()
        val match = UUID.randomUUID()
        fun seat(room: UUID = match) = hub.subscribe(
            MatchHub.Subscription(UUID.randomUUID(), room, UUID.randomUUID(), "ABC123", "Guest"),
        )
        val writer = seat()
        val reader = seat()
        val observer = seat()
        val outsider = seat(UUID.randomUUID())
        val letter = ChatMessage(writer.accountId.toString(), writer.nickname, "key", 1,
            reader.accountId.toString(), RealtimeFrames.LETTER)
        assertTrue(hub.chat(writer, letter))
        assertEquals(letter, reader.chats.tryReceive().getOrNull())
        assertEquals(letter, writer.chats.tryReceive().getOrNull())
        val offer = letter.copy(kind = RealtimeFrames.CALL)
        assertTrue(hub.chat(writer, offer))
        assertEquals(offer, reader.chats.tryReceive().getOrNull())
        assertTrue(writer.chats.tryReceive().isFailure)
        assertFalse(hub.chat(writer, letter.copy(recipientId = outsider.accountId.toString())))
        assertFalse(hub.chat(writer, letter.copy(recipientId = null)))
        assertFalse(hub.chat(observer, letter))
        hub.unsubscribe(writer)
        assertFalse(hub.chat(writer, letter))
        assertTrue(observer.chats.tryReceive().isFailure)
        assertTrue(outsider.chats.tryReceive().isFailure)
        assertTrue(reader.chats.tryReceive().isFailure)
    }
}
