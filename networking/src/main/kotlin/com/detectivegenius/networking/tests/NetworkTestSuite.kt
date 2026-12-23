package com.detectivegenius.networking.tests

import com.detectivegenius.core.model.ChallengeType
import com.detectivegenius.core.model.GamePhase
import com.detectivegenius.core.model.GameRound
import com.detectivegenius.core.model.JokerIdentificationResult
import com.detectivegenius.core.protocol.ServerPacket
import com.detectivegenius.networking.client.DetectiveClient
import com.detectivegenius.networking.discovery.LocalDiscoveryManager
import com.detectivegenius.networking.server.DetectiveHostServer
import java.util.UUID

fun assert(condition: Boolean, message: String) {
    if (!condition) {
        throw AssertionError("ASSERTION FAILED: $message")
    }
}

fun assertEquals(expected: Any?, actual: Any?, message: String = "") {
    if (expected != actual) {
        throw AssertionError("ASSERTION FAILED: Expected '$expected', but got '$actual'. $message")
    }
}

fun main() {
    println("=== STARTING DETECTIVE GENIUS NETWORKING TEST SUITE ===")

    testDiscoveryAndQrCode()
    println("✓ testDiscoveryAndQrCode passed")

    testMultiClientMultiplayerAndStateSync()
    println("✓ testMultiClientMultiplayerAndStateSync passed")

    testPrivateChatStrictIsolation()
    println("✓ testPrivateChatStrictIsolation passed")

    testDuplicateMessageProtection()
    println("✓ testDuplicateMessageProtection passed")

    testUnauthorizedSessionTokenRejection()
    println("✓ testUnauthorizedSessionTokenRejection passed")

    testReconnectionDuringInvestigation()
    println("✓ testReconnectionDuringInvestigation passed")

    testRateLimitingOnGuessesAndChat()
    println("✓ testRateLimitingOnGuessesAndChat passed")

    testAuthoritativeRoundTimeoutOnHost()
    println("✓ testAuthoritativeRoundTimeoutOnHost passed")

    testJokerPrivacyAndWillBroadcastingOnWire()
    println("✓ testJokerPrivacyAndWillBroadcastingOnWire passed")

    testJokerIdentificationAndPublicEvidenceOnWire()
    println("✓ testJokerIdentificationAndPublicEvidenceOnWire passed")

    println("=== ALL NETWORKING TESTS PASSED SUCCESSFULLY! ===")
}

fun testDiscoveryAndQrCode() {
    val discovery = LocalDiscoveryManager()
    val qr = discovery.createQrPayload("192.168.1.105", 8080, "4821")
    assert(qr.contains("192.168.1.105"), "QR payload must contain host IP")
    assert(qr.contains("4821"), "QR payload must contain room PIN")

    val parsed = discovery.parseQrPayload(qr)
    assert(parsed != null, "QR parser should parse valid payload")
    assertEquals("192.168.1.105", parsed!!.first)
    assertEquals(8080, parsed.second)
    assertEquals("4821", parsed.third)

    // Validation
    val (validIp, _) = discovery.validateConnectionInput("192.168.4.1", "1234")
    assert(validIp, "Valid IP and PIN should pass validation")

    val (invalidIp, _) = discovery.validateConnectionInput("999.1.1.1", "1234")
    assert(!invalidIp, "Invalid IP should fail validation")

    val (invalidPin, _) = discovery.validateConnectionInput("192.168.1.1", "12")
    assert(!invalidPin, "PIN with < 4 digits should fail validation")
}

