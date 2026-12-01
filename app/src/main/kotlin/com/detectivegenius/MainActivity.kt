package com.detectivegenius

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.ActivityInfo
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.view.View
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import com.detectivegenius.networking.server.EmbeddedHttpServer
import java.io.File
import java.io.InputStream
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.URL
import java.util.concurrent.Callable
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Robust, production launcher Activity for Detective Genius.
 * Enforces strict portrait orientation, hardware acceleration,
 * and hosts the offline asset package with embedded HTTP multiplayer server.
 */
class MainActivity : Activity() {

    private var webView: WebView? = null
    private var nativeBridge: DetectiveNativeBridge? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        try {
            // STRICT INVARIANT: Force portrait orientation exclusively!
            requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
        } catch (_: Throwable) {}

        try {
            // Enable hardware acceleration for fluid 60fps animations
            window.setFlags(
                WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
                WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED
            )
            window.statusBarColor = 0xFF070B18.toInt()
            window.navigationBarColor = 0xFF070B18.toInt()
        } catch (_: Throwable) {}

        val rootLayout = FrameLayout(this).apply {
            setBackgroundColor(0xFF070B18.toInt())
        }

        try {
            val bridge = DetectiveNativeBridge(this)
            nativeBridge = bridge

            val wv = WebView(this).apply {
                layoutParams = FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.MATCH_PARENT
                )
                setBackgroundColor(0xFF070B18.toInt())
                isVerticalScrollBarEnabled = false
                isHorizontalScrollBarEnabled = false
                overScrollMode = View.OVER_SCROLL_NEVER

                settings.apply {
                    javaScriptEnabled = true
                    domStorageEnabled = true
                    databaseEnabled = true
                    allowFileAccess = true
                    allowContentAccess = true
                    @Suppress("DEPRECATION")
                    allowFileAccessFromFileURLs = true
                    @Suppress("DEPRECATION")
                    allowUniversalAccessFromFileURLs = true
                    cacheMode = WebSettings.LOAD_DEFAULT
                    useWideViewPort = true
                    loadWithOverviewMode = true
                    mediaPlaybackRequiresUserGesture = false
                    defaultTextEncodingName = "UTF-8"
                    mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
                }

                addJavascriptInterface(bridge, "DetectiveNative")

                webChromeClient = WebChromeClient()
                webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                        return false
                    }
                }
            }

            rootLayout.addView(wv)
            webView = wv
            wv.loadUrl("file:///android_asset/www/index.html")
        } catch (t: Throwable) {
            val errorView = android.widget.TextView(this).apply {
                text = "Detective Genius is initializing...\nPlease relaunch if updating."
                setTextColor(0xFFF8FAFC.toInt())
                textSize = 16f
                setPadding(40, 40, 40, 40)
            }
            rootLayout.addView(errorView)
        }

        setContentView(rootLayout)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        val wv = webView
        if (wv != null && wv.canGoBack()) {
            wv.goBack()
        } else {
            @Suppress("DEPRECATION")
            super.onBackPressed()
        }
    }

    override fun onDestroy() {
        try {
            nativeBridge?.destroy()
            webView?.destroy()
            webView = null
        } catch (_: Throwable) {}
        super.onDestroy()
    }
}

/**
 * JavaScript interface exposed to WebView as window.DetectiveNative.
 * Implements high-performance multi-threaded subnet scanning, multicast locking,
 * background UDP beacon monitoring, and embedded HTTP server management.
 */
class DetectiveNativeBridge(private val context: Context) {

    private val httpServer = EmbeddedHttpServer(preferredPort = 8080)
    private var multicastLock: WifiManager.MulticastLock? = null
    private val isBridgeActive = AtomicBoolean(true)
    private val cachedDiscoveredRooms = ConcurrentHashMap<String, CachedRoom>()
    private var udpReceiverThread: Thread? = null

