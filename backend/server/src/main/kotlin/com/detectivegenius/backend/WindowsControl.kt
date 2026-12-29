package com.detectivegenius.backend

import java.nio.channels.FileChannel
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.StandardOpenOption.CREATE
import java.nio.file.StandardOpenOption.WRITE

/** Local process control only. Nothing on the network can request a shutdown. */
internal class WindowsControl private constructor(
    private val directory: Path,
    private val channel: FileChannel,
) : AutoCloseable {
    private val stop = directory.resolve("stop")
    private val pid = directory.resolve("server.pid")

    fun awaitStop() {
        Files.writeString(pid, ProcessHandle.current().pid().toString())
        val originFile = directory.resolve("public-origin")
        while (!Files.exists(stop)) {
            if (publicOrigin == null && Files.isRegularFile(originFile)) {
                val value = runCatching { Files.readString(originFile).trim() }.getOrNull()
                if (value != null && value.matches(Regex("https://[a-zA-Z0-9.-]+"))) publicOrigin = value
            }
            Thread.sleep(300)
        }
    }

    override fun close() {
        try {
            Files.deleteIfExists(pid)
            Files.deleteIfExists(stop)
        } finally {
            channel.close()
        }
    }

    companion object {
        @Volatile var publicOrigin: String? = null
            private set

        fun acquire(directory: Path): WindowsControl {
            Files.createDirectories(directory)
            val channel = FileChannel.open(directory.resolve("server.lock"), CREATE, WRITE)
            try {
                check(channel.tryLock() != null) { "A server already owns this data directory" }
                Files.deleteIfExists(directory.resolve("stop"))
                Files.deleteIfExists(directory.resolve("public-origin"))
                publicOrigin = null
                return WindowsControl(directory, channel)
            } catch (failure: Exception) {
                channel.close()
                throw failure
            }
        }
    }
}
