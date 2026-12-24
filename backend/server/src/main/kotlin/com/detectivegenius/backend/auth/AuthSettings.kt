package com.detectivegenius.backend.auth

import java.time.Duration

/**
 * Lifetimes and abuse limits, as configuration rather than constants.
 *
 * The defaults are the ones this phase ships with: a 15-minute access token (short
 * enough that a leaked one is not a long-lived credential), a 30-day refresh token
 * that rotates on every use (so a stolen refresh token is a one-shot at best and a
 * detected event at worst), and limits low enough to make guest-creation farming and
 * refresh hammering visible.
 *
 * `refreshTtl` must exceed `accessTtl`: an access token that outlives its own session
 * would be a credential nothing can revoke.
 */
data class AuthSettings(
    val accessTtl: Duration = Duration.ofMinutes(15),
    val refreshTtl: Duration = Duration.ofDays(30),
    val guestPerHour: Int = 10,
    val refreshPerHour: Int = 60,
    val profileWritesPerMinute: Int = 20,
) {
    init {
        require(accessTtl > Duration.ZERO) { "accessTtl must be positive" }
        require(refreshTtl > accessTtl) { "refreshTtl must exceed accessTtl" }
        require(guestPerHour > 0) { "guestPerHour must be positive" }
        require(refreshPerHour > 0) { "refreshPerHour must be positive" }
        require(profileWritesPerMinute > 0) { "profileWritesPerMinute must be positive" }
    }
}
