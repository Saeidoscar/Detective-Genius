package com.detectivegenius.backend

import com.detectivegenius.backend.auth.AuthService
import com.detectivegenius.backend.auth.AuthenticatedSession
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.request.receive
import io.ktor.server.response.header
import io.ktor.server.response.respond
import io.ktor.util.AttributeKey
import kotlinx.serialization.SerializationException

/**
 * The HTTP conventions every route in this service shares, in one file so there is one
 * answer to "what does a failure look like?" and one answer to "where does identity come
 * from?".
 *
 * A domain failure implements [ApiFailure] and carries its own status. That is what keeps
 * the mapping out of the route bodies: a room that is full and a refresh token that was
 * reused are both refusals, and neither handler should be choosing a number by hand.
 */
interface ApiFailure {
    val code: String
    val message: String
    val status: HttpStatusCode
    val retryAfterSeconds: Long?
}

/**
 * The envelope this request has already decided on.
 *
 * `StatusPages` answers a 404 with the one generic body, and that handler runs *after* a route
 * has responded — which rewrote a deliberate `ROOM_NOT_FOUND` into `NOT_FOUND`, erasing the
 * difference between "not your room" and "no such route". Stowing the envelope here lets the
 * handler repeat the route's answer instead of inventing one, on either side of whatever the
 * plugin decides to do.
 */
val ApiEnvelope: AttributeKey<ErrorEnvelope> = AttributeKey("dgApiEnvelope")

suspend fun ApplicationCall.fail(status: HttpStatusCode, code: String, message: String) {
    val envelope = ErrorEnvelope(ApiError(code, message))
    attributes.put(ApiEnvelope, envelope)
    respond(status, envelope)
}

/**
 * One place a domain failure becomes an HTTP answer: the status it declared, the code a
 * client branches on, the sentence a player reads, and `Retry-After` only when waiting
 * is the instruction.
 */
suspend fun ApplicationCall.handleFailures(block: suspend () -> Unit) {
    try {
        block()
    } catch (thrown: Exception) {
        // Anything that is not one of ours is not our answer to give: rethrow it so the
        // status pages turn it into the `INTERNAL` envelope with a request id.
        val failure = thrown as? ApiFailure ?: throw thrown
        failure.retryAfterSeconds?.let { seconds ->
            response.header(HttpHeaders.RetryAfter, seconds.toString())
        }
        fail(failure.status, failure.code, failure.message)
    }
}

/**
 * `null` for anything that is not one of our tokens: the wrong scheme, an empty value, or
 * something absurdly long. A token that cannot be ours is not worth a database round trip.
 */
fun ApplicationCall.bearerToken(): String? {
    val raw = request.headers[HttpHeaders.Authorization]?.trim() ?: return null
    if (!raw.startsWith("Bearer ", ignoreCase = true)) return null
    val token = raw.substring("Bearer ".length).trim()
    return token.takeIf { it.isNotEmpty() && it.length <= 128 }
}

/**
 * Resolve the caller, or answer 401 and return null.
 *
 * Every protected route calls this and returns early when it is null, which is why no
 * route can accidentally inherit somebody else's identity — or run without one.
 */
suspend fun ApplicationCall.requireSession(service: AuthService): AuthenticatedSession? {
    val token = bearerToken()
    if (token == null) {
        fail(HttpStatusCode.Unauthorized, "AUTH_REQUIRED", "Sign in to continue.")
        return null
    }
    return try {
        service.authenticate(token)
    } catch (thrown: Exception) {
        val failure = thrown as? ApiFailure ?: throw thrown
        fail(HttpStatusCode.Unauthorized, failure.code, failure.message)
        null
    }
}

/**
 * The rate-limit key for an unauthenticated request.
 *
 * Deliberately the remote address only: behind a proxy this must become the trusted
 * forwarded address, and that is a Phase 9 concern with a proxy to configure. Trusting
 * `X-Forwarded-For` before there is a proxy would let any client choose its own bucket.
 */
fun ApplicationCall.clientKey(): String = request.local.remoteHost

/**
 * Read a body, or `null` for "missing" and "wrong shape" alike.
 *
 * `inline` + `reified` because Ktor's `receive` is itself reified; the two `catch`
 * clauses exist because those two failures arrive as different exceptions and both mean
 * the client sent something this route cannot read — never a 500.
 */
suspend inline fun <reified T : Any> ApplicationCall.receiveOrNull(): T? = try {
    receive<T>()
} catch (_: SerializationException) {
    null
} catch (_: Exception) {
    null
}
