package com.detectivegenius.networking.server

import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.security.MessageDigest
import java.security.SecureRandom
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.net.URLDecoder
import java.util.Base64
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ConcurrentLinkedQueue
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicReference

/**
 * Production-grade, zero-dependency embedded HTTP REST & UDP Beacon server for
 * offline Wi-Fi and Hotspot multiplayer networking in Detective Genius.
 * Binds strictly to 0.0.0.0 and handles multi-interface broadcast beaconing,
 * client joins, heartbeat polling, password authentication, and authoritative state synchronization.
 */
class EmbeddedHttpServer(
    private val preferredPort: Int = 8080
) {
    companion object {
        const val MAX_PAYLOAD_BYTES = 1024 * 1024 // 1 MB payload protection
        /** How much of an over-sized body we still read, so the client sees our 413. */
        const val MAX_DRAIN_BYTES = 4 * 1024 * 1024
        const val MAX_PENDING_QUEUE = 200
        const val MAX_SESSIONS = 19

        /**
         * A client-chosen player id is opaque to this server, but it is echoed
         * back inside a JSON response, so it must not be able to smuggle JSON
         * into one. Anything that fails this pattern is replaced by an assigned
         * id rather than rejected: V1 (frozen) sends ids of its own invention
         * and must keep working.
         */
        private val PLAYER_ID_PATTERN = Regex("^[A-Za-z0-9_-]{1,64}$")
        private val SESSION_TOKEN_PATTERN = Regex("^[A-Za-z0-9_-]{40,64}$")
    }

    private var serverSocket: ServerSocket? = null
    private var beaconSocket: DatagramSocket? = null
    private val isRunning = AtomicBoolean(false)
    private val threadPool = Executors.newCachedThreadPool()

    var activePort: Int = preferredPort
        private set

    /**
     * The V2 front door, when this server is hosting a real match.
     *
     * Null keeps this server exactly what V1 ships: a state relay. Setting it
     * adds the api/v2 endpoints and leaves every V1 route untouched, so the frozen V1
     * bundle keeps working while V2 gets an authoritative host.
     */
    var hostGateway: HostHttpGateway? = null

    var currentRoomId: String = "DG-1842"
    var roomName: String = "اتاق کارآگاهان"
    var roomPassword: String = ""
    var hostNickname: String = "کارآگاه (میزبان)"
    var hostIp: String = "192.168.43.1"

    private val roomStateRef = AtomicReference<String>("{}")

    /**
     * What a guest is allowed to see (register item HOST-01).
     *
     * The host's full state contains things a guest must never receive — above
     * all `jokerPlayerId`, which V1's guest bundle uses to reason about the game
     * and which consequently tells every player who the Joker is.
     *
     * A host may publish a projection here (`POST /api/sync/public`). Until it
     * has, guest endpoints return an empty, fail-closed state. Once it exists,
     * only that projection is served and the private state is never a fallback.
     */
    private val publicStateRef = AtomicReference<String?>(null)
    private val pendingJoins = ConcurrentLinkedQueue<String>() // Raw JSON strings
    private val pendingActions = ConcurrentLinkedQueue<String>() // Raw JSON strings
    private val connectedPlayers = ConcurrentHashMap<String, Long>() // playerId -> lastSeen
    private val playerSessions = ConcurrentHashMap<String, String>() // playerId -> bearer token

    fun start(
        roomId: String,
        name: String = "اتاق کارآگاهان",
        password: String = "",
        hostNick: String = "کارآگاه (میزبان)",
        hostIpAddress: String = "192.168.43.1",
        initialRoomStateJson: String = "{}"
    ): Int {
        currentRoomId = roomId
        roomName = if (name.isNotBlank()) name.trim() else "اتاق کارآگاهان"
        roomPassword = password.trim()
        hostNickname = if (hostNick.isNotBlank()) hostNick.trim() else "کارآگاه (میزبان)"
        hostIp = if (hostIpAddress.isNotBlank()) hostIpAddress.trim() else "192.168.43.1"
        roomStateRef.set(initialRoomStateJson)
        publicStateRef.set(null)

        if (isRunning.get() && serverSocket?.isClosed == false) {
            return activePort
        }

        stop()

        pendingJoins.clear()
        pendingActions.clear()
        connectedPlayers.clear()
        playerSessions.clear()

        // Try preferred port, fallback to alternatives if busy
        val candidatePorts = listOf(preferredPort, 8081, 8888, 9090, 0)
        var boundSocket: ServerSocket? = null

        for (p in candidatePorts) {
            try {
                boundSocket = ServerSocket(p, 50, InetAddress.getByName("0.0.0.0"))
                activePort = boundSocket.localPort
                break
            } catch (_: Throwable) {
                // Try next candidate
            }
        }

        if (boundSocket == null) {
            throw IllegalStateException("Failed to bind EmbeddedHttpServer on any port.")
        }

        serverSocket = boundSocket
        isRunning.set(true)

        // 1. TCP Server Thread
        threadPool.execute {
            while (isRunning.get() && !boundSocket.isClosed) {
                try {
                    val client = boundSocket.accept()
                    threadPool.execute {
                        handleClient(client)
                    }
                } catch (_: Throwable) {
                    break
                }
            }
        }

        // 2. Multi-Interface UDP Radar Broadcast Beacon Thread (Every 1.0s)
        threadPool.execute {
            var bSocket: DatagramSocket? = null
            try {
                bSocket = DatagramSocket()
                bSocket.broadcast = true
                beaconSocket = bSocket

                while (isRunning.get()) {
                    try {
                        val playerCount = getConnectedPlayerCount()
                        val hasPw = roomPassword.isNotEmpty()
                        val safeName = roomName.replace("\"", "\\\"")
                        val safeNick = hostNickname.replace("\"", "\\\"")
                        val payload = """{"type":"DG_ROOM_BEACON","status":"ok","roomId":"$currentRoomId","roomName":"$safeName","hostNickname":"$safeNick","hostIp":"$hostIp","port":$activePort,"hasPassword":$hasPw,"playerCount":$playerCount,"timestamp":${System.currentTimeMillis()}}"""
                        val bytes = payload.toByteArray(Charsets.UTF_8)

                        // A. Global IPv4 broadcast
                        try {
                            val globalPkt = DatagramPacket(bytes, bytes.size, InetAddress.getByName("255.255.255.255"), 8889)
                            bSocket.send(globalPkt)
                        } catch (_: Throwable) {}

                        // B. Dedicated Hotspot broadcast
                        try {
                            val hotspotPkt = DatagramPacket(bytes, bytes.size, InetAddress.getByName("192.168.43.255"), 8889)
                            bSocket.send(hotspotPkt)
                        } catch (_: Throwable) {}

                        // C. Every local network interface's calculated subnet broadcast
                        try {
                            val ifaces = NetworkInterface.getNetworkInterfaces()
                            while (ifaces.hasMoreElements()) {
                                val iface = ifaces.nextElement()
                                if (iface.isLoopback || !iface.isUp) continue
                                for (addr in iface.interfaceAddresses) {
                                    val bcast = addr.broadcast
                                    if (bcast != null) {
                                        try {
                                            val ifacePkt = DatagramPacket(bytes, bytes.size, bcast, 8889)
                                            bSocket.send(ifacePkt)
                                        } catch (_: Throwable) {}
                                    }
                                }
                            }
                        } catch (_: Throwable) {}

                        // D. Standard Multicast group
                        try {
                            val mcastPkt = DatagramPacket(bytes, bytes.size, InetAddress.getByName("239.255.255.250"), 8889)
                            bSocket.send(mcastPkt)
                        } catch (_: Throwable) {}

                    } catch (_: Throwable) {}

                    try {
                        Thread.sleep(1000)
                    } catch (_: InterruptedException) {
                        break
                    }
                }
            } catch (_: Throwable) {
            } finally {
                try { bSocket?.close() } catch (_: Throwable) {}
                beaconSocket = null
            }
        }

        return activePort
    }

    // Overload for backward compatibility
    fun start(
        roomId: String,
        name: String = "اتاق کارآگاهان",
        password: String = "",
        hostNick: String = "کارآگاه (میزبان)",
        initialRoomStateJson: String = "{}"
    ): Int {
        return start(roomId, name, password, hostNick, "192.168.43.1", initialRoomStateJson)
    }

    fun stop() {
        isRunning.set(false)
        try {
            serverSocket?.close()
        } catch (_: Throwable) {}
        serverSocket = null

        try {
            beaconSocket?.close()
        } catch (_: Throwable) {}
        beaconSocket = null
    }

    fun isServerRunning(): Boolean = isRunning.get() && serverSocket?.isClosed == false

    fun updateRoomState(stateJson: String) {
        roomStateRef.set(stateJson)
    }

    fun getRoomState(): String {
        return roomStateRef.get()
    }

    /**
     * Publishes the guest-visible projection. See [publicStateRef]: from the first
     * call on, guests see this and nothing else.
     */
    fun publishPublicState(stateJson: String) {
        publicStateRef.set(stateJson)
    }

    /** True once the host has published a projection (guests no longer see the full state). */
    fun hasPublicState(): Boolean = publicStateRef.get() != null

    /** The state a guest receives: projection only; no private-state fallback. */
    fun getGuestState(): String = guestState()

    private fun guestState(): String = publicStateRef.get() ?: "{}"

    fun drainPendingJoins(): String {
        val list = mutableListOf<String>()
        while (true) {
            val item = pendingJoins.poll() ?: break
            list.add(item)
        }
        return "[" + list.joinToString(",") + "]"
    }

    fun drainPendingActions(): String {
        val list = mutableListOf<String>()
        while (true) {
            val item = pendingActions.poll() ?: break
            list.add(item)
        }
        return "[" + list.joinToString(",") + "]"
    }

    private fun getConnectedPlayerCount(): Int {
        return try {
            val state = roomStateRef.get()
            val matches = Regex("\"nickname\"\\s*:").findAll(state).count()
            if (matches > 0) matches else 1
        } catch (_: Throwable) { 1 }
    }

    private fun normalizePin(pin: String): String {
        return pin.replace("DG-", "", ignoreCase = true)
            .replace("dg-", "")
            .trim()
            .lowercase()
    }

    private fun extractJsonField(json: String, field: String): String {
        val regex = Regex("\"$field\"\\s*:\\s*\"([^\"]*)\"")
        return regex.find(json)?.groupValues?.get(1) ?: ""
    }

    private fun generatePlayerId(): String {
        var id: String
        do {
            id = "p_${UUID.randomUUID()}"
        } while (playerSessions.containsKey(id))
        return id
    }

    private fun generateSessionToken(): String {
        val bytes = ByteArray(32)
        SecureRandom().nextBytes(bytes)
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes)
    }

    private fun isValidSession(playerId: String?, token: String): Boolean {
        if (playerId.isNullOrBlank() || !SESSION_TOKEN_PATTERN.matches(token)) return false
        val expected = playerSessions[playerId] ?: return false
        if (!MessageDigest.isEqual(expected.toByteArray(Charsets.UTF_8), token.toByteArray(Charsets.UTF_8))) return false
        return true
    }

    private fun isAllowedOrigin(origin: String): Boolean =
        origin in setOf(
            "http://localhost",
            "http://localhost:3000",
            "http://localhost:5173",
            "http://127.0.0.1",
            "http://127.0.0.1:3000",
        )

    /** One CRLF-terminated header line, as bytes. Null only at end of stream. */
    private fun readHttpLine(input: InputStream): ByteArray? {
        val out = ByteArrayOutputStream(96)
        while (true) {
            val b = input.read()
            if (b == -1) return if (out.size() == 0) null else out.toByteArray()
            if (b == '\n'.code) return out.toByteArray()
            if (b != '\r'.code) out.write(b)
        }
    }

    /** Reads and discards up to [limit] bytes of a body we are refusing. */
    private fun drainBody(socket: Socket, input: InputStream, limit: Int) {
        val scratch = ByteArray(8 * 1024)
        var remaining = minOf(limit, MAX_DRAIN_BYTES)
        try {
            socket.soTimeout = 2000
            while (remaining > 0) {
                val read = input.read(scratch, 0, minOf(scratch.size, remaining))
                if (read == -1) break
                remaining -= read
            }
        } catch (_: Throwable) {
        }
    }

    private fun handleClient(socket: Socket) {
        try {
            socket.soTimeout = 8000
            // Byte-level, deliberately. A Reader counts characters, and a
            // Content-Length counts bytes: with Persian text (two bytes per
            // letter) a Reader asks for more characters than the client will
            // ever send, blocks until the socket times out, and drops the
            // request. Every request body in this app can be Persian, so the
            // body must be read as exactly N bytes.
            val input = BufferedInputStream(socket.getInputStream())
            val output = socket.getOutputStream()

            val requestLine = String(readHttpLine(input) ?: return, Charsets.ISO_8859_1)
            val reqParts = requestLine.split(" ")
            if (reqParts.size < 2) return

            val method = reqParts[0].uppercase()
            val fullPath = reqParts[1]
            val path = fullPath.substringBefore("?")
            val queryStr = if (fullPath.contains("?")) fullPath.substringAfter("?") else ""

            val queryParams = mutableMapOf<String, String>()
            if (queryStr.isNotEmpty()) {
                queryStr.split("&").forEach { param ->
                    val kv = param.split("=", limit = 2)
                    if (kv.isNotEmpty()) {
                        val k = kv[0]
                        val v = if (kv.size > 1) {
                            try { URLDecoder.decode(kv[1], "UTF-8") } catch (_: Throwable) { kv[1] }
                        } else ""
                        queryParams[k] = v
                    }
                }
            }

            // Parse headers. Every one is kept: `If-None-Match` is what lets a
            // poll answer 304 instead of repeating an unchanged 9 KB state.
            val headers = mutableMapOf<String, String>()
            var contentLength = 0
            while (true) {
                val rawLine = readHttpLine(input) ?: break
                if (rawLine.isEmpty()) break
                val currentLine = String(rawLine, Charsets.ISO_8859_1)
                val lower = currentLine.lowercase()
                val name = lower.substringBefore(":", "").trim()
                val value = currentLine.substringAfter(":", "").trim()
                if (name.isNotEmpty()) headers[name] = value
                if (name == "content-length") {
                    contentLength = value.toIntOrNull() ?: 0
                }
            }

            // Enforce maximum payload protection (1 MB) to prevent OOM denial-of-service
            if (contentLength > MAX_PAYLOAD_BYTES || contentLength < 0) {
                val errBytes = "{\"status\":\"error\",\"code\":\"PAYLOAD_TOO_LARGE\",\"message\":\"Payload exceeds 1 MB limit.\"}".toByteArray(Charsets.UTF_8)
                val header = "HTTP/1.1 413 Payload Too Large\r\nContent-Type: application/json\r\nContent-Length: ${errBytes.size}\r\nConnection: close\r\n\r\n"
                output.write(header.toByteArray(Charsets.UTF_8))
                output.write(errBytes)
                output.flush()
                // Give the client room to finish its upload before the socket
                // goes away, otherwise the kernel answers the rest of the body
                // with a reset and the client reports a failed write instead of
                // reading our 413. Capped, so a hostile Content-Length cannot
                // make us read forever.
                drainBody(socket, input, contentLength)
                return
            }

            // Read payload body: exactly Content-Length bytes, then decode as UTF-8.
            val body = if (contentLength > 0) {
                val bytes = ByteArray(contentLength)
                var readTotal = 0
                while (readTotal < contentLength) {
                    val read = input.read(bytes, readTotal, contentLength - readTotal)
                    if (read == -1) break
                    readTotal += read
                }
                String(bytes, 0, readTotal, Charsets.UTF_8)
            } else ""

            val response = when {
                headers["origin"]?.let(::isAllowedOrigin) == false -> {
                    HttpResponse(403, "application/json", """{"status":"error","code":"ORIGIN_DENIED"}""")
                }
                method == "OPTIONS" -> {
                    HttpResponse(204, "text/plain", "")
                }
                // V2's protocol. Separate namespace, separate authority: the
                // gateway validates sessions and answers with a per-player
                // projection, never with the room state string below.
                path.startsWith("/api/v2/") -> {
                    val gateway = hostGateway
                    if (gateway == null) {
                        HttpResponse(404, "application/json", """{"status":"error","code":"NO_HOST","message":"This server is relaying V1 state, not hosting a match."}""")
                    } else {
                        val answer = gateway.handle(method, path, headers, queryParams, body)
                        HttpResponse(answer.code, "application/json", answer.body)
                    }
                }
                path == "/api/ping" || path == "/api/host-info" -> {
                    handlePing()
                }
                path == "/api/join" && method == "POST" -> {
                    handleJoin(body, headers)
                }
                path == "/api/poll" || path == "/api/room/state" -> {
                    handlePoll(queryParams, headers)
                }
                path == "/api/host/poll" && socket.inetAddress.isLoopbackAddress -> {
                    handleHostPoll()
                }
                path == "/api/action" && method == "POST" -> {
                    handleAction(body, false, headers)
                }
                path == "/api/host/action" && method == "POST" && socket.inetAddress.isLoopbackAddress -> {
                    handleAction(body, true, headers)
                }
                // The guest-visible projection must be matched before the generic
                // sync route so `/api/sync/public` can never fall through to it.
                (path == "/api/sync/public" || path == "/api/room/sync/public") && method == "POST" -> {
                    handlePublicSync(body, socket.inetAddress.isLoopbackAddress)
                }
                (path == "/api/sync" || path == "/api/room/sync") && method == "POST" -> {
                    handleSync(body, socket.inetAddress.isLoopbackAddress)
                }
                else -> {
                    HttpResponse(404, "application/json", "{\"status\":\"error\",\"message\":\"Not Found\"}")
                }
            }

            val respBytes = response.body.toByteArray(Charsets.UTF_8)
            val header = buildString {
                val reason = when (response.code) {
                    200 -> "OK"
                    204 -> "No Content"
                    304 -> "Not Modified"
                    400 -> "Bad Request"
                    409 -> "Conflict"
                    413 -> "Payload Too Large"
                    else -> "Response"
                }
                append("HTTP/1.1 ${response.code} $reason\r\n")
                append("Content-Type: ${response.contentType}\r\n")
                append("Content-Length: ${respBytes.size}\r\n")
                if (response.etag != null) append("ETag: ${response.etag}\r\n")
                val origin = headers["origin"]
                if (origin != null && isAllowedOrigin(origin)) {
                    append("Access-Control-Allow-Origin: $origin\r\n")
                    append("Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n")
                    append("Access-Control-Allow-Headers: Authorization, Content-Type, If-None-Match\r\n")
                    append("Vary: Origin\r\n")
                }
                append("Connection: close\r\n\r\n")
            }

            output.write(header.toByteArray(Charsets.UTF_8))
            if (respBytes.isNotEmpty()) {
                output.write(respBytes)
            }
            output.flush()
        } catch (_: Throwable) {
        } finally {
            try { socket.close() } catch (_: Throwable) {}
        }
    }

    private fun handlePing(): HttpResponse {
        val now = System.currentTimeMillis()
        val safeName = roomName.replace("\"", "\\\"")
        val safeNick = hostNickname.replace("\"", "\\\"")
        val hasPw = roomPassword.isNotEmpty()
        val count = getConnectedPlayerCount()

        val json = """{"status":"ok","roomId":"$currentRoomId","roomName":"$safeName","hostNickname":"$safeNick","hostIp":"$hostIp","port":$activePort,"hasPassword":$hasPw,"playerCount":$count,"isRunning":true,"timestamp":$now}"""
        return HttpResponse(200, "application/json", json)
    }

    private fun handleJoin(body: String, headers: Map<String, String>): HttpResponse {
        // 1. Password check if room is password protected
        if (roomPassword.isNotEmpty()) {
            val suppliedPw = extractJsonField(body, "password")
            if (suppliedPw != roomPassword) {
                val err = """{"status":"error","code":"WRONG_PASSWORD","message":"رمز عبور اتاق اشتباه است."}"""
                return HttpResponse(401, "application/json", err)
            }
        }

        // 2. Room ID check if provided
        val reqPin = extractJsonField(body, "roomId")
        if (reqPin.isNotEmpty() && normalizePin(reqPin) != normalizePin(currentRoomId)) {
            val err = """{"status":"error","code":"INVALID_ROOM_ID","message":"شناسه اتاق همخوانی ندارد."}"""
            return HttpResponse(400, "application/json", err)
        }

        // A supplied identity can be reused only with its previously issued
        // bearer token. This prevents a second LAN client claiming an occupied id.
        val now = System.currentTimeMillis()
        val requestedId = extractJsonField(body, "playerId").ifEmpty { extractJsonField(body, "id") }
        val suppliedToken = bearerToken(headers).orEmpty()
        val (playerId, sessionToken) = synchronized(playerSessions) {
            val existing = playerSessions[requestedId]
            val canResume = PLAYER_ID_PATTERN.matches(requestedId) &&
                existing != null && SESSION_TOKEN_PATTERN.matches(suppliedToken) &&
                MessageDigest.isEqual(existing.toByteArray(Charsets.UTF_8), suppliedToken.toByteArray(Charsets.UTF_8))
            if (!canResume && playerSessions.size >= MAX_SESSIONS) {
                return HttpResponse(429, "application/json", """{"status":"error","code":"ROOM_FULL"}""")
            }
            val assignedId = when {
                canResume -> requestedId
                PLAYER_ID_PATTERN.matches(requestedId) && existing == null -> requestedId
                else -> generatePlayerId()
            }
            val token = if (canResume) requireNotNull(existing) else generateSessionToken()
            playerSessions[assignedId] = token
            connectedPlayers[assignedId] = now
            assignedId to token
        }

        // Extract player json block
        val playerBlockRegex = Regex("\"player\"\\s*:\\s*(\\{[^}]+\\})")
        val playerBlock = (playerBlockRegex.find(body)?.groupValues?.get(1) ?: body).let { raw ->
            Regex("(\"(?:id|playerId)\"\\s*:\\s*\")[^\"]*(\")").replace(raw) { match ->
                "${match.groupValues[1]}$playerId${match.groupValues[2]}"
            }
        }

        if (pendingJoins.size >= MAX_PENDING_QUEUE) {
            pendingJoins.poll()
        }
        pendingJoins.add(playerBlock)

        // The guest view, not the host's: this response goes to the guest (HOST-01).
        val state = guestState()
        val safeName = roomName.replace("\"", "\\\"")
        val resp = """{"status":"ok","roomId":"$currentRoomId","roomName":"$safeName","hostIp":"$hostIp","playerId":"$playerId","sessionToken":"$sessionToken","gameState":$state}"""
        return HttpResponse(200, "application/json", resp)
    }

    private fun handlePoll(
        queryParams: Map<String, String>,
        headers: Map<String, String>,
    ): HttpResponse {
        val playerId = queryParams["playerId"]
        val token = bearerToken(headers).orEmpty()
        if (!isValidSession(playerId, token)) {
            return HttpResponse(409, "application/json", """{"status":"error","code":"INVALID_SESSION"}""")
        }
        if (playerId != null) connectedPlayers[playerId] = System.currentTimeMillis()

        val state = guestState()
        val etag = stateEtag(state)

        // Opt-in 304 (register item V-6). A guest that sends back the ETag it was
        // given gets an empty answer while nothing has changed, which is the
        // difference between ~9 KB per second and ~150 bytes for a full table.
        // V1 never sends the header, so V1 keeps receiving full 200 responses.
        val ifNoneMatch = headers["if-none-match"]
        if (ifNoneMatch != null && ifNoneMatch.trim() == etag) {
            return HttpResponse(304, "application/json", "", etag)
        }

        val now = System.currentTimeMillis()
        val safeName = roomName.replace("\"", "\\\"")
        val resp = """{"status":"ok","roomId":"$currentRoomId","roomName":"$safeName","hostIp":"$hostIp","timestamp":$now,"gameState":$state}"""
        return HttpResponse(200, "application/json", resp, etag)
    }

    /** Stable fingerprint of the state a guest would receive. */
    private fun stateEtag(state: String): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(state.toByteArray(Charsets.UTF_8))
        val hex = digest.take(8).joinToString("") { byte -> "%02x".format(byte) }
        return "\"s-$hex\""
    }

    /**
     * Stores the projection a host wants its guests to see. Deliberately does not
     * touch room name, password or nickname: those come from the host's own sync,
     * and a guest must not be able to rename the room by publishing "public" state.
     */
    private fun handlePublicSync(body: String, isLoopback: Boolean): HttpResponse {
        if (!isLoopback) return HttpResponse(403, "application/json", """{"status":"error","code":"HOST_ONLY"}""")
        if (body.isBlank()) {
            val err = """{"status":"error","code":"EMPTY_STATE","message":"Public state must not be empty."}"""
            return HttpResponse(400, "application/json", err)
        }
        publicStateRef.set(body)
        val resp = """{"status":"ok","roomId":"$currentRoomId","served":"public"}"""
        return HttpResponse(200, "application/json", resp)
    }

    private fun handleAction(
        body: String,
        isAuthorizedHost: Boolean,
        headers: Map<String, String>,
    ): HttpResponse {
        val claimed = extractJsonField(body, "playerId")
        val token = bearerToken(headers).orEmpty()
        val known = isAuthorizedHost || isValidSession(claimed, token)
        val state = guestState()

        if (!known) {
            val resp = """{"status":"error","code":"UNKNOWN_PLAYER","applied":false,"roomId":"$currentRoomId","gameState":$state}"""
            return HttpResponse(409, "application/json", resp)
        }

        if (!isAuthorizedHost) connectedPlayers[claimed] = System.currentTimeMillis()
        if (body.isNotEmpty()) {
            if (pendingActions.size >= MAX_PENDING_QUEUE) {
                pendingActions.poll()
            }
            pendingActions.add(body)
        }

        val resp = """{"status":"ok","roomId":"$currentRoomId","gameState":$state}"""
        return HttpResponse(200, "application/json", resp)
    }

    private fun bearerToken(headers: Map<String, String>): String? =
        Regex("^Bearer ([A-Za-z0-9_-]{43})$").matchEntire(headers["authorization"].orEmpty())
            ?.groupValues
            ?.get(1)

    private fun handleSync(body: String, isLoopback: Boolean): HttpResponse {
        if (!isLoopback) return HttpResponse(403, "application/json", """{"status":"error","code":"HOST_ONLY"}""")
        if (body.isNotEmpty()) {
            roomStateRef.set(body)
            val newName = extractJsonField(body, "roomName")
            if (newName.isNotEmpty()) roomName = newName
            val newPw = extractJsonField(body, "roomPassword")
            if (newPw.isNotEmpty()) roomPassword = newPw
            val newNick = extractJsonField(body, "hostNickname")
            if (newNick.isNotEmpty()) hostNickname = newNick
        }

        val resp = """{"status":"ok","roomId":"$currentRoomId"}"""
        return HttpResponse(200, "application/json", resp)
    }

    private fun handleHostPoll(): HttpResponse {
        val state = roomStateRef.get()
        val etag = stateEtag(state)
        val safeName = roomName.replace("\"", "\\\"")
        val resp = """{"status":"ok","roomId":"$currentRoomId","roomName":"$safeName","hostIp":"$hostIp","gameState":$state}"""
        return HttpResponse(200, "application/json", resp, etag)
    }

    data class HttpResponse(
        val code: Int,
        val contentType: String,
        val body: String,
        /** Sent as `ETag` when present; a poll compares it to `If-None-Match`. */
        val etag: String? = null
    )
}
