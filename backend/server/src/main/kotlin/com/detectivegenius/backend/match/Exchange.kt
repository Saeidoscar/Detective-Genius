package com.detectivegenius.backend.match

import com.detectivegenius.core.model.GamePhase
import com.detectivegenius.gameengine.state.ExchangeLedger
import com.detectivegenius.gameengine.state.GameSessionSnapshot
import kotlinx.serialization.json.*
import java.util.UUID

private fun GameSessionSnapshot.eligible(connections: Map<String, String>): Map<String, String> {
    if (phase != GamePhase.INVESTIGATION || roundState?.isResolved != false) return emptyMap()
    return connections.filterKeys { id ->
        players.any { it.id == id && !it.isEliminated } &&
            packages.count { id in it.recipientIds } == 1
    }
}

internal fun EngineMatch.exchange(
    intent: MatchIntent, matchId: UUID, player: String, version: Long, now: Long,
    connections: Map<String, String>,
): ExchangeLedger {
    fun refuse(): Nothing = throw MatchFailure.invalidIntent("Exchange unavailable.")
    val state = snapshot()
    val round = state.roundState ?: refuse()
    if (intent.exchangeMatch != matchId.toString() || intent.expectedVersion != version) refuse()
    val action = intent.action ?: refuse()
    val id = if (action == "offer") "$matchId:$version" else intent.exchangeId ?: refuse()
    return exchanges.change(action, player, intent.targetPlayerId ?: refuse(), id, state.currentRound.name,
        now, round.deadlineEpochMillis, state.eligible(connections), round.originalPlayerCount) ?: refuse()
}

internal fun allowedHand(value: String?) = value?.takeIf {
    it in setOf("sig-roman", "sig-calligraphic", "sig-typewriter", "sig-poster")
}

internal fun EngineMatch.privateView(
    player: String, matchId: UUID, now: Long, connections: Map<String, String>,
): Map<String, Any?> {
    val base = projection(player)
    if (engine.phase != GamePhase.INVESTIGATION) return base
    val state = snapshot()
    val seats = state.eligible(connections)
    val book = exchanges
    val offers = book.offers.filter {
        (it.from == player || it.to == player) && it.live(state.currentRound.name, now, seats)
    }.map {
        mapOf("id" to it.id, "peer" to if (it.from == player) it.to else it.from,
            "incoming" to (it.to == player), "remainingMs" to (it.until - now))
    }
    // Read only the original anonymous DTO. Never serialize another player's view, role or notebook.
    val files = book.sources(player).mapNotNull { peer ->
        val original = engine.createClientView(peer).receivedPackages.singleOrNull() ?: return@mapNotNull null
        mapOf("peer" to peer, "questions" to original.questions, "answers" to original.answers)
    }
    // Publish no seat-to-style directory. Only key styles by already visible dossier IDs.
    val visible = state.packages.map { pkg ->
        val key = when {
            player in pkg.recipientIds || state.jokerPlayerId == player ||
                state.publiclyRevealedPackages.any { it.packageId == pkg.id } -> pkg.id
            else -> null
        }
        val ink = listOf(hands["q:${pkg.authorId}"], hands["a:${pkg.answererId}"])
        buildList {
            if (key != null) add(key to ink)
            for (peer in book.sources(player)) if (peer in pkg.recipientIds) add("shared:$peer" to ink)
        }
    }.flatten().toMap()
    return base + ("hands" to visible) + ("exchange" to mapOf("match" to matchId.toString(), "remaining" to book.remaining(player, state.originalPlayerCount, state.currentRound.name), "offers" to offers, "files" to files))
}

// Persist only mutual rights. Socket-bound offers intentionally die on restart.
internal fun ExchangeLedger.seal(envelope: JsonObject, hands: Map<String, String>): JsonObject {
    if (grants.isEmpty() && hands.isEmpty()) return envelope
    val body = JsonObject(envelope + ("hands" to JsonObject(hands.mapValues { JsonPrimitive(it.value) })) + ("exchangeGrants" to JsonArray(grants.map { (a, b) ->
        JsonArray(listOf(JsonPrimitive(a), JsonPrimitive(b)))
    })))
    return JsonObject(body + ("checksum" to JsonPrimitive(SnapshotCodec.checksumOf(body))))
}

internal fun JsonObject.restoreExchanges(state: GameSessionSnapshot): ExchangeLedger {
    val seats = state.players.map { it.id }.toSet()
    val rows = this["exchangeGrants"]?.jsonArray ?: return ExchangeLedger()
    val pairs = rows.map {
        val pair = it.jsonArray
        require(pair.size == 2)
        val a = pair[0].jsonPrimitive.content
        val b = pair[1].jsonPrimitive.content
        require(a != b && a in seats && b in seats)
        a to b
    }
    require(pairs.distinctBy { setOf(it.first, it.second) }.size == pairs.size)
    return ExchangeLedger(pairs)
}
