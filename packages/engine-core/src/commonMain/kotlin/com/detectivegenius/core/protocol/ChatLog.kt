package com.detectivegenius.core.protocol

/**
 * The room's chat, and — more importantly — who may read it.
 *
 * Chat is not a game rule, but *disclosure* is, and the two hosts must not answer
 * the question "who sees this line" differently. The LAN host had this logic
 * inlined (broadcast to channels, or send to exactly two) and the pass-the-phone
 * host had none at all, which is why a local case had no chat whatsoever. This is
 * the one place that decides the audience; each host only decides how a message
 * reaches it.
 *
 * A public line (`recipientId == null`) belongs to the room. A private line
 * belongs to its sender and its recipient, and to nobody else — not to the host,
 * not to the player holding the phone after them.
 */
class ChatLog(private val limit: Int = MAX_MESSAGES) {

    private val messages = mutableListOf<ChatMessageDto>()

    /** The whole log, host-side. For tests and diagnostics; never sent to a player. */
    val history: List<ChatMessageDto> get() = messages.toList()

    /**
     * Records a line. Returns null when the line is not sendable: empty, or
     * longer than a chat line has room for. Trimming happens here so the stored
     * text is exactly what a reader sees.
     */
    fun post(
        id: String,
        senderId: String,
        senderNickname: String,
        senderAvatarId: String,
        recipientId: String?,
        text: String,
        timestamp: Long
    ): ChatMessageDto? {
        val body = text.trim()
        if (body.isEmpty() || body.length > MAX_LENGTH) return null
        if (recipientId != null && recipientId == senderId) return null

        val message = ChatMessageDto(
            id = id,
            senderId = senderId,
            senderNickname = senderNickname,
            senderAvatarId = senderAvatarId,
            recipientId = recipientId,
            text = body,
            timestamp = timestamp
        )
        messages.add(message)
        if (messages.size > limit) {
            messages.subList(0, messages.size - limit).clear()
        }
        return message
    }

    /** The lines one player is allowed to read. */
    fun visibleTo(playerId: String): List<ChatMessageDto> = messages.filter { isVisibleTo(it, playerId) }

    companion object {
        const val MAX_LENGTH = 500
        const val MAX_MESSAGES = 200

        /** The audience rule, usable by a host that keeps its own storage. */
        fun isVisibleTo(message: ChatMessageDto, playerId: String): Boolean {
            val recipient = message.recipientId
            return recipient == null || recipient == playerId || message.senderId == playerId
        }
    }
}