    data class CachedRoom(
        val roomJson: String,
        val timestamp: Long
    )

    init {
        // 1. Acquire Android MulticastLock to prevent Wi-Fi HAL from dropping UDP broadcasts
        try {
            val wm = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
            val lock = wm?.createMulticastLock("DetectiveGeniusMulticastLock")?.apply {
                setReferenceCounted(true)
                acquire()
            }
            multicastLock = lock
        } catch (_: Throwable) {}

        // 2. Start continuous background UDP Beacon Receiver
        startBackgroundUdpReceiver()
    }

    fun destroy() {
        isBridgeActive.set(false)
        stopHostServer()
        try {
            multicastLock?.let {
                if (it.isHeld) it.release()
            }
        } catch (_: Throwable) {}
        multicastLock = null
    }

    private fun startBackgroundUdpReceiver() {
        val th = Thread {
            var socket: DatagramSocket? = null
            try {
                socket = DatagramSocket(null).apply {
                    reuseAddress = true
                    bind(InetSocketAddress(8889))
                    soTimeout = 2000
                }

                val buf = ByteArray(2048)
                val packet = DatagramPacket(buf, buf.size)

                while (isBridgeActive.get()) {
                    try {
                        socket.receive(packet)
                        val msg = String(packet.data, 0, packet.length, Charsets.UTF_8)
                        val senderIp = packet.address?.hostAddress ?: ""

                        if (msg.contains("DG_ROOM_BEACON")) {
                            val portMatch = Regex("\"port\"\\s*:\\s*([0-9]+)").find(msg)
                            val p = portMatch?.groupValues?.get(1)?.toIntOrNull() ?: 8080
                            val roomIdMatch = Regex("\"roomId\"\\s*:\\s*\"([^\"]+)\"").find(msg)
                            val rId = roomIdMatch?.groupValues?.get(1) ?: "DG-1842"

                            val withIp = if (!msg.contains("\"hostIp\"") || msg.contains("\"hostIp\":\"\"")) {
                                msg.replaceFirst("{", "{\"hostIp\":\"$senderIp\",")
                            } else msg

                            val key = "$rId@$senderIp:$p"
                            cachedDiscoveredRooms[key] = CachedRoom(withIp, System.currentTimeMillis())
                        }
                    } catch (_: Throwable) {
                        // Socket read timeout or non-fatal packet error, continue loop
                    }
                }
            } catch (_: Throwable) {
            } finally {
                try { socket?.close() } catch (_: Throwable) {}
            }
        }
        th.isDaemon = true
        th.start()
        udpReceiverThread = th
    }

    @JavascriptInterface
    fun startHostServer(
        port: Int,
        roomId: String,
        roomName: String,
        roomPassword: String,
        hostNickname: String,
        initialData: String
    ): String {
        return try {
            val myIp = getDeviceIp()
            val actualPort = httpServer.start(
                roomId = roomId,
                name = roomName,
                password = roomPassword,
                hostNick = hostNickname,
                hostIpAddress = myIp,
                initialRoomStateJson = initialData
            )
            val safeName = roomName.replace("\"", "\\\"")
            """{"status":"ok","port":$actualPort,"roomId":"$roomId","roomName":"$safeName","hostIp":"$myIp"}"""
        } catch (t: Throwable) {
            val safeMsg = (t.message ?: "Failed to start server").replace("\"", "\\\"")
            """{"status":"error","message":"$safeMsg"}"""
        }
    }

    @JavascriptInterface
    fun startHostServer(port: Int, roomId: String, initialData: String): String {
        return startHostServer(port, roomId, "اتاق کارآگاهان", "", "کارآگاه (میزبان)", initialData)
    }

    @JavascriptInterface
    fun stopHostServer(): Boolean {
        return try {
            httpServer.stop()
            true
        } catch (_: Throwable) {
            false
        }
    }

    @JavascriptInterface
    fun isHostServerRunning(): Boolean {
        return httpServer.isServerRunning()
    }

