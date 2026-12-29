package com.detectivegenius.backend

import java.nio.file.Files
import java.nio.channels.OverlappingFileLockException
import kotlin.test.Test
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse

class WindowsControlTest {
    @Test fun exclusiveStopAndRestart() {
        val dir = Files.createTempDirectory("dg-control")
        try {
            WindowsControl.acquire(dir).use { first ->
                assertFailsWith<OverlappingFileLockException> { WindowsControl.acquire(dir) }
                Files.createFile(dir.resolve("stop"))
                first.awaitStop()
            }
            WindowsControl.acquire(dir).use {
                assertFalse(Files.exists(dir.resolve("stop")))
                assertFalse(Files.exists(dir.resolve("server.pid")))
            }
        } finally {
            dir.toFile().deleteRecursively()
        }
    }
}
