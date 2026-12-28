package com.detectivegenius.core.protocol

import com.detectivegenius.core.model.*

/**
 * The wire projection: the one place that decides what a client may see.
 *
 * This lives in `commonMain` rather than in the HTTP host because there are now
 * two hosts that must answer identically: the LAN host (`HostHttpGateway`,
 * JVM) and the on-device pass-the-phone host (`LocalTable`, Kotlin/JS). They
 * differ in transport, never in disclosure. Keeping one encoder means a field
 * added for the LAN host is a field the local host leaks-or-not the same way,
 * and a mistake fixed here is fixed in both.
 *
 * The allowlist is explicit. Nothing is copied from a DTO by reflection, so a
 * new engine field stays private until somebody names it here on purpose.
 */
object WireEncoding {

    /**
     * @param chat the lines this player may read. Chat is host state, not engine
     *   state, so it arrives as a parameter — but it leaves through this one
     *   allowlist, so neither host can forget to filter it.
     */
    fun encodeView(view: ClientPlayerViewDto, chat: List<ChatMessageDto> = emptyList()): Map<String, Any?> {
        val privateToJoker = view.isJoker || view.phase == GamePhase.FINISHED
        val out = linkedMapOf<String, Any?>(
            "playerId" to view.playerId,
            "phase" to view.phase.name,
            "roomPin" to view.roomPin,
            "hostPlayerId" to view.hostPlayerId,
            "players" to view.players.map { p ->
                linkedMapOf<String, Any?>(
                    "id" to p.id,
                    "nickname" to p.nickname,
                    "avatarId" to p.avatarId,
                    "isReady" to p.isReady,
                    "isConnected" to p.isConnected,
                    "isEliminated" to p.isEliminated,
                    "solvedChallengesCount" to p.solvedChallengesCount,
                    "mistakes" to p.mistakes,
                    // The engine already hides roles until the match ends; naming
                    // the field here keeps that decision visible in the wire code.
                    "role" to if (p.role.name == "JOKER" && privateToJoker) "JOKER" else "DETECTIVE",
                    "eliminationReason" to p.eliminationReason?.name,
                    "hasPublicPackage" to p.hasPublicPackage
                )
            },
            "roundState" to view.roundState?.let { round ->
                linkedMapOf<String, Any?>(
                    "currentRound" to round.currentRound.name,
                    "originalPlayerCount" to round.originalPlayerCount,
                    "durationMinutes" to round.durationMinutes,
                    "durationMillis" to round.durationMillis,
                    "startedAtEpochMillis" to round.startedAtEpochMillis,
                    "deadlineEpochMillis" to round.deadlineEpochMillis,
                    "isResolved" to round.isResolved
                )
            },
            "assignedQuestionsToAnswer" to view.assignedQuestionsToAnswer.map {
                linkedMapOf<String, Any?>("id" to it.id, "text" to it.text)
            },
            // The player's own notebook: their questions and their replies. Their
            // own words only — an answer to their question belongs to another
            // detective's package and never appears here.
            "myQuestions" to view.myQuestions.map { linkedMapOf<String, Any?>("text" to it.text) },
            "myAnswers" to view.myAnswers.map {
                linkedMapOf<String, Any?>("questionText" to it.questionText, "answerText" to it.answerText)
            },
            // Challenge -> the name this seat guessed. A tick alone cannot tell a
            // player which mystery they pinned on whom a round later.
            "solvedSuspects" to view.solvedSuspects,
            "receivedPackages" to view.receivedPackages.map { pkg ->
                linkedMapOf<String, Any?>("id" to pkg.id, "questions" to pkg.questions, "answers" to pkg.answers)
            },
            "publiclyRevealedPackages" to view.publiclyRevealedPackages.map { encodePublicPackage(it) },
            "solvedChallenges" to view.solvedChallenges.map { it.name },
            "mistakes" to view.mistakes,
            "ordinaryMistakesUsed" to view.ordinaryMistakesUsed,
            "baseMistakeAllowance" to view.baseMistakeAllowance,
            "bonusMistakeAllowance" to view.bonusMistakeAllowance,
            "forfeitedAllowance" to view.forfeitedAllowance,
            "remainingMistakes" to view.remainingMistakes,
            "maximumMistakeAllowance" to view.maximumMistakeAllowance,
            "jokerRewardGranted" to view.jokerRewardGranted,
            "isOnLastChance" to view.isOnLastChance,
            "hasCorrectlyIdentifiedJoker" to view.hasCorrectlyIdentifiedJoker,
            "isEliminated" to view.isEliminated,
            "eliminationReason" to view.eliminationReason?.name,
            "winnerPlayerId" to view.winnerPlayerId,
            "gameWinnerType" to view.gameWinnerType,
            "gameEndReason" to view.gameEndReason,
            "publishedWills" to view.publishedWills.map { w ->
                linkedMapOf<String, Any?>(
                    "id" to w.id,
                    "playerId" to w.playerId,
                    "playerNickname" to w.playerNickname,
                    "willType" to w.willType,
                    "targetPlayerId" to w.targetPlayerId,
                    "payloadText" to w.payloadText,
                    "answerText" to w.answerText,
                    "timestamp" to w.timestamp
                )
            },
            "pendingWill" to view.pendingWill?.let {
                linkedMapOf<String, Any?>("playerId" to it.playerId, "deadlineSeconds" to it.deadlineSeconds)
            },
            // "You are the Joker" is your own fact, not a leak.
            "isJoker" to view.isJoker,
            // Only the lines this player may read: a private message between two
            // other detectives is filtered out by the sender's `ChatLog`.
            "chatMessages" to chat.map { encodeChat(it) }
        )

        // Joker-only material. Omitted entirely — not zeroed, not nulled — so a
        // detective's payload cannot even tell that the field exists.
        if (view.isJoker) {
            val letter = view.jokerLetter
            out["jokerLetter"] = letter?.let {
                linkedMapOf<String, Any?>(
                    "recipientId" to it.recipientId,
                    "recipientNickname" to it.recipientNickname,
                    "roomPin" to it.roomPin,
                    "jokerTarget" to it.jokerTarget,
                    "issuedAtEpochMillis" to it.issuedAtEpochMillis
                )
            }
            out["jokerCompleteDatabase"] = view.jokerCompleteDatabase?.let { db ->
                linkedMapOf<String, Any?>(
                    "allQuestions" to db.allQuestions.map {
                        linkedMapOf<String, Any?>(
                            "id" to it.id, "authorId" to it.authorId,
                            "authorNickname" to it.authorNickname, "text" to it.text
                        )
                    },
                    "allAnswers" to db.allAnswers.map {
                        linkedMapOf<String, Any?>(
                            "id" to it.id, "questionId" to it.questionId, "answererId" to it.answererId,
                            "answererNickname" to it.answererNickname, "text" to it.text
                        )
                    },
                    "allPackages" to db.allPackages.map {
                        linkedMapOf<String, Any?>(
                            "id" to it.id, "authorId" to it.authorId, "authorNickname" to it.authorNickname,
                            "answererId" to it.answererId, "answererNickname" to it.answererNickname,
                            "recipientIds" to it.recipientIds.toList(),
                            "questions" to it.questions, "answers" to it.answers
                        )
                    }
                )
            }
        }
        // The stake is public: how many eliminations the Joker needs, how many he
        // has, and whether the one-shot half-wave has already been spent. None of
        // these names him. Only the reveal at the end is gated.
        out["jokerTarget"] = view.jokerTarget
        out["eligibleEliminationCount"] = view.eligibleEliminationCount
        out["collectivePenaltyServed"] = view.collectivePenaltyServed
        if (privateToJoker) {
            out["jokerReveal"] = view.jokerReveal?.let {
                linkedMapOf<String, Any?>(
                    "jokerPlayerId" to it.jokerPlayerId,
                    "jokerTarget" to it.jokerTarget,
                    "eligibleEliminationCount" to it.eligibleEliminationCount,
                    "jokerWon" to it.jokerWon
                )
            }
        }
        return out
    }

