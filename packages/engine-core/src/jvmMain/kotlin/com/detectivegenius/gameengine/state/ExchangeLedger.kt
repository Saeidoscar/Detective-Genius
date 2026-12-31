package com.detectivegenius.gameengine.state

// The same nine immutable rows are imported by the offline campaign.
private val limits by lazy {
    val text = requireNotNull(ExchangeLedger::class.java.getResourceAsStream("/exchange-limits.json"))
        .bufferedReader().use { it.readText() }
    Regex("[0-9]+").findAll(text).map { it.value.toInt() }.toList().chunked(4)
        .associate { it.first() to it.drop(1) }
}

/** Online-only rule. Each grant is one unordered pair of original holders, never a package selector. */
data class ExchangeLedger(
    val grants: List<Pair<String, String>> = emptyList(),
    val offers: List<Offer> = emptyList(),
) {
    data class Offer(
        val id: String, val from: String, val to: String, val round: String,
        val until: Long, val senderConnection: String, val recipientConnection: String,
    ) {
        fun live(roundName: String, now: Long, seats: Map<String, String>) =
            round == roundName && now < until &&
                seats[from] == senderConnection && seats[to] == recipientConnection
    }

    fun sources(viewer: String) = grants.mapNotNull { (a, b) ->
        when (viewer) { a -> b; b -> a; else -> null }
    }

    fun remaining(player: String, startingSeats: Int, round: String): Int {
        val index = (round.lastOrNull()?.digitToIntOrNull() ?: 0) - 1
        val limit = limits[startingSeats]?.getOrNull(index) ?: return 0
        return (limit - sources(player).size).coerceAtLeast(0)
    }

    /** The caller supplies one authenticated seat, server time and current eligible connections. */
    fun change(
        action: String, me: String, peer: String, id: String, round: String,
        now: Long, deadline: Long, seats: Map<String, String>, startingSeats: Int,
    ): ExchangeLedger? {
        if (me == peer || me !in seats || peer !in seats || now >= deadline ||
            id.isBlank() || peer in sources(me)) return null
        fun available(id: String) = remaining(id, startingSeats, round) > 0
        if ((action == "offer" || action == "accept") && (!available(me) || !available(peer))) return null
        val live = offers.filter { it.live(round, now, seats) }
        if (action == "offer") {
            if (live.any { (it.from == me && it.to == peer) || (it.from == peer && it.to == me) }) return null
            return copy(offers = live + Offer(id, me, peer, round, minOf(deadline, now + 60_000),
                seats.getValue(me), seats.getValue(peer)))
        }
        val offer = live.singleOrNull { it.id == id } ?: return null
        val closed = copy(offers = live - offer)
        if (action == "withdraw") return closed.takeIf { me == offer.from && peer == offer.to }
        if (me != offer.to || peer != offer.from) return null
        return when (action) {
            "decline" -> closed
            "accept" -> {
                val updated = closed.copy(grants = grants + (peer to me))
                updated.copy(offers = updated.offers.filter {
                    updated.remaining(it.from, startingSeats, round) > 0 &&
                        updated.remaining(it.to, startingSeats, round) > 0
                })
            }
            else -> null
        }
    }
}
