package com.detectivegenius.networking.server

import java.net.Inet4Address
import java.net.NetworkInterface
import java.util.concurrent.CountDownLatch
import kotlin.random.Random

/**
 * A host you can actually run.
 *
 * The authoritative host (`DetectiveHostServer`), its per-player projection
 * (`HostHttpGateway`) and the socket server (`EmbeddedHttpServer`) existed and
 * were tested — but only from inside a test process. Nothing on a laptop opened
 * the door, so a V2 client had nobody to join. This is that door, and it is the
 * same three objects the `host-http` suite drives: no second path, no test-only
 * behaviour.
 *
 * Usage:
 *   ./scripts/run-v2-host.sh                 # random pin, port 8099
 *   ./scripts/run-v2-host.sh --pin DG-1234 --port 8099
 *
 * It prints one machine-readable line when ready:
 *   DG_HOST_READY pin=DG-1234 port=8099 ip=192.168.1.20
 * which `scripts/run-v2-host.sh --wait` and the integration test both parse.
 */
object HostMain {
    private const val DEFAULT_PORT = 8099

    @JvmStatic
    fun main(args: Array<String>) {
        val options = parseArgs(args)
        if (options.showHelp) {
            println(usage())
            return
        }

        val pin = options.pin ?: randomPin()
        val host = DetectiveHostServer(roomPin = pin, hostPlayerId = options.hostPlayerId)
        host.start()

        val server = EmbeddedHttpServer(preferredPort = options.port)
        server.hostGateway = HostHttpGateway(host)
        val port = server.start(
            roomId = pin,
            name = options.roomName,
            password = pin,
            hostNick = options.hostNick,
            // The LAN address is only a hint the server prints; binding is 0.0.0.0.
            hostIpAddress = localAddress() ?: "127.0.0.1",
        )

        val latch = CountDownLatch(1)
        Runtime.getRuntime().addShutdownHook(
            Thread {
                server.stop()
                host.stop()
                latch.countDown()
            },
        )

        println("Detective Genius host")
        println("  join address : ${localAddress() ?: "127.0.0.1"}")
        println("  port         : $port")
        println("  room pin     : $pin")
        println("  players      : 4 to 20 (even counts)")
        println("DG_HOST_READY pin=$pin port=$port ip=${localAddress() ?: "127.0.0.1"}")
        println("Press Ctrl-C to close the room.")

        // Stay alive: the socket threads are daemons of this process.
        latch.await()
    }

    internal data class Options(
        val port: Int = DEFAULT_PORT,
        val pin: String? = null,
        val hostPlayerId: String = "p_host",
        val hostNick: String = "Host",
        val roomName: String = "Detective Genius",
        val showHelp: Boolean = false,
    )

    /**
     * Hand-rolled so the host needs no argument-parsing dependency. Unknown
     * arguments are a refusal, not a shrug: a typo that silently hosts on the
     * wrong port is worse than a message.
     */
    internal fun parseArgs(args: Array<String>): Options {
        var options = Options()
        var index = 0
        while (index < args.size) {
            val argument = args[index]
            when {
                argument == "--help" || argument == "-h" -> options = options.copy(showHelp = true)
                argument == "--pin" -> {
                    val value = args.getOrNull(index + 1) ?: throw IllegalArgumentException("--pin needs a value")
                    options = options.copy(pin = value)
                    index += 1
                }
                argument == "--port" -> {
                    val value = args.getOrNull(index + 1) ?: throw IllegalArgumentException("--port needs a value")
                    val parsed = value.toIntOrNull() ?: throw IllegalArgumentException("--port must be a number")
                    require(parsed in 0..65535) { "--port must be between 0 and 65535" }
                    options = options.copy(port = parsed)
                    index += 1
                }
                argument == "--nick" -> {
                    val value = args.getOrNull(index + 1) ?: throw IllegalArgumentException("--nick needs a value")
                    options = options.copy(hostNick = value)
                    index += 1
                }
                argument == "--room" -> {
                    val value = args.getOrNull(index + 1) ?: throw IllegalArgumentException("--room needs a value")
                    options = options.copy(roomName = value)
                    index += 1
                }
                else -> throw IllegalArgumentException("unknown argument: $argument")
            }
            index += 1
        }
        return options
    }

    private fun usage(): String = """
        Detective Genius host

          --pin   DG-1234   room pin guests type (default: random)
          --port  8099      TCP port (default: $DEFAULT_PORT, 0 picks a free one)
          --nick  Host      host's display name
          --room  NAME      room name shown in the lobby
          --help            this text
    """.trimIndent()

    /** `DG-` + four digits, the shape V1 shows on its host screen. */
    internal fun randomPin(): String = "DG-" + (1000 + Random.nextInt(9000))

    /**
     * The first non-loopback IPv4 address, which is the one a guest on the same
     * Wi-Fi can reach. Absent (a machine with no network) it returns null and the
     * caller prints loopback — a host with no LAN is honest about it.
     */
    internal fun localAddress(): String? =
        NetworkInterface.getNetworkInterfaces()
            ?.toList()
            ?.filter { it.isUp && !it.isLoopback }
            ?.flatMap { it.inetAddresses.toList() }
            ?.filterIsInstance<Inet4Address>()
            ?.firstOrNull()
            ?.hostAddress
}