    @JavascriptInterface
    fun syncRoomState(stateJson: String): Boolean {
        return try {
            httpServer.updateRoomState(stateJson)
            true
        } catch (_: Throwable) {
            false
        }
    }

    @JavascriptInterface
    fun getRoomState(): String {
        return httpServer.getRoomState()
    }

    @JavascriptInterface
    fun drainPendingJoins(): String {
        return httpServer.drainPendingJoins()
    }

    @JavascriptInterface
    fun drainPendingActions(): String {
        return httpServer.drainPendingActions()
    }

    /**
     * High-speed parallel local room discovery radar.
     * Sweeps Default Gateway, Hotspot Gateway (192.168.43.1), ARP table entries,
     * local interface subnet, and merges with background UDP beacons.
     * Always completes in <= 1.2s.
     */
    @JavascriptInterface
    fun scanLocalRooms(): String {
        val foundMap = ConcurrentHashMap<String, String>() // roomId/endpoint -> roomJson
        val now = System.currentTimeMillis()

        // 1. Collect valid cached UDP rooms (keep rooms seen in last 12 seconds)
        val iterator = cachedDiscoveredRooms.entries.iterator()
        while (iterator.hasNext()) {
            val entry = iterator.next()
            if (now - entry.value.timestamp < 12000) {
                foundMap[entry.key] = entry.value.roomJson
            } else {
                iterator.remove()
            }
        }

        // 2. Build prioritized candidate IPs for fast HTTP probing
        val candidateIps = LinkedHashSet<String>()

        // A. Wi-Fi DHCP Gateway (if Joiner is connected to Hotspot or Wi-Fi Router)
        val gw = getGatewayIp()
        if (gw.isNotEmpty() && gw != "0.0.0.0") {
            candidateIps.add(gw)
        }

        // B. Standard Android Hotspot Gateway
        candidateIps.add("192.168.43.1")

        // C. Linux ARP Table entries (/proc/net/arp)
        try {
            File("/proc/net/arp").forEachLine { line ->
                val parts = line.split("\\s+".toRegex())
                if (parts.size >= 4 && parts[0].matches(Regex("\\d+\\.\\d+\\.\\d+\\.\\d+"))) {
                    val ip = parts[0]
                    val flags = parts[2]
                    if (flags != "0x0" && ip != "0.0.0.0" && !ip.startsWith("127.")) {
                        candidateIps.add(ip)
                    }
                }
            }
        } catch (_: Throwable) {}

        // D. Local interface IP and its immediate neighbors
        val localIps = getActiveIpv4Addresses()
        for (localIp in localIps) {
            val prefix = localIp.substringBeforeLast(".") + "."
            candidateIps.add(prefix + "1")
            candidateIps.add(prefix + "2")
            candidateIps.add(prefix + "100")
            candidateIps.add(prefix + "101")
            candidateIps.add(prefix + "102")
            candidateIps.add(prefix + "105")
            candidateIps.add(prefix + "254")

            // Scan immediate neighbors around this device's IP (±10)
            val lastOctet = localIp.substringAfterLast(".").toIntOrNull() ?: 1
            for (delta in 1..10) {
                val down = lastOctet - delta
                val up = lastOctet + delta
                if (down in 1..254) candidateIps.add(prefix + down)
                if (up in 1..254) candidateIps.add(prefix + up)
            }
        }

        // E. Localhost / emulator fallback
        candidateIps.add("127.0.0.1")
        candidateIps.add("10.0.2.2")

        // 3. Multi-threaded parallel probe across candidate IPs
        val ports = listOf(8080, 8081, 8888, 3000)
        val executor = Executors.newFixedThreadPool(32)
        val tasks = mutableListOf<Callable<Unit>>()

        for (ip in candidateIps) {
            for (p in ports) {
                tasks.add(Callable {
                    val roomInfo = probeHttpRoom(ip, p)
                    if (roomInfo != null) {
                        val key = "$ip:$p"
                        foundMap[key] = roomInfo
                    }
                })
            }
        }

        try {
            executor.invokeAll(tasks, 1200, TimeUnit.MILLISECONDS)
        } catch (_: Throwable) {
        } finally {
            executor.shutdownNow()
        }

        return "[" + foundMap.values.distinct().joinToString(",") + "]"
    }

