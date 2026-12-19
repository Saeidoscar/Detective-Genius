/*
 * THROWAWAY PROTOTYPE (M4) — not shipped.
 *
 * Starts the real EmbeddedHttpServer outside Android so a browser can be
 * pointed at it. This exists to answer one question with evidence:
 * can a browser page talk to a LAN host running this server?
 */
import com.detectivegenius.networking.server.EmbeddedHttpServer
import kotlin.system.exitProcess

fun main(args: Array<String>) {
    val port = args.getOrNull(0)?.toIntOrNull() ?: 8099
    val server = EmbeddedHttpServer(preferredPort = port)
    val actual = server.start(
        roomId = "DG-PROTO",
        initialRoomStateJson = """{"phase":"lobby","players":[]}"""
    )
    println("PROTOTYPE_HOST_LISTENING port=$actual")
    println("PROTOTYPE_HOST_PID=${ProcessHandle.current().pid()}")
    Runtime.getRuntime().addShutdownHook(Thread { server.stop() })
    Thread.currentThread().join()
}