    fun encodeChat(message: ChatMessageDto): Map<String, Any?> = linkedMapOf(
        "id" to message.id,
        "senderId" to message.senderId,
        "senderNickname" to message.senderNickname,
        "recipientId" to message.recipientId,
        "text" to message.text,
        "timestamp" to message.timestamp
        // senderAvatarId stays host-side: the panel shows a nickname, and an
        // avatar id is a device-level fact nobody needs from a chat line.
    )

    fun encodePublicPackage(pkg: PublicRevealedPackage): Map<String, Any?> = linkedMapOf(
        "packageId" to pkg.packageId,
        "eliminatedPlayerId" to pkg.eliminatedPlayerId,
        "eliminatedPlayerNickname" to pkg.eliminatedPlayerNickname,
        "authorNickname" to pkg.authorNickname,
        "answererNickname" to pkg.answererNickname,
        "questions" to pkg.questions,
        "answers" to pkg.answers,
        "revealedAtEpochMillis" to pkg.revealedAtEpochMillis
        // authorId / answererId stay host-side: the reveal names people, it does
        // not hand out the assignment graph.
    )

    fun encodeEvent(packet: ServerPacket): Map<String, Any?> = when (packet) {
        is ServerPacket.StateSync ->
            // Never queued, but be explicit rather than silently dropping a type.
            linkedMapOf<String, Any?>("type" to "stateSync")
        is ServerPacket.RoomJoined -> linkedMapOf<String, Any?>(
            "type" to "roomJoined",
            "playerId" to packet.assignedPlayerId,
            "hostPlayerId" to packet.hostPlayerId
        )
        is ServerPacket.GuessResponse -> linkedMapOf<String, Any?>(
            "type" to "guess",
            "challengeType" to packet.challengeType.name,
            "isCorrect" to packet.isCorrect,
            "currentMistakes" to packet.currentMistakes,
            "isEliminated" to packet.isEliminated,
            "message" to packet.message
        )
        is ServerPacket.JokerIdentificationResponse -> linkedMapOf<String, Any?>(
            "type" to "jokerIdentification",
            "result" to when (val r = packet.result) {
                is JokerIdentificationResult.Correct -> "CORRECT"
                is JokerIdentificationResult.IncorrectFirst -> "INCORRECT_FIRST"
                is JokerIdentificationResult.IncorrectSecondEliminated -> "INCORRECT_SECOND_ELIMINATED"
                is JokerIdentificationResult.InvalidSubmission -> "INVALID"
            },
            "message" to packet.message
        )
        is ServerPacket.RoundAdvanced -> linkedMapOf<String, Any?>(
            "type" to "roundAdvanced",
            "round" to packet.roundState.currentRound.name,
            "deadlineEpochMillis" to packet.roundState.deadlineEpochMillis,
            "eliminatedPlayerIds" to packet.eliminatedPlayerIds
        )
        is ServerPacket.PackageRevealed -> linkedMapOf<String, Any?>(
            "type" to "packageRevealed",
            "package" to encodePublicPackage(packet.revealedPackage)
        )
        is ServerPacket.WillPublished -> linkedMapOf<String, Any?>(
            "type" to "willPublished",
            "willId" to packet.will.id,
            "playerId" to packet.will.playerId,
            "willType" to packet.will.willType
        )
        is ServerPacket.ChatDelivered -> encodeChat(packet.message) + mapOf("type" to "chat")
        is ServerPacket.TypingDelivered -> linkedMapOf<String, Any?>(
            "type" to "typing",
            "senderId" to packet.typing.senderId,
            "recipientId" to packet.typing.recipientId,
            "isTyping" to packet.typing.isTyping
        )
        is ServerPacket.HeartbeatAck -> linkedMapOf<String, Any?>("type" to "heartbeatAck")
        is ServerPacket.Error -> linkedMapOf<String, Any?>(
            "type" to "error",
            "code" to packet.code,
            "message" to packet.message
        )
    }
}
