package com.detectivegenius.backend.match

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * `WireEncoding.encodeView` returns `Map<String, Any?>` — Kotlin maps and lists, not
 * `JsonElement` — because `commonMain` may not depend on `kotlinx.serialization`.
 *
 * So the HTTP layer converts, and this is the whole converter. It is deliberately strict:
 * an unknown type throws instead of being stringified, because a silent `toString()` on a
 * new engine type is how a client ends up parsing `Player(id=…, nickname=…)` as a nickname.
 */
object JsonMapWriter {

    fun write(value: Any?): JsonElement = when (value) {
        null -> JsonNull
        is String -> JsonPrimitive(value)
        is Boolean -> JsonPrimitive(value)
        is Int, is Long, is Short, is Byte -> JsonPrimitive(value as Number)
        is Double -> JsonPrimitive(value)
        is Float -> JsonPrimitive(value)
        is Map<*, *> -> JsonObject(
            value.entries.associate { (key, entry) ->
                (key as? String ?: throw IllegalArgumentException("non-string key: ${key?.javaClass}")) to
                    write(entry)
            },
        )
        is Iterable<*> -> JsonArray(value.map { write(it) })
        is Array<*> -> JsonArray(value.map { write(it) })
        is JsonElement -> value
        else -> throw IllegalArgumentException("cannot encode ${value.javaClass.name} in a match projection")
    }
}
