package com.detectivegenius.backend

import kotlinx.serialization.Serializable

/**
 * The one error shape the API speaks.
 *
 * Every failure — a bad route, a refused payload, an unexpected exception — leaves
 * as this envelope, so a client parses one thing. The message is written for a
 * player, not for a developer: no SQL, no stack trace, no connection string, no
 * environment dump. When an unexpected failure needs tracing, the log line and the
 * response share a request id and nothing else (plan §4.1, §11.1).
 */
@Serializable
data class ApiError(val code: String, val message: String)

@Serializable
data class ErrorEnvelope(val error: ApiError)

object ErrorCodes {
    const val NOT_FOUND = "NOT_FOUND"
    const val PAYLOAD_TOO_LARGE = "PAYLOAD_TOO_LARGE"
    const val INTERNAL = "INTERNAL"
}

/**
 * The readiness result for one dependency.
 *
 * [detail] is a short, non-sensitive phrase (`ok`, `unreachable`,
 * `migrations-pending:2`). It is served to an operator and must never contain a
 * DSN, a credential or a stack trace.
 */
data class ProbeResult(val ready: Boolean, val detail: String)

fun interface ReadinessProbe {
    fun check(): ProbeResult
}