fun testMultiClientMultiplayerAndStateSync() {
    val pin = "7733"
    val hostPlayerId = "player_host"
    val server = DetectiveHostServer(roomPin = pin, hostPlayerId = hostPlayerId)
    server.start()

    val hostClient = DetectiveClient(playerId = hostPlayerId, nickname = "Sherlock", avatarId = "detective")
    val p2Client = DetectiveClient(playerId = "player_2", nickname = "Watson", avatarId = "owl")
    val p3Client = DetectiveClient(playerId = "player_3", nickname = "Irene", avatarId = "cat")
    val p4Client = DetectiveClient(playerId = "player_4", nickname = "Moriarty", avatarId = "phantom")

    // Connect all 4
    hostClient.connectDirectToHost(server, pin)
    p2Client.connectDirectToHost(server, pin)
    p3Client.connectDirectToHost(server, pin)
    p4Client.connectDirectToHost(server, pin)

    assertEquals(4, hostClient.currentView.value?.players?.size)
    assertEquals(4, p2Client.currentView.value?.players?.size)
    assertEquals(GamePhase.LOBBY, hostClient.currentView.value?.phase)

    // Ready all
    hostClient.setReady(true)
    p2Client.setReady(true)
    p3Client.setReady(true)
    p4Client.setReady(true)

    // Non-host attempts to start game -> Should fail
    p2Client.startGame()
    assertEquals(GamePhase.LOBBY, hostClient.currentView.value?.phase)

    // Host starts game
    hostClient.startGame()
    assertEquals(GamePhase.QUESTION_CREATION, hostClient.currentView.value?.phase)
    assertEquals(GamePhase.QUESTION_CREATION, p4Client.currentView.value?.phase)

    // Submit questions
    val clients = listOf(hostClient, p2Client, p3Client, p4Client)
    clients.forEach { c ->
        c.submitQuestions(listOf("Q1 by ${c.nickname}?", "Q2 by ${c.nickname}?", "Q3 by ${c.nickname}?"))
    }

    assertEquals(GamePhase.ANSWERING, hostClient.currentView.value?.phase)

    // Submit answers
    clients.forEach { c ->
        val assigned = c.currentView.value!!.assignedQuestionsToAnswer
        assertEquals(3, assigned.size)
        val ansMap = assigned.associate { it.id to "Ans from ${c.nickname}" }
        c.submitAnswers(ansMap)
    }

    assertEquals(GamePhase.INVESTIGATION, hostClient.currentView.value?.phase)
    clients.forEach { c ->
        assertEquals(1, c.currentView.value!!.receivedPackages.size)
        assertEquals(GameRound.ROUND_1, c.currentView.value!!.roundState?.currentRound)
    }
}

fun testPrivateChatStrictIsolation() {
    val pin = "9999"
    val server = DetectiveHostServer(roomPin = pin, hostPlayerId = "p1")
    server.start()

    val p1 = DetectiveClient(playerId = "p1", nickname = "Player 1", avatarId = "detective")
    val p2 = DetectiveClient(playerId = "p2", nickname = "Player 2", avatarId = "owl")
    val p3 = DetectiveClient(playerId = "p3", nickname = "Player 3", avatarId = "fox")

    p1.connectDirectToHost(server, pin)
    p2.connectDirectToHost(server, pin)
    p3.connectDirectToHost(server, pin)

    // 1. Group Chat
    p1.sendChat("Hello everyone in room!", recipientId = null)
    assertEquals(1, p1.groupChat.value.size)
    assertEquals(1, p2.groupChat.value.size)
    assertEquals(1, p3.groupChat.value.size)

    // 2. Private Chat between p1 and p2
    val secretMessage = "Hey p2, I think you answered my question!"
    p1.sendChat(secretMessage, recipientId = "p2")

    // p1 and p2 should have received the private message
    assertEquals(1, p1.privateChats.value["p2"]?.size)
    assertEquals(1, p2.privateChats.value["p1"]?.size)
    assertEquals(secretMessage, p2.privateChats.value["p1"]?.first()?.text)

    // CRITICAL SECURITY INVARIANT: p3 MUST NEVER RECEIVE THIS MESSAGE!
    val p3PrivateMap = p3.privateChats.value
    assert(p3PrivateMap.isEmpty(), "Player 3 must NOT have any private chats delivered!")
    assert(p3.groupChat.value.none { it.text == secretMessage }, "Secret message must not be in group chat!")
}

