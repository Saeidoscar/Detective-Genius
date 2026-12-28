package com.detectivegenius.bridge

import com.detectivegenius.gameengine.rules.ValidationRules
import kotlin.js.ExperimentalJsExport
import kotlin.js.JsExport

/**
 * The rulebook, as the interface may read it.
 *
 * The client is not allowed to own a rule — `src/test/no-rules.test.ts` fails the
 * build if a formula appears there. That is the right constraint, but the rules
 * screen still has to *tell a player the numbers*: how many detectives the Joker
 * needs out at a four-seat table, at a six, at a twenty. Hard-coding that table in
 * TypeScript would be exactly the duplication the constraint exists to prevent,
 * silently drifting the first time a threshold changes.
 *
 * So the numbers come from here: the same `ValidationRules` functions the engine
 * enforces, exported to the page that explains them. The client prints what it is
 * given, at whatever seat counts this method hands back.
 */
@OptIn(ExperimentalJsExport::class)
@JsExport
class Rulebook {

    /** How many detectives the Joker must see out at a table of [playerCount]. */
    fun jokerTarget(playerCount: Int): Int = ValidationRules.calculateJokerTarget(playerCount)

    /** How many detectives naming him at once are thrown out together. */
    fun collectiveWave(playerCount: Int): Int =
        ValidationRules.calculateCollectiveWaveSize(playerCount)

    /**
     * The mistakes a detective may make at a table of [playerCount] before the next
     * one is fatal, and the ceiling once the Golden Envelope pays out. Printed, never
     * computed, by the rules screen: the guess economy is described in one place.
     */
    fun initialAllowance(playerCount: Int): Int =
        ValidationRules.calculateInitialAllowance(playerCount)

    fun maximumAllowance(playerCount: Int): Int =
        ValidationRules.calculateMaximumAllowance(playerCount)

    /** The flat reward for naming the Joker correctly, once per detective per match. */
    fun jokerReward(): Int = ValidationRules.JOKER_REWARD

    fun minPlayers(): Int = ValidationRules.MIN_PLAYERS

    fun maxPlayers(): Int = ValidationRules.MAX_PLAYERS

    /**
     * The seat counts a table may actually be dealt — every even size the engine
     * seats, from its own limits. Odd tables are refused by `startGame`, so a
     * rules screen that showed them would be teaching a game that cannot start.
     */
    fun seatCounts(): Array<Int> {
        val counts = mutableListOf<Int>()
        var seats = ValidationRules.MIN_PLAYERS
        while (seats <= ValidationRules.MAX_PLAYERS) {
            if (seats % 2 == 0) counts.add(seats)
            seats += 1
        }
        return counts.toTypedArray()
    }
}
