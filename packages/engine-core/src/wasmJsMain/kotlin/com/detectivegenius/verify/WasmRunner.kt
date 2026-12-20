package com.detectivegenius.verify

import com.detectivegenius.gameengine.tests.main as runEngineSuite

/**
 * Runs the canonical engine suite on Kotlin/Wasm — the target chosen for the V2
 * client (D-1). Same suite, same expectations as the JVM run.
 */
fun main() {
    println("[wasm] executing the engine suite on Kotlin/Wasm (Node)")
    runEngineSuite()
    println("[wasm] engine suite completed without throwing")
}