    private fun probeHttpRoom(ip: String, port: Int): String? {
        var conn: HttpURLConnection? = null
        return try {
            val url = URL("http://$ip:$port/api/ping")
            conn = url.openConnection() as HttpURLConnection
            conn.connectTimeout = 320
            conn.readTimeout = 320
            conn.requestMethod = "GET"
            conn.setRequestProperty("Accept", "application/json")
            if (conn.responseCode in 200..299) {
                val body = conn.inputStream.bufferedReader(Charsets.UTF_8).readText()
                if (body.contains("\"status\":\"ok\"")) {
                    val withIp = if (!body.contains("\"hostIp\"") || body.contains("\"hostIp\":\"\"")) {
                        body.replaceFirst("{", "{\"hostIp\":\"$ip\",")
                    } else body
                    withIp
                } else null
            } else null
        } catch (_: Throwable) {
            null
        } finally {
            try { conn?.disconnect() } catch (_: Throwable) {}
        }
    }

    /**
     * Native HTTP request implementation using standard Java HttpURLConnection.
     * Guaranteed to bypass WebView CORS, file:/// scheme barriers, and sandbox limitations.
     */
    @JavascriptInterface
    fun httpRequest(method: String, urlString: String, body: String?): String {
        var conn: HttpURLConnection? = null
        return try {
            val url = URL(urlString)
            conn = url.openConnection() as HttpURLConnection
            conn.requestMethod = method.uppercase()
            conn.connectTimeout = 4000
            conn.readTimeout = 4000
            conn.setRequestProperty("Accept", "application/json")

            if (body != null && body.isNotEmpty() && (method.equals("POST", ignoreCase = true) || method.equals("PUT", ignoreCase = true))) {
                conn.doOutput = true
                conn.setRequestProperty("Content-Type", "application/json; charset=utf-8")
                conn.outputStream.use { os ->
                    os.write(body.toByteArray(Charsets.UTF_8))
                }
            }

            val code = conn.responseCode
            val stream: InputStream? = if (code in 200..299) conn.inputStream else conn.errorStream
            val respStr = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: "{}"
            respStr
        } catch (t: Throwable) {
            val safeMsg = (t.message ?: "Network error connecting to host").replace("\"", "\\\"")
            """{"status":"error","code":"NETWORK_ERROR","message":"$safeMsg"}"""
        } finally {
            try { conn?.disconnect() } catch (_: Throwable) {}
        }
    }