fun testDuplicateMessageProtection() {
    val pin = "5555"
    val server = DetectiveHostServer(roomPin = pin, hostPlayerId = "host")
    val client = DetectiveClient(playerId = "host", nickname = "Host", avatarId = "detective")
    client.connectDirectToHost(server, pin)

    val validToken = client.currentSessionToken ?: ""
    val msgId = UUID.randomUUID().toString()
    val chatPacket = com.detectivegenius.core.protocol.ClientPacket.SendChat(
        messageId = msgId,
        sessionId = validToken,
        playerId = "host",
        timestamp = System.currentTimeMillis(),
        recipientId = null,
        text = "Idempotent packet test"
    )

    // Send first time
    server.processPacket(chatPacket, object : com.detectivegenius.networking.server.ClientConnectionChannel {
        override fun send(packet: ServerPacket) {}
        override fun close() {}
    })
    assertEquals(1, server.chatHistory.size)

    // Send second time with same messageId
    val duplicateResult = server.processPacket(chatPacket, object : com.detectivegenius.networking.server.ClientConnectionChannel {
        override fun send(packet: ServerPacket) {}
        override fun close() {}
    })
    assert(duplicateResult == null, "Duplicate messageId should be ignored and dropped")
    assertEquals(1, server.chatHistory.size, "Chat history must not contain duplicate messages")
}

fun testUnauthorizedSessionTokenRejection() {
    val pin = "6666"
    val server = DetectiveHostServer(roomPin = pin, hostPlayerId = "host")
    val client = DetectiveClient(playerId = "p1", nickname = "P1", avatarId = "detective")
    client.connectDirectToHost(server, pin)

    // Attempt to send a packet with a forged/invalid sessionId
    val forgedPacket = com.detectivegenius.core.protocol.ClientPacket.SetReady(
        messageId = UUID.randomUUID().toString(),
        sessionId = "FORGED_SESSION_TOKEN_12345",
        playerId = "p1",
        timestamp = System.currentTimeMillis(),
        isReady = true
    )

    val result = server.processPacket(forgedPacket, object : com.detectivegenius.networking.server.ClientConnectionChannel {
        override fun send(packet: ServerPacket) {}
        override fun close() {}
    })

    assert(result is ServerPacket.Error, "Forged session token must be rejected with Error packet")
    val err = result as ServerPacket.Error
    assertEquals("UNAUTHORIZED_SESSION", err.code, "Error code must be UNAUTHORIZED_SESSION")
}

fun testReconnectionDuringInvestigation() {
    val pin = "3333"
    val server = DetectiveHostServer(roomPin = pin, hostPlayerId = "p1")
    val c1 = DetectiveClient(playerId = "p1", nickname = "P1", avatarId = "detective")
    val c2 = DetectiveClient(playerId = "p2", nickname = "P2", avatarId = "owl")
    val c3 = DetectiveClient(playerId = "p3", nickname = "P3", avatarId = "fox")
    val c4 = DetectiveClient(playerId = "p4", nickname = "P4", avatarId = "cat")

    c1.connectDirectToHost(server, pin)
    c2.connectDirectToHost(server, pin)
    c3.connectDirectToHost(server, pin)
    c4.connectDirectToHost(server, pin)

    c1.setReady(true)
    c2.setReady(true)
    c3.setReady(true)
    c4.setReady(true)

    server.engine.assignJoker("p4")
    c1.startGame()

    listOf("p1", "p2", "p3", "p4").forEach {
        server.engine.submitQuestions(it, listOf("Q1 $it?", "Q2 $it?", "Q3 $it?"))
    }
    listOf("p1", "p2", "p3", "p4").forEach {
        val view = server.engine.createClientView(it)
        server.engine.submitAnswers(it, view.assignedQuestionsToAnswer.associate { q -> q.id to "Ans" })
    }
    server.broadcastStateUpdate()

    assertEquals(GamePhase.INVESTIGATION, server.engine.phase)

    // Simulate c2 dropping connection
    server.unregisterChannel("p2")
    assert(!server.engine.players["p2"]!!.isConnected, "p2 should be marked disconnected")

    // c2 reconnects during INVESTIGATION phase
    val reconnectedClient = DetectiveClient(playerId = "p2", nickname = "P2", avatarId = "owl")
    reconnectedClient.connectDirectToHost(server, pin)

    assert(reconnectedClient.connectionStatus.value is com.detectivegenius.networking.client.ConnectionStatus.Connected, "c2 must be connected")
    assert(server.engine.players["p2"]!!.isConnected, "p2 must be marked reconnected")
    assertEquals(GamePhase.INVESTIGATION, reconnectedClient.currentView.value?.phase, "Game phase must remain INVESTIGATION")
    assertEquals(1, reconnectedClient.currentView.value?.receivedPackages?.size, "c2 must still have 1 package")
}

