package com.detectivegenius.verify

import com.detectivegenius.gameengine.tests.main as runEngineSuite

/**
 * Runs the canonical engine suite on Node.
 *
 * The assertions, the simulation and the expected numbers are the JVM suite's
 * own — nothing is reimplemented here. If the engine behaves differently under
 * Kotlin/JS, this fails the same way it would on the JVM.
 */
fun main() {
    println("[js] executing the engine suite on Kotlin/JS (Node)")
    runEngineSuite()
    println("[js] engine suite completed without throwing")
}