    @JavascriptInterface
    fun vibrate(durationMs: Long) {
        try {
            @Suppress("DEPRECATION")
            val vibrator = context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
            if (vibrator != null && vibrator.hasVibrator()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(
                        VibrationEffect.createOneShot(durationMs, VibrationEffect.DEFAULT_AMPLITUDE)
                    )
                } else {
                    @Suppress("DEPRECATION")
                    vibrator.vibrate(durationMs)
                }
            }
        } catch (_: Throwable) {}
    }

    @JavascriptInterface
    fun shareRoom(roomCode: String, message: String) {
        try {
            val sendIntent = Intent().apply {
                action = Intent.ACTION_SEND
                putExtra(Intent.EXTRA_TEXT, "$message: $roomCode")
                type = "text/plain"
            }
            context.startActivity(Intent.createChooser(sendIntent, "Detective Genius"))
        } catch (_: Throwable) {}
    }

    @JavascriptInterface
    fun getPlatform(): String {
        return "Android"
    }

    @JavascriptInterface
    fun getAppVersion(): String {
        return "1.0.1"
    }

    /**
     * Resolves the Wi-Fi or Hotspot Gateway IP address via DhcpInfo.
     */
    @JavascriptInterface
    fun getGatewayIp(): String {
        try {
            val wm = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
            val dhcp = wm?.dhcpInfo
            if (dhcp != null && dhcp.gateway != 0) {
                val gw = intToIp(dhcp.gateway)
                if (gw != "0.0.0.0") return gw
            }
        } catch (_: Throwable) {}
        return "192.168.43.1"
    }

    /**
     * Resolves the LAN / Hotspot IP address.
     * Strictly filters out mobile carrier / cellular interfaces (rmnet, ccmni, pdp, lte)
     * so cellular CGNAT IPs (e.g. 10.253.x.x) are never mistakenly used as the host IP!
     * Prioritizes standard Android Hotspot gateway 192.168.43.1 or active Wi-Fi interface.
     */
    @JavascriptInterface
    fun getDeviceIp(): String {
        try {
            val interfaces = NetworkInterface.getNetworkInterfaces()
            var hotspotIp: String? = null
            var wifiIp: String? = null

            while (interfaces.hasMoreElements()) {
                val iface = interfaces.nextElement()
                val name = iface.name.lowercase()

                // STRICT FILTER: Exclude cellular/mobile carrier, VPN, and dummy interfaces!
                if (name.contains("rmnet") || name.contains("ccmni") || name.contains("pdp") ||
                    name.contains("lte") || name.contains("data") || name.contains("radio") ||
                    name.contains("wwan") || name.contains("tun") || name.contains("ppp") ||
                    name.contains("dummy")) {
                    continue
                }

                val addresses = iface.inetAddresses
                while (addresses.hasMoreElements()) {
                    val addr = addresses.nextElement()
                    if (!addr.isLoopbackAddress && addr is java.net.Inet4Address) {
                        val ip = addr.hostAddress ?: continue
                        if (ip.startsWith("127.")) continue

                        if (name.contains("wlan") || name.contains("eth") || name.contains("en")) {
                            if (wifiIp == null) wifiIp = ip
                        }

                        if (ip == "192.168.43.1" || ip.startsWith("192.168.43.") ||
                            name.contains("ap") || name.contains("swlan") || name.contains("hotspot") || name.contains("tether")) {
                            hotspotIp = ip
                        }
                    }
                }
            }

            return hotspotIp ?: wifiIp ?: "192.168.43.1"
        } catch (_: Throwable) {
            return "192.168.43.1"
        }
    }

    private fun getActiveIpv4Addresses(): List<String> {
        val ips = mutableListOf<String>()
        try {
            val interfaces = NetworkInterface.getNetworkInterfaces()
            while (interfaces.hasMoreElements()) {
                val iface = interfaces.nextElement()
                val name = iface.name.lowercase()
                if (name.contains("rmnet") || name.contains("ccmni") || name.contains("pdp") ||
                    name.contains("lte") || name.contains("data") || name.contains("radio") ||
                    name.contains("wwan") || name.contains("tun") || name.contains("ppp") ||
                    name.contains("dummy")) {
                    continue
                }
                val addresses = iface.inetAddresses
                while (addresses.hasMoreElements()) {
                    val addr = addresses.nextElement()
                    if (!addr.isLoopbackAddress && addr is java.net.Inet4Address) {
                        val ip = addr.hostAddress ?: continue
                        if (!ip.startsWith("127.")) {
                            ips.add(ip)
                        }
                    }
                }
            }
        } catch (_: Throwable) {}
        return ips
    }

    private fun intToIp(i: Int): String {
        return ((i and 0xFF).toString() + "." +
                ((i shr 8) and 0xFF) + "." +
                ((i shr 16) and 0xFF) + "." +
                ((i shr 24) and 0xFF))
    }
}