fun testRateLimitingOnGuessesAndChat() {
    val pin = "4444"
    val server = DetectiveHostServer(roomPin = pin, hostPlayerId = "p1")
    val c1 = DetectiveClient(playerId = "p1", nickname = "P1", avatarId = "detective")
    c1.connectDirectToHost(server, pin)

    val validToken = c1.currentSessionToken ?: ""

    val dummyChannel = object : com.detectivegenius.networking.server.ClientConnectionChannel {
        override fun send(packet: ServerPacket) {}
        override fun close() {}
    }

    // Send 10 messages (allowed burst window)
    repeat(10) { i ->
        val chat = com.detectivegenius.core.protocol.ClientPacket.SendChat(
            messageId = UUID.randomUUID().toString(),
            sessionId = validToken,
            playerId = "p1",
            timestamp = System.currentTimeMillis(),
            recipientId = null,
            text = "Msg $i"
        )
        val res = server.processPacket(chat, dummyChannel)
        assert(res == null, "Message $i within limit should be accepted")
    }

    // The 11th rapid message exceeds rate limit
    val excessChat = com.detectivegenius.core.protocol.ClientPacket.SendChat(
        messageId = UUID.randomUUID().toString(),
        sessionId = validToken,
        playerId = "p1",
        timestamp = System.currentTimeMillis(),
        recipientId = null,
        text = "Excess Msg"
    )
    val rapidChatResult = server.processPacket(excessChat, dummyChannel)
    assert(rapidChatResult is ServerPacket.Error, "11th rapid chat must trigger rate limit error")
    assertEquals("RATE_LIMITED", (rapidChatResult as ServerPacket.Error).code)
}

fun testAuthoritativeRoundTimeoutOnHost() {
    val pin = "2222"
    val server = DetectiveHostServer(roomPin = pin, hostPlayerId = "p1")
    val c1 = DetectiveClient(playerId = "p1", nickname = "P1", avatarId = "detective")
    val c2 = DetectiveClient(playerId = "p2", nickname = "P2", avatarId = "owl")
    val c3 = DetectiveClient(playerId = "p3", nickname = "P3", avatarId = "fox")
    val c4 = DetectiveClient(playerId = "p4", nickname = "P4", avatarId = "cat")

    c1.connectDirectToHost(server, pin)
    c2.connectDirectToHost(server, pin)
    c3.connectDirectToHost(server, pin)
    c4.connectDirectToHost(server, pin)

    c1.setReady(true)
    c2.setReady(true)
    c3.setReady(true)
    c4.setReady(true)

    server.engine.assignJoker("p4")
    c1.startGame()

    listOf("p1", "p2", "p3", "p4").forEach {
        server.engine.submitQuestions(it, listOf("Q1 $it?", "Q2 $it?", "Q3 $it?"))
    }
    listOf("p1", "p2", "p3", "p4").forEach {
        val view = server.engine.createClientView(it)
        server.engine.submitAnswers(it, view.assignedQuestionsToAnswer.associate { q -> q.id to "Ans" })
    }
    server.broadcastStateUpdate()

    assertEquals(GameRound.ROUND_1, server.engine.currentRound)

    // Simulate elapsed time past deadline
    val deadline = server.engine.roundState!!.deadlineEpochMillis
    val futureTime = deadline + 1000L

    val eliminated = server.checkRoundTimeout(futureTime)
    // Non-qualifiers eliminated (p1, p2, p3 have 0/2 solved) -> eliminated!
    assertEquals(3, eliminated.size, "p1, p2, p3 should be eliminated for failing R1")
    assertEquals(GamePhase.FINISHED, server.engine.phase, "Game should finish since all detectives eliminated")
    assertEquals(com.detectivegenius.core.model.GameWinnerType.JOKER, server.engine.gameWinnerType, "Joker should win")
}

