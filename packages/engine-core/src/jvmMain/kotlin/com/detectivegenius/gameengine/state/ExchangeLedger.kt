package com.detectivegenius.gameengine.state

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

    /** The caller supplies one authenticated seat, server time and current eligible connections. */
    fun change(
        action: String, me: String, peer: String, id: String, round: String,
        now: Long, deadline: Long, seats: Map<String, String>,
    ): ExchangeLedger? {
        if (me == peer || me !in seats || peer !in seats || now >= deadline ||
            id.isBlank() || peer in sources(me)) return null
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
            "accept" -> closed.copy(grants = grants + (peer to me))
            else -> null
        }
    }
}
