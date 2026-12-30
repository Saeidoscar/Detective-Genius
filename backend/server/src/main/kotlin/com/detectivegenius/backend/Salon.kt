package com.detectivegenius.backend

import com.detectivegenius.backend.room.RoomFailure
import com.detectivegenius.backend.room.RoomStatus
import com.detectivegenius.backend.room.RoomSurface
import com.detectivegenius.backend.room.RoomView
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.post
import kotlinx.serialization.json.*
import java.util.UUID

/** Ephemeral, per-process waiting room. No lobby traffic enters a match snapshot or replay. */
internal fun Route.salonRoutes(surface: RoomSurface) {
    val salon = Salon()
    post("/api/v1/rooms/{code}/salon") {
        val caller = call.requireSession(surface.auth) ?: return@post
        val body = call.receiveOrNull<JsonObject>()
            ?: return@post call.fail(HttpStatusCode.BadRequest, "INVALID_BODY", "Invalid lobby request.")
        call.handleFailures {
            val view = surface.service.view(caller, call.parameters["code"].orEmpty())
            call.respond(salon.exchange(view, caller.account.id, body))
        }
    }
}

internal class Salon {
    private data class Event(val from: UUID, val to: UUID, val text: String, val at: Long)
    private class Table(var touched: Long) {
        val seats = mutableMapOf<UUID, Int>()
        val letters = ArrayDeque<Event>()
        val signals = ArrayDeque<Event>()
        val last = mutableMapOf<Pair<UUID, String>, Long>()
    }
    private val rooms = LinkedHashMap<UUID, Table>(16, .75f, true)

    @Synchronized
    fun exchange(view: RoomView, me: UUID, body: JsonObject): JsonObject {
        val room = view.room
        val present = view.members.map { it.accountId }
        if (room.status != RoomStatus.WAITING || me !in present) throw RoomFailure.notFound()
        val now = System.currentTimeMillis()
        rooms.entries.removeIf { now - it.value.touched > 600_000 }
        val table = rooms.getOrPut(room.id) { Table(now) }
        if (rooms.size > 256) rooms.remove(rooms.keys.first())
        table.touched = now
        val seats = table.seats
        seats.keys.retainAll(present.toSet())
        table.last.keys.removeIf { it.first !in present }
        for (id in present) if (id !in seats) {
            seats[id] = (1..room.capacity).first { it !in seats.values }
        }
        fun Event.stale(age: Long) = from !in present || to !in present || now - at > age
        table.signals.removeAll { it.stale(35_000) }
        table.letters.removeAll { it.stale(600_000) }
        fun value(key: String) = (body[key] as? JsonPrimitive)?.contentOrNull.orEmpty()
        val kind = value("kind")
        if (kind != "poll") {
            if (kind !in setOf("seat", "letter", "call")) throw RoomFailure.invalid("Unknown action.")
            val key = me to kind
            val delay = if (kind == "call") 50 else 250
            if (now - (table.last[key] ?: 0L) < delay) throw RoomFailure.invalid("Try again shortly.")
            table.last[key] = now
            if (kind == "seat") {
                val n = value("seat").toIntOrNull() ?: throw RoomFailure.invalid("Invalid seat.")
                if (n !in 1..room.capacity || n in seats.values) throw RoomFailure.invalid("Seat unavailable.")
                seats[me] = n
            } else {
                val to = present.find { it != me && it.toString() == value("to") } ?: throw RoomFailure.notFound()
                val text = value("text").trim()
                val voice = kind == "call"
                if (text.isEmpty() || text.length > (if (voice) 8192 else 200)) throw RoomFailure.invalid("Invalid message.")
                val queue = if (voice) table.signals else table.letters
                if (queue.size >= 100) queue.removeFirst()
                queue.addLast(Event(me, to, text, now))
            }
        }
        fun Event.json() = buildJsonObject {
            put("from", from.toString())
            put("to", to.toString())
            put("text", text)
        }
        return buildJsonObject {
            put("seats", buildJsonObject { seats.forEach { (id, n) -> put(id.toString(), n) } })
            put("letters", buildJsonArray {
                table.letters.filter { it.to == me || it.from == me }.forEach { add(it.json()) }
            })
            put("signals", buildJsonArray {
                if (kind == "poll") {
                    table.signals.filter { it.to == me }.forEach { add(it.json()) }
                    table.signals.removeAll { it.to == me }
                }
            })
        }
    }
}