fun testJokerPrivacyAndWillBroadcastingOnWire() {
    val pin = "8888"
    val server = DetectiveHostServer(roomPin = pin, hostPlayerId = "p1")
    val c1 = DetectiveClient(playerId = "p1", nickname = "HostP1", avatarId = "detective")
    val c2 = DetectiveClient(playerId = "p2", nickname = "ClientP2", avatarId = "robot")
    val c3 = DetectiveClient(playerId = "p3", nickname = "ClientP3", avatarId = "wizard")
    val c4 = DetectiveClient(playerId = "p4", nickname = "ClientP4", avatarId = "ninja")

    c1.connectDirectToHost(server, pin)
    c2.connectDirectToHost(server, pin)
    c3.connectDirectToHost(server, pin)
    c4.connectDirectToHost(server, pin)

    c1.setReady(true)
    c2.setReady(true)
    c3.setReady(true)
    c4.setReady(true)

    // Assign p1 as Joker with target 3
    server.engine.assignJoker("p1", target = 3)
    c1.startGame()

    // Non-joker clients (c2, c3, c4) must NOT receive joker identity or database —
    // but the stake (target, count, wave state) is public so a table can plan.
    val c2View = c2.currentView.value!!
    assert(!c2View.isJoker, "c2 must NOT be marked as Joker")
    assertEquals(3, c2View.jokerTarget, "c2 sees the Joker's number")
    assertEquals(0, c2View.eligibleEliminationCount, "c2 sees the running elimination count")
    assert(!c2View.collectivePenaltyServed, "c2 sees that the half-wave is still armed")
    assert(c2View.jokerReveal == null, "c2 must NOT have jokerReveal before match end")
    assert(c2View.jokerCompleteDatabase == null, "c2 must NOT receive jokerCompleteDatabase")
    assert(c2View.jokerLetter == null, "c2 must NOT receive the Joker's commission")

    // Joker client (c1) receives role and target
    val c1View = c1.currentView.value!!
    assert(c1View.isJoker, "c1 must be marked as Joker")
    assertEquals(3, c1View.jokerTarget, "c1 receives target 3")

    // Submit Q&A to reach investigation
    listOf("p1", "p2", "p3", "p4").forEach {
        server.engine.submitQuestions(it, listOf("Q1 $it?", "Q2 $it?", "Q3 $it?"))
    }
    listOf("p1", "p2", "p3", "p4").forEach {
        val view = server.engine.createClientView(it)
        server.engine.submitAnswers(it, view.assignedQuestionsToAnswer.associate { q -> q.id to "Ans" })
    }
    server.broadcastStateUpdate()

    // Joker client now receives complete database
    val c1InvestView = c1.currentView.value!!
    assert(c1InvestView.jokerCompleteDatabase != null, "Joker receives complete database in investigation")

    // Eliminate c2
    repeat(3) {
        c2.submitGuess(ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, "WRONG")
    }

    // Verify c2 has pending will and public package is revealed to all
    val c2ElimView = c2.currentView.value!!
    assert(c2ElimView.isEliminated, "c2 must be eliminated")
    assert(c2ElimView.pendingWill != null, "c2 must receive pendingWill")
    assertEquals("p2", c2ElimView.pendingWill!!.playerId)

    val c4ViewAfterElim = c4.currentView.value!!
    assertEquals(1, c4ViewAfterElim.publiclyRevealedPackages.size, "c4 must see revealed package")

    // c2 submits a Will Accusation targeting p3
    c2.submitWill(
        willType = "ACCUSATION",
        targetPlayerId = "p3",
        payloadText = "I accuse player 3 of deception"
    )

    // Verify all players receive the published will in public view
    val p4View = c4.currentView.value!!
    assertEquals(1, p4View.publishedWills.size, "p4 must see published will")
    assertEquals("ACCUSATION", p4View.publishedWills[0].willType)
    assertEquals("p3", p4View.publishedWills[0].targetPlayerId)
}

fun testJokerIdentificationAndPublicEvidenceOnWire() {
    val pin = "1212"
    val server = DetectiveHostServer(roomPin = pin, hostPlayerId = "p1")
    val c1 = DetectiveClient(playerId = "p1", nickname = "P1", avatarId = "detective")
    val c2 = DetectiveClient(playerId = "p2", nickname = "P2", avatarId = "owl")
    val c3 = DetectiveClient(playerId = "p3", nickname = "P3", avatarId = "fox")
    val c4 = DetectiveClient(playerId = "p4", nickname = "P4", avatarId = "robot")

    c1.connectDirectToHost(server, pin)
    c2.connectDirectToHost(server, pin)
    c3.connectDirectToHost(server, pin)
    c4.connectDirectToHost(server, pin)

    c1.setReady(true)
    c2.setReady(true)
    c3.setReady(true)
    c4.setReady(true)

    server.engine.assignJoker("p4")
    c1.startGame()

    listOf("p1", "p2", "p3", "p4").forEach {
        server.engine.submitQuestions(it, listOf("Q1 $it?", "Q2 $it?", "Q3 $it?"))
    }
    listOf("p1", "p2", "p3", "p4").forEach {
        val view = server.engine.createClientView(it)
        server.engine.submitAnswers(it, view.assignedQuestionsToAnswer.associate { q -> q.id to "Ans" })
    }
    server.broadcastStateUpdate()

    // c1 makes correct Joker identification over the wire:
    c1.submitJokerIdentification("p4")
    val result = c1.lastJokerIdentificationResult.value
    assert(result is JokerIdentificationResult.Correct, "c1 identification of p4 must be Correct")
    val c1View = c1.currentView.value!!
    assertEquals(1, c1View.bonusMistakeAllowance, "c1 receives 1 bonus mistake")
    assert(c1View.hasCorrectlyIdentifiedJoker, "c1 has correctly identified Joker")

    // c2 makes first wrong Joker identification over the wire:
    c2.submitJokerIdentification("p3")
    val rWrong1 = c2.lastJokerIdentificationResult.value
    assert(rWrong1 is JokerIdentificationResult.IncorrectFirst, "First wrong accusation is IncorrectFirst")

    // c2 makes second wrong Joker identification over the wire:
    c2.submitJokerIdentification("p1")
    val rWrong2 = c2.lastJokerIdentificationResult.value
    assert(rWrong2 is JokerIdentificationResult.IncorrectSecondEliminated, "Second wrong accusation is IncorrectSecondEliminated")

    // c2 is eliminated and its package is publicly revealed
    val c2View = c2.currentView.value!!
    assert(c2View.isEliminated, "c2 must be eliminated")
    val c3View = c3.currentView.value!!
    assertEquals(1, c3View.publiclyRevealedPackages.size, "c3 must see c2's revealed package")
}
